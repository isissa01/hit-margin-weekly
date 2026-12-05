// Gemini generateContent with JSON output and retries.
import { loadEnv } from './env.mjs';

loadEnv();

export async function generateJson(prompt, { system, model = process.env.GEMINI_MODEL || 'gemini-3.5-flash', temperature = 0.4, retries = 3 } = {}) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY is not set (run: node scripts/setup-env.mjs, or add it to .env).');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        generationConfig: { temperature, responseMimeType: 'application/json', maxOutputTokens: 8192 },
    };
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
            if (res.status === 429 || res.status >= 500) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
            if (!res.ok) throw Object.assign(new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`), { fatal: true });
            const data = await res.json();
            const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
            if (!text) throw new Error(`Empty response (finishReason ${data.candidates?.[0]?.finishReason ?? 'none'})`);
            return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
        } catch (err) {
            lastErr = err;
            if (err.fatal) throw err;
            await new Promise((r) => setTimeout(r, 3000 * 2 ** attempt));
        }
    }
    throw lastErr;
}
