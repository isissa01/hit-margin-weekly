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
:root{--ink:#14110f;--ink2:#3b3631;--muted:#7a7268;--line:#e7e1d8;--paper:#faf7f2;--card:#fff;--accent:#e8a317;--accent-ink:#1a1405;--night:#0e0d0c;--up:#15803d;--down:#c2410c;--r:14px}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font:15.5px/1.6 Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--paper);-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
h1,h2,.display{font-family:Fraunces,Georgia,"Times New Roman",serif;font-weight:600;letter-spacing:-.015em}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
header.top{background:var(--night);color:#f5efe6;position:relative;overflow:hidden}
header.top:before{content:"";position:absolute;inset:0;background:radial-gradient(900px 380px at 85% -10%,rgba(232,163,23,.22),transparent 60%),radial-gradient(600px 300px at -10% 120%,rgba(232,163,23,.08),transparent 60%);pointer-events:none}
header.top .bar{position:relative;display:flex;align-items:center;justify-content:space-between;padding:18px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px;letter-spacing:-.01em}
.logo i{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;background:var(--accent);color:var(--accent-ink);font-style:normal;font-weight:800;font-size:14px}
.logo span{color:#a89f93;font-weight:500}
nav{display:flex;gap:4px;flex-wrap:wrap}nav a{font-size:14px;color:#cfc6b9;padding:7px 12px;border-radius:8px;transition:.15s}nav a:hover{background:rgba(255,255,255,.07);color:#fff}
nav a.cta{background:var(--accent);color:var(--accent-ink);font-weight:600}nav a.cta:hover{background:#f2b42e;color:var(--accent-ink)}
.hero{position:relative;display:grid;grid-template-columns:1.5fr 1fr;gap:48px;align-items:end;padding:56px 0 52px}
.eyebrow{display:inline-block;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);font-weight:600;margin-bottom:14px}
.hero h1{font-size:52px;line-height:1.04;margin:0 0 16px;color:#fff}.hero h1 em{font-style:italic;color:var(--accent)}
.hero p{color:#bdb4a7;margin:0 0 26px;max-width:560px;font-size:17px}
.btn{display:inline-flex;align-items:center;gap:8px;background:var(--ink);color:#fff;padding:11px 20px;border-radius:10px;font-weight:600;font-size:15px;transition:transform .15s,box-shadow .15s;border:0;cursor:pointer}
.btn:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(0,0,0,.18)}
.btn.gold{background:var(--accent);color:var(--accent-ink)}.btn.ghost{background:transparent;color:#f5efe6;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
.btns{display:flex;gap:10px;flex-wrap:wrap}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:rgba(255,255,255,.1);border-radius:var(--r);overflow:hidden;border:1px solid rgba(255,255,255,.1)}
.stats div{background:rgba(20,18,16,.85);padding:18px 20px}.stats b{display:block;font-family:Fraunces,Georgia,serif;font-size:30px;color:#fff;font-weight:600;line-height:1.1}.stats span{font-size:12.5px;color:#a89f93;text-transform:uppercase;letter-spacing:.08em}
main{padding:36px 0 64px}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:22px 24px;margin-bottom:18px;box-shadow:0 1px 2px rgba(20,17,15,.04)}
.card h2{font-size:22px;margin:0 0 12px}
.sec-h{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 14px}.sec-h h2{font-size:26px;margin:0}
.hsearch{display:flex;gap:8px;background:#fff;border-radius:14px;padding:7px;max-width:580px;box-shadow:0 10px 40px rgba(0,0,0,.35)}
.hsearch input{flex:1;min-width:0;border:0;outline:0;font:inherit;font-size:16px;padding:10px 12px;color:var(--ink);background:transparent}
.hint{margin-top:12px;font-size:13px;color:#8f877b}.hint a{color:#d9d0c3;text-decoration:underline;text-decoration-color:rgba(255,255,255,.25);margin-right:10px}
.strip{position:relative;display:flex;align-items:center;gap:26px;flex-wrap:wrap;padding:18px 0 22px;border-top:1px solid rgba(255,255,255,.08);font-size:14px}
.strip span{color:#8f877b;font-size:11.5px;letter-spacing:.14em;text-transform:uppercase}.strip a{color:#d9d0c3;font-weight:600;letter-spacing:-.01em;font-size:15px}.strip a:hover{color:var(--accent)}
.bars a{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:8px 0;font-size:14px}.bars a b{font-weight:600}.bars a em{font-style:normal;color:var(--muted);font-variant-numeric:tabular-nums}
.bars a i{grid-column:1/-1;height:6px;border-radius:99px;background:#f1ebe1;overflow:hidden}.bars a i:after{content:"";display:block;height:100%;width:var(--w);background:linear-gradient(90deg,var(--accent),#f3c35a);border-radius:99px}
.bars a:hover b{color:#9a6a00}
.pill-list a em{font-style:normal;color:var(--muted);margin-left:4px;font-size:12px}
.filters{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:minmax(0,1.6fr) repeat(3,minmax(0,1fr));gap:8px;padding:10px;margin:0 0 16px;background:rgba(250,247,242,.92);backdrop-filter:blur(8px);border:1px solid var(--line);border-radius:12px}
.filters input,.filters select{width:100%;min-width:0;padding:11px 13px;border:1px solid var(--line);border-radius:9px;font:inherit;font-size:14.5px;background:#fff;color:var(--ink);outline:none}
.filters input:focus,.filters select:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(232,163,23,.18)}
.list{display:flex;flex-direction:column;gap:10px}
.job{display:flex;align-items:center;gap:16px;padding:16px 18px;background:#fff;border:1px solid var(--line);border-radius:12px;transition:border-color .15s,transform .15s,box-shadow .15s}
.job:hover{border-color:#d6c9b4;transform:translateY(-1px);box-shadow:0 8px 22px rgba(20,17,15,.06)}
.av{flex:none;width:44px;height:44px;border-radius:11px;display:grid;place-items:center;font-weight:700;font-size:17px;color:#fff;background:hsl(var(--h) 45% 38%)}
.job .body{flex:1;min-width:0}.job h3{margin:0 0 2px;font-size:16px;font-weight:600;line-height:1.35}.job h3 a:hover{color:#9a6a00}
.meta{color:var(--muted);font-size:14px}.meta a{color:var(--ink2);font-weight:500}.meta a:hover{text-decoration:underline}
.tags{margin-top:8px;display:flex;gap:6px;flex-wrap:wrap}
.tag{display:inline-block;font-size:12px;font-weight:500;padding:3px 10px;border-radius:999px;background:#f3eee6;color:var(--ink2);white-space:nowrap}
.tag.remote{background:#e3f4e8;color:#166534}.tag.feat{background:#fdf0cf;color:#7a5200}
.side{flex:none;color:var(--muted);font-size:13px;white-space:nowrap;text-align:right}
.grid2{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(0,1fr);gap:28px;align-items:start}
aside{position:sticky;top:16px;display:flex;flex-direction:column;gap:18px}aside .card{margin:0}
.desc{font-size:15.5px;color:var(--ink2)}.desc h1,.desc h2,.desc h3{font-family:Inter,sans-serif;font-size:17px;margin:22px 0 6px;color:var(--ink);letter-spacing:0}.desc li{margin:4px 0}.desc p:empty,.desc br+br{display:none}.desc p{margin:8px 0}.desc a{color:#9a6a00;text-decoration:underline}
.signup{background:var(--night);color:#f5efe6;border-radius:var(--r);padding:24px;position:relative;overflow:hidden}
.signup:before{content:"";position:absolute;right:-60px;top:-60px;width:180px;height:180px;border-radius:50%;background:radial-gradient(circle,rgba(232,163,23,.35),transparent 70%)}
.signup b{font-family:Fraunces,Georgia,serif;font-size:21px;font-weight:600;display:block;position:relative}.signup p{color:#bdb4a7;font-size:14px;position:relative}
.sub{position:relative;display:flex;gap:8px;flex-wrap:wrap}.sub input{flex:1 1 180px;min-width:0;padding:11px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#fff;font:inherit;outline:none}
.sub input::placeholder{color:#8f877b}.sub input:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(232,163,23,.2)}
.signup .fine,.fine{position:relative;font-size:12.5px;color:#8f877b;margin:10px 0 0}
.card .sub input{background:#fff;color:var(--ink);border-color:var(--line)}.card .sub input::placeholder{color:#a39b90}
.sub.big input{font-size:16px;padding:14px 16px}.sub.big .btn{padding:14px 24px}
.hero .fine{font-size:13px;color:#8f877b;margin:12px 0 0}.hero .sub{max-width:580px}
.center{max-width:620px;margin:20px auto;text-align:center}.center .btns{justify-content:center}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:11px 12px;border-bottom:1px solid var(--line);font-size:14.5px}
th{color:var(--muted);font-size:11.5px;text-transform:uppercase;letter-spacing:.08em;font-weight:600}tbody tr:hover{background:#fbf8f3}td a{font-weight:500}td a:hover{color:#9a6a00}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}
.up{color:var(--up);font-weight:600}.down{color:var(--down);font-weight:600}
.page-h{margin:0 0 22px}.page-h h1{font-size:40px;line-height:1.1;margin:0 0 8px}.page-h p{margin:0;color:var(--muted);font-size:16px;max-width:680px}
.pill-list{display:flex;flex-wrap:wrap;gap:8px}.pill-list a{padding:6px 13px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:13.5px;transition:.15s}.pill-list a:hover{border-color:var(--accent);background:#fffaf0}
.side-list a{display:block;padding:10px 0;border-bottom:1px solid var(--line)}.side-list a:last-child{border:0}.side-list a b{display:block;font-weight:600;font-size:14.5px}.side-list a:hover b{color:#9a6a00}
.prose{max-width:720px}.prose li{margin:8px 0}
footer{background:var(--night);color:#a89f93;font-size:13.5px;padding:36px 0}footer a{color:#f5efe6;text-decoration:underline}
@media(max-width:860px){.hero{grid-template-columns:1fr;gap:28px;padding:40px 0}.hero h1{font-size:38px}.grid2{grid-template-columns:1fr}aside{position:static}.filters{grid-template-columns:1fr 1fr}.filters input{grid-column:1/-1}.page-h h1{font-size:32px}}
@media(max-width:560px){header.top .bar{flex-direction:column;align-items:flex-start;gap:10px}.job{align-items:flex-start}.side{display:none}.av{width:38px;height:38px;font-size:15px}}
`;

const hue = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avatar = (name) => `<div class="av" style="--h:${hue(name)}">${esc(String(name).trim()[0] ?? '?')}</div>`;

function layout({ cfg, title, description, path, body, jsonLd, hero = '' }) {
    const canonical = url(cfg.siteUrl, path);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>${/\/(thanks|welcome|404)\.html$/.test(path) ? '<meta name="robots" content="noindex">' : ''}<meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="website">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;1,9..144,600&family=Inter:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="/styles.css">${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head><body>
<header class="top"><div class="wrap"><div class="bar"><a class="logo" href="/"><i>HM</i>Hit Margin <span>Jobs</span></a>
<nav><a href="/companies/">Companies</a><a href="/hiring-index.html">Hiring index</a><a href="/newsletter.html">Newsletter</a><a class="cta" href="/post-a-job.html">Post a job</a></nav></div>${hero}</div></header>
<main><div class="wrap">${body}</div></main>
<footer><div class="wrap">Hit Margin Jobs lists openings published on games and entertainment companies' own career pages, refreshed weekly. Always apply on the employer's site.<br>Part of <a href="/newsletter.html">Hit Margin Weekly</a>, the business behind games, movies and studios.</div></footer>
</body></html>`;
}

// Native Kit form: posts straight to Kit, which redirects to /thanks.html (set in the Kit form settings).
function subscribeForm(cfg, { big = false } = {}) {
    if (!cfg.kitFormId) return '<a class="btn gold" href="/newsletter.html">Get it free →</a>';
    return `<form class="sub${big ? ' big' : ''}" action="https://app.kit.com/forms/${cfg.kitFormId}/subscriptions" method="post">
<input type="email" name="email_address" placeholder="you@email.com" aria-label="Email address" required autocomplete="email"><button class="btn gold" type="submit">Subscribe</button></form>
<p class="fine">Free, one email a week. Unsubscribe in one click.</p>`;
}

function signupBox(cfg) {
    return `<div class="signup"><b>Hit Margin Weekly</b><p>${esc(cfg.tagline)} Plus who's hiring and who's cutting, from this board's data.</p>${subscribeForm(cfg)}</div>`;
}

function jobRow(j, cfg) {
    const loc = parseLocation(j.location, j.workplace);
    return `<div class="job">${avatar(j.company)}<div class="body"><h3><a href="${jobPath(j)}">${esc(j.title)}</a></h3><div class="meta"><a href="${companyPath(j.companySlug)}">${esc(j.company)}</a> · ${esc(j.location)}</div>
<div class="tags"><span class="tag">${esc(j.category)}</span>${loc.remote ? '<span class="tag remote">Remote</span>' : ''}${j.featured ? '<span class="tag feat">★ Featured</span>' : ''}</div></div>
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
    // Project sites live under a subpath (e.g. /hit-margin-weekly); prefix every root-relative link.
    const base = new URL(cfg.siteUrl).pathname.replace(/\/$/, '');
    const rebase = (html) => (base ? html.replace(/(href|src)="\/(?!\/)/g, `$1="${base}/`).replace(/fetch\('\//g, `fetch('${base}/`) : html);
    const write = (path, html) => {
        const file = `${outDir}${path.endsWith('/') ? `${path}index.html` : path}`;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, rebase(html));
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
    const n = (x) => x.toLocaleString('en-US');
    const topCompanies = [...bySlug.entries()].sort((a, b) => b[1].length - a[1].length);
    const catCount = Object.fromEntries(categories.map((c) => [c, jobs.filter((j) => j.category === c).length]));
    const maxOpen = topCompanies[0]?.[1].length ?? 1;
    const barsCard = `<div class="card"><h2>Most open roles</h2><div class="bars">${topCompanies.slice(0, 6).map(([slug, list]) => `<a href="${companyPath(slug)}"><b>${esc(list[0].company)}</b><em>${list.length}</em><i style="--w:${Math.round((list.length / maxOpen) * 100)}%"></i></a>`).join('')}</div><p style="margin:12px 0 0"><a class="meta" style="text-decoration:underline" href="/hiring-index.html">Full hiring index →</a></p></div>`;
    const hero = `<div class="hero"><div><span class="eyebrow">Updated weekly · ${esc(fmtDate(index.date))}</span><h1>Jobs in games &amp; entertainment, <em>straight from the studios.</em></h1>
<p>Open roles at game studios, publishers, streamers and media companies, pulled from their own career pages. No reposted spam, no paywall, no sign-up to browse.</p>
<form class="hsearch" id="hform"><input id="hq" placeholder="Try “animator”, “Riot” or “remote”" aria-label="Search jobs"><button class="btn gold" type="submit">Search jobs</button></form>
<div class="hint">Popular: ${['Engineering', 'Art & Animation', 'Game & Product Design', 'Marketing'].filter((c) => categories.includes(c)).map((c) => `<a href="${categoryPath(c)}">${esc(c)}</a>`).join('')}</div></div>
<div class="stats"><div><b>${n(jobs.length)}</b><span>Open roles</span></div><div><b>${bySlug.size}</b><span>Companies</span></div><div><b>${n(remoteCount)}</b><span>Remote-friendly</span></div><div><b>${categories.length}</b><span>Job categories</span></div></div></div>
<div class="strip"><span>Hiring now</span>${topCompanies.slice(0, 7).map(([slug, list]) => `<a href="${companyPath(slug)}">${esc(list[0].company)}</a>`).join('')}</div>`;
    const filters = `<div class="filters"><input id="q" placeholder="Search title, company or city…" aria-label="Search"><select id="cat" aria-label="Category"><option value="">All categories</option>${categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
<select id="sec" aria-label="Sector"><option value="">All sectors</option><option value="games">Games</option><option value="entertainment">Film, TV &amp; music</option></select>
<select id="rem" aria-label="Remote"><option value="">Any location</option><option value="1">Remote only</option></select></div>`;
    const homeBody = `<div class="grid2"><section id="jobs"><div class="sec-h"><h2>Latest openings</h2><span class="meta" id="count">${n(jobs.length)} roles</span></div>${filters}<div class="list" id="list">${sorted.slice(0, 60).map((j) => jobRow(j, cfg)).join('')}</div>
<p id="more" class="meta" style="margin-top:16px">Showing the 60 newest. Search or filter to see all ${n(jobs.length)}.</p></section>
<aside>${signupBox(cfg)}${barsCard}<div class="card"><h2>Browse by category</h2><div class="pill-list">${[...categories].sort((a, b) => catCount[b] - catCount[a]).map((c) => `<a href="${categoryPath(c)}">${esc(c)}<em>${catCount[c]}</em></a>`).join('')}</div></div>
<div class="card"><h2>Hiring?</h2><p class="meta">Pin your role at the top of the board and put it in front of newsletter readers for $${cfg.featuredJobPriceUsd}.</p><a class="btn" href="/post-a-job.html">Feature a job →</a></div></aside></div>
<script>
const idx=fetch('/jobs-index.json').then(r=>r.json());const $=id=>document.getElementById(id);
function hue(s){return [...String(s)].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,7)}
function render(rows){const L=rows.slice(0,200).map(j=>'<div class="job"><div class="av" style="--h:'+hue(j.c)+'">'+e((j.c||'?').trim()[0])+'</div><div class="body"><h3><a href="'+j.p+'">'+e(j.t)+'</a></h3><div class="meta">'+e(j.c)+' · '+e(j.l)+'</div><div class="tags"><span class="tag">'+e(j.k)+'</span>'+(j.r?'<span class="tag remote">Remote</span>':'')+'</div></div><div class="side">'+e(j.d)+'</div></div>').join('');$('list').innerHTML=L||'<p class="meta">No matching jobs.</p>';$('count').textContent=rows.length.toLocaleString('en-US')+' roles';$('more').textContent=rows.length>200?'Showing 200 of '+rows.length+' matches. Narrow your search.':''}
function e(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
async function run(){const all=await idx;const q=$('q').value.toLowerCase().trim(),c=$('cat').value,s=$('sec').value,r=$('rem').value;render(all.filter(j=>(!q||(j.t+' '+j.c+' '+j.l).toLowerCase().includes(q))&&(!c||j.k===c)&&(!s||j.s===s)&&(!r||j.r)))}
['q','cat','sec','rem'].forEach(id=>$(id).addEventListener(id==='q'?'input':'change',run));
$('hform').addEventListener('submit',ev=>{ev.preventDefault();const v=$('hq').value.trim();if(/^remote$/i.test(v)){$('rem').value='1';$('q').value=''}else $('q').value=v;run();$('jobs').scrollIntoView({behavior:'smooth'})});
</script>`;
    write('/', layout({ cfg, title: 'Games & Entertainment Jobs: Studios, Publishers, Streamers | Hit Margin Jobs', description: `${jobs.length} open jobs at ${bySlug.size} game studios and entertainment companies, from their own career pages. Updated weekly.`, path: '/', body: homeBody, hero }));
    writeFileSync(`${outDir}/jobs-index.json`, JSON.stringify(sorted.map((j) => {
        const loc = parseLocation(j.location, j.workplace);
        return { t: j.title, c: j.company, l: j.location, k: j.category, s: j.sector, r: loc.remote ? 1 : 0, d: daysAgo(j.postedAt), p: base + jobPath(j) };
    })));

    // ---- Job pages --------------------------------------------------------------------
    for (const j of jobs) {
        const loc = parseLocation(j.location, j.workplace);
        const ok = jobMarkupOk(j);
        if (ok) withMarkup++;
        const more = (bySlug.get(j.companySlug) ?? []).filter((x) => x.id !== j.id).slice(0, 6);
        const salary = j.salaryText ?? (j.salary?.min ? `${j.salary.currency} ${j.salary.min.toLocaleString('en-US')}${j.salary.max ? `–${j.salary.max.toLocaleString('en-US')}` : ''}${j.salary.interval ? ` ${j.salary.interval}` : ''}` : '');
        const apply = `<a class="btn gold" href="${esc(j.url)}" rel="nofollow noopener" target="_blank">Apply on ${esc(j.company)}'s site →</a>`;
        const body = `<div class="grid2"><article class="card" style="padding:32px">
<div style="display:flex;gap:14px;align-items:center;margin-bottom:18px">${avatar(j.company)}<div class="meta"><a href="${companyPath(j.companySlug)}">${esc(j.company)}</a><br>${esc(j.location)} · posted ${esc(fmtDate(j.postedAt))}</div></div>
<h1 style="margin:0 0 14px;font-size:34px;line-height:1.15">${esc(j.title)}</h1>
<div class="tags"><span class="tag">${esc(j.category)}</span>${loc.remote ? '<span class="tag remote">Remote</span>' : ''}${j.employmentType ? `<span class="tag">${esc(j.employmentType)}</span>` : ''}${salary ? `<span class="tag feat">${esc(salary)}</span>` : ''}</div>
<p style="margin:24px 0 8px">${apply}</p><hr style="border:0;border-top:1px solid var(--line);margin:24px 0">
<div class="desc">${j.descriptionHtml || '<p>See the full description on the employer\'s site.</p>'}</div>
<p style="margin-top:28px">${apply}</p></article>
<aside>${signupBox(cfg)}${more.length ? `<div class="card"><h2>More at ${esc(j.company)}</h2><div class="side-list">${more.map((m) => `<a href="${jobPath(m)}"><b>${esc(m.title)}</b><span class="meta">${esc(m.location)}</span></a>`).join('')}</div><p style="margin:12px 0 0"><a class="btn" href="${companyPath(j.companySlug)}">All ${bySlug.get(j.companySlug).length} jobs →</a></p></div>` : ''}</aside></div>`;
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
        const body = `<div class="page-h" style="display:flex;gap:18px;align-items:center">${avatar(c.company).replace('class="av"', 'class="av" style="width:64px;height:64px;font-size:26px;border-radius:16px;--h:' + hue(c.company) + '"')}<div><h1>${esc(c.company)} jobs</h1><p>${list.length} open roles · ${c.sector === 'games' ? 'Games' : 'Entertainment'} · <a href="https://${esc(c.companySite)}" rel="nofollow noopener" style="text-decoration:underline">${esc(c.companySite)}</a></p>${trend}</div></div>
<div class="grid2"><section><div class="pill-list" style="margin-bottom:18px">${cats.map(([k, cnt]) => `<a href="${categoryPath(k)}">${esc(k)} · ${cnt}</a>`).join('')}</div>
<div class="list">${[...list].sort((a, b) => Date.parse(b.postedAt ?? 0) - Date.parse(a.postedAt ?? 0)).map((j) => jobRow(j, cfg)).join('')}</div></section><aside>${signupBox(cfg)}</aside></div>`;
        write(companyPath(slug), layout({ cfg, title: `${c.company} Jobs (${list.length} open roles) | Hit Margin Jobs`, description: `${list.length} open jobs at ${c.company}, updated weekly from ${c.company}'s career page. ${cats.slice(0, 3).map(([k, n]) => `${k}: ${n}`).join(', ')}.`, path: companyPath(slug), body }));
    }
    const companyList = [...bySlug.entries()].sort((a, b) => b[1].length - a[1].length);
    write('/companies/', layout({ cfg, title: 'Game Studios & Entertainment Companies Hiring Now | Hit Margin Jobs', description: `${bySlug.size} games and entertainment companies and their open roles, updated weekly.`, path: '/companies/', body: `<div class="page-h"><h1>Companies hiring</h1><p>${bySlug.size} game studios, publishers, streamers and media companies, ranked by open roles.</p></div><div class="card" style="padding:8px 12px"><table><thead><tr><th>Company</th><th>Sector</th><th class="num">Open roles</th><th class="num">Week change</th></tr></thead><tbody>${companyList.map(([slug, list]) => { const r = rowBySlug[slug]; return `<tr><td><a href="${companyPath(slug)}">${esc(list[0].company)}</a></td><td class="meta">${list[0].sector === 'games' ? 'Games' : 'Entertainment'}</td><td class="num">${list.length}</td><td class="num">${r?.net == null ? '–' : `<span class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</span>`}</td></tr>`; }).join('')}</tbody></table></div>` }));

    // ---- Category pages ---------------------------------------------------------------
    for (const cat of categories) {
        const list = sorted.filter((j) => j.category === cat);
        write(categoryPath(cat), layout({ cfg, title: `${cat} Jobs in Games & Entertainment (${list.length}) | Hit Margin Jobs`, description: `${list.length} ${cat.toLowerCase()} jobs at game studios and entertainment companies, updated weekly.`, path: categoryPath(cat), body: `<div class="page-h"><span class="eyebrow">Category</span><h1>${esc(cat)} jobs</h1><p>${list.length} open roles across games and entertainment, newest first.</p></div><div class="grid2"><div class="list">${list.map((j) => jobRow(j, cfg)).join('')}</div><aside>${signupBox(cfg)}</aside></div>` }));
    }

    // ---- Hiring index -----------------------------------------------------------------
    const idxRows = [...(index.rows ?? [])].sort((a, b) => (b.net ?? 0) - (a.net ?? 0) || b.open - a.open);
    const idxBody = `<div class="page-h"><span class="eyebrow">Weekly data</span><h1>Games &amp; entertainment hiring index</h1></div><div class="card">
<p style="margin-top:0">${index.baseline ? `Baseline week (${esc(fmtDate(index.date))}): ${index.totalOpen.toLocaleString('en-US')} open roles across ${idxRows.length} companies. Week-over-week changes start with the next refresh.` : `Week of ${esc(fmtDate(index.date))} vs. ${esc(fmtDate(index.comparedTo))}: ${index.totalOpen.toLocaleString('en-US')} open roles, ${index.added} new postings, ${index.closed} taken down.`}</p>
<p class="meta">Counted from each company's public career page. A posting taken down can mean the role was filled, paused or cut; treat changes as a signal, not proof.</p>
<table><thead><tr><th>Company</th><th>Open roles</th><th>Change</th><th>New</th><th>Taken down</th></tr></thead><tbody>${idxRows.map((r) => `<tr><td><a href="${companyPath(r.companySlug)}">${esc(r.company)}</a></td><td>${r.open}</td><td>${r.net == null ? '–' : `<span class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</span>`}</td><td>${index.baseline ? '–' : r.added}</td><td>${index.baseline ? '–' : r.closed}</td></tr>`).join('')}</tbody></table></div>`;
    write('/hiring-index.html', layout({ cfg, title: 'Games & Entertainment Hiring Index: Who Is Hiring and Who Is Cutting | Hit Margin', description: 'Weekly count of open roles at game studios and entertainment companies, with week-over-week changes.', path: '/hiring-index.html', body: idxBody }));

    // ---- Newsletter + post a job ------------------------------------------------------
    const nlHero = `<div class="hero" style="grid-template-columns:1.3fr 1fr"><div><span class="eyebrow">Free · Every Tuesday</span><h1>The money behind games, movies <em>and the studios that make them.</em></h1>
<p>Who got paid, who got cut and who's hiring, in five minutes. Every figure links to its source.</p>${subscribeForm(cfg, { big: true })}</div>
<div class="stats"><div><b>6</b><span>Business stories</span></div><div><b>${n(jobs.length)}</b><span>Roles tracked</span></div><div><b>${bySlug.size}</b><span>Companies indexed</span></div><div><b>5 min</b><span>To read</span></div></div></div>`;
    write('/newsletter.html', layout({ cfg, title: 'Hit Margin Weekly: The Business of Games & Entertainment Newsletter', description: cfg.tagline, path: '/newsletter.html', hero: nlHero, body: `<div class="grid2"><div class="card prose"><h2>What's in each issue</h2>
<p><b>The money this week.</b> Six deals, layoffs, earnings reports and box office results, each in two or three plain sentences with the source linked.</p>
<p><b>The big number.</b> One figure from the week and who it lands on.</p>
<p><b>Who's hiring, who's pulling back.</b> Our own week-over-week count of open roles at ${bySlug.size} studios and media companies, from the data behind this job board.</p>
<p><b>Jobs worth a look.</b> Six fresh roles from the board, across companies and disciplines.</p>
<p style="margin-bottom:0">Written by <a style="text-decoration:underline" href="${esc(cfg.youtubeChannelUrl)}" rel="noopener">Hit Margin</a>, the YouTube channel about who actually gets paid when a game or movie hits.</p></div>
<aside><div class="signup"><b>Get the next issue</b><p>It goes out Tuesday morning.</p>${subscribeForm(cfg)}</div></aside></div>` }));
    write('/thanks.html', layout({ cfg, title: 'Check your inbox | Hit Margin Weekly', description: 'Confirm your subscription to Hit Margin Weekly.', path: '/thanks.html', body: `<div class="card center" style="padding:44px 32px"><span class="eyebrow" style="color:#9a6a00">One more step</span><h1 style="font-size:36px;margin:0 0 12px">Check your inbox</h1>
<p class="meta" style="font-size:16px">We sent you a confirmation email from Hit Margin. Click the button in it and you're subscribed. If it isn't there in a minute, check Promotions or Spam.</p>
<div class="btns" style="margin-top:22px"><a class="btn" href="/">Browse jobs while you wait</a></div></div>` }));
    write('/welcome.html', layout({ cfg, title: "You're subscribed | Hit Margin Weekly", description: 'Welcome to Hit Margin Weekly.', path: '/welcome.html', body: `<div class="card center" style="padding:44px 32px"><span class="eyebrow" style="color:#9a6a00">Confirmed</span><h1 style="font-size:36px;margin:0 0 12px">You're in</h1>
<p class="meta" style="font-size:16px">The next issue lands Tuesday morning. Add our address to your contacts so it doesn't end up in Promotions.</p>
<div class="btns" style="margin-top:22px"><a class="btn gold" href="/">Browse ${n(jobs.length)} jobs</a><a class="btn" href="/hiring-index.html">See the hiring index</a><a class="btn" href="${esc(cfg.youtubeChannelUrl)}" rel="noopener">Watch Hit Margin</a></div></div>` }));
    const buy = cfg.postAJobUrl ? `<a class="btn" href="${esc(cfg.postAJobUrl)}">Feature a job for $${cfg.featuredJobPriceUsd}</a>` : '<p class="meta"><i>Checkout link coming soon.</i></p>';
    write('/post-a-job.html', layout({ cfg, title: 'Post a Job to Game & Entertainment Talent | Hit Margin Jobs', description: `Feature your games or entertainment job at the top of Hit Margin Jobs and in Hit Margin Weekly for $${cfg.featuredJobPriceUsd}.`, path: '/post-a-job.html', body: `<div class="page-h"><span class="eyebrow">For employers</span><h1>Feature a job</h1></div><div class="card prose">
<p>Your listing already appears here for free if it's on your company's public career page. Featuring it gets it seen first:</p>
<ul><li>Pinned at the top of the board and its category for 30 days, with a <span class="tag feat">Featured</span> badge</li><li>Included in the "Jobs worth a look" section of Hit Margin Weekly</li><li>Marked up for Google's job search</li></ul>
<p><b>$${cfg.featuredJobPriceUsd} per job, 30 days.</b> No contracts.</p>${buy}</div>` }));

    // ---- SEO plumbing -----------------------------------------------------------------
    writeFileSync(`${outDir}/styles.css`, CSS);
    writeFileSync(`${outDir}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${url(cfg.siteUrl, '/sitemap.xml')}\n`);
    writeFileSync(`${outDir}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.filter((p) => !/\/(thanks|welcome|404)\.html$/.test(p)).map((p) => `<url><loc>${esc(url(cfg.siteUrl, p))}</loc><lastmod>${index.date}</lastmod></url>`).join('\n')}\n</urlset>\n`);
    write('/404.html', layout({ cfg, title: 'Job not found | Hit Margin Jobs', description: 'This job is no longer listed.', path: '/404.html', body: '<div class="card"><h1 style="margin-top:0">This job is gone</h1><p>It was filled or taken down by the employer. <a href="/">Browse open roles →</a></p></div>' }));
    return { pages: pages.length, withMarkup, jobs: jobs.length };
}

export { slugify };
