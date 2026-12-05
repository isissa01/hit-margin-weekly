// One-time: verify the Kit API key works by creating and deleting a draft broadcast.
import { loadEnv, ROOT } from '../src/env.mjs';
loadEnv();
const key = process.env.KIT_API_KEY;
const H = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Kit-Api-Key': key };

const res = await fetch('https://api.kit.com/v4/broadcasts', { method: 'POST', headers: H, body: JSON.stringify({ subject: 'API test (safe to delete)', preview_text: 'pipeline check', content: '<p>Test.</p>', public: false, send_at: null }) });
const body = await res.json().catch(() => ({}));
console.log('create:', res.status, res.ok ? `id ${body.broadcast?.id}` : JSON.stringify(body).slice(0, 300));
if (!res.ok) process.exit(1);
const id = body.broadcast.id;
const del = await fetch(`https://api.kit.com/v4/broadcasts/${id}`, { method: 'DELETE', headers: H });
console.log('delete:', del.status, del.ok ? '' : (await del.text()).slice(0, 200));
