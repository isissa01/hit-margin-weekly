// Fetch the past week's industry news and keep the business-relevant stories.
// Usage: node scripts/fetch-news.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fetchNews } from '../src/news.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
console.error('Fetching news feeds…');
const { status, items } = await fetchNews();
const business = items.filter((i) => i.score >= 7).sort((a, b) => b.score - a.score);
writeFileSync(`${root}/data/news.json`, JSON.stringify({ fetchedAt: new Date().toISOString(), status, items: business }, null, 2));
console.error(`\n${items.length} recent stories, ${business.length} business-relevant. Top 12:`);
for (const i of business.slice(0, 12)) console.error(`  [${String(i.score).padStart(2)}] ${i.source.padEnd(22)} ${i.title.slice(0, 95)}`);
