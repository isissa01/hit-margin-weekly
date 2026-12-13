// Kit (ConvertKit) API v4: create a broadcast — draft (sendAt=null) or scheduled to send automatically.
import { loadEnv } from './env.mjs';

loadEnv();

export async function createKitBroadcast({ subject, previewText, html, description, sendAt = null }) {
    const key = process.env.KIT_API_KEY;
    if (!key) throw new Error('KIT_API_KEY is not set.');
    const res = await fetch('https://api.kit.com/v4/broadcasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Kit-Api-Key': key },
        body: JSON.stringify({
            subject,
            preview_text: previewText,
            description,
            content: html,
            public: false,
            send_at: sendAt, // null = draft; ISO-8601 UTC timestamp = scheduled auto-send
        }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Kit HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.broadcast;
}

export const createKitDraft = createKitBroadcast;
