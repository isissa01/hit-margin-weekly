// Paid featured listings: stored in data/featured.json (public repo, so no emails or payment ids),
// pinned to the top of the board and included in the newsletter until they expire.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { categorize, slugify } from './ats.mjs';

export const FEATURED_DAYS = 30;

export function loadFeatured(root) {
    const path = `${root}/data/featured.json`;
    if (!existsSync(path)) return [];
    return JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, '')).listings ?? [];
}

export const shortHash = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 12);

/** Compare job links loosely: ignore protocol, www, trailing slash, hash and tracking params. */
export function normUrl(u) {
    try {
        const x = new URL(String(u).trim());
        for (const k of [...x.searchParams.keys()]) if (/^(utm_|gh_src|source|ref$|lever-source)/i.test(k)) x.searchParams.delete(k);
        x.searchParams.sort();
        const q = x.searchParams.toString();
        return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${q ? `?${q}` : ''}`.toLowerCase();
    } catch {
        return null;
    }
}

export function isHttpUrl(u) {
    try {
        return /^https?:$/.test(new URL(String(u).trim()).protocol);
    } catch {
        return false;
    }
}

/**
 * Mark active listings as featured. A listing whose job is already on the board just gets the tag;
 * otherwise a minimal job is added from what the employer entered at checkout.
 * Returns a new array with featured jobs first (newest purchase first), then everything else.
 */
export function applyFeatured(jobs, listings, now = Date.now()) {
    const active = listings.filter((l) => isHttpUrl(l.jobUrl) && Date.parse(l.expires) > now)
        .sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt));
    if (!active.length) return jobs;
    const byUrl = new Map(jobs.map((j) => [normUrl(j.url), j]));
    const pinned = [];
    for (const l of active) {
        let j = byUrl.get(normUrl(l.jobUrl));
        if (j) {
            j = { ...j, featured: true, featuredUntil: l.expires };
        } else {
            const company = String(l.company || 'Hiring company').trim();
            const title = String(l.title || 'Open role').trim();
            j = {
                id: `featured-${l.ref ?? shortHash(l.jobUrl)}`,
                company, companySlug: slugify(company), companySite: l.companySite ?? '', sector: l.sector ?? 'games', ats: 'featured',
                title, category: l.category ?? categorize(title), department: '',
                location: l.location || 'See listing', workplace: '', employmentType: '',
                postedAt: l.paidAt, updatedAt: l.paidAt, url: String(l.jobUrl).trim(),
                descriptionHtml: '', salary: null, salaryText: null,
                featured: true, featuredUntil: l.expires,
            };
        }
        if (!pinned.some((p) => p.id === j.id)) pinned.push(j);
    }
    const ids = new Set(pinned.map((p) => p.id));
    return [...pinned, ...jobs.filter((j) => !ids.has(j.id))];
}
