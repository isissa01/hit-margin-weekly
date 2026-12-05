// Build one weekly issue: AI-written story summaries (facts only from the feeds),
// a data-driven hiring section, featured jobs, and review flags for the approver.
import { generateJson } from './llm.mjs';
import { jobPath, companyPath, url } from './paths.mjs';

const VOICE = `You write "Hit Margin Weekly", the newsletter of Hit Margin, a YouTube channel about the business behind games, movies and studios.
Voice: a calm, grounded friend explaining business math over coffee. Plain words, contractions, short sentences. Explain who gets paid, how much, and why it matters.
Never use: "In today's fast-paced world", "dive in", "delve", "to put that in perspective", "it's worth noting", "at the end of the day", "game-changer", "double-edged sword", "testament to", "unprecedented", "landscape", hype, exclamation marks, emojis.
Facts: use ONLY the facts in the story text you are given. Never add numbers, names, dates or claims that are not in that text. Copy every figure exactly as written in the source (same number and unit). If a story's text is thin, say less rather than guess. Label interpretation as interpretation ("which suggests", "the read here").`;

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
  "subject": "email subject, under 60 characters, specific, no clickbait, no emojis",
  "previewText": "one line under 100 characters that adds to the subject",
  "intro": "2-3 sentences. Open with the most surprising concrete fact of the week (a named company and its figure), then connect it to one other story. Talk like the host, to one reader. No abstract openers such as 'capital is shifting' or 'this week in the industry'.",
  "bigNumber": { "storyIndex": <number>, "value": "the single most striking figure, copied exactly from that story's text, e.g. 15%", "line": "one sentence explaining what the figure means for who gets paid" },
  "stories": [
    { "storyIndex": <number>, "headline": "short plain headline, max 12 words", "summary": "2 sentences: what happened, with the key figure if the text has one", "whyItMatters": "1 sentence specific to THIS story: name who gains or who pays and how. Labeled interpretation ('The read here:', 'Which suggests'). Never a generic line that could fit any story." }
  ]
}
Rules: the bigNumber story must NOT also appear in "stories" (pick ${maxStories} other stories). Do not invent amounts like "millions" or "billions" that are not in the text.`;
    const out = await generateJson(prompt, { system: VOICE });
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
    for (const s of stories) {
        const ai = /\b(delve|landscape|unprecedented|game-changer|testament|fast-paced|dive in)\b/i.exec(`${s.summary} ${s.whyItMatters}`);
        if (ai) flags.push(`Story "${s.headline}" uses the banned phrase "${ai[0]}".`);
    }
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
    const recent = jobs.filter((j) => j.postedAt && Date.parse(j.postedAt) >= weekAgo && j.category !== 'Other')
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
    return [...sponsored, ...picked].slice(0, n).map((j) => ({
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
    for (const s of issue.stories) L.push(`### ${s.headline}`, '', `${s.summary} ${s.whyItMatters}`, '', `Source: [${s.source}](${s.link})`, '');
    const h = issue.hiring;
    L.push(`## ${h.title}`, '', h.lead, '', ...h.rows.map((r) => `- **[${r.company}](${r.link})**: ${r.text}`), '');
    if (h.categories?.length) L.push(`Most open roles: ${h.categories.join(' · ')}`, '');
    if (h.note) L.push(`*${h.note}*`, '');
    if (issue.video?.url) L.push('## From Hit Margin', '', issue.video.oneLiner ? `[${issue.video.title}](${issue.video.url}): ${issue.video.oneLiner}` : `Our newest video this week: [${issue.video.title}](${issue.video.url})`, '');
    L.push('## Jobs worth a look', '', ...issue.jobs.map((j) => `- [${j.title}](${j.link}) at **${j.company}** (${j.location})${j.sponsored ? ' *Featured*' : ''}`), '');
    L.push(`[See all ${issue.totalJobs.toLocaleString('en-US')} open roles](${cfg.siteUrl})`, '');
    if (cfg.postAJobUrl) L.push(`Hiring? [Feature your job here for $${cfg.featuredJobPriceUsd}](${cfg.postAJobUrl}).`, '');
    return L.join('\n');
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderEmailHtml(issue, cfg) {
    const S = {
        h2: 'font-family:Georgia,serif;font-size:20px;color:#0f172a;margin:28px 0 10px;border-bottom:2px solid #4f46e5;padding-bottom:4px',
        h3: 'font-size:16px;color:#0f172a;margin:18px 0 4px',
        p: 'font-size:15px;line-height:1.6;color:#1e293b;margin:0 0 10px',
        small: 'font-size:13px;color:#64748b;margin:0 0 14px',
        a: 'color:#4f46e5',
        big: 'font-size:34px;font-weight:700;color:#4f46e5;margin:0',
    };
    const H = [];
    H.push(`<p style="${S.p}">${esc(issue.intro)}</p>`);
    if (issue.bigNumber) {
        H.push(`<h2 style="${S.h2}">The big number</h2>`, `<p style="${S.big}">${esc(issue.bigNumber.value)}</p>`,
            `<p style="${S.p}">${esc(issue.bigNumber.line)} <a style="${S.a}" href="${esc(issue.bigNumber.link)}">${esc(issue.bigNumber.source)}</a></p>`);
    }
    H.push(`<h2 style="${S.h2}">The money this week</h2>`);
    for (const s of issue.stories) {
        H.push(`<h3 style="${S.h3}">${esc(s.headline)}</h3>`, `<p style="${S.p}">${esc(s.summary)} ${esc(s.whyItMatters)}</p>`,
            `<p style="${S.small}">Source: <a style="${S.a}" href="${esc(s.link)}">${esc(s.source)}</a></p>`);
    }
    const h = issue.hiring;
    H.push(`<h2 style="${S.h2}">${esc(h.title)}</h2>`, `<p style="${S.p}">${esc(h.lead)}</p>`, '<ul style="padding-left:20px;margin:0 0 10px">',
        ...h.rows.map((r) => `<li style="${S.p}"><a style="${S.a}" href="${esc(r.link)}"><b>${esc(r.company)}</b></a>: ${esc(r.text)}</li>`), '</ul>');
    if (h.categories?.length) H.push(`<p style="${S.small}">Most open roles: ${esc(h.categories.join(' · '))}</p>`);
    if (h.note) H.push(`<p style="${S.small}"><i>${esc(h.note)}</i></p>`);
    if (issue.video?.url) H.push(`<h2 style="${S.h2}">From Hit Margin</h2>`, `<p style="${S.p}"><a style="${S.a}" href="${esc(issue.video.url)}"><b>${esc(issue.video.title)}</b></a>${issue.video.oneLiner ? `: ${esc(issue.video.oneLiner)}` : ' (our newest video this week)'}</p>`);
    H.push(`<h2 style="${S.h2}">Jobs worth a look</h2>`, '<ul style="padding-left:20px;margin:0 0 10px">',
        ...issue.jobs.map((j) => `<li style="${S.p}"><a style="${S.a}" href="${esc(j.link)}">${esc(j.title)}</a> at <b>${esc(j.company)}</b> <span style="color:#64748b">(${esc(j.location)})</span>${j.sponsored ? ' <b style="color:#16a34a">Featured</b>' : ''}</li>`), '</ul>',
        `<p style="${S.p}"><a style="${S.a}" href="${esc(cfg.siteUrl)}"><b>See all ${issue.totalJobs.toLocaleString('en-US')} open roles →</b></a></p>`);
    if (cfg.postAJobUrl) H.push(`<p style="${S.small}">Hiring? <a style="${S.a}" href="${esc(cfg.postAJobUrl)}">Feature your job here for $${cfg.featuredJobPriceUsd}</a>.</p>`);
    return `<div style="max-width:620px;margin:0 auto;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif">${H.join('\n')}</div>`;
}
