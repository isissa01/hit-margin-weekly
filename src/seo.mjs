// Only use known dates from the source; an unknown date is not a fresh update.
export function sourceDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return null;
    const day = value.slice(0, 10);
    const midnight = Date.parse(day);
    if (!Number.isFinite(Date.parse(value)) || !Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== day) return null;
    return value;
}

export function jobLastModified(job, now = new Date()) {
    return [sourceDate(job.updatedAt), sourceDate(job.postedAt)]
        .filter((date) => date && Date.parse(date) <= now.getTime())
        .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
}

export function jobIsOpen(job, now = new Date()) {
    const until = sourceDate(job.validThrough);
    if (!until) return true;
    // A date without a time includes the entire date.
    return now.getTime() < Date.parse(until) + (until.length === 10 ? 864e5 : 0);
}

export function makeSitemap(pages, absolute, esc, modified) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.filter((p) => !/\/(thanks|welcome|404)\.html$/.test(p)).map((p) => {
        const date = sourceDate(modified.get(p));
        return `<url><loc>${esc(absolute(p))}</loc>${date ? `<lastmod>${esc(date)}</lastmod>` : ''}</url>`;
    }).join('\n')}\n</urlset>\n`;
}
