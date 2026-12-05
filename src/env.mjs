// Tiny .env loader (no dependency). Existing process.env values win.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

export function loadEnv() {
    const path = `${ROOT}/.env`;
    if (!existsSync(path)) return;
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
        const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
        if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
}

export function loadConfig() {
    return JSON.parse(readFileSync(`${ROOT}/config.json`, 'utf8'));
}
