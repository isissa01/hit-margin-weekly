// Fetch all jobs, write data/jobs.json, save today's snapshot, write the hiring index.
// Usage: node scripts/fetch-jobs.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fetchAllJobs, companySlug } from '../src/ats.mjs';
import { saveSnapshot, listSnapshots, loadSnapshot, hiringIndex } from '../src/snapshots.mjs';
import { jobIsOpen } from '../src/seo.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const companies = JSON.parse(readFileSync(`${root}/data/companies.json`, 'utf8'));
const today = new Date().toISOString().slice(0, 10);

console.error(`Fetching ${companies.length} companies…`);
const results = await fetchAllJobs(companies);
const jobs = results.flatMap((r) => r.jobs);
const failed = results.filter((r) => r.error).map((r) => ({ company: r.company.name, error: r.error }));

// Dedupe (same posting can appear twice in some boards).
const seen = new Set();
const unique = jobs.filter((j) => jobIsOpen(j) && (seen.has(j.id) ? false : seen.add(j.id)));

writeFileSync(`${root}/data/jobs.json`, JSON.stringify({ fetchedAt: new Date().toISOString(), failed, jobs: unique }));

// Daily site refreshes pass --no-index so the hiring index stays week-over-week.
if (process.argv.includes('--no-index')) {
    console.error(`\n${unique.length} jobs from ${companies.length - failed.length}/${companies.length} companies (snapshot and index unchanged).`);
    process.exit(0);
}

const snapDir = `${root}/data/snapshots`;
const before = listSnapshots(snapDir).filter((f) => f < `${today}.json`);
saveSnapshot(snapDir, today, unique, results.filter((r) => !r.error).map((r) => companySlug(r.company)));
const prev = before.length ? loadSnapshot(snapDir, before.at(-1)) : null;
const slugMap = companies.map((c) => ({ slug: companySlug(c), name: c.name }));
const index = hiringIndex(loadSnapshot(snapDir, `${today}.json`), prev, slugMap);
index.date = today;
index.comparedTo = before.at(-1)?.replace('.json', '') ?? null;
writeFileSync(`${root}/data/hiring-index.json`, JSON.stringify(index, null, 2));

console.error(`\n${unique.length} jobs from ${companies.length - failed.length}/${companies.length} companies` +
    (failed.length ? ` (failed: ${failed.map((f) => f.company).join(', ')})` : '') +
    (index.baseline ? ' — baseline snapshot saved.' : ` — vs ${index.comparedTo}: +${index.added} new, −${index.closed} closed.`));
