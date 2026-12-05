// Show a sample of job titles that fell into the "Other" category (to improve the rules).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const { jobs } = JSON.parse(readFileSync(`${root}/data/jobs.json`, 'utf8'));
const other = jobs.filter((j) => j.category === 'Other');
for (const j of other.filter((_, i) => i % 4 === 0).slice(0, 70)) console.log(`${j.company.slice(0, 14).padEnd(14)} | ${j.title.slice(0, 70)} | ${j.department.slice(0, 25)}`);
