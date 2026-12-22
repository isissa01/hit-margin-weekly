// Write this week's newsletter stories into data/stories.json. scripts/draft-issue.mjs turns them into the issue.
// Usage: node scripts/write-stories.mjs   (after fetch-news.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { ROOT, loadConfig } from '../src/env.mjs';
import { draftStories } from '../src/issue.mjs';

const { items } = JSON.parse(readFileSync(`${ROOT}/data/news.json`, 'utf8'));
let best = null;
for (let i = 0; i < 3 && best?.flags.length !== 0; i++) {
    const out = await draftStories(items, { maxStories: loadConfig().issue.maxStories });
    console.error(`${out.subject} (${out.flags.length} flag(s))`);
    if (!best || out.flags.length < best.flags.length) best = out;
}
writeFileSync(`${ROOT}/data/stories.json`, JSON.stringify({ date: new Date().toISOString().slice(0, 10), ...best }, null, 2));
