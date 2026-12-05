// Print probe results as one line per company.
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(new URL('../data/probe-results.json', import.meta.url), 'utf8').replace(/^﻿/, ''));
for (const [name, hits] of Object.entries(r)) {
    console.log(name.padEnd(32), hits.map((h) => `${h.ats}:${h.slug}(${h.jobs}) "${(h.sample ?? '').slice(0, 40)}"`).join(' | '));
}
