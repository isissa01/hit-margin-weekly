// Static job-board site generator (no framework). Output: output/site/
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { jobPath, companyPath, categoryPath, url } from './paths.mjs';
import { parseLocation } from './location.mjs';
import { plainText, slugify } from './ats.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const daysAgo = (iso) => {
    if (!iso) return '';
    const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
    return d <= 0 ? 'today' : d === 1 ? '1 day ago' : d < 30 ? `${d} days ago` : fmtDate(iso);
};

const CSS = `
:root{--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--bg:#f8fafc;--brand:#4f46e5;--brand2:#1e3a8a;--ok:#16a34a}
*{box-sizing:border-box}body{margin:0;font:16px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg)}
a{color:var(--brand);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
header.top{background:linear-gradient(135deg,#0f172a,#1e3a8a 60%,#4f46e5);color:#fff}
header.top .bar{display:flex;align-items:center;justify-content:space-between;padding:14px 0}
header.top a{color:#fff}.logo{font-weight:800;letter-spacing:.2px;font-size:18px}.logo span{opacity:.75;font-weight:500}
nav a{margin-left:18px;font-size:14px;opacity:.9}
.hero{padding:34px 0 40px}.hero h1{font-size:34px;line-height:1.2;margin:0 0 10px}.hero p{opacity:.85;margin:0 0 18px;max-width:640px}
.btn{display:inline-block;background:var(--brand);color:#fff!important;padding:10px 18px;border-radius:10px;font-weight:600;text-decoration:none!important}
.btn.alt{background:#fff;color:var(--ink)!important}.btn.ok{background:var(--ok)}
.stats{display:flex;gap:26px;margin-top:20px;flex-wrap:wrap}.stats b{font-size:24px;display:block}.stats span{font-size:13px;opacity:.8}
main{padding:26px 0 50px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin-bottom:14px}
.filters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:10px;margin-bottom:16px}
.filters input,.filters select{padding:10px 12px;border:1px solid var(--line);border-radius:10px;font:inherit;background:#fff}
.job{display:flex;justify-content:space-between;gap:16px;padding:14px 4px;border-bottom:1px solid var(--line)}
.job:last-child{border-bottom:0}.job h3{margin:0 0 3px;font-size:16px}.meta{color:var(--muted);font-size:14px}
.tag{display:inline-block;font-size:12px;padding:2px 9px;border-radius:999px;background:#eef2ff;color:var(--brand);margin-right:6px;white-space:nowrap}
.tag.remote{background:#dcfce7;color:#15803d}.tag.feat{background:#fef3c7;color:#92400e}
.side{color:var(--muted);font-size:13px;white-space:nowrap;text-align:right}
.grid2{display:grid;grid-template-columns:2fr 1fr;gap:18px}
.desc h3{font-size:17px;margin:18px 0 6px}.desc{font-size:15px}.desc li{margin:3px 0}
.signup{background:#0f172a;color:#fff;border-radius:14px;padding:20px}.signup p{opacity:.85;font-size:14px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);font-size:14px}th{color:var(--muted);font-size:12px;text-transform:uppercase}
.up{color:var(--ok);font-weight:600}.down{color:#dc2626;font-weight:600}
footer{color:var(--muted);font-size:13px;padding:30px 0;border-top:1px solid var(--line);margin-top:30px}
.pill-list a{display:inline-block;margin:0 8px 8px 0;padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:14px;color:var(--ink)}
@media(max-width:760px){.filters,.grid2{grid-template-columns:1fr}.hero h1{font-size:26px}nav a{margin-left:10px}.job{flex-direction:column}.side{text-align:left}}
`;

function layout({ cfg, title, description, path, body, jsonLd, hero = '' }) {
    const canonical = url(cfg.siteUrl, path);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="website">
<link rel="stylesheet" href="/styles.css">${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head><body>
<header class="top"><div class="wrap"><div class="bar"><a class="logo" href="/">Hit Margin <span>Jobs</span></a>
<nav><a href="/companies/">Companies</a><a href="/hiring-index.html">Hiring index</a><a href="/newsletter.html">Newsletter</a><a href="/post-a-job.html">Post a job</a></nav></div>${hero}</div></header>
<main><div class="wrap">${body}</div></main>
<footer><div class="wrap">Hit Margin Jobs lists openings published on games and entertainment companies' own career pages, refreshed weekly. Always apply on the employer's site. Part of <a href="/newsletter.html">Hit Margin Weekly</a>, the business behind games, movies and studios.</div></footer>
</body></html>`;
}

function signupBox(cfg) {
    const action = cfg.kitSubscribeFormUrl
        ? `<a class="btn ok" href="${esc(cfg.kitSubscribeFormUrl)}">Get Hit Margin Weekly, free</a>`
        : '<a class="btn ok" href="/newsletter.html">Get Hit Margin Weekly, free</a>';
    return `<div class="signup"><b>Hit Margin Weekly</b><p>${esc(cfg.tagline)} Plus who's hiring and who's cutting, from this board's data.</p>${action}</div>`;
}

function jobRow(j, cfg) {
    const loc = parseLocation(j.location, j.workplace);
    return `<div class="job" data-c="${esc(j.category)}" data-s="${esc(j.sector)}" data-r="${loc.remote ? 1 : 0}">
<div><h3><a href="${jobPath(j)}">${esc(j.title)}</a></h3><div class="meta"><a href="${companyPath(j.companySlug)}">${esc(j.company)}</a> · ${esc(j.location)}</div>
<div style="margin-top:6px"><span class="tag">${esc(j.category)}</span>${loc.remote ? '<span class="tag remote">Remote</span>' : ''}${j.featured ? '<span class="tag feat">Featured</span>' : ''}</div></div>
<div class="side">${esc(daysAgo(j.postedAt))}</div></div>`;
}

const EMPLOYMENT = (t) => {
    const s = String(t).toLowerCase();
    if (/intern/.test(s)) return 'INTERN';
    if (/part/.test(s)) return 'PART_TIME';
    if (/contract|temp|fixed|limited term/.test(s)) return 'CONTRACTOR';
    if (/full|permanent|regular/.test(s)) return 'FULL_TIME';
    return undefined;
};

export function jobPostingLd(j, cfg) {
    const loc = parseLocation(j.location, j.workplace);
    const posted = j.postedAt ? new Date(j.postedAt) : new Date();
    const ld = {
        '@context': 'https://schema.org/',
        '@type': 'JobPosting',
        title: j.title,
        description: j.descriptionHtml || `<p>${esc(j.title)} at ${esc(j.company)}.</p>`,
        datePosted: posted.toISOString().slice(0, 10),
        validThrough: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
        hiringOrganization: { '@type': 'Organization', name: j.company, sameAs: j.companySite ? `https://${j.companySite}` : undefined },
        identifier: { '@type': 'PropertyValue', name: j.company, value: j.id },
        directApply: false,
        url: url(cfg.siteUrl, jobPath(j)),
        employmentType: EMPLOYMENT(`${j.employmentType} ${j.title}`),
        industry: j.sector === 'games' ? 'Video games' : 'Entertainment and media',
        occupationalCategory: j.category,
    };
    if (loc.remote && loc.country) {
        ld.jobLocationType = 'TELECOMMUTE';
        ld.applicantLocationRequirements = { '@type': 'Country', name: loc.country };
    }
    if (!loc.remote || loc.locality) {
        ld.jobLocation = { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: loc.locality ?? undefined, addressCountry: loc.country ?? undefined } };
    }
    if (j.salary?.min && j.salary?.currency) {
        ld.baseSalary = { '@type': 'MonetaryAmount', currency: j.salary.currency, value: { '@type': 'QuantitativeValue', minValue: j.salary.min, maxValue: j.salary.max ?? j.salary.min, unitText: /hour/i.test(j.salary.interval ?? '') ? 'HOUR' : 'YEAR' } };
    }
    return ld;
}

/** Only emit JobPosting markup Google can use: needs a country (or remote + country). */
export function jobMarkupOk(j) {
    return Boolean(parseLocation(j.location, j.workplace).country);
}

export function buildSite({ jobs, companies, index, cfg, outDir }) {
    rmSync(outDir, { recursive: true, force: true });
    const pages = [];
    const write = (path, html) => {
        const file = `${outDir}${path.endsWith('/') ? `${path}index.html` : path}`;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, html);
        pages.push(path);
    };
    const bySlug = new Map();
    for (const j of jobs) {
        if (!bySlug.has(j.companySlug)) bySlug.set(j.companySlug, []);
        bySlug.get(j.companySlug).push(j);
    }
    const sorted = [...jobs].sort((a, b) => Date.parse(b.postedAt ?? 0) - Date.parse(a.postedAt ?? 0));
    const categories = [...new Set(jobs.map((j) => j.category))].sort();
    const remoteCount = jobs.filter((j) => parseLocation(j.location, j.workplace).remote).length;
    let withMarkup = 0;

    // ---- Home -------------------------------------------------------------------------
    const hero = `<div class="hero"><h1>Jobs in games &amp; entertainment, straight from the studios</h1>
<p>${jobs.length.toLocaleString('en-US')} open roles at ${bySlug.size} game studios, publishers, streamers and media companies, pulled from their own career pages every week. No reposted spam, no paywall.</p>
<a class="btn alt" href="#jobs">Browse jobs</a> &nbsp; <a class="btn ok" href="/newsletter.html">Get the weekly newsletter</a>
<div class="stats"><div><b>${jobs.length.toLocaleString('en-US')}</b><span>open roles</span></div><div><b>${bySlug.size}</b><span>companies</span></div><div><b>${remoteCount.toLocaleString('en-US')}</b><span>remote-friendly</span></div><div><b>${esc(fmtDate(index.date))}</b><span>last refreshed</span></div></div></div>`;
    const filters = `<div class="filters"><input id="q" placeholder="Search title or company…" aria-label="Search"><select id="cat" aria-label="Category"><option value="">All categories</option>${categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
<select id="sec" aria-label="Sector"><option value="">Games + entertainment</option><option value="games">Games</option><option value="entertainment">Film, TV, streaming, music</option></select>
<select id="rem" aria-label="Remote"><option value="">Any location</option><option value="1">Remote only</option></select></div>`;
    const homeBody = `<div class="grid2"><div><div class="card" id="jobs">${filters}<div id="list">${sorted.slice(0, 60).map((j) => jobRow(j, cfg)).join('')}</div>
<p id="more" class="meta">Showing the 60 newest. Use search and filters to see all ${jobs.length.toLocaleString('en-US')}.</p></div></div>
<div>${signupBox(cfg)}<div class="card" style="margin-top:14px"><b>Browse by category</b><div class="pill-list" style="margin-top:10px">${categories.map((c) => `<a href="${categoryPath(c)}">${esc(c)}</a>`).join('')}</div></div>
<div class="card"><b>Hiring?</b><p class="meta">Put your role at the top of the board and in the newsletter for $${cfg.featuredJobPriceUsd}.</p><a class="btn" href="/post-a-job.html">Feature a job</a></div></div></div>
<script>
const idx=fetch('/jobs-index.json').then(r=>r.json());const $=id=>document.getElementById(id);
function render(rows){const L=rows.slice(0,200).map(j=>'<div class="job"><div><h3><a href="'+j.p+'">'+e(j.t)+'</a></h3><div class="meta">'+e(j.c)+' · '+e(j.l)+'</div><div style="margin-top:6px"><span class="tag">'+e(j.k)+'</span>'+(j.r?'<span class="tag remote">Remote</span>':'')+'</div></div><div class="side">'+e(j.d)+'</div></div>').join('');$('list').innerHTML=L||'<p class="meta">No matching jobs.</p>';$('more').textContent=rows.length>200?'Showing 200 of '+rows.length+' matches. Narrow your search.':rows.length+' matching jobs.'}
function e(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
async function run(){const all=await idx;const q=$('q').value.toLowerCase().trim(),c=$('cat').value,s=$('sec').value,r=$('rem').value;render(all.filter(j=>(!q||(j.t+' '+j.c+' '+j.l).toLowerCase().includes(q))&&(!c||j.k===c)&&(!s||j.s===s)&&(!r||j.r)))}
['q','cat','sec','rem'].forEach(id=>$(id).addEventListener(id==='q'?'input':'change',run));
</script>`;
    write('/', layout({ cfg, title: 'Games & Entertainment Jobs: Studios, Publishers, Streamers | Hit Margin Jobs', description: `${jobs.length} open jobs at ${bySlug.size} game studios and entertainment companies, from their own career pages. Updated weekly.`, path: '/', body: homeBody, hero }));
    writeFileSync(`${outDir}/jobs-index.json`, JSON.stringify(sorted.map((j) => {
        const loc = parseLocation(j.location, j.workplace);
        return { t: j.title, c: j.company, l: j.location, k: j.category, s: j.sector, r: loc.remote ? 1 : 0, d: daysAgo(j.postedAt), p: jobPath(j) };
    })));

    // ---- Job pages --------------------------------------------------------------------
    for (const j of jobs) {
        const loc = parseLocation(j.location, j.workplace);
        const ok = jobMarkupOk(j);
        if (ok) withMarkup++;
        const more = (bySlug.get(j.companySlug) ?? []).filter((x) => x.id !== j.id).slice(0, 6);
        const salary = j.salaryText ?? (j.salary?.min ? `${j.salary.currency} ${j.salary.min.toLocaleString('en-US')}${j.salary.max ? `–${j.salary.max.toLocaleString('en-US')}` : ''}${j.salary.interval ? ` ${j.salary.interval}` : ''}` : '');
        const body = `<div class="grid2"><div class="card"><p class="meta"><a href="${companyPath(j.companySlug)}">${esc(j.company)}</a> · ${esc(j.location)} · posted ${esc(fmtDate(j.postedAt))}</p>
<h1 style="margin:4px 0 10px;font-size:28px">${esc(j.title)}</h1>
<div><span class="tag">${esc(j.category)}</span>${loc.remote ? '<span class="tag remote">Remote</span>' : ''}${j.employmentType ? `<span class="tag">${esc(j.employmentType)}</span>` : ''}${salary ? `<span class="tag">${esc(salary)}</span>` : ''}</div>
<p style="margin:18px 0"><a class="btn" href="${esc(j.url)}" rel="nofollow noopener" target="_blank">Apply on ${esc(j.company)}'s site →</a></p>
<div class="desc">${j.descriptionHtml || '<p>See the full description on the employer\'s site.</p>'}</div>
<p style="margin-top:22px"><a class="btn" href="${esc(j.url)}" rel="nofollow noopener" target="_blank">Apply on ${esc(j.company)}'s site →</a></p></div>
<div>${signupBox(cfg)}${more.length ? `<div class="card" style="margin-top:14px"><b>More at ${esc(j.company)}</b>${more.map((m) => `<p style="margin:8px 0 0"><a href="${jobPath(m)}">${esc(m.title)}</a><br><span class="meta">${esc(m.location)}</span></p>`).join('')}<p style="margin-top:10px"><a href="${companyPath(j.companySlug)}">All ${bySlug.get(j.companySlug).length} jobs →</a></p></div>` : ''}</div></div>`;
        write(jobPath(j), layout({
            cfg,
            title: `${j.title} at ${j.company} (${loc.locality ?? j.location}) | Hit Margin Jobs`,
            description: `${j.company} is hiring: ${j.title}, ${j.location}. ${plainText(j.descriptionHtml, 120)}`,
            path: jobPath(j),
            body,
            jsonLd: ok ? jobPostingLd(j, cfg) : null,
        }));
    }

    // ---- Company pages ----------------------------------------------------------------
    const rowBySlug = Object.fromEntries((index.rows ?? []).map((r) => [r.companySlug, r]));
    for (const [slug, list] of bySlug) {
        const c = list[0];
        const r = rowBySlug[slug];
        const trend = r && r.net != null ? `<p class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net} open roles vs. last week (${r.added} new, ${r.closed} taken down)</p>` : '';
        const cats = Object.entries(list.reduce((a, j) => ((a[j.category] = (a[j.category] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
        const body = `<div class="grid2"><div><div class="card"><h1 style="margin:0 0 6px">${esc(c.company)} jobs</h1><p class="meta">${list.length} open roles · ${c.sector === 'games' ? 'Games' : 'Entertainment'} · <a href="https://${esc(c.companySite)}" rel="nofollow noopener">${esc(c.companySite)}</a></p>${trend}
<div class="pill-list">${cats.map(([k, n]) => `<a href="${categoryPath(k)}">${esc(k)} (${n})</a>`).join('')}</div></div>
<div class="card">${[...list].sort((a, b) => Date.parse(b.postedAt ?? 0) - Date.parse(a.postedAt ?? 0)).map((j) => jobRow(j, cfg)).join('')}</div></div><div>${signupBox(cfg)}</div></div>`;
        write(companyPath(slug), layout({ cfg, title: `${c.company} Jobs (${list.length} open roles) | Hit Margin Jobs`, description: `${list.length} open jobs at ${c.company}, updated weekly from ${c.company}'s career page. ${cats.slice(0, 3).map(([k, n]) => `${k}: ${n}`).join(', ')}.`, path: companyPath(slug), body }));
    }
    const companyList = [...bySlug.entries()].sort((a, b) => b[1].length - a[1].length);
    write('/companies/', layout({ cfg, title: 'Game Studios & Entertainment Companies Hiring Now | Hit Margin Jobs', description: `${bySlug.size} games and entertainment companies and their open roles, updated weekly.`, path: '/companies/', body: `<div class="card"><h1 style="margin-top:0">Companies hiring</h1><table><thead><tr><th>Company</th><th>Sector</th><th>Open roles</th><th>Week change</th></tr></thead><tbody>${companyList.map(([slug, list]) => { const r = rowBySlug[slug]; return `<tr><td><a href="${companyPath(slug)}">${esc(list[0].company)}</a></td><td>${list[0].sector === 'games' ? 'Games' : 'Entertainment'}</td><td>${list.length}</td><td>${r?.net == null ? '–' : `<span class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</span>`}</td></tr>`; }).join('')}</tbody></table></div>` }));

    // ---- Category pages ---------------------------------------------------------------
    for (const cat of categories) {
        const list = sorted.filter((j) => j.category === cat);
        write(categoryPath(cat), layout({ cfg, title: `${cat} Jobs in Games & Entertainment (${list.length}) | Hit Margin Jobs`, description: `${list.length} ${cat.toLowerCase()} jobs at game studios and entertainment companies, updated weekly.`, path: categoryPath(cat), body: `<div class="grid2"><div class="card"><h1 style="margin-top:0">${esc(cat)} jobs</h1><p class="meta">${list.length} open roles across games and entertainment.</p>${list.map((j) => jobRow(j, cfg)).join('')}</div><div>${signupBox(cfg)}</div></div>` }));
    }

    // ---- Hiring index -----------------------------------------------------------------
    const idxRows = [...(index.rows ?? [])].sort((a, b) => (b.net ?? 0) - (a.net ?? 0) || b.open - a.open);
    const idxBody = `<div class="card"><h1 style="margin-top:0">Games &amp; entertainment hiring index</h1>
<p>${index.baseline ? `Baseline week (${esc(fmtDate(index.date))}): ${index.totalOpen.toLocaleString('en-US')} open roles across ${idxRows.length} companies. Week-over-week changes start with the next refresh.` : `Week of ${esc(fmtDate(index.date))} vs. ${esc(fmtDate(index.comparedTo))}: ${index.totalOpen.toLocaleString('en-US')} open roles, ${index.added} new postings, ${index.closed} taken down.`}</p>
<p class="meta">Counted from each company's public career page. A posting taken down can mean the role was filled, paused or cut; treat changes as a signal, not proof.</p>
<table><thead><tr><th>Company</th><th>Open roles</th><th>Change</th><th>New</th><th>Taken down</th></tr></thead><tbody>${idxRows.map((r) => `<tr><td><a href="${companyPath(r.companySlug)}">${esc(r.company)}</a></td><td>${r.open}</td><td>${r.net == null ? '–' : `<span class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</span>`}</td><td>${index.baseline ? '–' : r.added}</td><td>${index.baseline ? '–' : r.closed}</td></tr>`).join('')}</tbody></table></div>`;
    write('/hiring-index.html', layout({ cfg, title: 'Games & Entertainment Hiring Index: Who Is Hiring and Who Is Cutting | Hit Margin', description: 'Weekly count of open roles at game studios and entertainment companies, with week-over-week changes.', path: '/hiring-index.html', body: idxBody }));

    // ---- Newsletter + post a job ------------------------------------------------------
    const subscribe = cfg.kitSubscribeFormUrl
        ? `<a class="btn ok" href="${esc(cfg.kitSubscribeFormUrl)}">Subscribe free</a>`
        : '<p class="meta"><i>Signup form goes live with the first issue.</i></p>';
    write('/newsletter.html', layout({ cfg, title: 'Hit Margin Weekly: The Business of Games & Entertainment Newsletter', description: cfg.tagline, path: '/newsletter.html', body: `<div class="card" style="max-width:700px"><h1 style="margin-top:0">Hit Margin Weekly</h1><p>${esc(cfg.tagline)}</p>
<ul><li><b>The money this week:</b> the deals, layoffs, earnings and box office numbers that matter, explained plainly, with a source on every figure.</li><li><b>Who's hiring, who's pulling back:</b> our own week-over-week count of open roles at ${bySlug.size} studios and media companies.</li><li><b>Jobs worth a look:</b> fresh roles from this board.</li></ul>
<p>Free, every week, five minutes. From the team behind the Hit Margin YouTube channel.</p>${subscribe}</div>` }));
    const buy = cfg.postAJobUrl ? `<a class="btn" href="${esc(cfg.postAJobUrl)}">Feature a job for $${cfg.featuredJobPriceUsd}</a>` : '<p class="meta"><i>Checkout link coming soon.</i></p>';
    write('/post-a-job.html', layout({ cfg, title: 'Post a Job to Game & Entertainment Talent | Hit Margin Jobs', description: `Feature your games or entertainment job at the top of Hit Margin Jobs and in Hit Margin Weekly for $${cfg.featuredJobPriceUsd}.`, path: '/post-a-job.html', body: `<div class="card" style="max-width:700px"><h1 style="margin-top:0">Feature a job</h1>
<p>Your listing already appears here for free if it's on your company's public career page. Featuring it gets it seen first:</p>
<ul><li>Pinned at the top of the board and its category for 30 days, with a <span class="tag feat">Featured</span> badge</li><li>Included in the "Jobs worth a look" section of Hit Margin Weekly</li><li>Marked up for Google's job search</li></ul>
<p><b>$${cfg.featuredJobPriceUsd} per job, 30 days.</b> No contracts.</p>${buy}</div>` }));

    // ---- SEO plumbing -----------------------------------------------------------------
    writeFileSync(`${outDir}/styles.css`, CSS);
    writeFileSync(`${outDir}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${url(cfg.siteUrl, '/sitemap.xml')}\n`);
    writeFileSync(`${outDir}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${esc(url(cfg.siteUrl, p))}</loc><lastmod>${index.date}</lastmod></url>`).join('\n')}\n</urlset>\n`);
    write('/404.html', layout({ cfg, title: 'Job not found | Hit Margin Jobs', description: 'This job is no longer listed.', path: '/404.html', body: '<div class="card"><h1 style="margin-top:0">This job is gone</h1><p>It was filled or taken down by the employer. <a href="/">Browse open roles →</a></p></div>' }));
    return { pages: pages.length, withMarkup, jobs: jobs.length };
}

export { slugify };
