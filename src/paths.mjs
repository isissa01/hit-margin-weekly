// URL paths shared by the site builder and the newsletter, so links always match.
import { slugify } from './ats.mjs';

export function jobSlug(job) {
    const short = job.id.split('-').at(-1).slice(-8);
    return `${job.companySlug}-${slugify(job.title).slice(0, 50)}-${short}`.replace(/-+/g, '-');
}

export const jobPath = (job) => `/jobs/${jobSlug(job)}.html`;
export const companyPath = (slug) => `/companies/${slug}.html`;
export const categoryPath = (cat) => `/categories/${slugify(cat)}.html`;
export const toolsPath = (cat) => (cat ? `/tools/${slugify(cat)}.html` : '/tools/');
export const url = (siteUrl, path) => `${siteUrl.replace(/\/$/, '')}${path}`;
