// One-time: read the clipboard (Kit API key) and append KIT_API_KEY to .env. Never prints the key.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pwsh = 'powershell -NoProfile -Command "Get-Clipboard -Raw"';
const key = execSync(pwsh).toString().replace(/^\uFEFF/, '').trim();
if (!key.startsWith('kit_')) throw new Error(`Clipboard does not look like a Kit key (len ${key.length}). Copy it again.`);
const path = `${root}/.env`;
let env = readFileSync(path, 'utf8');
env = env.replace(/^KIT_API_KEY=.*$/m, '').replace(/\n{3,}/g, '\n\n').trimEnd();
env += `\nKIT_API_KEY=${key}\n`;
writeFileSync(path, env);
console.log(`.env updated: KIT_API_KEY set (${key.length} chars, ends …${key.slice(-4)})`);
