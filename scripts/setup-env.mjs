// One-time: create .env with the Gemini key taken from the AI-visibility smoke-test input (never printed).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const envPath = `${root}/.env`;
if (existsSync(envPath)) { console.log('.env already exists, leaving it alone'); process.exit(0); }
const src = `${root}/../ai-visibility-multilingual/INPUT.smoke.json`;
const key = JSON.parse(readFileSync(src, 'utf8').replace(/^﻿/, '')).geminiApiKey;
if (!key) throw new Error('No geminiApiKey found in the smoke-test input.');
writeFileSync(envPath, `# Local secrets. Never commit.\nGEMINI_API_KEY=${key}\nGEMINI_MODEL=gemini-3.5-flash\n# KIT_API_KEY=  (add after creating the Kit account)\n`);
console.log('.env created with GEMINI_API_KEY (value hidden)');
