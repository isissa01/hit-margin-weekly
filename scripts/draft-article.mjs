// Draft one data article from the job board into content/articles/ (published only after a human merges the PR).
// Code computes every table and figure; the AI only writes prose around them, from a fact pack, and is checked:
// any number it writes that isn't in the fact pack, and any banned "slop" phrase, becomes a review flag.
//
// Usage: node scripts/draft-article.mjs [--type tool|company|department|hiring] [--subject <id>] [--date YYYY-MM-DD]
//   Without --type, the weekday picks one (see ROTATION). Subjects already covered, or listed in SKIP_SUBJECTS
//   (comma-separated, e.g. open PRs), are skipped. Writes output/article-pr.md (PR body) and prints the file path.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { ROOT, loadConfig, loadEnv } from '../src/env.mjs';
import { generateJson } from '../src/llm.mjs';
import { TOOLS, computeToolStats, jobToolText } from '../src/tools.mjs';
import { loadArticles } from '../src/articles.mjs';
import { stringifyFrontMatter } from '../src/markdown.mjs';
import { numbersIn, SLOP } from '../src/issue.mjs';
import { jobPath, companyPath, categoryPath, toolsPath } from '../src/paths.mjs';
import { parseLocation } from '../src/location.mjs';
import { slugify } from '../src/ats.mjs';

loadEnv();
const cfg = loadConfig();
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const date = arg('date') ?? new Date().toISOString().slice(0, 10);
const jobs = JSON.parse(readFileSync(`${ROOT}/data/jobs.json`, 'utf8')).jobs;
const index = JSON.parse(readFileSync(`${ROOT}/data/hiring-index.json`, 'utf8'));
const learning = existsSync(`${ROOT}/data/learning.json`) ? JSON.parse(readFileSync(`${ROOT}/data/learning.json`, 'utf8')) : { tools: {} };
const stats = computeToolStats(jobs, { minMentions: 3 });
const existing = loadArticles(`${ROOT}/content/articles`, { includeDrafts: true, now: new Date('2999-01-01') });
const covered = new Set([...existing.map((a) => a.subject).filter(Boolean), ...(process.env.SKIP_SUBJECTS ?? '').split(',').map((s) => s.trim()).filter(Boolean)]);

// Weekday rotation (0 = Sunday). Tool guides run three times a week: they carry the learning recommendations.
const ROTATION = { 0: 'company', 1: 'tool', 2: 'company', 3: 'hiring', 4: 'tool', 5: 'department', 6: 'tool' };

const n = (x) => Number(x).toLocaleString('en-US');
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const countBy = (arr, key) => { const m = new Map(); for (const x of arr) { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const dataDate = new Date(`${index.date ?? date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const companiesTotal = new Set(jobs.map((j) => j.companySlug)).size;
const locLabel = (j) => { const l = parseLocation(j.location, j.workplace); return l.locality ? `${l.locality}${l.country && l.country !== 'US' ? `, ${l.country}` : ''}` : l.remote ? 'Remote' : ''; };
const newest = (list, k = 8, oneEach = true) => {
    const seen = new Set();
    return [...list].sort((a, b) => Date.parse(b.postedAt ?? 0) - Date.parse(a.postedAt ?? 0)).filter((j) => (oneEach ? (seen.has(j.companySlug) ? false : seen.add(j.companySlug)) : true)).slice(0, k);
};
const cleanLoc = (s) => String(s ?? '').replace(/(,\s*)+,/g, ',').replace(/^[,\s]+|[,\s]+$/g, '');
const roleList = (list) => list.map((j) => `- [${j.title}](${jobPath(j)}), ${j.company}${cleanLoc(j.location) ? ` (${cleanLoc(j.location)})` : ''}`).join('\n');

// Terms that say *what kind of work* a tool is used for. Counted near the tool's mention in each posting.
const SKILL_TERMS = [
    ['Pipeline and tools development', /\b(pipeline|tool(s|ing) development|internal tools|tools? (engineer|programmer|developer)|DCC tools?)\b/i],
    ['Scripting and automation', /\b(scripting|automat(e|ion|ing)|scripts?)\b/i],
    ['Data analysis and reporting', /\b(data analysis|analy[sz]e data|dashboards?|reporting|metrics|KPIs?)\b/i],
    ['Machine learning and AI', /\b(machine learning|ML\b|deep learning|LLMs?|AI models?|generative AI|PyTorch|TensorFlow)\b/i],
    ['Backend services and APIs', /\b(backend|back-end|APIs?|microservices?|services at scale|distributed systems?)\b/i],
    ['Gameplay programming', /\b(gameplay|game mechanics|game systems)\b/i],
    ['Engine and graphics work', /\b(rendering|graphics|shaders?|engine (development|programming|code)|GPU)\b/i],
    ['Performance and optimization', /\b(optimi[sz](e|ation|ing) (code|performance|memory|rendering|systems?)|performance (optimi[sz]ation|profiling|tuning)|profiling|frame ?rate)\b/i],
    ['Testing and test automation', /\b(test automation|automated tests?|unit tests?|QA automation|testing frameworks?)\b/i],
    ['Cloud infrastructure and DevOps', /\b(infrastructure|devops|CI\/CD|deploy(ment)?s?|cloud)\b/i],
    ['Databases and data pipelines', /\b(ETL|data pipelines?|data warehouse|databases?|data modeling)\b/i],
    ['3D modeling and sculpting', /\b(3D model(l)?ing|(asset|character|prop|environment) model(l)?ing|sculpt(ing)?|hard[- ]surface|retopolog\w*|UV (mapping|layout|unwrapping))\b/i],
    ['Texturing and materials', /\b(textur(e|es|ing)|PBR|shading networks?|materials? (creation|authoring))\b/i],
    ['Rigging and animation', /\b(rigg(ing)?|rigs?\b|skinning|keyframe|mocap|motion capture|character animation|animation (pipeline|tools|systems))\b/i],
    ['Lighting and look development', /\b(lighting artist|scene lighting|look[- ]?dev(elopment)?|real-time lighting)\b/i],
    ['VFX and simulation', /\b(VFX|visual effects|simulations?|particles?|procedural (generation|content|tools))\b/i],
    ['Level and environment work', /\b(level design|environment art|world building|level art|blockout)\b/i],
    ['UI and UX design', /\b(UI|UX|user interface|user experience|wireframes?|prototyp(e|es|ing))\b/i],
    ['Blueprints / visual scripting', /\b(blueprints?|visual scripting)\b/i],
    ['Project tracking and planning', /\b(roadmaps?|sprints?|backlogs?|scheduling|planning|agile|scrum)\b/i],
];

function windows(text, re, span = 450) {
    const out = [];
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    let m;
    while ((m = g.exec(text)) && out.length < 6) out.push(text.slice(Math.max(0, m.index - span), m.index + span));
    return out.join(' … ');
}

/** The sentence around a match, trimmed at word boundaries; "…" marks a cut. */
function sentenceAround(text, re) {
    const m = new RegExp(re.source, re.flags.replace('g', '')).exec(text);
    if (!m) return '';
    const before = text.slice(0, m.index);
    const bounds = ['. ', '! ', '? ', '\n', '•', ' · '].map((b) => before.lastIndexOf(b) + (before.lastIndexOf(b) >= 0 ? b.length : 0));
    let start = Math.max(0, ...bounds);
    let lead = '';
    if (m.index - start > 150) { start = text.indexOf(' ', m.index - 130) + 1; lead = '…'; }
    let end = text.slice(m.index).search(/[.!?](\s|$)/);
    let tail = '';
    if (end < 0 || end > 200) { end = text.lastIndexOf(' ', m.index + 190); tail = '…'; } else end = m.index + end + 1;
    return `${lead}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${tail}`;
}

// ---------------------------------------------------------------------------------------------
// Fact packs. Each returns { subject, type, meta (front matter), facts (for the AI), sections: [{key, heading, md}] }
// ---------------------------------------------------------------------------------------------

function toolPack(toolId) {
    const row = stats.overall.tools.find((r) => r.tool.id === toolId);
    if (!row) return null;
    const t = row.tool;
    const hits = jobs.filter((j) => stats.jobTools.get(j.id)?.includes(toolId));
    const texts = hits.map((j) => {
        let text = jobToolText(j, stats.boiler.get(j.companySlug));
        for (const re of t.strip ?? []) text = text.replace(re, ' ');
        return { j, text, re: t.patterns.find((p) => p.test(text)) };
    }).filter((x) => x.re);
    const depts = countBy(hits, (j) => j.category).filter(([c]) => c !== 'Other').map(([c, k]) => ({ c, k, ofDept: pct(k, jobs.filter((j) => j.category === c).length) }));
    const comps = countBy(hits, (j) => j.company).slice(0, 10);
    const co = countBy(hits.flatMap((j) => (stats.jobTools.get(j.id) ?? []).filter((x) => x !== toolId)), (x) => x).slice(0, 8).map(([id, k]) => ({ name: TOOLS.find((x) => x.id === id)?.name ?? id, k, p: pct(k, hits.length) }));
    const skills = SKILL_TERMS.map(([label, re]) => [label, texts.filter((x) => re.test(windows(x.text, x.re))).length]).filter(([, k]) => k >= 3).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const remote = hits.filter((j) => parseLocation(j.location, j.workplace).remote).length;
    const quotes = [];
    const seenCo = new Set();
    for (const x of [...texts].sort((a, b) => Date.parse(b.j.postedAt ?? 0) - Date.parse(a.j.postedAt ?? 0))) {
        if (quotes.length >= 5 || seenCo.has(x.j.companySlug)) continue;
        const s = sentenceAround(x.text, x.re);
        if (s.length < 50 || s.length > 260 || /[぀-ヿ一-鿿]/.test(s)) continue;
        seenCo.add(x.j.companySlug);
        quotes.push({ s, j: x.j });
    }
    const learn = learning.tools?.[toolId] ?? [];
    const sections = [
        { key: 'jobs', heading: `Which jobs ask for ${t.name}`, md: `| Department | Postings naming ${t.name} | Share of that department |\n|---|--:|--:|\n${depts.slice(0, 8).map((d) => `| [${d.c}](${categoryPath(d.c)}) | ${d.k} | ${d.ofDept}% |`).join('\n')}` },
        ...(skills.length ? [{ key: 'skills', heading: `What they want you to do with ${t.name}`, md: `| Kind of work mentioned near ${t.name} | Postings |\n|---|--:|\n${skills.map(([l, k]) => `| ${l} | ${k} |`).join('\n')}${quotes.length ? `\n\nIn their own words:\n\n${quotes.map((q) => `> "${q.s.replace(/"/g, "'")}" ([${q.j.company}, ${q.j.title}](${jobPath(q.j)}))`).join('\n\n')}` : ''}` }] : []),
        { key: 'hiring', heading: `Who's hiring for ${t.name}`, md: `| Company | Postings |\n|---|--:|\n${comps.map(([c, k]) => `| ${c} | ${k} |`).join('\n')}\n\nNewest openings that name ${t.name}:\n\n${roleList(newest(hits, 8))}` },
        { key: 'pairs', heading: `What ${t.name} is paired with`, md: `| Also named in the same postings | Postings | Share |\n|---|--:|--:|\n${co.map((c) => `| ${c.name} | ${c.k} | ${c.p}% |`).join('\n')}` },
    ];
    if (learn.length) {
        const aff = cfg.affiliates ?? {};
        sections.push({ key: 'learn', heading: `Where to learn ${t.name}`, md: `${learning.criteria ? `*How we rank these:* ${learning.criteria}\n\n` : ''}${learn.map((r, i) => {
            const href = (typeof aff[`learn:${toolId}:${i + 1}`] === 'string' && aff[`learn:${toolId}:${i + 1}`]) || r.url;
            return `${i + 1}. **[${r.name}](${href})**, ${r.provider}. ${[r.cost, r.level, r.format].filter(Boolean).join(' · ')}. *Best for:* ${r.bestFor}. ${r.why}`;
        }).join('\n')}\n\n<p class="k disc">Some links in this list may be affiliate links. If you buy through them, Hit Margin may earn a commission at no cost to you. The order never depends on commission.</p>` });
    }
    return {
        subject: `tool:${toolId}`, type: 'tool',
        meta: { tools: [toolId], tags: [slugify(t.name), 'tools', 'careers'] },
        facts: {
            tool: t.name, totalPostings: jobs.length, companiesTracked: companiesTotal, postingsNamingTool: row.count, shareOfAllPostings: `${pct(row.count, jobs.length)}%`,
            comparisons: [
                depts[0] && `${depts[0].c} has ${depts[0].k} of the ${row.count} postings that name ${t.name} (${pct(depts[0].k, row.count)}%)`,
                depts[0] && `${depts[0].ofDept}% of all ${depts[0].c} postings name ${t.name}, against ${pct(row.count, jobs.length)}% of all postings`,
                comps[0] && `${comps[0][0]} alone accounts for ${comps[0][1]} of the ${row.count} postings that name ${t.name} (${pct(comps[0][1], row.count)}%)`,
            ].filter(Boolean),
            companiesAskingForIt: new Set(hits.map((j) => j.companySlug)).size, remoteFriendlyPostings: remote,
            departments: depts.slice(0, 8).map((d) => `${d.c}: ${d.k} postings (${d.ofDept}% of that department)`),
            kindsOfWork: skills.map(([l, k]) => `${l}: ${k}`), top10Companies: comps.map(([c, k]) => `${c}: ${k}`),
            top8PairedTools: co.map((c) => `${c.name}: ${c.k} (${c.p}%)`), quotes: quotes.map((q) => `${q.j.company}: ${q.s}`),
            learningResources: learn.map((r) => `${r.name} (${r.provider}, ${r.cost || 'cost not stated'})`),
        },
        prompts: { title: `the form "${t.name} for game jobs: what <number> postings ask for" or "${t.name} in games and entertainment jobs: <figure>", for people searching how to get a games/entertainment job that uses ${t.name} or what to learn`, learn: learn.length ? 'one or two sentences connecting the kinds of work above to what to learn first. Do not describe or praise the courses; the list speaks for itself.' : null },
        sections,
        sources: [`Hit Margin job board: ${n(jobs.length)} postings from ${companiesTotal} companies' career pages, ${dataDate} | ${cfg.siteUrl}/`, `Tools studios ask for (live counts) | ${cfg.siteUrl}${toolsPath()}`],
    };
}

function companyPack(slug) {
    const list = jobs.filter((j) => j.companySlug === slug);
    if (list.length < 15) return null;
    const c = list[0];
    const row = (index.rows ?? []).find((r) => r.companySlug === slug);
    const depts = countBy(list, (j) => j.category).filter(([k]) => k !== 'Other');
    const locs = countBy(list, locLabel).slice(0, 8);
    const remote = list.filter((j) => parseLocation(j.location, j.workplace).remote).length;
    const tools = countBy(list.flatMap((j) => stats.jobTools.get(j.id) ?? []), (x) => x).slice(0, 8).map(([id, k]) => [TOOLS.find((x) => x.id === id)?.name ?? id, k]);
    const rank = [...new Set(jobs.map((j) => j.companySlug))].map((s) => [s, jobs.filter((j) => j.companySlug === s).length]).sort((a, b) => b[1] - a[1]).findIndex(([s]) => s === slug) + 1;
    const week = row && !index.baseline && row.net != null ? { net: row.net, added: row.added, closed: row.closed } : null;
    const boardRemote = pct(jobs.filter((j) => parseLocation(j.location, j.workplace).remote).length, jobs.length);
    const topDept = depts[0];
    const boardTopDept = topDept ? pct(jobs.filter((j) => j.category === topDept[0]).length, jobs.length) : 0;
    return {
        subject: `company:${slug}:${date.slice(0, 7)}`, type: 'company',
        meta: { company: slug, tags: [slug, c.sector === 'games' ? 'game-studios' : 'entertainment', 'hiring'] },
        facts: {
            company: c.company, sector: c.sector, openRoles: list.length, openRolesRank: rank === 1 ? `the most of the ${companiesTotal} companies we track` : `number ${rank} of the ${companiesTotal} companies we track`,
            comparisons: [
                topDept && `${topDept[0]} is ${pct(topDept[1], list.length)}% of ${c.company}'s openings, against ${boardTopDept}% across the whole board`,
                locs[0] && `${locs[0][0]} has ${locs[0][1]} of the ${list.length} openings (${pct(locs[0][1], list.length)}%)`,
                `${remote} of ${list.length} postings (${pct(remote, list.length)}%) are remote-friendly, against ${boardRemote}% across the whole board`,
            ].filter(Boolean),
            ...(week ? { weekChange: `${week.net >= 0 ? '+' : ''}${week.net} vs last week (${week.added} new postings, ${week.closed} taken down)` } : {}),
            departmentCount: depts.length, departments: depts.map(([k, v]) => `${k}: ${v}`),
            distinctLocations: countBy(list, locLabel).length, top8Locations: locs.map(([k, v]) => `${k}: ${v}`), top8ToolsNamed: tools.map(([k, v]) => `${k}: ${v}`),
            newestTitles: newest(list, 8, false).map((j) => `${j.title} (${j.location})`),
        },
        prompts: { title: `the form "${c.company} jobs: <open roles> open roles, <one telling share> (<Month Year>)", for people searching "${c.company} jobs" or "is ${c.company} hiring". Month Year is ${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` },
        sections: [
            { key: 'departments', heading: `Where ${c.company}'s openings are`, md: `| Department | Open roles | Share |\n|---|--:|--:|\n${depts.map(([k, v]) => `| [${k}](${categoryPath(k)}) | ${v} | ${pct(v, list.length)}% |`).join('\n')}` },
            { key: 'locations', heading: 'Where the jobs are based', md: `| Location | Open roles |\n|---|--:|\n${locs.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}` },
            ...(tools.length >= 3 ? [{ key: 'tools', heading: `Tools named in ${c.company}'s postings`, md: `| Tool | Postings |\n|---|--:|\n${tools.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}` }] : []),
            { key: 'newest', heading: 'Newest openings', md: `${roleList(newest(list, 10, false))}\n\n[See all ${list.length} ${c.company} jobs](${companyPath(slug)})` },
        ],
        sources: [`${c.company} careers (${c.companySite}) | https://${c.companySite}`, `Hit Margin job board, ${dataDate} | ${cfg.siteUrl}${companyPath(slug)}`],
    };
}

function departmentPack(cat) {
    const list = jobs.filter((j) => j.category === cat);
    if (list.length < 25 || cat === 'Other') return null;
    const comps = countBy(list, (j) => j.company).slice(0, 10);
    const locs = countBy(list, locLabel).slice(0, 8);
    const remote = list.filter((j) => parseLocation(j.location, j.workplace).remote).length;
    const s = stats.byCategory[cat];
    const fresh = list.filter((j) => j.postedAt && Date.parse(j.postedAt) > Date.now() - 7 * 864e5).length;
    return {
        subject: `department:${slugify(cat)}:${date.slice(0, 7)}`, type: 'department',
        meta: { category: cat, tags: [slugify(cat), 'hiring', 'careers'] },
        facts: {
            department: cat, openRoles: list.length, shareOfBoard: `${pct(list.length, jobs.length)}%`, companiesHiring: new Set(list.map((j) => j.companySlug)).size, postedLast7Days: fresh, remoteFriendly: remote,
            comparisons: [
                comps[0] && `${comps[0][0]} alone has ${comps[0][1]} of the ${list.length} openings (${pct(comps[0][1], list.length)}%)`,
                comps.length >= 3 && `the top 3 companies hold ${pct(comps.slice(0, 3).reduce((s, x) => s + x[1], 0), list.length)}% of the openings`,
                `${pct(remote, list.length)}% of these postings are remote-friendly, against ${pct(jobs.filter((j) => parseLocation(j.location, j.workplace).remote).length, jobs.length)}% across the whole board`,
            ].filter(Boolean),
            top10Companies: comps.map(([k, v]) => `${k}: ${v}`), distinctLocations: countBy(list, locLabel).length, top8Locations: locs.map(([k, v]) => `${k}: ${v}`), top10Tools: (s?.tools ?? []).slice(0, 10).map((r) => `${r.tool.name}: ${r.count} (${Math.round(r.pct)}%)`),
        },
        prompts: { title: `the form "${cat} jobs in games: <figure> open roles, <one telling share> (<Month Year>)", for people searching for ${cat.toLowerCase()} jobs at game studios. Month Year is ${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` },
        sections: [
            { key: 'companies', heading: `Who's hiring for ${cat}`, md: `| Company | Open roles |\n|---|--:|\n${comps.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}` },
            { key: 'locations', heading: 'Where the jobs are', md: `| Location | Open roles |\n|---|--:|\n${locs.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}` },
            ...(s?.tools?.length ? [{ key: 'tools', heading: 'Tools these postings name', md: `| Tool | Postings | Share |\n|---|--:|--:|\n${s.tools.slice(0, 10).map((r) => `| ${r.tool.name} | ${r.count} | ${Math.round(r.pct)}% |`).join('\n')}\n\n[Full ranking for ${cat}](${toolsPath(cat)})` }] : []),
            { key: 'newest', heading: 'Newest openings', md: `${roleList(newest(list, 10))}\n\n[See all ${list.length} ${cat} jobs](${categoryPath(cat)})` },
        ],
        sources: [`Hit Margin job board: ${n(jobs.length)} postings from ${companiesTotal} companies' career pages, ${dataDate} | ${cfg.siteUrl}${categoryPath(cat)}`],
    };
}

function hiringPack() {
    if (index.baseline || !index.rows?.length) return null;
    const up = index.rows.filter((r) => r.net > 0).sort((a, b) => b.net - a.net).slice(0, 8);
    const down = index.rows.filter((r) => r.net < 0).sort((a, b) => a.net - b.net).slice(0, 8);
    return {
        subject: `hiring:${index.date}`, type: 'hiring',
        meta: { tags: ['hiring-index', 'layoffs', 'hiring'] },
        facts: {
            week: dataDate, totalOpen: index.totalOpen, previousTotal: index.prevTotalOpen, change: index.totalOpen - index.prevTotalOpen, newPostings: index.added, takenDown: index.closed, companies: index.companiesTracked,
            added: up.map((r) => `${r.company}: +${r.net} (now ${r.open})${r.newTitles?.length ? `, new titles include ${r.newTitles.slice(0, 2).join('; ')}` : ''}`),
            pulled: down.map((r) => `${r.company}: ${r.net} (now ${r.open})`),
        },
        prompts: { title: 'the week, the total open roles or the biggest mover with its number, aimed at people searching "game industry hiring" or "game studio layoffs"' },
        sections: [
            { key: 'up', heading: 'Who added roles', md: `| Company | Change | Open now |\n|---|--:|--:|\n${up.map((r) => `| [${r.company}](${companyPath(r.companySlug)}) | +${r.net} | ${r.open} |`).join('\n')}` },
            { key: 'down', heading: 'Who pulled roles', md: `| Company | Change | Open now |\n|---|--:|--:|\n${down.map((r) => `| [${r.company}](${companyPath(r.companySlug)}) | ${r.net} | ${r.open} |`).join('\n')}\n\nA posting that comes down can mean the role was filled, paused or cut. Treat a drop as a signal, not proof of layoffs.` },
        ],
        sources: [`Hit Margin hiring index, week of ${dataDate} | ${cfg.siteUrl}/hiring-index.html`],
    };
}

function pickPack(type, subject) {
    if (subject) return { tool: toolPack, company: companyPack, department: departmentPack, hiring: hiringPack }[type]?.(subject);
    if (type === 'tool') {
        // Highest-volume tools first; a tool with a learning list jumps the queue (those pages can earn).
        const cands = stats.overall.tools.filter((r) => r.count >= 15).sort((a, b) => (learning.tools?.[b.tool.id] ? 1 : 0) - (learning.tools?.[a.tool.id] ? 1 : 0) || b.count - a.count);
        for (const r of cands) if (!covered.has(`tool:${r.tool.id}`)) return toolPack(r.tool.id);
    }
    if (type === 'company') {
        const slugs = countBy(jobs, (j) => j.companySlug).map(([s]) => s);
        for (const s of slugs) if (![...covered].some((c) => c.startsWith(`company:${s}:`))) { const p = companyPack(s); if (p) return p; }
    }
    if (type === 'department') {
        for (const [cat] of countBy(jobs, (j) => j.category)) if (!covered.has(`department:${slugify(cat)}:${date.slice(0, 7)}`)) { const p = departmentPack(cat); if (p) return p; }
    }
    if (type === 'hiring') { const p = hiringPack(); if (p && !covered.has(p.subject)) return p; return pickPack('department'); }
    return null;
}

const VOICE = `You write data articles for Hit Margin, a YouTube channel, newsletter and job board about the business behind games, movies and the studios that make them.
Readers: people who want jobs in games and entertainment, and people who follow the industry's business side.
Voice: a calm, grounded friend explaining what the numbers show. Plain words, contractions, active voice, mostly short sentences with some variety.
Write like a sharp human editor:
- Lead with the fact. No throat-clearing, no setup lines, no recap or kicker endings.
- Every sentence must carry a specific fact from the data. If a sentence could be pasted into an article about a different tool or company, cut it.
- Never call something important, surprising, notable, crucial, essential or significant. Let the figure carry it.
- Banned words and phrases: delve, dive in, landscape, unprecedented, game-changer, testament, pivotal, marks a, underscores, highlighting, showcasing, reflecting, robust, leverage, navigate, foster, elevate, realm, in today's, it's worth noting, at the end of the day, here's the thing, the reality is, unlock, master, journey, whether you're, look no further, ever-evolving, fast-paced.
- Banned patterns: "not X, it's Y" contrasts; colon reveals; rhetorical questions; em dashes; exclamation marks; emojis.
Facts: use ONLY the facts provided. Never add numbers, names, salaries, reasons, trends or claims that aren't in them. Copy figures exactly. Do not describe change over time unless a change figure is given. Do not give career advice beyond what the counts show (e.g. "most postings that name X are in Y" is fine; "learning X will get you hired" is not).`;

async function write(pack) {
    const keys = pack.sections.map((s) => s.key);
    const prompt = `Facts (the only facts you may use):
${JSON.stringify(pack.facts, null, 2)}

The article will contain these sections, in order. Code inserts each section's table or list right after your paragraph. NEVER walk through a table row by row ("X has 18, while Y has 14"): the reader can see the table. Instead say what it means, using a share or a comparison from "comparisons" (e.g. how concentrated it is, or how it differs from the whole board). Use each comparison at most once across the article. Don't mention anything that's missing from the data (no "not available yet"). Each section paragraph must read on its own (no "of them" pointing back to an earlier paragraph). Lists named "top8..."/"top10..." are truncated: never count their items as a total (use distinctLocations, departmentCount etc. for totals).
${pack.sections.map((s) => `- ${s.key}: "${s.heading}"`).join('\n')}

Return JSON:
{
  "title": "under 70 characters. Include ${pack.prompts.title}. Plain and specific, with a figure. No questions, no 'Here's', no hype.",
  "dek": "one sentence under 160 characters with a second figure. Used as the meta description.",
  "intro": ["paragraph 1: the single clearest fact, with its number", "paragraph 2: one or two more facts that set up the sections"],
  "sections": { ${keys.filter((k) => k !== 'learn').map((k) => `"${k}": "2-3 sentences for the ${k} section"`).join(', ')}${pack.prompts.learn ? `, "learn": "${pack.prompts.learn}"` : ''} }
}`;
    const packText = JSON.stringify(pack.facts) + pack.sections.map((s) => s.md).join(' ');
    const allowed = new Set(numbersIn(packText));
    let best = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
        let out = await generateJson(prompt, { system: VOICE, temperature: attempt === 1 ? 0.4 : 0.6 });
        if (Array.isArray(out)) out = out[0] ?? {};
        if (!out?.title || !Array.isArray(out.intro) || !out.sections) { console.error(`Attempt ${attempt}: incomplete AI output.`); continue; }
        const texts = [['Title', out.title], ['Dek', out.dek], ...out.intro.map((p, i) => [`Intro ${i + 1}`, p]), ...Object.entries(out.sections).map(([k, v]) => [`Section ${k}`, v])];
        const flags = [];
        for (const [where, t] of texts) {
            const bad = numbersIn(t ?? '').filter((x) => !allowed.has(x));
            if (bad.length) flags.push(`${where}: number(s) ${bad.join(', ')} not in the data.`);
            const hit = SLOP.exec(t ?? '') ?? /\b(unlock|master(ing)?|journey|whether you're|look no further|ever-evolving|fast-paced|crucial|essential)\b|\?/i.exec(t ?? '');
            if (hit) flags.push(`${where}: uses "${hit[0]}".`);
            if (/<[a-z!\/]|javascript:|data:text/i.test(t ?? '')) flags.push(`${where}: contains HTML or a script link (it will show as plain text).`);
        }
        if ((out.title ?? '').length > 75) flags.push(`Title is ${out.title.length} characters (aim for under 70).`);
        if (!best || flags.length < best.flags.length) best = { out, flags };
        if (!flags.length) break;
        console.error(`Attempt ${attempt}: ${flags.length} flag(s), retrying.`);
    }
    if (!best) throw new Error('AI output was incomplete after 3 attempts. No article drafted.');
    return best;
}

const type = arg('type') ?? ROTATION[new Date(`${date}T12:00:00Z`).getUTCDay()];
const pack = pickPack(type, arg('subject'));
if (!pack) { console.error(`Nothing left to write for type "${type}".`); process.exit(2); }
console.error(`Drafting ${pack.type} article: ${pack.subject}`);
const { out, flags } = await write(pack);

const method = {
    tool: `We counted postings on the Hit Margin job board that name ${pack.facts.tool}: ${n(jobs.length)} open roles at ${companiesTotal} games and entertainment companies, read from each company's own career page on ${dataDate}. A posting counts once, whether it names the tool once or ten times. Company boilerplate repeated across most of a company's postings is left out. A mention is not a requirement: some postings list a tool as required, some as a plus. The "kind of work" table counts postings where those terms appear near the tool's name, so one posting can count in several rows.`,
    company: `Counted from ${pack.facts.company}'s own career page as listed on the Hit Margin job board on ${dataDate}. Locations are as the company writes them. A role listed in several cities may appear more than once.`,
    department: `Counted from ${n(jobs.length)} postings at ${companiesTotal} companies on the Hit Margin job board, ${dataDate}. Departments are assigned from each job's title and team. Tool shares are the share of this department's postings that name the tool.`,
    hiring: `The hiring index compares this week's open roles with last week's, company by company, from each company's own career page. New postings and postings taken down are counted separately, so the net change can hide a lot of movement.`,
}[pack.type];

const md = [
    ...out.intro,
    ...pack.sections.flatMap((s) => [`## ${s.heading}`, out.sections[s.key] ?? '', s.md]),
    '## How we counted', method,
].filter(Boolean).join('\n\n');

const slug = slugify(out.title).slice(0, 70).replace(/-+$/, '');
const file = `${ROOT}/content/articles/${date}-${slug}.md`;
mkdirSync(`${ROOT}/content/articles`, { recursive: true });
writeFileSync(file, stringifyFrontMatter({ title: out.title.trim(), dek: (out.dek ?? '').trim(), date, type: pack.type, ...pack.meta, tools: pack.meta.tools?.join(', '), tags: pack.meta.tags?.join(', '), subject: pack.subject, sources: pack.sources }) + md + '\n');

mkdirSync(`${ROOT}/output`, { recursive: true });
writeFileSync(`${ROOT}/output/article-pr.md`, [
    `**${out.title}**`, '', `*${out.dek}*`, '',
    flags.length ? `### ⚠️ ${flags.length} thing(s) to check before merging\n\n${flags.map((f) => `- ${f}`).join('\n')}` : '### ✅ No automatic flags',
    '', 'Merging this PR publishes the article to thehitmargin.com within a few minutes. Close it to discard. To edit, open the file in "Files changed" and use the pencil icon.',
    '', `Subject: ${pack.subject}`, '', '---', '', md,
].join('\n'));
writeFileSync(`${ROOT}/output/article-meta.json`, JSON.stringify({ file: file.replace(`${ROOT}/`, '').replace(/\\/g, '/'), title: out.title, subject: pack.subject, flags: flags.length }));
console.error(`Wrote ${file.replace(ROOT, '')} (${flags.length} flag(s)).`);
