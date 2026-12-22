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
    const gapDays = index.comparedTo && index.date ? (Date.parse(index.date) - Date.parse(index.comparedTo)) / 864e5 : 7;
    const since = gapDays > 8 ? new Date(`${index.comparedTo}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'last week';
    const growing = index.rows.filter((r) => r.net > 0).slice(0, 4);
    const shrinking = [...index.rows].filter((r) => r.net < 0).sort((a, b) => a.net - b.net).slice(0, 3);
    return {
        title: "Who's hiring, who's pulling back",
        lead: `${fmt(index.totalOpen)} open roles this week across ${index.companiesTracked ?? index.rows.length} companies (${index.totalOpen >= index.prevTotalOpen ? '+' : ''}${fmt(index.totalOpen - index.prevTotalOpen)} vs. ${since}). ${fmt(index.added)} new postings, ${fmt(index.closed)} taken down.`,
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
const fmtIssueDate = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
};

export function renderEmailHtml(issue, cfg) {
    const FONT_SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    const FONT_MONO = "'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace";
    const FONT_DISP = "'Arial Narrow',Impact,'Helvetica Neue',Arial,sans-serif";
    const INK = '#111111';
    const BODY = '#26231F';
    const MUTE = '#6B665C';
    const PAPER = '#EFEBE1';
    const PAPER_LIGHT = '#FAF8F3';
    const SIG = '#FFD400';
    const RULE = '#DDD7C9';
    const UP = '#0B7A3B';
    const DOWN = '#C8251A';

    const siteUrl = safe(cfg.siteUrl || 'https://thehitmargin.com');
    const logoUrl = `${siteUrl.replace(/\/$/, '')}/logo-512.png`;
    const dateLabel = fmtIssueDate(issue.date);

    let secNum = 0;
    const nextSec = () => String(++secNum).padStart(2, '0');
    const secHeader = (label, right = '') => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 14px 0;border-top:2px solid ${INK};border-bottom:1px solid ${INK};background:${PAPER}">
  <tr>
    <td style="padding:8px 12px;font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${INK}">${esc(nextSec())} &middot; ${esc(label)}</td>
    ${right ? `<td align="right" style="padding:8px 12px;font-family:${FONT_MONO};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${MUTE}">${esc(right)}</td>` : ''}
  </tr>
</table>`;

    const parts = [];

    // 1. Top ink strip + Trade Sheet masthead
    parts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${INK}">
  <tr>
    <td style="padding:9px 20px;font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${SIG}">HIT MARGIN WEEKLY</td>
    <td align="right" style="padding:9px 20px;font-family:${FONT_MONO};font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#CFC9BB">${esc(dateLabel || 'TUESDAY EDITION')}</td>
  </tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};border-bottom:2px solid ${INK}">
  <tr>
    <td style="padding:20px 20px 18px 20px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td width="46" valign="middle" style="padding-right:12px">
            <a href="${esc(siteUrl)}" style="text-decoration:none"><img src="${esc(logoUrl)}" width="40" height="40" alt="Hit Margin" style="display:block;border:2px solid ${INK};background:${SIG}"></a>
          </td>
          <td valign="middle">
            <div style="font-family:${FONT_DISP};font-size:28px;font-weight:900;line-height:1;letter-spacing:0.5px;text-transform:uppercase;color:${INK}"><a href="${esc(siteUrl)}" style="color:${INK};text-decoration:none">HIT MARGIN</a></div>
            <div style="font-family:${FONT_SANS};font-size:13px;line-height:1.4;color:${MUTE};margin-top:4px">Who got paid, who got cut, and who&rsquo;s hiring in games &amp; entertainment.</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`);

    // 2. Editor's opening dispatch
    parts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER_LIGHT};border-bottom:1px solid ${RULE}">
  <tr>
    <td style="padding:22px 20px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td width="4" style="background:${SIG};font-size:0;line-height:0">&nbsp;</td>
          <td style="padding-left:14px;font-family:${FONT_SANS};font-size:16px;line-height:1.6;color:${INK}">${esc(issue.intro)}</td>
        </tr>
      </table>
    </td>
  </tr>
</table>`);

    // Inner body container starts
    const body = [];

    // 3. The Big Number marquee card
    if (issue.bigNumber) {
        body.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px 0;background:${SIG};border:2px solid ${INK}">
  <tr>
    <td style="padding:8px 16px;border-bottom:1px solid ${INK};font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${INK}">${esc(nextSec())} &middot; THE BIG NUMBER</td>
  </tr>
  <tr>
    <td style="padding:18px 16px 20px 16px">
      <div style="font-family:${FONT_DISP};font-size:48px;font-weight:900;line-height:1;letter-spacing:-0.5px;color:${INK};margin:0 0 10px 0">${esc(issue.bigNumber.value)}</div>
      <div style="font-family:${FONT_SANS};font-size:15.5px;line-height:1.55;color:${INK};margin:0 0 10px 0">${esc(issue.bigNumber.line)}</div>
      <div style="font-family:${FONT_MONO};font-size:11px;letter-spacing:0.8px;text-transform:uppercase;color:${INK}">SOURCE: <a href="${esc(safe(issue.bigNumber.link))}" style="color:${INK};font-weight:700;text-decoration:underline">${esc(issue.bigNumber.source)} &#8599;</a></div>
    </td>
  </tr>
</table>`);
    }

    // 4. The Money This Week (numbered ledger)
    body.push(secHeader('The money this week', `${issue.stories.length} stories`));
    issue.stories.forEach((s, i) => {
        const idx = String(i + 1).padStart(2, '0');
        const sector = s.sector ? String(s.sector).toUpperCase() : '';
        const borderTop = i === 0 ? '' : `border-top:1px solid ${RULE};`;
        body.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${borderTop}">
  <tr>
    <td style="padding:16px 0">
      <div style="margin:0 0 6px 0;font-family:${FONT_MONO};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${MUTE}">
        <span style="display:inline-block;background:${INK};color:${SIG};padding:2px 6px;font-weight:700;margin-right:6px">${idx}</span>${sector ? `<span style="display:inline-block;background:${PAPER};color:${INK};border:1px solid ${INK};padding:1px 6px;font-weight:600">${esc(sector)}</span>` : ''}
      </div>
      <div style="font-family:${FONT_SANS};font-size:18px;font-weight:700;line-height:1.3;color:${INK};margin:0 0 7px 0">${esc(s.headline)}</div>
      <div style="font-family:${FONT_SANS};font-size:15px;line-height:1.6;color:${BODY};margin:0 0 8px 0">${esc(s.summary)}${s.whyItMatters ? ` ${esc(s.whyItMatters)}` : ''}</div>
      <div style="font-family:${FONT_MONO};font-size:11px;letter-spacing:0.6px;text-transform:uppercase;color:${MUTE}">Source: <a href="${esc(safe(s.link))}" style="color:${INK};font-weight:600;text-decoration:underline">${esc(s.source)} &#8599;</a></div>
    </td>
  </tr>
</table>`);
    });

    // 5. Who's Hiring (Trade Sheet data ledger box)
    const h = issue.hiring;
    body.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 12px 0;border:2px solid ${INK};background:#FFFFFF">
  <tr>
    <td style="background:${INK};padding:10px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${SIG}">${esc(nextSec())} &middot; ${esc(h.title)}</td>
          <td align="right" style="font-family:${FONT_MONO};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#CFC9BB">HIRING INDEX</td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:14px 16px 10px 16px;font-family:${FONT_SANS};font-size:14.5px;line-height:1.55;color:${BODY};background:${PAPER_LIGHT};border-bottom:1px solid ${RULE}">${esc(h.lead)}</td>
  </tr>
  <tr>
    <td style="padding:0 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${h.rows.map((r, i) => {
            const isUp = /^\+/.test(r.text);
            const isDown = /^-/.test(r.text);
            const deltaColor = isUp ? UP : isDown ? DOWN : INK;
            const rowRule = i === 0 ? '' : `border-top:1px solid ${RULE};`;
            return `
        <tr>
          <td style="${rowRule}padding:10px 8px 10px 0;font-family:${FONT_SANS};font-size:14.5px;font-weight:700;color:${INK}"><a href="${esc(safe(r.link))}" style="color:${INK};text-decoration:none">${esc(r.company)}</a></td>
          <td align="right" style="${rowRule}padding:10px 0;font-family:${FONT_MONO};font-size:12.5px;font-weight:600;color:${deltaColor}">${esc(r.text)}</td>
        </tr>`;
        }).join('')}
      </table>
    </td>
  </tr>
  ${h.categories?.length ? `
  <tr>
    <td style="padding:10px 16px;background:${PAPER};border-top:1px solid ${INK};font-family:${FONT_MONO};font-size:11px;line-height:1.6;color:${INK}"><b>TOP DEPARTMENTS:</b> ${esc(h.categories.join('  /  '))}</td>
  </tr>` : ''}
  ${h.note ? `
  <tr>
    <td style="padding:8px 16px 12px 16px;background:${PAPER_LIGHT};border-top:1px solid ${RULE};font-family:${FONT_SANS};font-size:12px;line-height:1.45;color:${MUTE};font-style:italic">${esc(h.note)}</td>
  </tr>` : ''}
</table>`);

    // 6. New on the channel (dark cinema card)
    if (issue.video?.url) {
        body.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px 0;background:${INK};border:2px solid ${INK}">
  <tr>
    <td style="padding:18px 18px 20px 18px">
      <div style="font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${SIG};margin:0 0 8px 0">${esc(nextSec())} &middot; NEW ON YOUTUBE</div>
      <div style="font-family:${FONT_SANS};font-size:19px;font-weight:700;line-height:1.3;color:#FFFFFF;margin:0 0 8px 0"><a href="${esc(safe(issue.video.url))}" style="color:#FFFFFF;text-decoration:none">${esc(issue.video.title)}</a></div>
      ${issue.video.oneLiner ? `<div style="font-family:${FONT_SANS};font-size:14.5px;line-height:1.55;color:#D5CFC2;margin:0 0 14px 0">${esc(issue.video.oneLiner)}</div>` : '<div style="height:8px;font-size:0;line-height:0">&nbsp;</div>'}
      <a href="${esc(safe(issue.video.url))}" style="display:inline-block;background:${SIG};color:${INK};font-family:${FONT_MONO};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:10px 16px;border:2px solid ${SIG}">Watch on YouTube &rarr;</a>
    </td>
  </tr>
</table>`);
    }

    // 7. Jobs worth a look
    body.push(secHeader('Jobs worth a look', `${issue.totalJobs.toLocaleString('en-US')} open`));
    issue.jobs.forEach((j, i) => {
        const borderTop = i === 0 ? '' : `border-top:1px solid ${RULE};`;
        const rowBg = j.sponsored ? `background:${PAPER_LIGHT};padding:12px 12px;border:1px solid ${INK};margin-bottom:6px;` : `padding:11px 0;`;
        body.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${j.sponsored ? 'margin-bottom:8px;border:1px solid ' + INK + ';background:' + PAPER_LIGHT : borderTop}">
  <tr>
    <td style="${j.sponsored ? 'padding:12px 14px' : 'padding:11px 0'}">
      <div style="font-family:${FONT_SANS};font-size:15.5px;font-weight:700;line-height:1.35;color:${INK};margin:0 0 3px 0">
        <a href="${esc(safe(j.link))}" style="color:${INK};text-decoration:none">${esc(j.title)}</a>${j.sponsored ? ` <span style="display:inline-block;background:${SIG};color:${INK};border:1px solid ${INK};font-family:${FONT_MONO};font-size:10px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;padding:1px 6px;vertical-align:middle;margin-left:6px">Featured</span>` : ''}
      </div>
      <div style="font-family:${FONT_MONO};font-size:12px;line-height:1.4;color:${MUTE}"><b style="color:${INK}">${esc(j.company)}</b> &middot; ${esc(j.location)}</div>
    </td>
    <td width="24" align="right" valign="middle" style="${j.sponsored ? 'padding-right:12px;' : ''}font-family:${FONT_MONO};font-size:14px;font-weight:700;color:${INK}">
      <a href="${esc(safe(j.link))}" style="color:${INK};text-decoration:none">&rarr;</a>
    </td>
  </tr>
</table>`);
    });

    // Primary job-board button
    body.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 8px 0">
  <tr>
    <td align="left">
      <a href="${esc(siteUrl)}" style="display:inline-block;background:${SIG};color:${INK};font-family:${FONT_MONO};font-size:12.5px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:13px 20px;border:2px solid ${INK}">See all ${issue.totalJobs.toLocaleString('en-US')} open roles &rarr;</a>
    </td>
  </tr>
</table>`);

    parts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF">
  <tr>
    <td style="padding:4px 20px 24px 20px">${body.join('\n')}</td>
  </tr>
</table>`);

    // 8. Footer strip
    const footLines = [];
    if (cfg.postAJobUrl) footLines.push(`Hiring? <a href="${esc(safe(cfg.postAJobUrl))}" style="color:${INK};font-weight:700;text-decoration:underline">Feature your job for $${cfg.featuredJobPriceUsd}</a>.`);
    if (cfg.youtubeSubscribeUrl) footLines.push(`Prefer video? <a href="${esc(safe(cfg.youtubeSubscribeUrl))}" style="color:${INK};font-weight:700;text-decoration:underline">Subscribe to Hit Margin on YouTube</a>.`);
    if (footLines.length) {
        parts.push(`
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};border-top:2px solid ${INK}">
  <tr>
    <td style="padding:16px 20px;font-family:${FONT_SANS};font-size:13px;line-height:1.65;color:${BODY}">${footLines.join('<br>')}</td>
  </tr>
</table>`);
    }

    return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};padding:16px 8px">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;border:2px solid ${INK};background:#FFFFFF">
        <tr>
          <td style="padding:0">${parts.join('\n')}</td>
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim();
}
