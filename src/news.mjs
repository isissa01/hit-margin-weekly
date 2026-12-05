// Industry news from public RSS/Atom feeds, scored for "business of games & entertainment" relevance.

export const FEEDS = [
    { name: 'GamesIndustry.biz', url: 'https://www.gamesindustry.biz/feed', sector: 'games' },
    { name: 'Game Developer', url: 'https://www.gamedeveloper.com/rss.xml', sector: 'games' },
    { name: 'VGC', url: 'https://www.videogameschronicle.com/feed/', sector: 'games' },
    { name: 'PocketGamer.biz', url: 'https://www.pocketgamer.biz/rss/', sector: 'games' },
    { name: 'Deadline', url: 'https://deadline.com/feed/', sector: 'entertainment' },
    { name: 'Variety', url: 'https://variety.com/feed/', sector: 'entertainment' },
    { name: 'The Hollywood Reporter', url: 'https://www.hollywoodreporter.com/feed/', sector: 'entertainment' },
    { name: 'TheWrap', url: 'https://www.thewrap.com/feed/', sector: 'entertainment' },
    { name: 'Boxoffice Pro', url: 'https://www.boxofficepro.com/feed/', sector: 'entertainment' },
];

const decode = (s) => String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"').replace(/&#8211;|&#8212;/g, '-').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function tag(block, name) {
    const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block);
    return m ? m[1] : '';
}

/** Minimal RSS 2.0 + Atom parser (title, link, date, summary). */
export function parseFeed(xml) {
    const items = [];
    const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
    for (const b of blocks) {
        let link = decode(tag(b, 'link'));
        if (!link) link = /<link[^>]*href="([^"]+)"/i.exec(b)?.[1] ?? '';
        const date = decode(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
        items.push({
            title: decode(tag(b, 'title')),
            link: link.trim(),
            publishedAt: date ? new Date(date).toISOString() : null,
            summary: decode(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content')).slice(0, 600),
            categories: (b.match(/<category[^>]*>([\s\S]*?)<\/category>/gi) ?? []).map((c) => decode(c)).slice(0, 8),
        });
    }
    return items.filter((i) => i.title && i.link);
}

const BUSINESS = [
    [/\b(layoffs?|laid off|lay off|job cuts?|redundanc|restructur|clos(e|es|ed|ing|ure)|shut(s|ting)? down|union)/i, 5],
    [/\b(acqui(re|res|red|sition)|merger|buyout|takeover|sells? (to|its)|deal|investment|invest(s|ed)?|funding|raises?|round|ipo|valuation)/i, 5],
    [/\b(revenue|earnings|profit|loss(es)?|quarter(ly)?|q[1-4]|fiscal|guidance|forecast|shares?|stock|investors?|results)/i, 5],
    [/\b(box office|opening weekend|grossed?|ticket sales|weekend|domestic|global debut)/i, 5],
    [/\$\s?\d|\d+(\.\d+)? ?(million|billion|m\b|bn\b)|\d+%/i, 4],
    [/\b(sales|sold|units|players|downloads|subscribers?|price (hike|increase)|pricing|subscription|ad (tier|revenue)|streaming wars)/i, 3],
    [/\b(ceo|cfo|president|executive|steps down|appointed|hires?|exits?|departure)/i, 2],
    [/\b(studio|publisher|platform|distributor|exhibitor|theater chain|strike|tariff|regulat|antitrust|lawsuit|sued|ftc|eu)/i, 2],
];
const NOISE = /\b(review|trailer|teaser|first look|recap|cast(s|ing)?|red carpet|photos?|watch:|podcast|best .* of|ranking|quiz|horoscope|obituar|dies at|wedding|spoilers?|how to watch)\b/i;

export function businessScore(item) {
    const text = `${item.title} ${item.summary}`;
    let score = 0;
    for (const [re, w] of BUSINESS) if (re.test(text)) score += w;
    if (NOISE.test(item.title)) score -= 8;
    return score;
}

export async function fetchNews({ sinceDays = 8, log = console.error } = {}) {
    const since = Date.now() - sinceDays * 864e5;
    const all = [];
    const status = [];
    await Promise.all(FEEDS.map(async (f) => {
        try {
            const controller = new AbortController();
            const t = setTimeout(() => controller.abort(), 20000);
            const res = await fetch(f.url, { signal: controller.signal, headers: { 'User-Agent': 'HitMarginWeekly/0.1 (newsletter; RSS reader)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' } });
            clearTimeout(t);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const items = parseFeed(await res.text());
            const fresh = items.filter((i) => !i.publishedAt || Date.parse(i.publishedAt) >= since);
            for (const i of fresh) all.push({ ...i, source: f.name, sector: f.sector, score: businessScore(i) });
            status.push({ feed: f.name, ok: true, items: items.length, fresh: fresh.length });
        } catch (err) {
            status.push({ feed: f.name, ok: false, error: err.message });
        }
    }));
    for (const s of status) log(`  ${s.feed.padEnd(24)} ${s.ok ? `${s.fresh}/${s.items} recent` : `FAILED ${s.error}`}`);
    // Dedupe near-identical headlines across outlets (keep the higher score).
    const seen = new Map();
    for (const i of all.sort((a, b) => b.score - a.score)) {
        const key = i.title.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 3).slice(0, 6).join(' ');
        if (!seen.has(key)) seen.set(key, i);
    }
    return { status, items: [...seen.values()] };
}
