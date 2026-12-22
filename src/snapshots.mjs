// Weekly job snapshots and the hiring index (who's hiring / who's pulling back).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function saveSnapshot(dir, date, jobs, coveredCompanies) {
    mkdirSync(dir, { recursive: true });
    const slim = jobs.map((j) => ({ id: j.id, c: j.companySlug, t: j.title, k: j.category, p: j.postedAt }));
    writeFileSync(join(dir, `${date}.json`), JSON.stringify(slim));
    if (Array.isArray(coveredCompanies)) {
        writeFileSync(join(dir, `${date}.coverage.json`), JSON.stringify([...new Set(coveredCompanies)].sort()));
    }
}

export function listSnapshots(dir) {
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
}

export function loadSnapshot(dir, file) {
    return JSON.parse(readFileSync(join(dir, file), 'utf8'));
}

export function loadHistory(dir) {
    return listSnapshots(dir).map((file) => {
        const date = file.slice(0, -5);
        const coveragePath = join(dir, `${date}.coverage.json`);
        return { date, jobs: loadSnapshot(dir, file), coverage: existsSync(coveragePath) ? loadSnapshot(dir, `${date}.coverage.json`) : null };
    });
}

/** Companies that had plenty of roles and now show none: almost always a broken feed, not a real drop. */
export function emptiedFeeds(current, prev, min = 10) {
    const now = new Set(current.map((j) => j.c));
    const before = new Map();
    for (const j of prev ?? []) before.set(j.c, (before.get(j.c) ?? 0) + 1);
    return [...before].filter(([slug, n]) => n >= min && !now.has(slug)).map(([slug]) => slug);
}

/**
 * Compare two snapshots. Returns per-company open-role counts, new and closed roles,
 * and sector/category totals. `prev` may be null on the first run (baseline).
 */
export function hiringIndex(current, prev, companies) {
    const nameBySlug = Object.fromEntries(companies.map((c) => [c.slug, c.name]));
    const byCompany = new Map();
    const bump = (slug) => {
        if (!byCompany.has(slug)) byCompany.set(slug, { companySlug: slug, open: 0, prevOpen: null, added: 0, closed: 0, newTitles: [] });
        return byCompany.get(slug);
    };
    const prevIds = new Set((prev ?? []).map((j) => j.id));
    const curIds = new Set(current.map((j) => j.id));
    for (const j of current) {
        const row = bump(j.c);
        row.open++;
        if (prev && !prevIds.has(j.id)) { row.added++; if (row.newTitles.length < 5) row.newTitles.push(j.t); }
    }
    if (prev) {
        const prevCounts = new Map();
        for (const j of prev) prevCounts.set(j.c, (prevCounts.get(j.c) ?? 0) + 1);
        for (const [slug, n] of prevCounts) bump(slug).prevOpen = n;
        for (const j of prev) if (!curIds.has(j.id)) bump(j.c).closed++;
        for (const row of byCompany.values()) row.prevOpen ??= 0;
    }
    const rows = [...byCompany.values()].map((r) => ({ ...r, company: nameBySlug[r.companySlug] ?? r.companySlug, net: r.prevOpen == null ? null : r.open - r.prevOpen }));
    const categories = {};
    for (const j of current) categories[j.k] = (categories[j.k] ?? 0) + 1;
    return {
        baseline: !prev,
        totalOpen: current.length,
        companiesTracked: companies.length,
        prevTotalOpen: prev ? prev.length : null,
        added: prev ? current.filter((j) => !prevIds.has(j.id)).length : null,
        closed: prev ? prev.filter((j) => !curIds.has(j.id)).length : null,
        rows: rows.sort((a, b) => (b.net ?? 0) - (a.net ?? 0) || b.open - a.open),
        categories: Object.entries(categories).sort((a, b) => b[1] - a[1]),
    };
}
