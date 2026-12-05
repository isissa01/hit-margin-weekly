// Build the static job-board site into output/site/.
// Usage: node scripts/build-site.mjs
import { readFileSync } from 'node:fs';
import { ROOT, loadConfig } from '../src/env.mjs';
import { buildSite } from '../src/site.mjs';

const cfg = loadConfig();
const { jobs } = JSON.parse(readFileSync(`${ROOT}/data/jobs.json`, 'utf8'));
const companies = JSON.parse(readFileSync(`${ROOT}/data/companies.json`, 'utf8'));
const index = JSON.parse(readFileSync(`${ROOT}/data/hiring-index.json`, 'utf8'));
const r = buildSite({ jobs, companies, index, cfg, outDir: `${ROOT}/output/site` });
console.error(`Site built: ${r.pages} pages, ${r.withMarkup}/${r.jobs} job pages with Google JobPosting markup → output/site/`);
