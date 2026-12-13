// Static job-board site generator (no framework). Output: output/site/
// Design: "The Trade Sheet" — a trade paper crossed with a box-office board and a stock ticker.
// Newsprint + ink + marquee yellow; condensed display type, mono data, hairline rules, numbered ledgers.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobPath, companyPath, categoryPath, toolsPath, url } from './paths.mjs';
import { parseLocation } from './location.mjs';
import { plainText, slugify } from './ats.mjs';
import { TOOLS, KIND_LABEL, computeToolStats } from './tools.mjs';
import { buildArticles, articlesBox, articlePath, ARTICLE_CSS } from './articles.mjs';
import { analyticsHead } from './analytics.mjs';
import { sourceDate, jobLastModified, jobIsOpen, makeSitemap } from './seo.mjs';
import { monthlyHiring, monthlyCsv } from './monthly.mjs';

const ASSETS = fileURLToPath(new URL('../assets/site', import.meta.url));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const httpUrl = (u) => (/^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : '#');
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const n = (x) => Number(x ?? 0).toLocaleString('en-US');
const pad = (i) => String(i).padStart(3, '0');
const daysAgo = (iso) => {
    if (!iso) return '';
    const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
    return d <= 0 ? 'today' : d === 1 ? '1 day ago' : d < 30 ? `${d} days ago` : fmtDate(iso);
};
const ageShort = (iso) => {
    if (!iso) return '—';
    const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
    return d <= 0 ? 'NEW' : d < 7 ? `${d}D` : d < 60 ? `${Math.floor(d / 7)}W` : `${Math.floor(d / 30)}MO`;
};

// The mark (traced from the ChatGPT logo): H and M fused, the M's last stroke spiking up like a chart.
const GLYPH = '<path d="M82 532h60v87h33v-87h56l35 79 37-79v120l-37 68-35-65v110h-56v-89h-33v89H82z"/><path d="M301 519l52-32v278h-52z"/>';
export const MARK = (cls = 'mark') => `<svg class="${cls}" viewBox="52 461 331 331" aria-hidden="true"><rect x="52" y="461" width="331" height="331" fill="#FFD400"/><g fill="#111">${GLYPH}</g></svg>`;
export const MARK_INK = (cls = 'mark') => `<svg class="${cls}" viewBox="52 461 331 331" aria-hidden="true"><rect x="52" y="461" width="331" height="331" fill="#111"/><g fill="#FFD400">${GLYPH}</g></svg>`;

const FONTS = 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=Big+Shoulders+Display:wght@700;800;900&family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=swap';

const CSS = `
:root{--paper:#EFEBE1;--paper2:#E7E2D5;--ink:#111;--ink2:#2b2925;--mute:#6b665c;--sig:#FFD400;--up:#0B7A3B;--down:#C8251A;
--disp:"Big Shoulders Display",Impact,"Arial Narrow",sans-serif;--serif:"Instrument Serif",Georgia,serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,monospace;--body:Archivo,"Helvetica Neue",Arial,sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 var(--body);-webkit-font-smoothing:antialiased}
body:after{content:"";position:fixed;inset:0;pointer-events:none;z-index:100;opacity:.07;mix-blend-mode:multiply;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
a{color:inherit;text-decoration:none}
::selection{background:var(--sig);color:var(--ink)}
.wrap{max-width:1320px;margin:0 auto;padding:0 28px}
.mono{font-family:var(--mono)}
.k{font:500 11.5px/1.2 var(--mono);letter-spacing:.08em;text-transform:uppercase}
.serif{font-family:var(--serif);font-style:italic;font-weight:400;letter-spacing:0;text-transform:none}

/* top strip + masthead */
.strip{background:var(--ink);color:#cfc9bb}.strip .wrap{display:flex;justify-content:space-between;gap:20px;padding:8px 28px;flex-wrap:wrap}
.strip b{color:var(--sig);font-weight:500}.strip a:hover{color:var(--sig)}
.mast{border-bottom:2px solid var(--ink)}.mast .wrap{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:18px 28px}
.brand{display:flex;align-items:center;gap:12px}.brand .mark{width:44px;height:44px;display:block;transition:transform .25s}.brand:hover .mark{transform:rotate(-6deg)}
.brand b{font:900 34px/0.9 var(--disp);letter-spacing:.01em;text-transform:uppercase}.brand small{display:block;margin-top:3px}
nav.main{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
nav.main a.nl{padding:8px 10px;border-radius:2px}nav.main a.nl i{font-style:normal;color:var(--mute);margin-right:6px}nav.main a.nl:hover{background:var(--ink);color:var(--paper)}nav.main a.nl:hover i{color:var(--sig)}
.mobile-nav{display:none}
.btn{display:inline-flex;align-items:center;gap:10px;font:600 13px/1 var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:14px 18px;background:var(--sig);color:var(--ink);border:2px solid var(--ink);box-shadow:4px 4px 0 var(--ink);cursor:pointer;transition:transform .12s,box-shadow .12s}
.btn:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--ink)}.btn:active{transform:translate(3px,3px);box-shadow:1px 1px 0 var(--ink)}
.btn.ink{background:var(--ink);color:var(--paper)}.btn.ink:hover{color:var(--sig)}.btn.paper{background:var(--paper)}.btn.sm{padding:10px 14px;font-size:12px;box-shadow:3px 3px 0 var(--ink)}

/* ticker */
.ticker{background:var(--sig);border-bottom:2px solid var(--ink);overflow:hidden;white-space:nowrap}
.ticker .tape{display:inline-flex;animation:tape 60s linear infinite}.ticker:hover .tape{animation-play-state:paused}
.ticker a{display:inline-flex;gap:8px;align-items:baseline;padding:10px 22px;border-right:1px solid rgba(17,17,17,.35);font:500 13px/1 var(--mono);text-transform:uppercase;letter-spacing:.04em}
.ticker a b{font-weight:600}.ticker a:hover{background:var(--ink);color:var(--sig)}.ticker .up{color:var(--up)}.ticker .down{color:var(--down)}
@keyframes tape{to{transform:translateX(-50%)}}

/* hero */
.hero{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);border-bottom:2px solid var(--ink)}
.hero .lead{padding:44px 40px 40px 0;border-right:1px solid var(--ink)}
.hero h1{font:900 clamp(64px,9vw,140px)/.88 var(--disp);text-transform:uppercase;margin:18px 0 26px;letter-spacing:-.005em}
.hero h1 .serif{font-size:.52em;line-height:1;display:block;color:var(--ink2);margin:.02em 0 .06em}
.hero h1 .hl{background:linear-gradient(transparent 14%,var(--sig) 14%,var(--sig) 90%,transparent 90%);padding:0 .06em;margin-left:-.06em}
.rise>*{opacity:0;transform:translateY(24px);animation:rise .7s cubic-bezier(.2,.8,.2,1) forwards}
.rise>*:nth-child(2){animation-delay:.08s}.rise>*:nth-child(3){animation-delay:.16s}.rise>*:nth-child(4){animation-delay:.24s}.rise>*:nth-child(5){animation-delay:.32s}
@keyframes rise{to{opacity:1;transform:none}}
.hero p.dek{font-size:19px;line-height:1.5;max-width:600px;margin:0 0 28px;color:var(--ink2)}
.search{display:flex;border:2px solid var(--ink);background:#fff;box-shadow:6px 6px 0 var(--ink);max-width:640px}
.search input{flex:1;min-width:0;border:0;outline:0;padding:18px 18px;font:500 17px var(--body);background:transparent}
.search button{border:0;border-left:2px solid var(--ink);background:var(--sig);font:600 13px var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:0 22px;cursor:pointer}.search button:hover{background:var(--ink);color:var(--sig)}
.pop{margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}.pop a{border:1px solid var(--ink);padding:5px 10px;border-radius:99px;font:500 12px var(--mono);text-transform:uppercase}.pop a:hover{background:var(--ink);color:var(--paper)}
.ledger-stats{display:flex;flex-direction:column}
.ledger-stats div{flex:1;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;padding:20px 0 16px 32px;border-bottom:1px solid var(--ink)}
.ledger-stats div:last-child{border-bottom:0}
.ledger-stats b{font:800 clamp(52px,5.4vw,84px)/.85 var(--disp)}.ledger-stats span{text-align:right}
.ledger-stats .yel{background:var(--sig)}
.ledger-stats div.sub-cell{display:block;flex:none;padding:20px 0 18px 32px}.ledger-stats .sub-cell .k{display:block;text-align:left;margin:0 0 8px}.ledger-stats .sub-cell p{margin:0 0 12px;font-size:15px;line-height:1.45}.ledger-stats .sub-cell p.fine{font-size:11px;margin:8px 0 0}

/* sections */
main{padding:0 0 40px}
.sec{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:2px solid var(--ink);padding:34px 0 12px;margin-bottom:0}
.sec h2{font:900 44px/.9 var(--disp);text-transform:uppercase;margin:0}.sec h2 em{font:400 italic .8em var(--serif);text-transform:none}
.cols{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:0}
.cols>.left{padding-right:36px;border-right:1px solid var(--ink)}.cols>aside{padding-left:28px}
aside>*{margin-top:28px}

/* filters */
.filters{position:sticky;top:0;z-index:20;display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(0,1fr));background:var(--paper);border-bottom:1px solid var(--ink)}
.filters input,.filters select{min-width:0;width:100%;border:0;border-right:1px solid var(--ink);background:transparent;padding:16px 14px;font:500 14px var(--body);color:var(--ink);outline:none;-webkit-appearance:none;appearance:none;border-radius:0}
.filters select{font:500 12.5px var(--mono);text-transform:uppercase;letter-spacing:.04em;background-image:linear-gradient(45deg,transparent 50%,var(--ink) 50%),linear-gradient(135deg,var(--ink) 50%,transparent 50%);background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%;background-size:5px 5px;background-repeat:no-repeat;padding-right:30px;cursor:pointer}
.filters>*:last-child{border-right:0}.filters input:focus,.filters select:focus{background:#fff}

/* job ledger */
.rows{counter-reset:r}
.row{display:grid;grid-template-columns:56px minmax(0,1fr) 190px 150px 52px 26px;gap:16px;align-items:center;padding:17px 10px;border-bottom:1px solid rgba(17,17,17,.22);position:relative;transition:background .12s,color .12s}
.row .no{font:500 12px var(--mono);color:var(--mute)}
.row .ti b{display:block;font:600 17.5px/1.28 var(--body)}.row .ti em{display:block;font:500 12px/1.4 var(--mono);font-style:normal;text-transform:uppercase;letter-spacing:.05em;color:var(--mute);margin-top:4px}
.row .lo{font-size:13.5px;line-height:1.35;color:var(--ink2)}.row .ca{font:500 11px/1.35 var(--mono);text-transform:uppercase;letter-spacing:.04em}
.row .ag{font:600 12px var(--mono);text-align:right}.row .go{font:600 18px var(--mono);opacity:0;transform:translateX(-8px);transition:.15s}
.row .rm{display:inline-block;margin-left:6px;background:var(--sig);color:var(--ink);font:600 10px var(--mono);padding:2px 5px;vertical-align:1px}
.row.fe{background:#FFF3B0}
.row .ft{display:inline-block;margin-left:8px;background:var(--ink);color:var(--sig);font:600 10px var(--mono);padding:2px 6px;vertical-align:2px}
.row:hover{background:var(--ink);color:var(--paper)}.row:hover .no,.row:hover .ti em{color:var(--sig)}.row:hover .lo{color:#d8d2c4}.row:hover .go{opacity:1;transform:none;color:var(--sig)}
.row .ag.new{color:var(--up)}.row:hover .ag.new{color:var(--sig)}
.more{display:flex;justify-content:space-between;align-items:center;padding:18px 0}

/* aside blocks */
.box{border:2px solid var(--ink);background:var(--paper);box-shadow:6px 6px 0 var(--ink)}
.box .hd{display:flex;justify-content:space-between;padding:10px 14px;border-bottom:2px solid var(--ink)}
.box .bd{padding:18px 16px}
.box.sheet{background:var(--sig)}
.box.sheet h3{font:900 46px/.86 var(--disp);text-transform:uppercase;margin:0 0 12px}
.box.sheet p{margin:0 0 16px;font-size:15px}.box.sheet p.fine{font-size:11px;margin:10px 0 0}
.sub{display:flex;border:2px solid var(--ink);background:#fff}
.sub input{flex:1;min-width:0;border:0;outline:0;padding:13px 12px;font:500 15px var(--body);background:transparent}
.sub button{border:0;border-left:2px solid var(--ink);background:var(--ink);color:var(--sig);font:600 12px var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:0 14px;cursor:pointer}.sub button:hover{background:#000;color:#fff}
.fine{font:500 11px/1.4 var(--mono);letter-spacing:.04em;text-transform:uppercase;margin:10px 0 0;color:var(--ink2)}
.bars a{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:4px 8px;align-items:baseline;padding:9px 0;border-bottom:1px dashed rgba(17,17,17,.3)}
.bars a:last-child{border-bottom:0}.bars a .no{font:500 11px var(--mono);color:var(--mute)}.bars a b{font:600 14.5px var(--body)}.bars a em{font:600 13px var(--mono);font-style:normal}
.bars a i{grid-column:2/-1;height:8px;background:repeating-linear-gradient(90deg,var(--ink) 0 6px,transparent 6px 8px);width:var(--w)}
.bars a:hover b{background:var(--sig)}
.report-chart{max-width:760px;margin:20px 0 0;padding:0;list-style:none}
.report-chart li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;padding:8px 0}
.report-chart i{grid-column:1/-1;height:9px;background:var(--ink);width:var(--w)}
.leader a{display:flex;gap:8px;align-items:baseline;padding:6px 0;font-size:14.5px}.leader a:after{content:"";order:2;flex:1;border-bottom:1px dotted var(--ink);transform:translateY(-4px)}
.leader a.btn{display:inline-flex;padding:10px 14px}.leader a.btn:after{display:none}.leader a span{order:3;font:600 12.5px var(--mono)}.leader a:hover{color:var(--down)}

/* page heads */
.ph{border-bottom:2px solid var(--ink);padding:40px 0 26px}
.ph h1{font:900 clamp(56px,8vw,120px)/.86 var(--disp);text-transform:uppercase;margin:12px 0 14px}
.ph h1 .serif{font-size:.75em}
.ph p{max-width:720px;font-size:18px;margin:0;color:var(--ink2)}
.facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-bottom:2px solid var(--ink)}
.facts div{padding:16px 18px;border-right:1px solid var(--ink)}.facts div:last-child{border-right:0}.facts b{display:block;font:700 19px/1.25 var(--body);margin-top:6px}
.up{color:var(--up)}.down{color:var(--down)}

/* job article */
.article{padding:32px 36px 40px 0}
.job-head,.job-detail{overflow-wrap:anywhere}
.job-head .ph h1{font-size:clamp(46px,6vw,96px)}
.article .desc{font-size:16.5px;line-height:1.7;max-width:70ch;color:var(--ink2)}
.desc h1,.desc h2,.desc h3,.desc h4{font:800 26px/1 var(--disp);text-transform:uppercase;color:var(--ink);margin:30px 0 10px;letter-spacing:.01em}
.desc p:empty,.desc br+br{display:none}.desc p{margin:10px 0}.desc li{margin:5px 0}.desc ul,.desc ol{padding-inline-start:20px}.desc li::marker{color:var(--ink)}
.desc a{text-decoration:underline;text-decoration-color:var(--sig);text-decoration-thickness:3px}
.desc>*:first-child{margin-top:0}
.applybar{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:0 0 30px}

/* tables */
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:13px 10px;border-bottom:1px solid rgba(17,17,17,.22)}
.table-scroll{max-width:100%;overflow-x:auto}.table-scroll:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
th{font:500 11px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mute);border-bottom:2px solid var(--ink)}
td{font-size:15px}td.n,th.n{text-align:right;font-family:var(--mono);font-variant-numeric:tabular-nums}td .no{font:500 12px var(--mono);color:var(--mute)}
tbody tr:hover{background:var(--ink);color:var(--paper)}tbody tr:hover .no{color:var(--sig)}tbody tr:hover .up,tbody tr:hover .down{color:var(--sig)}
td .bar{display:inline-block;height:9px;background:repeating-linear-gradient(90deg,currentColor 0 6px,transparent 6px 8px);vertical-align:middle}
td a.tool{font-weight:600;text-decoration:underline;text-decoration-color:var(--sig);text-decoration-thickness:3px;text-underline-offset:2px}
td a.see{font:500 12px var(--mono);text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}td a.see:hover{color:var(--sig)}
.disc{margin:22px 0 6px;color:var(--mute);text-transform:none;letter-spacing:.02em;line-height:1.5}
.method{max-width:760px;font-size:15px;color:var(--ink2)}.method p{margin:12px 0}

/* newsletter hero */
.nlhero{background:var(--sig);border-bottom:2px solid var(--ink)}
.nlhero .wrap{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:40px;padding:50px 28px 54px;align-items:end}
.nlhero h1{font:900 clamp(66px,9vw,148px)/.84 var(--disp);text-transform:uppercase;margin:14px 0 0}
.nlhero .sub{box-shadow:6px 6px 0 var(--ink)}.nlhero .sub input{padding:18px 16px;font-size:17px}.nlhero .sub button{padding:0 22px;font-size:13px}
.issue{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-bottom:2px solid var(--ink)}
.issue.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.issue div{padding:26px 22px 30px;border-right:1px solid var(--ink)}.issue div:last-child{border-right:0}
.issue b{display:block;font:900 64px/.8 var(--disp);color:var(--ink)}.issue h3{font:800 26px/1 var(--disp);text-transform:uppercase;margin:16px 0 10px}.issue p{margin:0;color:var(--ink2);font-size:15px}

/* notes */
.note{max-width:760px;margin:60px auto;text-align:left}
.note h1{font:900 clamp(64px,9vw,130px)/.84 var(--disp);text-transform:uppercase;margin:12px 0 18px}
.note p{font-size:19px;color:var(--ink2);max-width:620px}
.btns{display:flex;gap:14px;flex-wrap:wrap;margin-top:26px}

/* footer */
footer{background:var(--ink);color:#bdb6a6;margin-top:60px;overflow:hidden}
footer .wrap{padding:36px 28px 0}
footer .cols3{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:30px;padding-bottom:30px;border-bottom:1px solid #3a3731}
footer h4{color:var(--sig);margin:0 0 10px}footer p{margin:0;font-size:14px;max-width:460px}footer li{list-style:none;margin:6px 0;font-size:14px}footer ul{margin:0;padding:0}footer a:hover{color:var(--sig)}
footer .giant{font:900 min(19.5vw,292px)/.78 var(--disp);color:var(--sig);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap;margin:24px 0 -0.06em;user-select:none}

@media(max-width:1060px){.row{grid-template-columns:44px minmax(0,1fr) 140px 46px 20px}.row .ca{display:none}.cols{grid-template-columns:minmax(0,1fr)}.cols>.left{padding-right:0;border-right:0}.cols>aside{padding-left:0}aside{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:28px}aside>*{margin-top:28px}}
@media(max-width:920px){
.mast .wrap{position:relative;gap:12px;flex-wrap:nowrap}
.mast .brand{min-width:0}.brand .mark{flex-shrink:0}
.mast .desktop-nav{display:none}
.mobile-nav{display:block;flex:none}
.mobile-nav summary{list-style:none;display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 10px;border:2px solid var(--ink);background:var(--sig);color:var(--ink);cursor:pointer}
.mobile-nav summary::-webkit-details-marker{display:none}
.mobile-nav summary svg{width:18px;height:18px;flex:none}
.mobile-nav .close-icon,.mobile-nav[open] .menu-icon{display:none}
.mobile-nav[open] .close-icon{display:block}
.mobile-nav nav.main{display:none}
.mobile-nav[open] nav.main{position:absolute;z-index:30;top:100%;inset-inline:0;display:grid;gap:0;max-height:70dvh;overflow:auto;padding:8px 16px 14px;background:var(--paper);border-block:2px solid var(--ink);box-shadow:0 6px 0 rgba(17,17,17,.15)}
.mobile-nav nav.main a.nl{display:flex;align-items:center;gap:8px;min-height:44px;border-bottom:1px solid rgba(17,17,17,.22);border-radius:0}
.mobile-nav nav.main a.btn{min-height:44px;justify-self:start;margin-top:10px}
.mobile-nav :focus-visible{outline:2px solid var(--ink);outline-offset:2px}
}
@media(max-width:860px){.hero{grid-template-columns:minmax(0,1fr)}.hero .lead{padding-right:0;border-right:0;border-bottom:1px solid var(--ink)}.ledger-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.ledger-stats div{padding-left:0;padding-right:12px}.ledger-stats div.sub-cell,.ledger-stats div:last-child{grid-column:1/-1}.ledger-stats div.sub-cell{padding:18px 12px 16px}
.filters{grid-template-columns:1fr 1fr}.filters input{grid-column:1/-1;border-right:0;border-bottom:1px solid var(--ink)}.filters select:nth-child(3){border-right:1px solid var(--ink)}.filters select:last-child{grid-column:1/-1;border-top:1px solid var(--ink)}
.facts,.issue{grid-template-columns:repeat(2,minmax(0,1fr))}.facts div:nth-child(2),.issue div:nth-child(2){border-right:0}.facts div:nth-child(-n+2),.issue div:nth-child(-n+2){border-bottom:1px solid var(--ink)}
.nlhero .wrap{grid-template-columns:minmax(0,1fr)}footer .cols3{grid-template-columns:1fr}.article{padding-right:0}}
@media(max-width:600px){
.wrap{padding:0 16px}.strip .wrap,.mast .wrap{padding-left:16px;padding-right:16px}.strip .wrap{gap:6px 16px}.mast .wrap{padding-block:12px}
.row{grid-template-columns:26px minmax(0,1fr) auto;gap:5px 8px;align-items:start}.row .go{display:none}.row .ti,.row .lo{overflow-wrap:anywhere}
.row .lo{grid-column:2/-1;grid-row:2}.row .ag{grid-column:3;grid-row:1}
.brand{gap:8px}.brand b{font-size:28px}.brand small{font-size:10px}.brand .mark{width:36px;height:36px}.sec h2{font-size:34px}
.hero .lead{padding-block:28px}.hero h1{font-size:clamp(48px,12vw,72px);overflow-wrap:anywhere}
.ledger-stats div{flex-direction:column-reverse;align-items:flex-start;justify-content:flex-end;gap:8px;padding:14px 10px}.ledger-stats span{text-align:left}
.search input{padding:14px 10px;font-size:16px}.search button,.nlhero .sub button{padding-inline:12px}
.filters{position:static}.filters select{padding-left:8px;padding-right:24px;font-size:12px;background-position:calc(100% - 14px) 50%,calc(100% - 9px) 50%}
.more{gap:12px;flex-wrap:wrap}.more .btn{min-height:44px}
.ph h1,.nlhero h1,.note h1{font-size:clamp(44px,11vw,64px);overflow-wrap:anywhere}
.nlhero .wrap{padding:28px 16px 36px;gap:22px}
.issue>div{padding:18px 12px}.issue.three{grid-template-columns:minmax(0,1fr)}.issue.three>div{border-right:0}.issue.three>div:not(:last-child){border-bottom:1px solid var(--ink)}
.table-scroll :is(th,td){padding:10px 6px;overflow-wrap:anywhere}
.rank-table tr>:nth-child(4),.hiring-table tr>:nth-child(3){display:none}
.job-head .ph{padding:24px 0 18px}.job-head .ph h1{font-size:clamp(34px,9vw,46px);line-height:.97}
.job-head .facts>div{padding:12px 10px}.job-head .facts b{font-size:16px}
.job-detail .article{padding-block:24px 12px}.job-detail .applybar{gap:10px;margin-bottom:24px}
.job-detail .applybar .btn{width:100%;min-height:48px;justify-content:center;text-align:center;line-height:1.35}
.job-detail aside{gap:20px}.job-detail aside>*{margin-top:0}
.sub input,.filters input{font-size:16px}.sub button{min-height:44px}
}
@media(prefers-reduced-motion:reduce){.ticker .tape,.rise>*{animation:none;opacity:1;transform:none}}
` + ARTICLE_CSS;
const CSS_VERSION = createHash('sha256').update(CSS).digest('hex').slice(0, 10);

// Security policy as meta tags (GitHub Pages can't send headers). Allows only the services the site uses:
// Google Analytics/Tag Manager, Microsoft Clarity, Google Fonts, YouTube thumbnails + nocookie embeds, Kit form posts.
// 'unsafe-inline' scripts are still needed for the small inline scripts and the YouTube thumbnail fallback.
const CSP = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://*.clarity.ms",
    "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.clarity.ms https://c.bing.com",
    "img-src 'self' data: https://i.ytimg.com https://*.google-analytics.com https://*.googletagmanager.com https://*.clarity.ms https://c.bing.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    'frame-src https://www.youtube-nocookie.com',
    "form-action 'self' https://app.kit.com https://*.kit.com https://*.convertkit.com",
    "base-uri 'self'",
    "object-src 'none'",
    'upgrade-insecure-requests',
].join('; ');
const CSP_META = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="strict-origin-when-cross-origin">`;
const scrollTable = (label, table) => `<div class="table-scroll" role="region" aria-label="${esc(label)}" tabindex="0">${table}</div>`;
const MONTHLY_PATH = '/monthly-hiring-report.html';
const MONTHLY_CSV = '/data/monthly-hiring-report.csv';
const utcDate = (date) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));

function layout({ cfg, title, description, path, body, jsonLd, hero = '', ticker = '', ogType = 'website', ogImage = '', extraHead = '' }) {
    const canonical = url(cfg.siteUrl, path);
    const navLinks = `<a class="nl" href="/"><i aria-hidden="true">01</i>Jobs</a><a class="nl" href="/companies/"><i aria-hidden="true">02</i>Companies</a><a class="nl" href="/hiring-index.html"><i aria-hidden="true">03</i>Hiring index</a><a class="nl" href="/tools/"><i aria-hidden="true">04</i>Tools</a><a class="nl" href="/articles/"><i aria-hidden="true">05</i>Analysis</a><a class="nl" href="/newsletter.html"><i aria-hidden="true">06</i>Newsletter</a><a class="btn sm" href="/post-a-job.html">Post a job</a>`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${CSP_META}
<title>${esc(title)}</title>${/\/(thanks|welcome|404)\.html$/.test(path) ? '<meta name="robots" content="noindex">' : ''}<meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="${ogType}"><meta property="og:image" content="${esc(ogImage || url(cfg.siteUrl, '/og.png'))}"><meta property="og:site_name" content="Hit Margin"><meta name="twitter:card" content="summary_large_image">${extraHead}
<meta name="theme-color" content="#FFD400"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/logo-512.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="/styles.css?v=${CSS_VERSION}">${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}${analyticsHead(cfg)}
</head><body>
<div class="strip k"><div class="wrap"><span><span id="local-date"></span><b>Refreshed daily</b> from studio career pages</span><a href="/newsletter.html">Hit Margin Weekly, free every Tuesday →</a></div></div>
<script>(()=>{const label=document.getElementById('local-date');const format=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});const update=()=>{const date=format.format(new Date())+' · ';if(label.textContent!==date)label.textContent=date};update();addEventListener('pageshow',update);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});setInterval(update,30000)})();</script>
<header class="mast"><div class="wrap"><a class="brand" href="/" aria-label="Hit Margin Jobs home">${MARK()}<span><b>Hit Margin</b><small class="k">Jobs · Games &amp; Entertainment</small></span></a>
<nav class="main desktop-nav k" aria-label="Primary">${navLinks}</nav>
<details class="mobile-nav"><summary class="k"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path class="menu-icon" d="M3 6h18M3 12h18M3 18h18"/><path class="close-icon" d="m5 5 14 14M19 5 5 19"/></svg>Menu</summary><nav class="main k" aria-label="Primary">${navLinks}</nav></details></div></header>
${ticker}${hero}
<main><div class="wrap">${body}</div></main>
<footer><div class="wrap"><div class="cols3"><div><h4 class="k">About the board</h4><p>Hit Margin Jobs lists openings published on games and entertainment companies' own career pages, refreshed daily. We don't repost from aggregators, and you always apply on the employer's site.</p></div>
<div><h4 class="k">Browse</h4><ul><li><a href="/">Latest jobs</a></li><li><a href="/companies/">Companies</a></li><li><a href="/hiring-index.html">Hiring index</a></li><li><a href="/tools/">Tools studios ask for</a></li><li><a href="/articles/">Analysis</a></li></ul></div>
<div><h4 class="k">Hit Margin</h4><ul><li><a href="/newsletter.html">The newsletter</a></li><li><a href="${esc(cfg.youtubeSubscribeUrl ?? cfg.youtubeChannelUrl)}" rel="noopener">Subscribe on YouTube</a></li><li><a href="/post-a-job.html">Feature a job</a></li><li><a href="/about.html">About &amp; methods</a></li></ul></div></div>
<div class="giant" aria-hidden="true">Hit Margin</div></div></footer>
</body></html>`;
}

// Native Kit form: posts straight to Kit, which redirects to /thanks.html (set in the Kit form settings).
function subscribeForm(cfg, loc = '') {
    if (!cfg.kitFormId) return '<a class="btn" href="/newsletter.html">Get it free</a>';
    return `<form class="sub"${loc ? ` data-loc="${esc(loc)}"` : ''} action="https://app.kit.com/forms/${cfg.kitFormId}/subscriptions" method="post">
<input type="email" name="email_address" placeholder="you@email.com" aria-label="Email address" required autocomplete="email"><button type="submit">Subscribe</button></form>
<p class="fine">Free · One email a week · Unsubscribe in one click</p>`;
}

function sheetBox(cfg, title = 'The weekly sheet') {
    return `<div class="box sheet"><div class="hd k"><span>Newsletter</span><span>Free · Tue</span></div><div class="bd"><h3>${esc(title)}</h3><p>Who got paid, who got cut and who's hiring in games and entertainment. Five minutes, every figure sourced.</p>${subscribeForm(cfg)}</div></div>`;
}

function jobRow(j, i) {
    const loc = parseLocation(j.location, j.workplace);
    const age = ageShort(j.postedAt);
    return `<a class="row${j.featured ? ' fe' : ''}" href="${jobPath(j)}"><span class="no">${pad(i)}</span><span class="ti"><b>${esc(j.title)}${j.featured ? '<span class="ft">Featured</span>' : ''}</b><em>${esc(j.company)}</em></span><span class="lo">${esc(j.location)}${loc.remote ? '<span class="rm">Remote</span>' : ''}</span><span class="ca">${esc(j.category)}</span><span class="ag${age === 'NEW' ? ' new' : ''}">${age}</span><span class="go">→</span></a>`;
}

function tickerHtml(index, nameToSlug) {
    const rows = [...(index.rows ?? [])].sort((a, b) => b.open - a.open).slice(0, 24);
    if (!rows.length) return '';
    const item = (r) => {
        const arrow = r.net == null ? '' : r.net > 0 ? `<span class="up">▲${r.net}</span>` : r.net < 0 ? `<span class="down">▼${Math.abs(r.net)}</span>` : '<span>■0</span>';
        return `<a href="${companyPath(r.companySlug)}"><b>${esc(r.company)}</b> ${n(r.open)} open ${arrow}</a>`;
    };
    const run = rows.map(item).join('');
    return `<div class="ticker" aria-label="Open roles by company"><div class="tape">${run}${run}</div></div>`;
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
    const ld = {
        '@context': 'https://schema.org/',
        '@type': 'JobPosting',
        title: j.title,
        description: j.descriptionHtml,
        datePosted: sourceDate(j.postedAt) ?? undefined,
        validThrough: sourceDate(j.validThrough) ?? undefined,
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
export function jobMarkupOk(j, now = new Date()) {
    const posted = sourceDate(j.postedAt);
    return Boolean(posted && Date.parse(posted) <= now.getTime() && jobIsOpen(j, now)
        && plainText(j.descriptionHtml).trim() && httpUrl(j.url) !== '#' && parseLocation(j.location, j.workplace).country);
}

export function buildSite({ jobs, companies, index, cfg, outDir, articles = [], history = [], now = new Date() }) {
    jobs = jobs.filter((job) => jobIsOpen(job, now));
    // Article lookups used to cross-link the board with the analysis section.
    const toolGuide = new Map(articles.filter((a) => a.type === 'tool').flatMap((a) => a.tools.slice(0, 1).map((t) => [t, a])));
    const articlesWhere = (pred, k = 4) => articles.filter(pred).slice(0, k);
    rmSync(outDir, { recursive: true, force: true });
    const pages = [];
    const modified = new Map(articles.map((a) => [articlePath(a.slug), a.updated]));
    modified.set('/hiring-index.html', index.date);
    // Project sites live under a subpath (e.g. /hit-margin-weekly); prefix every root-relative link.
    const base = new URL(cfg.siteUrl).pathname.replace(/\/$/, '');
    const rebase = (html) => (base ? html.replace(/(href|src|action)="\/(?!\/)/g, `$1="${base}/`).replace(/fetch\('\//g, `fetch('${base}/`) : html);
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
    // Paid featured listings stay pinned above everything else, then newest first.
    const byPinThenDate = (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || Date.parse(b.postedAt ?? 0) - Date.parse(a.postedAt ?? 0);
    const sorted = [...jobs].sort(byPinThenDate);
    const categories = [...new Set(jobs.map((j) => j.category))].sort();
    const catCount = Object.fromEntries(categories.map((c) => [c, jobs.filter((j) => j.category === c).length]));
    const remoteCount = jobs.filter((j) => parseLocation(j.location, j.workplace).remote).length;
    const newThisWeek = jobs.filter((j) => j.postedAt && Date.now() - Date.parse(j.postedAt) < 7 * 864e5).length;
    const topCompanies = [...bySlug.entries()].sort((a, b) => b[1].length - a[1].length);
    const maxOpen = topCompanies[0]?.[1].length ?? 1;
    const ticker = tickerHtml(index);
    const rowBySlug = Object.fromEntries((index.rows ?? []).map((r) => [r.companySlug, r]));
    const toolStats = computeToolStats(jobs, { minMentions: 3 });
    const guideNames = new Map(TOOLS.map((tool) => [tool.id, tool.name]));
    const report = monthlyHiring(history, now);
    const snapshotCovers = (date, slug) => {
        const snapshot = history.find((s) => s.date === date);
        return snapshot?.coverage?.includes(slug) ?? snapshot?.jobs.some((j) => j.c === slug);
    };
    const companyChange = (slug) => snapshotCovers(index.date, slug) && snapshotCovers(index.comparedTo, slug) ? rowBySlug[slug] : undefined;
    let withMarkup = 0;

    const barsBox = `<div class="box"><div class="hd k"><span>Most open roles</span><a href="/hiring-index.html">Full index →</a></div><div class="bd bars">${topCompanies.slice(0, 8).map(([slug, list], i) => `<a href="${companyPath(slug)}"><span class="no">${String(i + 1).padStart(2, '0')}</span><b>${esc(list[0].company)}</b><em>${list.length}</em><i style="--w:${Math.max(6, Math.round((list.length / maxOpen) * 100))}%"></i></a>`).join('')}</div></div>`;
    const catBox = `<div class="box"><div class="hd k"><span>Departments</span><span>${categories.length}</span></div><div class="bd leader">${[...categories].sort((a, b) => catCount[b] - catCount[a]).map((c) => `<a href="${categoryPath(c)}">${esc(c)}<span>${catCount[c]}</span></a>`).join('')}</div></div>`;
    const hireBox = `<div class="box"><div class="hd k"><span>For employers</span><span>$${cfg.featuredJobPriceUsd}</span></div><div class="bd"><p style="margin:0 0 16px">Pin a role to the top of the board for 30 days and put it in the Tuesday newsletter.</p><a class="btn sm ink" href="/post-a-job.html">Feature a job →</a></div></div>`;

    // ---- Home -------------------------------------------------------------------------
    const hero = `<section class="wrap"><div class="hero"><div class="lead rise"><span class="k">The job board for the business of play · Est. 2026</span>
<h1>Who's <span class="hl">hiring</span><span class="serif">in games &amp; entertainment</span>this week.</h1>
<p class="dek">${n(jobs.length)} open roles at ${bySlug.size} studios, publishers, streamers and media companies, pulled straight from their own career pages every day, ${n(remoteCount)} of them remote-friendly. Nothing reposted, nothing behind a paywall.</p>
<form class="search" id="hform"><input id="hq" placeholder="Try animator, Riot, producer or remote" aria-label="Search jobs"><button type="submit">Search →</button></form>
<div class="pop"><span class="k">Popular</span>${['Engineering', 'Art & Animation', 'Game & Product Design', 'Marketing & Community'].filter((c) => categories.includes(c)).map((c) => `<a href="${categoryPath(c)}">${esc(c)}</a>`).join('')}</div></div>
<div class="ledger-stats rise"><div class="yel sub-cell"><span class="k">Hit Margin Weekly · Free every Tuesday</span><p>Who got paid, who got cut and who's hiring in games and entertainment. Five minutes, every figure sourced.</p>${subscribeForm(cfg, 'home-hero')}</div><div><span class="k">Open roles</span><b>${n(jobs.length)}</b></div><div><span class="k">Companies tracked</span><b>${bySlug.size}</b></div><div><span class="k">Posted in the last 7 days</span><b>${n(newThisWeek)}</b></div></div></div></section>`;
    const filters = `<div class="filters"><input id="q" placeholder="Filter by title, company or city" aria-label="Filter"><select id="cat" aria-label="Category"><option value="">All departments</option>${categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
<select id="sec" aria-label="Sector"><option value="">All sectors</option><option value="games">Games</option><option value="entertainment">Film, TV &amp; music</option></select>
<select id="rem" aria-label="Remote"><option value="">Any location</option><option value="1">Remote only</option></select></div>`;
    const homeBody = `<div class="cols"><section class="left" id="jobs"><div class="sec"><h2>Latest <em>openings</em></h2><span class="k" id="count">${n(jobs.length)} roles</span></div>${filters}
<div class="rows" id="list">${sorted.slice(0, 60).map((j, i) => jobRow(j, i + 1)).join('')}</div>
<div class="more"><span class="k" id="more">Showing the 60 newest of ${n(jobs.length)}</span><a class="btn sm paper" href="#jobs" id="top">Back to top ↑</a></div></section>
<aside>${sheetBox(cfg)}${articlesBox('Latest analysis', articles.slice(0, 4), esc)}${barsBox}${catBox}${hireBox}</aside></div>
<script>
const idx=fetch('/jobs-index.json').then(r=>r.json());const $=id=>document.getElementById(id);
function e(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function row(j,i){return '<a class="row'+(j.f?' fe':'')+'" href="'+j.p+'"><span class="no">'+String(i+1).padStart(3,'0')+'</span><span class="ti"><b>'+e(j.t)+(j.f?'<span class="ft">Featured</span>':'')+'</b><em>'+e(j.c)+'</em></span><span class="lo">'+e(j.l)+(j.r?'<span class="rm">Remote</span>':'')+'</span><span class="ca">'+e(j.k)+'</span><span class="ag'+(j.a==='NEW'?' new':'')+'">'+e(j.a)+'</span><span class="go">→</span></a>'}
function render(rows){$('list').innerHTML=rows.slice(0,200).map(row).join('')||'<p class="k" style="padding:30px 0">No matching jobs. Try a broader search.</p>';$('count').textContent=rows.length.toLocaleString('en-US')+' roles';$('more').textContent=rows.length>200?'Showing 200 of '+rows.length.toLocaleString('en-US')+'. Narrow your search.':'Showing all '+rows.length.toLocaleString('en-US')}
async function run(){const all=await idx;const q=$('q').value.toLowerCase().trim(),c=$('cat').value,s=$('sec').value,r=$('rem').value;render(all.filter(j=>(!q||(j.t+' '+j.c+' '+j.l).toLowerCase().includes(q))&&(!c||j.k===c)&&(!s||j.s===s)&&(!r||j.r)))}
['q','cat','sec','rem'].forEach(id=>$(id).addEventListener(id==='q'?'input':'change',run));
$('hform').addEventListener('submit',ev=>{ev.preventDefault();const v=$('hq').value.trim();if(/^remote$/i.test(v)){$('rem').value='1';$('q').value=''}else $('q').value=v;run();$('jobs').scrollIntoView({behavior:'smooth'})});
</script>`;
    const homeVerification = cfg.impactSiteVerification ? `<meta name="impact-site-verification" value="${esc(cfg.impactSiteVerification)}">` : '';
    write('/', layout({ cfg, title: 'Games & Entertainment Jobs: Studios, Publishers, Streamers | Hit Margin Jobs', description: `${jobs.length} open jobs at ${bySlug.size} game studios and entertainment companies, from their own career pages. Updated daily.`, path: '/', body: homeBody, hero, ticker, extraHead: homeVerification }));
    writeFileSync(`${outDir}/jobs-index.json`, JSON.stringify(sorted.map((j) => {
        const loc = parseLocation(j.location, j.workplace);
        return { t: j.title, c: j.company, l: j.location, k: j.category, s: j.sector, r: loc.remote ? 1 : 0, a: ageShort(j.postedAt), p: base + jobPath(j), ...(j.featured ? { f: 1 } : {}) };
    })));

    // ---- Job pages --------------------------------------------------------------------
    for (const j of jobs) {
        const loc = parseLocation(j.location, j.workplace);
        const ok = jobMarkupOk(j, now);
        if (ok) withMarkup++;
        const more = (bySlug.get(j.companySlug) ?? []).filter((x) => x.id !== j.id).slice(0, 6);
        const guides = (toolStats.jobTools.get(j.id) ?? []).filter((id) => toolGuide.has(id)).slice(0, 3);
        const salary = j.salaryText ?? (j.salary?.min ? `${j.salary.currency} ${j.salary.min.toLocaleString('en-US')}${j.salary.max ? `–${j.salary.max.toLocaleString('en-US')}` : ''}${j.salary.interval ? ` ${j.salary.interval}` : ''}` : '');
        const apply = `<a class="btn" href="${esc(httpUrl(j.url))}" rel="${j.featured ? 'sponsored nofollow noopener' : 'nofollow noopener'}" target="_blank" data-apply="1" data-company="${esc(j.company)}" data-category="${esc(j.category ?? '')}" data-featured="${j.featured ? 'yes' : 'no'}">Apply on ${esc(j.company)}'s site →</a>`;
        const hero = `<section class="wrap job-head"><div class="ph rise"><span class="k"><a href="${companyPath(j.companySlug)}" style="text-decoration:underline">${esc(j.company)}</a> · ${esc(j.category)}</span><h1>${esc(j.title)}</h1></div>
<div class="facts"><div><span class="k">Location</span><b>${esc(j.location)}${loc.remote ? ' · Remote' : ''}</b></div><div><span class="k">Posted</span><b>${esc(fmtDate(j.postedAt) || 'Recently')}</b></div><div><span class="k">Type</span><b>${esc(j.employmentType || 'See listing')}</b></div><div><span class="k">Pay</span><b>${esc(salary || 'Not listed')}</b></div></div></section>`;
        const body = `<div class="cols job-detail"><article class="left article"><div class="applybar">${apply}<span class="k">Opens the employer's own careers page</span></div>
<div class="desc">${j.descriptionHtml || '<p>See the full description on the employer\'s site.</p>'}</div><div class="applybar" style="margin-top:34px">${apply}</div></article>
<aside>${sheetBox(cfg)}${guides.length ? `<div class="box"><div class="hd k"><span>Tools named in this job</span></div><div class="bd alist">${guides.map((id) => `<a href="${articlePath(toolGuide.get(id).slug)}">${esc(guideNames.get(id))} jobs &amp; learning guide →</a>`).join('')}</div></div>` : ''}${more.length ? `<div class="box"><div class="hd k"><span>More at ${esc(j.company)}</span><span>${bySlug.get(j.companySlug).length}</span></div><div class="bd leader">${more.map((m) => `<a href="${jobPath(m)}">${esc(m.title)}<span>${ageShort(m.postedAt)}</span></a>`).join('')}<p style="margin:14px 0 0"><a class="btn sm paper" href="${companyPath(j.companySlug)}">All ${bySlug.get(j.companySlug).length} jobs →</a></p></div></div>` : ''}</aside></div>`;
        const path = jobPath(j);
        modified.set(path, jobLastModified(j, now));
        write(path, layout({
            cfg,
            title: `${j.title} at ${j.company} (${loc.locality ?? j.location}) | Hit Margin Jobs`,
            description: `${j.company} is hiring: ${j.title}, ${j.location}. ${plainText(j.descriptionHtml, 120)}`,
            path,
            body,
            hero,
            jsonLd: ok ? jobPostingLd(j, cfg) : null,
        }));
    }

    // ---- Company pages ----------------------------------------------------------------
    for (const [slug, list] of bySlug) {
        const c = list[0];
        const r = companyChange(slug);
        const cats = Object.entries(list.reduce((a, j) => ((a[j.category] = (a[j.category] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
        const remote = list.filter((j) => parseLocation(j.location, j.workplace).remote).length;
        const change = r?.net != null ? `<b class="${r.net >= 0 ? 'up' : 'down'}">${r.net > 0 ? '+' : ''}${r.net} openings</b>` : '<b>No comparison yet</b>';
        const first = cats[0];
        const mix = first && first[0] !== 'Other' ? ` <a href="${categoryPath(first[0])}" style="text-decoration:underline">${esc(first[0])}</a> accounts for ${n(first[1])} (${Math.round(first[1] / list.length * 100)}%).` : '';
        const hero = `<section class="wrap job-head"><div class="ph rise"><span class="k">${c.sector === 'games' ? 'Games' : 'Entertainment'} · <a href="https://${esc(c.companySite)}" rel="nofollow noopener" style="text-decoration:underline">${esc(c.companySite)}</a></span><h1>${esc(c.company)} <span class="serif">jobs</span></h1><p>${n(list.length)} open ${list.length === 1 ? 'role' : 'roles'} from ${esc(c.company)}’s careers site.${mix}</p></div>
<div class="facts"><div><span class="k">Open roles</span><b>${list.length}</b></div><div><span class="k">Week change</span>${change}</div><div><span class="k">Remote-friendly</span><b>${remote}</b></div><div><span class="k">Biggest department</span><b>${esc(cats[0]?.[0] ?? '')}</b></div></div></section>`;
        const trend = r?.net != null && sourceDate(index.comparedTo) && sourceDate(index.date)
            ? `<p class="disc k">${n(r.open)} open postings on ${esc(utcDate(index.date))}, versus ${n(r.prevOpen)} on ${esc(utcDate(index.comparedTo))}. Separately, ${n(r.added)} appeared and ${n(r.closed)} came off the board between snapshots.</p>` : '';
        const body = `<div class="cols"><section class="left">${trend}<div class="sec"><h2>Open <em>roles</em></h2><span class="k">${list.length} listed</span></div><div class="rows">${[...list].sort(byPinThenDate).map((j, i) => jobRow(j, i + 1)).join('')}</div></section>
<aside>${sheetBox(cfg)}${articlesBox(`About ${c.company}`, articlesWhere((a) => a.company === slug, 3), esc)}<div class="box"><div class="hd k"><span>By department</span><span>${cats.length}</span></div><div class="bd leader">${cats.map(([k, cnt]) => `<a href="${categoryPath(k)}">${esc(k)}<span>${cnt}</span></a>`).join('')}</div></div></aside></div>`;
        write(companyPath(slug), layout({ cfg, title: `${c.company} Jobs (${list.length} open roles) | Hit Margin Jobs`, description: `${list.length} open jobs at ${c.company}, updated daily from ${c.company}'s career page. ${cats.slice(0, 3).map(([k, cnt]) => `${k}: ${cnt}`).join(', ')}.`, path: companyPath(slug), body, hero, ticker }));
    }
    const companyRows = topCompanies.map(([slug, list], i) => { const r = companyChange(slug); return `<tr><td><span class="no">${String(i + 1).padStart(2, '0')}</span></td><td><a href="${companyPath(slug)}"><b>${esc(list[0].company)}</b></a></td><td class="k">${list[0].sector === 'games' ? 'Games' : 'Entertainment'}</td><td style="width:32%"><span class="bar" style="width:${Math.max(4, Math.round((list.length / maxOpen) * 100))}%"></span></td><td class="n">${list.length}</td><td class="n">${r?.net == null ? '–' : `<span class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</span>`}</td></tr>`; }).join('');
    write('/companies/', layout({ cfg, title: 'Game Studios & Entertainment Companies Hiring Now | Hit Margin Jobs', description: `${bySlug.size} games and entertainment companies and their open roles, updated daily.`, path: '/companies/', ticker,
        hero: `<section class="wrap"><div class="ph rise"><span class="k">Directory · ${bySlug.size} companies</span><h1>Who's <span class="serif">on the</span> board</h1><p>Every studio, publisher, streamer and media company we track, ranked by open roles.</p></div></section>`,
        body: scrollTable('Companies ranked by open roles', `<table class="rank-table"><thead><tr><th>#</th><th>Company</th><th>Sector</th><th>Share of roles</th><th class="n">Open</th><th class="n">Week</th></tr></thead><tbody>${companyRows}</tbody></table>`) }));

    // ---- Tool counts (feed the category asides and the /tools/ pages) -------------------
    const toolCats = categories
        .filter((c) => c !== 'Other')
        .filter((c) => toolStats.byCategory[c].total >= 25 && toolStats.byCategory[c].tools.length >= 5)
        .sort((a, b) => toolStats.byCategory[b].total - toolStats.byCategory[a].total);
    const toolsBox = (cat) => {
        const s = toolStats.byCategory[cat];
        if (!toolCats.includes(cat)) return '';
        const top = s.tools.slice(0, 5);
        return `<div class="box"><div class="hd k"><span>Tools this department asks for</span><span>Top 5</span></div><div class="bd"><div class="bars">${top.map((r, i) => `<a href="${toolsPath(cat)}"><span class="no">${String(i + 1).padStart(2, '0')}</span><b>${esc(r.tool.name)}</b><em>${Math.round(r.pct)}%</em><i style="--w:${Math.max(6, Math.round((r.count / top[0].count) * 100))}%"></i></a>`).join('')}</div><p style="margin:14px 0 0"><a class="btn sm paper" href="${toolsPath(cat)}">Full tools ranking →</a></p></div></div>`;
    };

    // ---- Category pages ---------------------------------------------------------------
    for (const cat of categories) {
        const list = sorted.filter((j) => j.category === cat);
        const comps = new Set(list.map((j) => j.companySlug)).size;
        write(categoryPath(cat), layout({ cfg, title: `${cat} Jobs in Games & Entertainment (${list.length}) | Hit Margin Jobs`, description: `${list.length} ${cat.toLowerCase()} jobs at game studios and entertainment companies, updated daily.`, path: categoryPath(cat), ticker,
            hero: `<section class="wrap"><div class="ph rise"><span class="k">Department · ${list.length} roles at ${comps} companies</span><h1>${esc(cat)}</h1></div></section>`,
            body: `<div class="cols"><section class="left"><div class="rows">${list.map((j, i) => jobRow(j, i + 1)).join('')}</div></section><aside>${sheetBox(cfg)}${toolsBox(cat)}${articlesBox(`${cat} analysis`, articlesWhere((a) => a.category === cat, 3), esc)}${catBox}</aside></div>` }));
    }

    // ---- Tools studios ask for ---------------------------------------------------------
    // Rankings come only from posting counts. Links go to the vendor's site, or to an affiliate URL when one is set in
    // config.json "affiliates" (then marked rel="sponsored").
    // index.date is a plain YYYY-MM-DD; format it in UTC so a local build doesn't show the day before.
    const dataDate = new Date(index.date || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const dataMonth = new Date(index.date || Date.now()).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const affiliates = cfg.affiliates ?? {};
    const toolLink = (t) => {
        // A tool with a guide article links to the guide (data + where to learn it) instead of the vendor.
        const guide = toolGuide.get(t.id);
        if (guide) return `<a class="tool" href="${articlePath(guide.slug)}">${esc(t.name)}</a> <span class="k" style="color:var(--mute)">Guide</span>`;
        const aff = typeof affiliates[t.id] === 'string' && affiliates[t.id].trim();
        return `<a class="tool" href="${esc(aff || t.site)}" rel="${aff ? 'sponsored nofollow noopener' : 'noopener'}" target="_blank">${esc(t.name)}</a>`;
    };
    const pct = (x) => (x >= 10 ? Math.round(x) : x.toFixed(1)).toString().replace(/\.0$/, '') + '%';
    const disclosure = '<p class="k disc">Some tool links may be affiliate links. If you buy through them, Hit Margin may earn a commission at no cost to you. Rankings come only from job-posting counts and are never paid.</p>';
    const toolTable = (rows, startRank, max, seeCell) => scrollTable(`Tool rankings, starting at ${startRank}`, `<table class="rank-table"><thead><tr><th>#</th><th>Tool</th><th>Kind</th><th>Share of postings</th><th class="n">Jobs</th><th class="n">%</th>${seeCell ? '<th></th>' : ''}</tr></thead><tbody>${rows.map((r, i) => `<tr><td><span class="no">${String(startRank + i).padStart(2, '0')}</span></td><td>${toolLink(r.tool)}</td><td class="k">${esc(KIND_LABEL[r.tool.kind] ?? r.tool.kind)}</td><td style="width:28%"><span class="bar" style="width:${Math.max(3, Math.round((r.count / max) * 100))}%"></span></td><td class="n">${n(r.count)}</td><td class="n">${pct(r.pct)}</td>${seeCell ? `<td class="n">${seeCell}</td>` : ''}</tr>`).join('')}</tbody></table>`);
    const method = (scope) => `<div class="sec" style="margin-top:44px"><h2>How <em>we count</em></h2><span class="k">Methodology</span></div><div class="method">
<p>${scope} A tool counts once per posting when its name appears in the job title or description. Paragraphs a company repeats across most of its postings, like its "About us" section, are left out, so an engine maker's company blurb doesn't count as every one of its jobs asking for its engine.</p>
<p>A mention is not a requirement. Some postings list a tool as required, some as a nice-to-have, and some name it once in passing. Tools named in fewer than 3 postings are not ranked. We match ${TOOLS.length} tools by name, so a tool we don't track, or one a posting describes without naming, isn't counted.</p>
<p>Counts refresh with the board. Postings come from each company's own career page.</p></div>`;
    const otherDepts = (current) => `<div class="box"><div class="hd k"><span>Tools by department</span><span>${toolCats.length}</span></div><div class="bd leader">${toolCats.filter((c) => c !== current).map((c) => `<a href="${toolsPath(c)}">${esc(c)}<span>${toolStats.byCategory[c].total}</span></a>`).join('')}<p style="margin:14px 0 0"><a class="btn sm paper" href="${toolsPath()}">All departments →</a></p></div></div>`;
    const itemList = (name, rows) => ({ '@context': 'https://schema.org', '@type': 'ItemList', name, itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: rows.length, itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.tool.name })) });

    const ov = toolStats.overall;
    const ovTop = ov.tools.slice(0, 25);
    if (ovTop.length) {
        const deptRows = toolCats.map((c) => {
            const s = toolStats.byCategory[c];
            return `<tr><td><a href="${toolsPath(c)}"><b>${esc(c)}</b></a></td><td class="n">${n(s.total)}</td><td>${s.tools.slice(0, 3).map((r) => `${esc(r.tool.name)} <span class="k">${pct(r.pct)}</span>`).join(' · ')}</td><td class="n"><a class="see" href="${toolsPath(c)}">Top ${Math.min(10, s.tools.length)} →</a></td></tr>`;
        }).join('');
        write(toolsPath(), layout({ cfg, ticker,
            title: `Top Tools Game & Entertainment Studios Ask For (${dataMonth} data) | Hit Margin`,
            description: `The software, engines and languages named most often in ${n(ov.total)} open job postings at ${ov.companies} game studios and entertainment companies: ${ovTop.slice(0, 4).map((r) => r.tool.name).join(', ')} and more. Counted ${dataDate}.`,
            path: toolsPath(),
            jsonLd: itemList('Tools named most often in games and entertainment job postings', ovTop),
            hero: `<section class="wrap"><div class="ph rise"><span class="k">Tools index · Counted ${esc(dataDate)}</span><h1>The tools <span class="serif">studios</span> ask for</h1><p>Which software, engines and languages show up in ${n(ov.total)} open job descriptions at ${ov.companies} games and entertainment companies. ${esc(ovTop[0].tool.name)} is named most, in ${pct(ovTop[0].pct)} of postings.</p></div>
<div class="facts"><div><span class="k">Postings counted</span><b>${n(ov.total)}</b></div><div><span class="k">Companies</span><b>${ov.companies}</b></div><div><span class="k">Tools tracked</span><b>${TOOLS.length}</b></div><div><span class="k">Named in 3+ postings</span><b>${ov.tools.length}</b></div></div></section>`,
            body: `${disclosure}${articlesBox('Tool guides: jobs and where to start', articlesWhere((a) => a.type === 'tool', 4), esc)}<div class="sec"><h2>Top <em>${ovTop.length}</em> overall</h2><span class="k">Share of ${n(ov.total)} postings</span></div>
${toolTable(ovTop, 1, ovTop[0].count)}
<div class="sec" style="margin-top:44px"><h2>By <em>department</em></h2><span class="k">${toolCats.length} departments</span></div>
${scrollTable('Tools by department', `<table><thead><tr><th>Department</th><th class="n">Postings</th><th>Most named</th><th></th></tr></thead><tbody>${deptRows}</tbody></table>`)}
${method(`Counted from ${n(ov.total)} open job descriptions at ${ov.companies} companies on ${esc(dataDate)}. Department pages are built for departments with at least 25 open postings and at least 5 ranked tools.`)}` }));
    }

    for (const cat of toolCats) {
        const s = toolStats.byCategory[cat];
        const topN = Math.min(10, s.tools.length);
        const top = s.tools.slice(0, topN);
        const more = s.tools.slice(10, 20);
        const see = ''; // one "Browse jobs" button below the tables instead of a repeated per-row link
        write(toolsPath(cat), layout({ cfg, ticker,
            title: `Top ${topN} Tools ${cat} Jobs Ask For (${dataMonth} data) | Hit Margin`,
            description: `The ${topN} tools named most often in ${n(s.total)} open ${cat.toLowerCase()} job postings at ${s.companies} game and entertainment companies: ${top.slice(0, 3).map((r) => r.tool.name).join(', ')} and more. Counted ${dataDate}.`,
            path: toolsPath(cat),
            jsonLd: itemList(`Top tools in ${cat} job postings`, top),
            hero: `<section class="wrap"><div class="ph rise"><span class="k"><a href="${toolsPath()}" style="text-decoration:underline">Tools index</a> · ${esc(cat)} · Counted ${esc(dataDate)}</span><h1 style="font-size:clamp(46px,6vw,96px)">Top ${topN} tools <span class="serif">${esc(cat)}</span> jobs ask for</h1><p>We counted which tools are named in ${n(s.total)} open ${esc(cat.toLowerCase())} job descriptions at ${s.companies} companies. ${esc(top[0].tool.name)} came up most, in ${n(top[0].count)} of them (${pct(top[0].pct)}).</p></div>
<div class="facts"><div><span class="k">Postings counted</span><b>${n(s.total)}</b></div><div><span class="k">Companies</span><b>${s.companies}</b></div><div><span class="k">Tools named 3+ times</span><b>${s.tools.length}</b></div><div><span class="k">Most named</span><b>${esc(top[0].tool.name)}</b></div></div></section>`,
            body: `<div class="cols"><section class="left">${disclosure}<div class="sec"><h2>The top <em>${topN}</em></h2><span class="k">Share of ${n(s.total)} postings</span></div>
${toolTable(top, 1, top[0].count, see)}
${more.length ? `<div class="sec" style="margin-top:44px"><h2>Also <em>named</em></h2><span class="k">Ranks 11–${10 + more.length}</span></div>${toolTable(more, 11, top[0].count, see)}` : ''}
<div class="btns"><a class="btn" href="${categoryPath(cat)}">Browse ${n(s.total)} ${esc(cat)} jobs →</a></div>
${method(`Counted from ${n(s.total)} open ${esc(cat.toLowerCase())} job descriptions at ${s.companies} companies on ${esc(dataDate)}. Percentages are the share of those ${n(s.total)} postings that name the tool.`)}</section>
<aside>${sheetBox(cfg)}${articlesBox('Tool guides & analysis', articlesWhere((a) => a.category === cat || a.tools.some((t) => top.some((r) => r.tool.id === t)), 4), esc)}${otherDepts(cat)}</aside></div>` }));
    }

    // ---- Hiring index -----------------------------------------------------------------
    const idxRows = [...(index.rows ?? [])].sort((a, b) => (b.net ?? 0) - (a.net ?? 0) || b.open - a.open);
    const idxMax = Math.max(1, ...idxRows.map((r) => r.open));
    const idxLead = index.baseline
        ? `Baseline week, ${esc(fmtDate(index.date))}: ${n(index.totalOpen)} open roles across ${index.companiesTracked ?? idxRows.length} companies. Week-over-week changes start with the next refresh.`
        : `Week of ${esc(fmtDate(index.date))}: ${n(index.totalOpen)} open roles, ${n(index.added)} new postings, ${n(index.closed)} taken down.`;
    write('/hiring-index.html', layout({ cfg, title: 'Games & Entertainment Hiring Index: Who Is Hiring and Who Is Cutting | Hit Margin', description: 'Weekly count of open roles at game studios and entertainment companies, with week-over-week changes.', path: '/hiring-index.html', ticker,
        hero: `<section class="wrap"><div class="ph rise"><span class="k">The Hit Margin hiring index · Weekly</span><h1>Hiring <span class="serif">&amp;</span> cutting</h1><p>${idxLead}</p></div>
<div class="facts"><div><span class="k">Open roles</span><b>${n(index.totalOpen)}</b></div><div><span class="k">Companies</span><b>${index.companiesTracked ?? idxRows.length}</b></div><div><span class="k">New postings</span><b>${index.baseline ? '–' : n(index.added)}</b></div><div><span class="k">Taken down</span><b>${index.baseline ? '–' : n(index.closed)}</b></div></div></section>`,
        body: `<p class="k" style="margin:22px 0 6px;color:var(--mute)">Counted from each company's public career page. A posting taken down can mean the role was filled, paused or cut. Treat changes as a signal, not proof.</p>
${report ? `<p><a class="btn sm paper" href="${MONTHLY_PATH}">Monthly hiring report →</a></p>` : ''}
${scrollTable('Weekly hiring changes by company', `<table class="hiring-table"><thead><tr><th>#</th><th>Company</th><th>Open roles</th><th class="n">Open</th><th class="n">Change</th><th class="n">New</th><th class="n">Down</th></tr></thead><tbody>${idxRows.map((r, i) => `<tr><td><span class="no">${String(i + 1).padStart(2, '0')}</span></td><td><a href="${companyPath(r.companySlug)}"><b>${esc(r.company)}</b></a></td><td style="width:30%"><span class="bar" style="width:${Math.max(4, Math.round((r.open / idxMax) * 100))}%"></span></td><td class="n">${r.open}</td><td class="n">${r.net == null ? '–' : `<span class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : ''}${r.net}</span>`}</td><td class="n">${index.baseline ? '–' : r.added}</td><td class="n">${index.baseline ? '–' : r.closed}</td></tr>`).join('')}</tbody></table>`)}` }));

    if (report) {
        const asOf = esc(utcDate(report.date));
        const comparison = report.previousDate ? esc(utcDate(report.previousDate)) : null;
        const deptLink = (dept) => catCount[dept] ? `<a href="${categoryPath(dept)}"><b>${esc(dept)}</b></a>` : `<b>${esc(dept)}</b>`;
        const peak = Math.max(1, report.rows[0]?.open ?? 0);
        const bars = report.rows.filter((r) => r.open).slice(0, 6).map((r) => `<li><b>${esc(r.department)}</b><span class="mono">${n(r.open)}</span><i aria-hidden="true" style="--w:${Math.round(r.open / peak * 100)}%"></i></li>`).join('');
        const rows = report.rows.map((r) => `<tr><td>${deptLink(r.department)}</td><td class="n">${n(r.open)}</td>${comparison ? `<td class="n">${n(r.before)}</td><td class="n">${r.change > 0 ? '+' : ''}${n(r.change)}</td>` : ''}</tr>`).join('');
        write(MONTHLY_PATH, layout({ cfg, path: MONTHLY_PATH, title: 'Monthly Game & Entertainment Hiring Report | Hit Margin',
            description: 'Monthly counts of open games and entertainment jobs by department, measured from employer career pages. Includes the source dates and a downloadable table.',
            hero: `<section class="wrap"><div class="ph rise"><span class="k">Hiring data · ${comparison ? 'Month-over-month' : 'Baseline'} · ${asOf}</span><h1>Monthly <span class="serif">hiring</span> report</h1><p>${n(report.total)} open postings across ${n(report.companies)} ${report.companies === 1 ? 'company' : 'companies'} in the ${asOf} snapshot.${comparison ? ` Compared with ${comparison} for the same employers.` : ' A month-over-month comparison isn’t available yet.'}</p></div></section>`,
            body: `<div class="cols"><section class="left"><div class="sec"><h2>Openings <em>by department</em></h2><span class="k">${asOf}</span></div>
${bars ? `<ol class="report-chart" aria-label="Departments with the most open postings, ${asOf}">${bars}</ol>` : ''}
${scrollTable('Open postings by department', `<table><thead><tr><th>Department</th><th class="n">Open</th>${comparison ? '<th class="n">Prior</th><th class="n">Change</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>`)}
<div class="btns"><a class="btn paper" href="${MONTHLY_CSV}" download>Download the CSV ↓</a><a class="btn paper" href="/hiring-index.html">Weekly hiring index →</a></div>
<div class="sec"><h2>How <em>we count</em></h2></div><div class="method"><p>We count open postings on the employers’ careers sites in the last usable weekly snapshot of each completed calendar month. Comparisons include only employers we observed in both snapshots.${report.provisional ? ' This month is still in progress, so the counts above are preliminary.' : ''}${report.inferredCoverage ? ' For older snapshots without source coverage records, only employers with at least one observed posting in that snapshot count toward coverage.' : ''}</p><p>These are snapshots of open ads, not counts of hires or layoffs. The report covers the companies we track, not the entire industry. <a href="/about.html#data" style="text-decoration:underline">Read the job data methodology</a>.</p></div></section><aside>${sheetBox(cfg)}</aside></div>` }));
        modified.set(MONTHLY_PATH, report.date);
        mkdirSync(dirname(`${outDir}${MONTHLY_CSV}`), { recursive: true });
        writeFileSync(`${outDir}${MONTHLY_CSV}`, monthlyCsv(report));
    }

    // ---- Newsletter -------------------------------------------------------------------
    const nlHero = `<section class="nlhero"><div class="wrap"><div class="rise"><span class="k">Hit Margin Weekly · Free · Every Tuesday</span><h1>Follow <span class="serif">the</span> money.</h1></div>
<div class="rise"><p style="font-size:19px;margin:0 0 20px">The business behind games, movies and the studios that make them. Who got paid, who got cut and who's hiring, in five minutes. Every figure links to its source.</p>${subscribeForm(cfg)}</div></div></section>`;
    write('/newsletter.html', layout({ cfg, title: 'Hit Margin Weekly: The Business of Games & Entertainment Newsletter', description: cfg.tagline, path: '/newsletter.html', hero: nlHero,
        body: `<div class="sec"><h2>Inside <em>each issue</em></h2><span class="k">Four sections · Five minutes</span></div>
<div class="issue"><div><b>01</b><h3>The money this week</h3><p>Six deals, layoffs, earnings reports and box office results, each in two or three plain sentences with the source linked.</p></div>
<div><b>02</b><h3>The big number</h3><p>One figure from the week and who it lands on.</p></div>
<div><b>03</b><h3>Who's hiring</h3><p>Our own week-over-week count of open roles at ${bySlug.size} studios and media companies, from the data behind this board.</p></div>
<div><b>04</b><h3>Jobs worth a look</h3><p>Six fresh roles from the board, across companies and departments.</p></div></div>
<p style="margin:30px 0 0;font-size:17px;max-width:720px">Written by <a href="${esc(cfg.youtubeSubscribeUrl ?? cfg.youtubeChannelUrl)}" rel="noopener" style="text-decoration:underline;text-decoration-color:var(--sig);text-decoration-thickness:3px">Hit Margin</a>, the YouTube channel about who actually gets paid when a game or movie hits.</p>` }));
    write('/thanks.html', layout({ cfg, title: 'Check your inbox | Hit Margin Weekly', description: 'Confirm your subscription to Hit Margin Weekly.', path: '/thanks.html',
        body: `<div class="note rise"><span class="k">One more step</span><h1>Check <span class="serif">your</span> inbox.</h1><p>We sent a confirmation email from Hit Margin. Click the button in it and you're subscribed. If it isn't there in a minute, check Promotions or Spam.</p><div class="btns"><a class="btn" href="/">Browse jobs while you wait →</a><a class="btn ink" href="${esc(cfg.youtubeSubscribeUrl ?? cfg.youtubeChannelUrl)}" rel="noopener">Subscribe on YouTube</a></div></div>` }));
    write('/welcome.html', layout({ cfg, title: "You're subscribed | Hit Margin Weekly", description: 'Welcome to Hit Margin Weekly.', path: '/welcome.html',
        body: `<div class="note rise"><span class="k">Confirmed</span><h1>You're <span class="serif">in.</span></h1><p>The next issue lands Tuesday morning. Add our address to your contacts so it doesn't end up in Promotions.</p><div class="btns"><a class="btn" href="/">Browse ${n(jobs.length)} jobs →</a><a class="btn paper" href="/hiring-index.html">Hiring index</a><a class="btn ink" href="${esc(cfg.youtubeSubscribeUrl ?? cfg.youtubeChannelUrl)}" rel="noopener">Subscribe to Hit Margin on YouTube</a></div></div>` }));

    // ---- Post a job -------------------------------------------------------------------
    // Copy rule: featured jobs share a block above the regular listings (newest purchase on top), so never promise
    // "first" or "above every other listing". Every claim here must match what applyFeatured/byPinThenDate actually do.
    const buy = cfg.postAJobUrl ? `<a class="btn" href="${esc(cfg.postAJobUrl)}">Feature a job for $${cfg.featuredJobPriceUsd} →</a>` : '<p class="k">Checkout opens soon.</p>';
    write('/post-a-job.html', layout({ cfg, title: 'Post a Job to Game & Entertainment Talent | Hit Margin Jobs', description: `Feature your games or entertainment job at the top of Hit Margin Jobs and in Hit Margin Weekly for $${cfg.featuredJobPriceUsd}.`, path: '/post-a-job.html',
        hero: `<section class="wrap"><div class="ph rise"><span class="k">For employers</span><h1>$${cfg.featuredJobPriceUsd} <span class="serif">for</span> 30 days</h1><p>Your listing already appears here for free if it's on your company's public career page. Featuring it moves it into the highlighted block at the top of the board, above every regular listing.</p></div></section>`,
        body: `<div class="issue three"><div><b>01</b><h3>Top of the board</h3><p>Shown in the featured block above the regular listings on the home page and its department page for 30 days, with a Featured tag.</p></div>
<div><b>02</b><h3>In the newsletter</h3><p>Included in the "Jobs worth a look" section of every Hit Margin Weekly issue while it's featured.</p></div>
<div><b>03</b><h3>Applicants go to you</h3><p>Every Apply button links straight to your own careers page. No applicant tracking on our side, no extra fees.</p></div></div>
<div class="sec" style="margin-top:44px"><h2>How <em>it works</em></h2><span class="k">Three steps</span></div>
<div class="issue three"><div><b>01</b><h3>Pay by card</h3><p>Secure Stripe checkout. Paste the link to the job on your careers page and its title.</p></div>
<div><b>02</b><h3>Live within a day</h3><p>Within one business day, the listing moves into the featured block with its Featured tag.</p></div>
<div><b>03</b><h3>30 days, no renewal</h3><p>It's a one-time charge. After 30 days the listing drops back into the normal order.</p></div></div>
<p class="k disc">When more than one job is featured, they share the block, most recent purchase on top, and all of them stay above the regular listings.</p><div class="btns" style="margin-top:30px">${buy}</div>` }));

    // ---- Analysis (articles) + About ---------------------------------------------------
    cfg._jobCount = jobs.length;
    const companyName = Object.fromEntries([...bySlug.entries()].map(([s, l]) => [s, l[0].company]));
    buildArticles({
        cfg, articles, write, layout, esc, n, sheetBox, subscribeForm, ticker,
        fmtDate: (d) => fmtDate(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d), // plain dates: avoid the UTC-midnight day shift
        writeRaw: (path, text) => { mkdirSync(dirname(`${outDir}${path}`), { recursive: true }); writeFileSync(`${outDir}${path}`, text); },
        monthlyPath: report ? MONTHLY_PATH : '',
        liveJobs: (a) => {
            if (a.type !== 'tool' || !a.tools.length) return [];
            const ids = new Set(a.tools);
            return sorted.filter((job) => (toolStats.jobTools.get(job.id) ?? []).some((id) => ids.has(id)))
                .sort((a, b) => Date.parse(b.postedAt ?? '1970-01-01') - Date.parse(a.postedAt ?? '1970-01-01'))
                .slice(0, 5).map((job) => ({ href: jobPath(job), title: job.title, company: job.company, category: job.category, categoryHref: categoryPath(job.category) }));
        },
        // "On the board" links: the live pages an article draws on.
        links: (a) => [
            ...(a.company && bySlug.has(a.company) ? [{ href: companyPath(a.company), label: `${companyName[a.company]} jobs`, meta: String(bySlug.get(a.company).length) }] : []),
            ...(a.category && catCount[a.category] ? [{ href: categoryPath(a.category), label: `${a.category} jobs`, meta: String(catCount[a.category]) }] : []),
            ...(a.category && toolCats.includes(a.category) ? [{ href: toolsPath(a.category), label: `Top tools: ${a.category}` }] : []),
            ...(a.tools.length ? [{ href: toolsPath(), label: 'Tools studios ask for' }] : []),
            { href: '/hiring-index.html', label: 'Hiring index' },
        ],
    });
    write('/about.html', layout({ cfg, title: 'About Hit Margin: Methods, Sources & Corrections', description: 'How Hit Margin collects job data, counts tools, writes its analysis and handles corrections.', path: '/about.html',
        jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: 'Hit Margin', url: cfg.siteUrl, logo: url(cfg.siteUrl, '/logo-512.png'), sameAs: [cfg.youtubeChannelUrl] },
        hero: `<section class="wrap"><div class="ph rise"><span class="k">About</span><h1>Follow <span class="serif">the</span> money</h1><p>Hit Margin is a YouTube channel, a weekly newsletter and a job board about the business behind games, movies and the studios that make them.</p></div></section>`,
        body: `<div class="cols"><section class="left"><div class="prose" style="padding-top:26px">
<h2 id="what">What we do</h2><p>We explain who gets paid when a game or movie hits, and who doesn't. The videos follow one number at a time: a box office total, a sales record, a budget. The newsletter covers the week's deals, earnings and layoffs. The job board and its data show who is hiring and what they ask for.</p>
<h2 id="data">Where the job data comes from</h2><p>Every listing is read from the employer's own career page, ${n(jobs.length)} open roles at ${bySlug.size} companies as of today. We don't copy listings from other job boards. The board refreshes daily. The hiring index compares one week's count with the last.</p><p>A posting that comes down can mean the role was filled, paused or cut. We treat changes in the count as a signal, not as proof of layoffs.</p>
<h2 id="articles">How the analysis is written</h2><p>Data reports are built from our own counts. The figures and tables are computed by code from the job data, and the text around them is drafted with AI from those figures only. An editor reads every article before it is published. Video explainers are adapted from the scripts of our videos, which are fact-checked against the sources listed under each article.</p><p>Every figure from outside our data links to its source. Estimates are labeled as estimates, with the assumptions stated.</p>
<h2 id="affiliates">Affiliate links</h2><p>Some links to courses and software may be affiliate links. If you buy through one, Hit Margin may earn a commission at no extra cost to you. Rankings of tools come only from job-posting counts. Learning resources are ranked on stated criteria, and a commission never changes the order.</p>
<h2 id="corrections">Corrections</h2><p>If we get something wrong, we fix it and note the change on the article. Spot an error? Reply to any issue of the newsletter or comment on the video.</p>
<h2 id="privacy">Privacy and analytics</h2><p>We use Google Analytics to count visits and see which pages and links people use, such as newsletter signups and clicks to apply for a job. We also use Microsoft Clarity, which records clicks, scrolling and anonymized replays of page visits so we can see what's confusing or broken. Clarity hides anything typed into forms, including your email address. Both set cookies. We run no ads and don't sell data. Visitors in the EU, EEA, UK and Switzerland are only counted with cookies if they accept; otherwise Google gets a cookieless signal with no identifiers. Newsletter signups go to our email provider, Kit, and featured-job payments go to Stripe. We don't see card details.</p>
</div></section><aside>${sheetBox(cfg)}<div class="box ytbox"><div class="hd k"><span>Hit Margin on YouTube</span></div><div class="bd"><h3>Watch <span class="serif">the</span> money</h3><p>Video breakdowns of who gets paid.</p><a class="btn ink" href="${esc(cfg.youtubeSubscribeUrl ?? cfg.youtubeChannelUrl)}" rel="noopener">Subscribe on YouTube →</a></div></div></aside></div>` }));

    // ---- Assets + SEO plumbing --------------------------------------------------------
    writeFileSync(`${outDir}/styles.css`, CSS);
    writeFileSync(`${outDir}/favicon.svg`, MARK('').replace('<svg class=""', '<svg xmlns="http://www.w3.org/2000/svg"'));
    if (existsSync(ASSETS)) for (const f of readdirSync(ASSETS)) copyFileSync(join(ASSETS, f), join(outDir, f));
    // Real HTTP security headers for Cloudflare static hosting (GitHub Pages ignores this file).
    // Same policy as the CSP meta tag, plus what meta tags can't express (frame-ancestors, HSTS, nosniff).
    writeFileSync(join(outDir, '_headers'), [
        '/*',
        `  Content-Security-Policy: ${CSP}; frame-ancestors 'none'`,
        '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
        '  X-Content-Type-Options: nosniff',
        '  X-Frame-Options: DENY',
        '  Referrer-Policy: strict-origin-when-cross-origin',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        '',
        '/jobs-index.json',
        '  Cache-Control: public, max-age=600',
        '',
    ].join('\n'));
    // Folder URLs (/, /articles/ ...) are served from their index.html without changing the URL;
    // html_handling is "none" so every /page.html URL stays exactly as published.
    const dirs = [];
    const walk = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(join(d, e.name), `${rel}${e.name}/`); else if (e.name === 'index.html') dirs.push(rel); } };
    walk(outDir, '/');
    writeFileSync(join(outDir, '_redirects'), dirs.flatMap((r) => (r === '/' ? ['/ /index.html 200'] : [`${r} ${r}index.html 200`, `${r.slice(0, -1)} ${r} 301`])).join('\n') + '\n');
    writeFileSync(`${outDir}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${url(cfg.siteUrl, '/sitemap.xml')}\n`);
    write('/404.html', layout({ cfg, title: 'Job not found | Hit Margin Jobs', description: 'This job is no longer listed.', path: '/404.html', body: `<div class="note"><span class="k">Error 404</span><h1>This one <span class="serif">closed.</span></h1><p>The job was filled or taken down by the employer.</p><div class="btns"><a class="btn" href="/">Browse open roles →</a></div></div>` }));
    writeFileSync(`${outDir}/sitemap.xml`, makeSitemap(pages, (p) => url(cfg.siteUrl, p), esc, modified));
    return { pages: pages.length, withMarkup, jobs: jobs.length };
}

export { slugify };
