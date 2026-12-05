import { readFileSync } from 'node:fs';
const token = readFileSync(new URL('../.gh-token', import.meta.url), 'utf8').trim();
const H = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' };
const repo = 'isissa01/hit-margin-weekly';
const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/weekly.yml/dispatches`, { method: 'POST', headers: H, body: JSON.stringify({ ref: 'main' }) });
console.log('dispatch:', r.status);
if (!r.ok) console.log((await r.text()).slice(0, 300));
