// Build the static job-board site into output/site/.
// Usage: node scripts/build-site.mjs
import { readFileSync } from 'node:fs';
import { ROOT, loadConfig } from '../src/env.mjs';
import { buildSite } from '../src/site.mjs';
import { loadFeatured, applyFeatured } from '../src/featured.mjs';
import { loadArticles } from '../src/articles.mjs';
import { loadHistory } from '../src/snapshots.mjs';

const cfg = loadConfig();
const jobs = applyFeatured(JSON.parse(readFileSync(`${ROOT}/data/jobs.json`, 'utf8')).jobs, loadFeatured(ROOT));
const pinned = jobs.filter((j) => j.featured).length;
if (pinned) console.error(`${pinned} featured listing(s) pinned.`);
const companies = JSON.parse(readFileSync(`${ROOT}/data/companies.json`, 'utf8'));
const index = JSON.parse(readFileSync(`${ROOT}/data/hiring-index.json`, 'utf8'));
const articles = loadArticles(`${ROOT}/content/articles`, { includeDrafts: process.argv.includes('--drafts') });
const history = loadHistory(`${ROOT}/data/snapshots`);
const r = buildSite({ jobs, companies, index, cfg, outDir: `${ROOT}/output/site`, articles, history });
console.error(`${articles.length} article(s) published.`);
console.error(`Site built: ${r.pages} pages, ${r.withMarkup}/${r.jobs} job pages with Google JobPosting markup → output/site/`);
