// Articles: Markdown files in content/articles/ → /articles/<slug>.html, an index, and an RSS feed.
// Built for search and for the channel: every article carries Article (+ VideoObject) structured data,
// a table of contents, sources, and links back to the jobs, tools and company pages it draws on.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderMarkdown, parseFrontMatter } from './markdown.mjs';
import { url } from './paths.mjs';

export const TYPE_LABEL = {
    video: 'Video explainer',
    tool: 'Tool report',
    company: 'Company file',
    department: 'Department report',
    hiring: 'Hiring report',
    analysis: 'Analysis',
};

export const articlePath = (slug) => `/articles/${slug}.html`;
const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((s) => s.trim()).filter(Boolean);

/** Load published articles (newest first). Drafts and future-dated files are skipped. */
export function loadArticles(dir, { now = new Date(), includeDrafts = false } = {}) {
    if (!existsSync(dir)) return [];
    const today = now.toISOString().slice(0, 10);
    const out = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
        const { data, body } = parseFrontMatter(readFileSync(join(dir, f), 'utf8'));
        if (!data.title || !data.date) continue;
        if (!includeDrafts && (data.draft === 'true' || data.date > today)) continue;
        const slug = data.slug || f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
        // Front matter ends up in file paths, URLs and inline JS: reject anything unexpected.
        const bad = !/^[a-z0-9][a-z0-9-]{0,120}$/.test(slug) ? 'slug'
            : data.video && !/^[A-Za-z0-9_-]{11}$/.test(data.video) ? 'video id'
            : !/^\d{4}-\d{2}-\d{2}$/.test(data.date) || (data.updated && !/^\d{4}-\d{2}-\d{2}$/.test(data.updated)) ? 'date'
            : data.image && !/^\/[A-Za-z0-9/_.-]+$/.test(data.image) ? 'image path' : '';
        if (bad) { console.warn(`Skipped ${f}: bad ${bad} in front matter.`); continue; }
        const { html, toc } = renderMarkdown(body);
        const words = body.replace(/<[^>]+>|\|[-: |]+\||[#*>|`]/g, ' ').split(/\s+/).filter(Boolean).length;
        out.push({
            file: f, slug, title: data.title, dek: data.dek ?? '', date: data.date, updated: data.updated || data.date,
            type: TYPE_LABEL[data.type] ? data.type : 'analysis', tags: list(data.tags), video: data.video || '',
            tools: list(data.tools), category: data.category || '', company: data.company || '', subject: data.subject || '',
            sources: list(data.sources).map((s) => { const [label, href] = s.split(/\s+\|\s+/); const u = (href ?? '').trim(); return { label: label.trim(), url: /^https?:\/\//i.test(u) ? u : '' }; }),
            image: data.image || '', html, toc, words, readMin: Math.max(2, Math.round(words / 230)),
        });
    }
    return out.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

/** Related articles: shared tools/category/company/tags score highest, then recency. */
export function related(a, all, k = 4) {
    const score = (b) => (b.tools.filter((t) => a.tools.includes(t)).length * 3) + (b.category && b.category === a.category ? 3 : 0)
        + (b.company && b.company === a.company ? 4 : 0) + b.tags.filter((t) => a.tags.includes(t)).length + (b.type === a.type ? 1 : 0);
    return all.filter((b) => b.slug !== a.slug).map((b) => [score(b), b]).sort((x, y) => y[0] - x[0] || y[1].date.localeCompare(x[1].date)).slice(0, k).map((x) => x[1]);
}

const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

function ytEmbed(id, title, esc) {
    return `<figure class="yt" data-id="${esc(id)}"><img src="https://i.ytimg.com/vi/${esc(id)}/maxresdefault.jpg" onerror="this.onerror=null;this.src='${ytThumb(esc(id))}'" alt="${esc(title)}" loading="eager" width="1280" height="720"><button type="button" aria-label="Play the video: ${esc(title)}"><span>▶</span><em class="k">Watch the video</em></button></figure>`;
}

const YT_SCRIPT = `<script>document.querySelectorAll('.yt').forEach(f=>f.querySelector('button').addEventListener('click',()=>{if(!/^[\\w-]{11}$/.test(f.dataset.id))return;f.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+f.dataset.id+'?autoplay=1&rel=0" title="YouTube video" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture" allowfullscreen></iframe>'}))</script>`;

export function articleCard(a, esc, fmtDate, i) {
    return `<a class="arow" href="${articlePath(a.slug)}"><span class="no">${String(i).padStart(2, '0')}</span><span class="at"><em class="k">${esc(TYPE_LABEL[a.type])}</em><b>${esc(a.title)}</b>${a.dek ? `<i>${esc(a.dek)}</i>` : ''}</span><span class="ad k">${esc(fmtDate(a.date))}<br>${a.readMin} min</span></a>`;
}

/** Small aside box listing articles (used on tools, company and category pages too). */
export function articlesBox(title, items, esc) {
    if (!items.length) return '';
    return `<div class="box"><div class="hd k"><span>${esc(title)}</span><a href="/articles/">All →</a></div><div class="bd alist">${items.map((a) => `<a href="${articlePath(a.slug)}"><em class="k">${esc(TYPE_LABEL[a.type])}</em>${esc(a.title)}</a>`).join('')}</div></div>`;
}

export function buildArticles({ cfg, articles, write, writeRaw, layout, esc, fmtDate, n, sheetBox, subscribeForm, ticker, links, liveJobs, monthlyPath }) {
    if (!articles.length) return 0;
    const subUrl = cfg.youtubeSubscribeUrl ?? cfg.youtubeChannelUrl;
    const org = { '@type': 'Organization', name: 'Hit Margin', url: url(cfg.siteUrl, '/about.html'), logo: { '@type': 'ImageObject', url: url(cfg.siteUrl, '/logo-512.png') }, sameAs: [cfg.youtubeChannelUrl] };
    const ytBox = `<div class="box ytbox"><div class="hd k"><span>Hit Margin on YouTube</span><span>Free</span></div><div class="bd"><h3>Watch <span class="serif">the</span> money</h3><p>Video breakdowns of who gets paid when a game or movie hits.</p><a class="btn ink" href="${esc(subUrl)}" rel="noopener">Subscribe on YouTube →</a></div></div>`;
    const videos = articles.filter((a) => a.video);

    for (const a of articles) {
        const path = articlePath(a.slug);
        const image = a.video ? `https://i.ytimg.com/vi/${a.video}/maxresdefault.jpg` : url(cfg.siteUrl, a.image || '/og.png');
        const rel = related(a, articles);
        const extra = links?.(a) ?? [];
        const openings = liveJobs?.(a) ?? [];
        const graph = [
            { '@type': a.type === 'video' || a.type === 'analysis' ? 'NewsArticle' : 'Article', headline: a.title.slice(0, 110), description: a.dek, image: [image], datePublished: a.date, dateModified: a.updated, author: org, publisher: org, mainEntityOfPage: url(cfg.siteUrl, path), wordCount: a.words, articleSection: TYPE_LABEL[a.type], keywords: [...a.tags, ...a.tools].join(', ') || undefined },
            { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Analysis', item: url(cfg.siteUrl, '/articles/') }, { '@type': 'ListItem', position: 2, name: a.title, item: url(cfg.siteUrl, path) }] },
        ];
        if (a.video) graph.push({ '@type': 'VideoObject', name: a.title, description: a.dek || a.title, thumbnailUrl: [`https://i.ytimg.com/vi/${a.video}/maxresdefault.jpg`, ytThumb(a.video)], uploadDate: a.date, embedUrl: `https://www.youtube.com/embed/${a.video}`, contentUrl: `https://www.youtube.com/watch?v=${a.video}`, publisher: org });

        const video = a.video ? `${ytEmbed(a.video, a.title, esc)}<div class="ytbar"><span class="k">This article is the written version of the video, with sources.</span><a class="btn sm ink" href="${esc(subUrl)}" rel="noopener">Subscribe on YouTube</a></div>` : '';
        // Mid-article nudge to the channel, placed before the third section when there is one.
        let body = a.html;
        const h2s = [...body.matchAll(/<h2 /g)];
        if (h2s.length >= 3 && a.type !== 'tool') {
            const at = h2s[2].index;
            body = `${body.slice(0, at)}<aside class="nudge"><b class="k">Hit Margin on YouTube</b><p>${a.video ? 'Prefer to watch? The full breakdown is in the video above.' : 'We make videos about who gets paid when a game or movie hits.'}</p><a class="btn sm" href="${esc(subUrl)}" rel="noopener">Subscribe</a></aside>${body.slice(at)}`;
        }
        const sources = a.sources.length ? `<section class="sources"><h2 id="sources">Sources</h2><ol>${a.sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" rel="noopener nofollow" target="_blank">${esc(s.label)}</a>` : esc(s.label)}</li>`).join('')}</ol></section>` : '';
        const live = openings.length ? `<section class="sources" id="current-jobs"><h2>Open jobs that mention ${a.tools.length === 1 ? 'this tool' : 'these tools'}</h2><p>These listings refresh with the job board and are separate from the article’s original counts.</p><ul>${openings.map((j) => `<li><a href="${j.href}">${esc(j.title)} at ${esc(j.company)}</a> · <a href="${j.categoryHref}">${esc(j.category)} jobs</a></li>`).join('')}</ul></section>` : '';
        const end = `<div class="endcta"><div><span class="k">The newsletter</span><h3>Get this <span class="serif">every</span> Tuesday</h3><p>Who got paid, who got cut and who's hiring in games and entertainment. Five minutes, every figure sourced.</p>${subscribeForm(cfg)}</div><div class="ink"><span class="k">The channel</span><h3>Watch <span class="serif">the</span> breakdowns</h3><p>The same follow-the-money analysis, on video.</p><a class="btn" href="${esc(subUrl)}" rel="noopener">Subscribe on YouTube →</a></div></div>`;
        const toc = a.toc.length >= 3 ? `<div class="box"><div class="hd k"><span>In this article</span><span>${a.readMin} min</span></div><div class="bd toc">${a.toc.map((t, i) => `<a href="#${t.id}"><span class="no">${String(i + 1).padStart(2, '0')}</span>${esc(t.text)}</a>`).join('')}</div></div>` : '';
        const linkBox = extra.length ? `<div class="box"><div class="hd k"><span>On the board</span></div><div class="bd leader">${extra.map((l) => `<a href="${l.href}">${esc(l.label)}<span>${esc(l.meta ?? '→')}</span></a>`).join('')}</div></div>` : '';
        const hero = `<section class="wrap"><div class="ah rise"><span class="k"><a href="/articles/">Analysis</a> · ${esc(TYPE_LABEL[a.type])} · ${esc(fmtDate(a.date))} · ${a.readMin} min read</span><h1>${esc(a.title)}</h1>${a.dek ? `<p class="dek">${esc(a.dek)}</p>` : ''}<div class="byline k">By <a href="/about.html">Hit Margin</a>${a.updated !== a.date ? ` · Updated ${esc(fmtDate(a.updated))}` : ''}</div>${openings.length ? `<a class="jump-jobs" href="#current-jobs">See current jobs that mention ${a.tools.length === 1 ? 'this tool' : 'these tools'} ↓</a>` : ''}</div></section>`;
        write(path, layout({
            cfg, title: `${a.title} | Hit Margin`, description: a.dek || a.title, path, ogType: 'article', ogImage: image,
            extraHead: `<meta property="article:published_time" content="${esc(a.date)}"><meta property="article:modified_time" content="${esc(a.updated)}"><link rel="alternate" type="application/rss+xml" title="Hit Margin analysis" href="/articles/feed.xml">`,
            jsonLd: { '@context': 'https://schema.org', '@graph': graph }, hero,
            body: `<div class="cols"><article class="left post">${video}<div class="prose">${body}</div>${sources}${live}${end}</article>
<aside>${toc}${a.video ? '' : ytBox}${sheetBox(cfg, 'The weekly sheet')}${linkBox}</aside></div>
${rel.length ? `<div class="sec"><h2>Keep <em>reading</em></h2><a class="k" href="/articles/">All analysis →</a></div><div class="arows">${rel.map((r, i) => articleCard(r, esc, fmtDate, i + 1)).join('')}</div>` : ''}${a.video ? YT_SCRIPT : ''}`,
        }));
    }

    // ---- Index -------------------------------------------------------------------------
    const [lead, ...rest] = articles;
    const types = Object.keys(TYPE_LABEL).filter((t) => articles.some((a) => a.type === t));
    const leadCard = `<a class="alead" href="${articlePath(lead.slug)}">${lead.video ? `<span class="th"><img src="${ytThumb(lead.video)}" alt="" loading="lazy"><i>▶</i></span>` : ''}<span><em class="k">${esc(TYPE_LABEL[lead.type])} · ${esc(fmtDate(lead.date))}</em><b>${esc(lead.title)}</b>${lead.dek ? `<i>${esc(lead.dek)}</i>` : ''}</span></a>`;
    const vids = videos.length ? `<div class="box"><div class="hd k"><span>Video explainers</span><span>${videos.length}</span></div><div class="bd vlist">${videos.slice(0, 5).map((v) => `<a href="${articlePath(v.slug)}"><img src="${ytThumb(v.video)}" alt="" loading="lazy"><b>${esc(v.title)}</b></a>`).join('')}<p style="margin:14px 0 0"><a class="btn sm ink" href="${esc(subUrl)}" rel="noopener">Subscribe on YouTube →</a></p></div></div>` : ytBox;
    write('/articles/', layout({
        cfg, path: '/articles/', ticker,
        title: 'Analysis: The Business of Games & Entertainment, by the Numbers | Hit Margin',
        description: 'Data reports and explainers on who gets paid, who is hiring and which tools studios ask for, built from live job postings and sourced reporting.',
        extraHead: '<link rel="alternate" type="application/rss+xml" title="Hit Margin analysis" href="/articles/feed.xml">',
        hero: `<section class="wrap"><div class="ph rise"><span class="k">Analysis · ${articles.length} articles · <a href="/articles/feed.xml" style="text-decoration:underline">RSS</a></span><h1>By <span class="serif">the</span> numbers</h1><p>Explainers and data reports on the business of games and entertainment: who gets paid, who's hiring, and which tools studios ask for. Built from ${n(cfg._jobCount ?? 0)} live job postings and sourced reporting.</p></div></section>`,
        body: `<div class="cols"><section class="left">${leadCard}
<div class="chips k" id="chips"><button class="on" data-t="">All</button>${types.map((t) => `<button data-t="${t}">${esc(TYPE_LABEL[t])}</button>`).join('')}</div>
<div class="arows" id="alist">${articles.map((a, i) => articleCard(a, esc, fmtDate, i + 1).replace('<a class="arow"', `<a class="arow" data-t="${a.type}"`)).join('')}</div></section>
<aside>${sheetBox(cfg)}${vids}<div class="box"><div class="hd k"><span>How we work</span></div><div class="bd"><p style="margin:0 0 12px;font-size:14.5px">Figures come from employers' own career pages, company filings and named reporting. Every article lists its sources.</p><a class="btn sm paper" href="/about.html">Methods &amp; corrections →</a>${monthlyPath ? `<p style="margin:14px 0 0"><a class="btn sm paper" href="${monthlyPath}">Monthly hiring report →</a></p>` : ''}</div></div></aside></div>
<script>document.querySelectorAll('#chips button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('#chips button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('#alist .arow').forEach(r=>r.style.display=!b.dataset.t||r.dataset.t===b.dataset.t?'':'none')}))</script>`,
    }));
    void rest;

    // ---- RSS ---------------------------------------------------------------------------
    const rfc = (d) => new Date(`${d}T12:00:00Z`).toUTCString();
    const items = articles.slice(0, 50).map((a) => `<item><title>${esc(a.title)}</title><link>${esc(url(cfg.siteUrl, articlePath(a.slug)))}</link><guid>${esc(url(cfg.siteUrl, articlePath(a.slug)))}</guid><pubDate>${rfc(a.date)}</pubDate><category>${esc(TYPE_LABEL[a.type])}</category><description>${esc(a.dek)}</description></item>`).join('\n');
    writeRaw('/articles/feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Hit Margin: Analysis</title><link>${esc(url(cfg.siteUrl, '/articles/'))}</link><description>The business of games and entertainment, by the numbers.</description><language>en-us</language>\n${items}\n</channel></rss>\n`);
    return articles.length;
}

export const ARTICLE_CSS = `
/* articles */
.ah{border-bottom:2px solid var(--ink);padding:36px 0 26px;max-width:1040px}
.ah h1{font:900 clamp(44px,5.6vw,88px)/.9 var(--disp);text-transform:uppercase;margin:14px 0 16px;letter-spacing:-.003em}
.ah .dek{font:400 italic clamp(21px,2vw,27px)/1.3 var(--serif);color:var(--ink2);max-width:860px;margin:0 0 18px}
.ah .byline a,.ah>.k a{text-decoration:underline}
.jump-jobs{display:inline-flex;align-items:center;min-height:44px;margin-top:4px;font-weight:600;text-decoration:underline;text-decoration-color:var(--sig);text-decoration-thickness:3px;text-underline-offset:3px}
.jump-jobs:hover{background:var(--sig)}
#current-jobs{scroll-margin-top:16px}
.post{padding:30px 36px 40px 0}
.prose{font-size:18px;line-height:1.72;max-width:70ch;color:var(--ink2)}
.prose>p:first-child{font-size:20px;color:var(--ink)}
.prose h2{font:900 34px/.95 var(--disp);text-transform:uppercase;color:var(--ink);margin:46px 0 14px;padding-top:14px;border-top:2px solid var(--ink)}
.prose h3{font:800 23px/1.05 var(--disp);text-transform:uppercase;color:var(--ink);margin:30px 0 8px}
.prose p{margin:14px 0}.prose ul,.prose ol{padding-left:22px}.prose li{margin:7px 0}.prose li::marker{color:var(--ink);font-weight:700}
.prose a{color:var(--ink);text-decoration:underline;text-decoration-color:var(--sig);text-decoration-thickness:3px;text-underline-offset:2px}.prose a:hover{background:var(--sig)}
.prose strong{color:var(--ink)}
.prose blockquote{margin:26px 0;padding:6px 0 6px 22px;border-left:6px solid var(--sig)}.prose blockquote p{font:400 italic 25px/1.3 var(--serif);color:var(--ink);margin:0}
.prose .tbl{overflow-x:auto;margin:20px 0 8px}.prose table{font-size:15px}.prose td,.prose th{padding:10px 10px}
.prose .stat{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));border:2px solid var(--ink);margin:24px 0;background:var(--paper)}
.prose .stat div{padding:14px 16px;border-right:1px solid var(--ink)}.prose .stat div:last-child{border-right:0}.prose .stat b{display:block;font:800 42px/.9 var(--disp);color:var(--ink)}.prose .stat span{display:block;margin-top:8px;font:500 11px/1.35 var(--mono);text-transform:uppercase;letter-spacing:.06em}
.yt{position:relative;margin:0 0 0;aspect-ratio:16/9;background:#000;border:2px solid var(--ink);box-shadow:8px 8px 0 var(--ink);overflow:hidden}
.yt img{width:100%;height:100%;object-fit:cover;display:block}.yt iframe{width:100%;height:100%;border:0;display:block}
.yt button{position:absolute;inset:0;border:0;background:linear-gradient(transparent 55%,rgba(0,0,0,.55));cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff}
.yt button span{width:88px;height:88px;border-radius:50%;background:var(--sig);color:var(--ink);font:28px/88px var(--body);text-indent:6px;border:2px solid var(--ink);box-shadow:4px 4px 0 var(--ink);transition:transform .15s}
.yt button:hover span{transform:scale(1.08)}.yt button em{font-style:normal;background:var(--ink);color:var(--sig);padding:4px 8px}
.ytbar{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin:22px 0 26px;padding-bottom:18px;border-bottom:1px solid var(--ink)}
.nudge{display:grid;grid-template-columns:1fr auto;gap:4px 18px;align-items:center;margin:34px 0;padding:16px 18px;background:var(--sig);border:2px solid var(--ink);box-shadow:5px 5px 0 var(--ink)}
.nudge b{grid-column:1}.nudge p{margin:0;font-size:15px;color:var(--ink);grid-column:1}.nudge .btn{grid-row:1/3;grid-column:2}
.sources{max-width:70ch;margin-top:40px}.sources h2{font:900 26px/1 var(--disp);text-transform:uppercase;border-top:2px solid var(--ink);padding-top:14px}
.sources ol{padding-left:22px;font-size:14px;color:var(--ink2)}.sources li{margin:6px 0;word-break:break-word}.sources a{text-decoration:underline}
.endcta{display:grid;grid-template-columns:1fr 1fr;border:2px solid var(--ink);margin-top:44px;box-shadow:8px 8px 0 var(--ink)}
.endcta>div{padding:22px}.endcta>div:first-child{background:var(--sig);border-right:2px solid var(--ink)}.endcta .ink{background:var(--ink);color:var(--paper)}.endcta .ink .k{color:var(--sig)}
.endcta h3{font:900 40px/.88 var(--disp);text-transform:uppercase;margin:8px 0 10px}.endcta p{margin:0 0 16px;font-size:15px}
.toc a{display:grid;grid-template-columns:28px 1fr;gap:6px;padding:7px 0;border-bottom:1px dashed rgba(17,17,17,.3);font-size:14.5px;line-height:1.35}.toc a:last-child{border-bottom:0}.toc .no{font:500 11px var(--mono);color:var(--mute);padding-top:3px}.toc a:hover{background:var(--sig)}
.ytbox h3{font:900 40px/.88 var(--disp);text-transform:uppercase;margin:0 0 10px}.ytbox p{margin:0 0 16px;font-size:15px}
.alist a{display:block;padding:9px 0;border-bottom:1px dashed rgba(17,17,17,.3);font:600 15px/1.3 var(--body)}.alist a:last-child{border-bottom:0}.alist a em{display:block;font-style:normal;color:var(--mute);margin-bottom:3px}.alist a:hover{background:var(--sig)}
.arows{border-top:2px solid var(--ink)}
.arow{display:grid;grid-template-columns:44px minmax(0,1fr) 110px;gap:16px;align-items:start;padding:18px 8px;border-bottom:1px solid rgba(17,17,17,.22);transition:background .12s,color .12s}
.arow .no{font:500 12px var(--mono);color:var(--mute);padding-top:4px}.arow .at em{display:block;font-style:normal;color:var(--down);margin-bottom:6px}
.arow .at b{display:block;font:800 25px/1.02 var(--disp);text-transform:uppercase}.arow .at i{display:block;font:400 italic 17px/1.35 var(--serif);color:var(--ink2);margin-top:6px}
.arow .ad{text-align:right;color:var(--mute);line-height:1.6}
.arow:hover{background:var(--ink);color:var(--paper)}.arow:hover .at i,.arow:hover .ad,.arow:hover .no{color:#d8d2c4}.arow:hover .at em{color:var(--sig)}
.alead{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:26px;align-items:center;padding:26px 0;border-bottom:2px solid var(--ink)}
.alead:not(:has(.th)){grid-template-columns:1fr}
.alead .th{position:relative;display:block;aspect-ratio:16/9;border:2px solid var(--ink);box-shadow:6px 6px 0 var(--ink);overflow:hidden;background:#000}.alead .th img{width:100%;height:100%;object-fit:cover;display:block}
.alead .th i{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:70px;height:70px;border-radius:50%;background:var(--sig);border:2px solid var(--ink);font:24px/66px var(--body);text-align:center;font-style:normal;text-indent:5px}
.alead em{display:block;font-style:normal;color:var(--down);margin-bottom:10px}.alead b{display:block;font:900 clamp(34px,3.6vw,54px)/.92 var(--disp);text-transform:uppercase}.alead>span>i{display:block;font:400 italic 21px/1.3 var(--serif);color:var(--ink2);margin-top:12px}
.alead:hover b{background:var(--sig)}
.chips{display:flex;gap:8px;flex-wrap:wrap;padding:18px 0}.chips button{border:1px solid var(--ink);background:transparent;padding:6px 12px;border-radius:99px;font:500 12px var(--mono);text-transform:uppercase;letter-spacing:.04em;cursor:pointer}.chips button.on,.chips button:hover{background:var(--ink);color:var(--sig)}
.vlist a{display:grid;grid-template-columns:96px 1fr;gap:10px;align-items:center;padding:8px 0;border-bottom:1px dashed rgba(17,17,17,.3)}.vlist img{width:96px;aspect-ratio:16/9;object-fit:cover;border:1px solid var(--ink)}.vlist b{font:600 14px/1.3 var(--body)}.vlist a:hover b{background:var(--sig)}
@media(max-width:860px){.endcta{grid-template-columns:1fr}.endcta>div:first-child{border-right:0;border-bottom:2px solid var(--ink)}.alead{grid-template-columns:1fr}.post{padding-right:0}.arow{grid-template-columns:30px minmax(0,1fr)}.arow .ad{display:none}.prose{font-size:17px}}
@media(max-width:600px){
.ah,.post,.arow,.alead{overflow-wrap:anywhere}
.endcta,.nudge,.alead,.alead:not(:has(.th)){grid-template-columns:minmax(0,1fr)}
.endcta>div{padding:16px}.nudge .btn{grid-row:auto;grid-column:1;justify-self:start;margin-top:8px}
.chips button,.ytbar .btn{min-height:44px}
}
`;
