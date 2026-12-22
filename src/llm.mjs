// Text model calls that return JSON. Tries each provider that is available on this machine, in order:
//   claude  Claude Code CLI, using its own sign-in   (LLM_CLAUDE_MODEL, default opus)
//   codex   Codex CLI, using its own ChatGPT sign-in (its default model)
//   gemini  Gemini API, needs GEMINI_API_KEY
// LLM_PROVIDERS="gemini" (comma-separated) overrides the order. In GitHub Actions only gemini exists.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnv } from './env.mjs';

loadEnv();

const TIMEOUT_MS = 6 * 60_000;

export function parseJson(text) {
    const s = String(text).trim();
    try { return JSON.parse(s.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { /* look for the object inside prose */ }
    const start = s.search(/[{[]/);
    const end = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
    if (start < 0 || end <= start) throw new Error(`No JSON in the reply: ${s.slice(0, 120)}`);
    return JSON.parse(s.slice(start, end + 1));
}

// Every argument is fixed in this file. Prompt text only travels through stdin and files, so it can't reach the shell.
function run(command, args, input, cwd) {
    return new Promise((resolve, reject) => {
        const child = spawn([command, ...args].join(' '), { cwd, shell: true, windowsHide: true });
        let out = '', err = '';
        const timer = setTimeout(() => { child.kill(); reject(new Error(`${command} timed out`)); }, TIMEOUT_MS);
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { err += d; });
        child.stdin.on('error', () => {});
        child.on('error', (e) => { clearTimeout(timer); reject(e); });
        child.on('close', (code) => {
            clearTimeout(timer);
            if (code === 0) resolve(out);
            else reject(new Error(`${command} exited ${code}: ${(err || out).trim().slice(-300)}`));
        });
        child.stdin.end(input, 'utf8');
    });
}

async function inTempFolder(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'hm-llm-'));
    try { return await fn(dir); } finally { try { rmSync(dir, { recursive: true, force: true }); } catch { /* still in use on Windows */ } }
}

const providers = {
    claude: ({ prompt, system }) => inTempFolder(async (dir) => {
        const model = process.env.LLM_CLAUDE_MODEL || 'opus';
        if (!/^[\w.-]+$/.test(model)) throw new Error('LLM_CLAUDE_MODEL is not a model name.');
        writeFileSync(join(dir, 'system.txt'), `${system ?? ''}\n\nReply with the JSON only.`);
        // No tools and no settings: news text can't make it do anything except write.
        const out = await run('claude', ['-p', '--model', model, '--output-format', 'json', '--tools', '""', '--setting-sources', '""',
            '--strict-mcp-config', '--no-session-persistence', '--system-prompt-file', 'system.txt'], prompt, dir);
        const result = JSON.parse(out);
        if (result.is_error) throw new Error(`Claude: ${String(result.result).slice(0, 200)}`);
        return parseJson(result.result);
    }),
    codex: ({ prompt, system }) => inTempFolder(async (dir) => {
        await run('codex', ['exec', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', '-s', 'read-only', '-o', 'reply.txt', '-'],
            `${system ?? ''}\n\n${prompt}\n\nReply with the JSON only. Don't run commands or read files.`, dir);
        return parseJson(readFileSync(join(dir, 'reply.txt'), 'utf8'));
    }),
    gemini: async ({ prompt, system, temperature }) => {
        const key = process.env.GEMINI_API_KEY;
        if (!key) throw new Error('GEMINI_API_KEY is not set.');
        const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const body = {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
            generationConfig: { temperature, responseMimeType: 'application/json', maxOutputTokens: 8192 },
        };
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
        if (!res.ok) throw Object.assign(new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`), { fatal: res.status !== 429 && res.status < 500 });
        const data = await res.json();
        const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
        if (!text) throw new Error(`Empty response (finishReason ${data.candidates?.[0]?.finishReason ?? 'none'})`);
        return parseJson(text);
    },
};

export async function generateJson(prompt, { system, temperature = 0.4, retries = 2 } = {}) {
    const order = (process.env.LLM_PROVIDERS || (process.env.GITHUB_ACTIONS ? 'gemini' : 'claude,codex,gemini')).split(',').map((s) => s.trim()).filter(Boolean);
    const errors = [];
    for (const name of order) {
        if (!providers[name]) throw new Error(`Unknown provider "${name}" in LLM_PROVIDERS.`);
        for (let attempt = 0; attempt <= (name === 'gemini' ? retries : 1); attempt++) {
            try {
                const out = await providers[name]({ prompt, system, temperature });
                console.error(`Written by ${name}.`);
                return out;
            } catch (err) {
                errors.push(`${name}: ${err.message}`);
                console.error(errors.at(-1));
                if (err.fatal) break;
                await new Promise((r) => setTimeout(r, 3000 * 2 ** attempt));
            }
        }
    }
    throw new Error(`No text model worked. ${errors.join(' | ')}`);
}