// Build one weekly issue: AI-written story summaries (facts only from the feeds),
// a data-driven hiring section, featured jobs, and review flags for the approver.
import { generateJson } from './llm.mjs';
import { jobPath, companyPath, url } from './paths.mjs';

const VOICE = `You write "Hit Margin Weekly", the newsletter of Hit Margin, a YouTube channel about the business behind games, movies and studios.
Voice: a calm, grounded friend explaining business math over coffee. Plain words, contractions, active voice, mostly short sentences with some variety. Name the company, the figure and who pays or gets paid.
Write like a sharp human editor, not an AI:
- Lead with the fact. No throat-clearing, no setup lines, no recap or "kicker" endings.
- Every sentence must fail the portability test: if it could be pasted into a story about a different company, cut it or replace it with a fact from the text.
- Show, don't label: never call something important, surprising, pivotal, notable or significant. Let the figure carry it.
- Banned words and phrases: delve, dive in, landscape, unprecedented, game-changer, testament, pivotal, marks a, underscores, highlighting, showcasing, reflecting, robust, leverage, navigate, foster, elevate, realm, in today's, it's worth noting, at the end of the day, to put that in perspective, double-edged sword, here's the thing, the reality is, the truth is.
- Banned patterns: "not X, it's Y" contrasts; colon reveals ("The catch: ..."); trailing -ing clauses that pretend to explain; rhetorical questions; "X. And Y." fragments; em dashes; exclamation marks; emojis; bold mid-sentence.
- Don't repeat the same sentence opener across stories (e.g. "The read here" or "Which suggests" every time).
Facts: use ONLY the facts in the story text you are given. Never add numbers, names, dates, budgets, causes or claims that are not in that text. Copy every figure exactly as written in the source (same number and unit). If a story's text is thin, say less rather than guess. Interpretation must follow from the stated facts; if it would need a fact you don't have (a budget, a margin, a reason), skip it.`;

// Post-check for slop that slips through the prompt. Each hit becomes a review flag.
export const SLOP = /\b(delve|dive in|landscape|unprecedented|game[- ]changer|testament|pivotal|marks a|underscor\w*|highlighting|showcasing|robust|leverag\w*|navigat\w*|foster\w*|elevat\w*|realm|in today's|worth noting|at the end of the day|to put that in perspective|here's the thing|the reality is|the truth is)\b|—|!/i;

function storyBlock(items) {
    return items.map((s, i) => `[${i}] (${s.source}, ${s.publishedAt?.slice(0, 10) ?? 'recent'}) ${s.title}\n    ${s.summary}`).join('\n');
}

/** Numbers like 15%, $5.25m, €2m, 202, 44 in a string, normalized for comparison. */
export function numbersIn(text) {
    return [...String(text).matchAll(/\d[\d,.]*/g)].map((m) => m[0].replace(/,/g, '').replace(/\.$/, '')).filter((n) => n.length && !/^(19|20)\d\d$/.test(n));
}

/** Every number the AI wrote must appear in that story's source text. */
export function verifyNumbers(written, sourceText) {
    const src = new Set(numbersIn(sourceText));
    return numbersIn(written).filter((n) => !src.has(n));
}

// Fetch the newest video from the channel's public RSS feed (no API key needed).
export async function latestVideo(channelId) {
    if (!channelId) return null;
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
    if (!res.ok) throw new Error(`YouTube RSS HTTP ${res.status}`);
    const xml = await res.text();
    const first = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1];
    if (!first) return null;
    const title = /<title>([\s\S]*?)<\/title>/.exec(first)?.[1] ?? '';
    const link = /<link[^>]*href="([^"]+)"/.exec(first)?.[1] ?? '';
    const published = /<published>([^<]+)</.exec(first)?.[1] ?? '';
    return { title: title.trim(), url: link, publishedAt: published };
}

export async function draftStories(newsItems, { maxStories = 6 } = {}) {
    const candidates = newsItems.slice(0, 30);
    const prompt = `Here are this week's candidate stories about the business of games and entertainment, numbered:

${storyBlock(candidates)}

Pick the ${maxStories} most important for readers who care about the money side (deals, layoffs, earnings, box office, pricing, funding). Mix games and film/TV/streaming when the list allows. Skip duplicates and anything that is not really business news.

Return JSON:
{
  "subject": "email subject, under 55 characters. One story, one named company, one exact figure, written so the fact itself makes people curious (e.g. 'Future lost £202.2m after Google traffic dried up'). Never join two unrelated stories with 'as', 'while' or 'amid', which implies one caused the other. No clickbait, no questions, no emojis.",
  "previewText": "one line under 90 characters naming a second story with its figure. Doesn't repeat the subject.",
  "intro": "2 sentences max, to one reader. Sentence 1: the week's most concrete fact (named company + figure). Sentence 2: one other story with its figure. Never give a reason or motive for what a company did unless the source text states it (no 'as publishers cut costs'). No line that could open any issue (no 'here is where money is flowing', 'this week in the industry', 'a lot happened').",
  "bigNumber": { "storyIndex": <number>, "value": "the single most striking figure, copied exactly from that story's text, e.g. 15%", "line": "one sentence saying what the figure is and who it lands on, using only the text's facts" },
  "stories": [
    { "storyIndex": <number>, "headline": "plain headline, max 10 words, with the figure if there is one", "summary": "1-2 sentences: what happened, who, how much", "whyItMatters": "optional, max 1 sentence: who gains or who pays, ONLY if it follows directly from facts in the text. Vary the phrasing between stories; don't open with 'The read here' or 'Which suggests'. Use an empty string when there's nothing grounded to add." }
  ]
}
Rules: the bigNumber story must NOT also appear in "stories" (pick ${maxStories} other stories). Do not invent amounts like "millions" or "billions" that are not in the text. Leave whyItMatters empty on at least two stories rather than padding.`;
    // Gemini occasionally returns a wrapped array or drops fields. Retry, then fail loudly
    // so a half-empty issue never becomes a Kit draft.
    let out;
    for (let attempt = 1; attempt <= 3; attempt++) {
        let raw = await generateJson(prompt, { system: VOICE, temperature: attempt === 1 ? 0.4 : 0.6 });
        if (Array.isArray(raw)) raw = raw[0] ?? {};
        if (raw?.issue && !raw.subject) raw = raw.issue;
        if (raw?.subject && Array.isArray(raw.stories) && raw.stories.length >= 3) { out = raw; break; }
        console.error(`Attempt ${attempt}: AI output incomplete (keys: ${Object.keys(raw ?? {}).join(', ') || 'none'}, stories: ${raw?.stories?.length ?? 0}).`);
    }
    if (!out) throw new Error('AI draft was incomplete after 3 attempts. No Kit draft created.');
    const flags = [];
    const stories = (out.stories ?? []).filter((s) => candidates[s.storyIndex] && s.storyIndex !== out.bigNumber?.storyIndex).slice(0, maxStories).map((s) => {
        const src = candidates[s.storyIndex];
        const srcText = `${src.title} ${src.summary}`;
        const bad = verifyNumbers(`${s.headline} ${s.summary}`, srcText);
        if (bad.length) flags.push(`Story "${s.headline}": number(s) ${bad.join(', ')} not found in the ${src.source} text. Check ${src.link}`);
        return { ...s, source: src.source, link: src.link, sector: src.sector, publishedAt: src.publishedAt };
    });
    let bigNumber = null;
    const bnSrc = candidates[out.bigNumber?.storyIndex];
    if (bnSrc && out.bigNumber?.value) {
        const bad = verifyNumbers(out.bigNumber.value, `${bnSrc.title} ${bnSrc.summary}`);
        if (bad.length) flags.push(`Big Number "${out.bigNumber.value}" not found in the source text. Check ${bnSrc.link}`);
        bigNumber = { ...out.bigNumber, source: bnSrc.source, link: bnSrc.link };
    }
    const texts = [['Subject', out.subject], ['Preview', out.previewText], ['Intro', out.intro], ['Big number', bigNumber?.line], ...stories.map((s) => [`Story "${s.headline}"`, `${s.headline} ${s.summary} ${s.whyItMatters ?? ''}`])];
    for (const [where, t] of texts) {
        const hit = SLOP.exec(t ?? '');
        if (hit) flags.push(`${where} uses "${hit[0]}". Rewrite it plainly.`);
    }
    if (/\b(as|while|amid)\b/i.test(out.subject ?? '') && stories.length) flags.push(`Subject joins two things with "as/while/amid". Check it doesn't imply a cause.`);
    const openers = stories.map((s) => (s.whyItMatters ?? '').split(/\s+/).slice(0, 2).join(' ').toLowerCase()).filter(Boolean);
    const dupe = openers.find((o, i) => openers.indexOf(o) !== i);
    if (dupe) flags.push(`Several "why it matters" lines open with "${dupe}". Vary them or cut some.`);
    return { subject: out.subject, previewText: out.previewText, intro: out.intro, bigNumber, stories, flags };
}

/** Hiring section from our own job-board snapshots (no AI). */
export function hiringSection(index, siteUrl) {
    const fmt = (n) => n.toLocaleString('en-US');
    if (index.baseline) {
        const top = [...index.rows].sort((a, b) => b.open - a.open).slice(0, 5);
        return {
            title: "Who's hiring",
            lead: `We now track ${fmt(index.totalOpen)} open roles at ${index.companiesTracked ?? index.rows.length} games and entertainment companies, straight from their own career pages. Next week this becomes a week-over-week index: who added roles, who quietly pulled them.`,
            rows: top.map((r) => ({ company: r.company, text: `${fmt(r.open)} open roles`, link: url(siteUrl, companyPath(r.companySlug)) })),
            categories: index.categories.slice(0, 4).map(([k, n]) => `${k}: ${fmt(n)}`),
        };
    }
    const growing = index.rows.filter((r) => r.net > 0).slice(0, 4);
    const shrinking = [...index.rows].filter((r) => r.net < 0).sort((a, b) => a.net - b.net).slice(0, 3);
    return {
        title: "Who's hiring, who's pulling back",
        lead: `${fmt(index.totalOpen)} open roles this week across ${index.companiesTracked ?? index.rows.length} companies (${index.totalOpen >= index.prevTotalOpen ? '+' : ''}${fmt(index.totalOpen - index.prevTotalOpen)} vs. last week). ${fmt(index.added)} new postings, ${fmt(index.closed)} taken down.`,
        rows: [
            ...growing.map((r) => ({ company: r.company, text: `+${r.net} roles (now ${r.open})${r.newTitles[0] ? `, incl. ${r.newTitles[0]}` : ''}`, link: url(siteUrl, companyPath(r.companySlug)) })),
            ...shrinking.map((r) => ({ company: r.company, text: `${r.net} roles (now ${r.open})`, link: url(siteUrl, companyPath(r.companySlug)) })),
        ],
        categories: index.categories.slice(0, 4).map(([k, n]) => `${k}: ${fmt(n)}`),
        note: 'Postings taken down can mean filled, paused or cut roles. It is a signal, not proof of layoffs.',
    };
}

/** Pick recent jobs from different companies and categories. */
export function featuredJobs(jobs, n, siteUrl, sponsored = []) {
    const weekAgo = Date.now() - 10 * 864e5;
    const recent = jobs.filter((j) => !j.featured && j.postedAt && Date.parse(j.postedAt) >= weekAgo && j.category !== 'Other')
        .sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt));
    const picked = [];
    const usedCompanies = new Set();
    const usedCats = new Set();
    for (const pass of [true, false]) {
        for (const j of recent) {
            if (picked.length >= n) break;
            if (picked.includes(j) || usedCompanies.has(j.companySlug)) continue;
            if (pass && usedCats.has(j.category)) continue;
            picked.push(j); usedCompanies.add(j.companySlug); usedCats.add(j.category);
        }
    }
    // Paid listings always run, even if that pushes the list past n.
    return [...sponsored, ...picked].slice(0, Math.max(n, sponsored.length)).map((j) => ({
        title: j.title, company: j.company, location: j.location, category: j.category,
        link: url(siteUrl, jobPath(j)), sponsored: sponsored.includes(j),
    }));
}

// ---------------------------------------------------------------------------
// Rendering: Markdown (for review) and inline-styled HTML (for Kit).
// ---------------------------------------------------------------------------

export function renderMarkdown(issue, cfg) {
    const L = [];
    L.push(`# ${issue.subject}`, '', `*${issue.previewText}*`, '', issue.intro, '');
    if (issue.bigNumber) L.push('## The big number', '', `**${issue.bigNumber.value}**: ${issue.bigNumber.line} ([${issue.bigNumber.source}](${issue.bigNumber.link}))`, '');
    L.push('## The money this week', '');
    for (const s of issue.stories) L.push(`### ${s.headline}`, '', `${s.summary} ${s.whyItMatters ?? ''}`.trim(), '', `Source: [${s.source}](${s.link})`, '');
    const h = issue.hiring;
    L.push(`## ${h.title}`, '', h.lead, '', ...h.rows.map((r) => `- **[${r.company}](${r.link})**: ${r.text}`), '');
    if (h.categories?.length) L.push(`Most open roles: ${h.categories.join(' · ')}`, '');
    if (h.note) L.push(`*${h.note}*`, '');
    if (issue.video?.url) L.push('## New on the channel', '', issue.video.oneLiner ? `[${issue.video.title}](${issue.video.url}): ${issue.video.oneLiner}` : `[${issue.video.title}](${issue.video.url})`, '');
    L.push('## Jobs worth a look', '', ...issue.jobs.map((j) => `- [${j.title}](${j.link}) at **${j.company}** (${j.location})${j.sponsored ? ' *Featured*' : ''}`), '');
    L.push(`[See all ${issue.totalJobs.toLocaleString('en-US')} open roles](${cfg.siteUrl})`, '');
    if (cfg.postAJobUrl) L.push(`Hiring? [Feature your job here for $${cfg.featuredJobPriceUsd}](${cfg.postAJobUrl}).`, '');
    if (cfg.youtubeSubscribeUrl) L.push(`Hit Margin is also a YouTube channel about who gets paid when a game or movie hits. [Subscribe on YouTube](${cfg.youtubeSubscribeUrl}).`, '');
    return L.join('\n');
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safe = (u) => (/^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : '#');

export function renderEmailHtml(issue, cfg) {
    const S = {
        h2: 'font-family:Georgia,serif;font-size:21px;font-weight:600;color:#14110f;margin:34px 0 12px;border-top:3px solid #e8a317;padding-top:10px',
        h3: 'font-size:16px;color:#14110f;margin:20px 0 4px;line-height:1.35',
        p: 'font-size:15.5px;line-height:1.65;color:#3b3631;margin:0 0 10px',
        small: 'font-size:13px;color:#7a7268;margin:0 0 14px',
        a: 'color:#9a6a00',
        big: 'font-family:Georgia,serif;font-size:44px;font-weight:600;color:#14110f;margin:0;line-height:1.1',
    };
    const H = [];
    H.push(`<p style="${S.p}">${esc(issue.intro)}</p>`);
    if (issue.bigNumber) {
        H.push(`<h2 style="${S.h2}">The big number</h2>`, `<p style="${S.big}">${esc(issue.bigNumber.value)}</p>`,
            `<p style="${S.p}">${esc(issue.bigNumber.line)} <a style="${S.a}" href="${esc(issue.bigNumber.link)}">${esc(issue.bigNumber.source)}</a></p>`);
    }
    H.push(`<h2 style="${S.h2}">The money this week</h2>`);
    for (const s of issue.stories) {
        H.push(`<h3 style="${S.h3}">${esc(s.headline)}</h3>`, `<p style="${S.p}">${esc(s.summary)}${s.whyItMatters ? ` ${esc(s.whyItMatters)}` : ''}</p>`,
            `<p style="${S.small}">Source: <a style="${S.a}" href="${esc(safe(s.link))}">${esc(s.source)}</a></p>`);
    }
    const h = issue.hiring;
    H.push(`<h2 style="${S.h2}">${esc(h.title)}</h2>`, `<p style="${S.p}">${esc(h.lead)}</p>`, '<ul style="padding-left:20px;margin:0 0 10px">',
        ...h.rows.map((r) => `<li style="${S.p}"><a style="${S.a}" href="${esc(r.link)}"><b>${esc(r.company)}</b></a>: ${esc(r.text)}</li>`), '</ul>');
    if (h.categories?.length) H.push(`<p style="${S.small}">Most open roles: ${esc(h.categories.join(' · '))}</p>`);
    if (h.note) H.push(`<p style="${S.small}"><i>${esc(h.note)}</i></p>`);
    if (issue.video?.url) H.push(`<h2 style="${S.h2}">New on the channel</h2>`, `<p style="${S.p}"><a style="${S.a}" href="${esc(issue.video.url)}"><b>${esc(issue.video.title)}</b></a>${issue.video.oneLiner ? `: ${esc(issue.video.oneLiner)}` : ''}</p>`);
    H.push(`<h2 style="${S.h2}">Jobs worth a look</h2>`, '<ul style="padding-left:20px;margin:0 0 10px">',
        ...issue.jobs.map((j) => `<li style="${S.p}"><a style="${S.a}" href="${esc(safe(j.link))}">${esc(j.title)}</a> at <b>${esc(j.company)}</b> <span style="color:#64748b">(${esc(j.location)})</span>${j.sponsored ? ' <b style="color:#16a34a">Featured</b>' : ''}</li>`), '</ul>',
        `<p style="${S.p}"><a style="${S.a}" href="${esc(cfg.siteUrl)}"><b>See all ${issue.totalJobs.toLocaleString('en-US')} open roles →</b></a></p>`);
    if (cfg.postAJobUrl) H.push(`<p style="${S.small}">Hiring? <a style="${S.a}" href="${esc(cfg.postAJobUrl)}">Feature your job here for $${cfg.featuredJobPriceUsd}</a>.</p>`);
    if (cfg.youtubeSubscribeUrl) H.push(`<p style="${S.small}">Hit Margin is also a YouTube channel about who gets paid when a game or movie hits. <a style="${S.a}" href="${esc(cfg.youtubeSubscribeUrl)}"><b>Subscribe on YouTube</b></a>.</p>`);
    const masthead = `<p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9a6a00;font-weight:700;margin:0 0 18px">Hit Margin Weekly</p>`;
    return `<div style="max-width:620px;margin:0 auto;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">${masthead}${H.join('\n')}</div>`;
}
