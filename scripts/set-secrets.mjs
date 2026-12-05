// One-time: set KIT_API_KEY + GEMINI_API_KEY repo secrets via GitHub API using .gh-token. Never prints secrets.
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const token = readFileSync(`${root}/.gh-token`, 'utf8').trim();
const repo = 'isissa01/hit-margin-weekly';
const H = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };

const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: H });
console.log('repo check:', r.status);
if (!r.ok) { console.log((await r.text()).slice(0, 200)); process.exit(1); }

const keyRes = await fetch(`https://api.github.com/repos/${repo}/actions/secrets/public-key`, { headers: H });
if (!keyRes.ok) { console.log('public-key', keyRes.status, (await keyRes.text()).slice(0, 200)); process.exit(1); }
const { key: keyB64, key_id } = await keyRes.json();
const pem = `-----BEGIN PUBLIC KEY-----\n${keyB64.match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----`;

const env = Object.fromEntries(readFileSync(`${root}/.env`, 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
for (const name of ['KIT_API_KEY', 'GEMINI_API_KEY']) {
    const plain = Buffer.from(env[name] ?? '', 'utf8');
    if (!plain.length) throw new Error(`${name} missing in .env`);
    const encrypted = crypto.publicEncrypt({ key: pem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, plain).toString('base64');
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/secrets/${name}`, { method: 'PUT', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ encrypted_value: encrypted, key_id }) });
    console.log(`secret ${name}:`, res.status);
}
