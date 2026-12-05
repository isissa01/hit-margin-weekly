// Kit (ConvertKit) API v4: create the weekly issue as an unscheduled draft broadcast.
// Approval stays in Kit: open the draft, review, then schedule or send.
import { loadEnv } from './env.mjs';

loadEnv();

export async function createKitDraft({ subject, previewText, html, description }) {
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
            public: false, // web archive copy is published when you send from Kit, if you choose
            send_at: null, // null = draft. Nothing is sent without your approval.
            // No subscriber_filter = all subscribers (Kit default). Verify on the first real draft.
        }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Kit HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.broadcast;
}
