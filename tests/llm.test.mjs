import assert from 'node:assert/strict';
import { test, beforeEach, afterEach } from 'node:test';
import { generateJson } from '../src/llm.mjs';

const KEYS = ['GEMINI_API_KEY', 'GEMINI_MODEL', 'ANTHROPIC_API_KEY', 'LLM_ANTHROPIC_MODEL', 'LLM_PROVIDERS', 'GITHUB_ACTIONS'];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const realFetch = globalThis.fetch;
const realError = console.error;
let calls, log;

const reply = (status, body) => new Response(JSON.stringify(body), { status });
const gemini = (text) => reply(200, { candidates: [{ content: { parts: [{ text }] } }] });
const depleted = () => reply(402, { error: { code: 402, message: 'Your prepayment credits are depleted.' } });
const claude = (text, stop_reason = 'end_turn') => reply(200, { stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });

/** Every request goes to a mock; a host without one fails the test. */
function mock(routes) {
    globalThis.fetch = async (url, init) => {
        const { host } = new URL(url);
        calls.push({ host, url: String(url), headers: init.headers, body: JSON.parse(init.body) });
        if (!routes[host]) throw new Error(`Unexpected request to ${host}`);
        return routes[host]();
    };
}
const GEMINI = 'generativelanguage.googleapis.com';
const ANTHROPIC = 'api.anthropic.com';

beforeEach(() => {
    for (const k of KEYS) delete process.env[k];
    // Same provider order as the workflows.
    Object.assign(process.env, { GITHUB_ACTIONS: 'true', GEMINI_API_KEY: 'test-gemini', ANTHROPIC_API_KEY: 'test-anthropic' });
    calls = [];
    log = [];
    console.error = (...a) => log.push(a.join(' '));
});
afterEach(() => {
    globalThis.fetch = realFetch;
    console.error = realError;
    for (const k of KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
});

test('Gemini success never calls Anthropic', async () => {
    mock({ [GEMINI]: () => gemini('{"subject":"A"}') });
    assert.deepEqual(await generateJson('p', { system: 's' }), { subject: 'A' });
    assert.deepEqual(calls.map((c) => c.host), [GEMINI]);
});

test('Gemini 402 falls back to Claude Opus and returns the same parsed JSON', async () => {
    mock({ [GEMINI]: depleted, [ANTHROPIC]: () => claude('```json\n{"subject":"B","stories":[1,2]}\n```') });
    assert.deepEqual(await generateJson('the prompt', { system: 'the voice', temperature: 0.6 }), { subject: 'B', stories: [1, 2] });
    assert.deepEqual(calls.map((c) => c.host), [GEMINI, ANTHROPIC]);
    const { headers, body } = calls[1];
    assert.equal(headers['x-api-key'], 'test-anthropic');
    assert.equal(body.model, 'claude-opus-5-6');
    assert.equal(body.messages[0].content, 'the prompt');
    assert.match(body.system, /^the voice/);
    assert.ok(!('temperature' in body), 'the model rejects temperature');
    assert.ok(log.some((l) => /Gemini is out of credits\. Falling back/.test(l)));
});

test('LLM_ANTHROPIC_MODEL overrides the fallback model', async () => {
    process.env.LLM_ANTHROPIC_MODEL = 'claude-test-model';
    mock({ [GEMINI]: depleted, [ANTHROPIC]: () => claude('{}') });
    await generateJson('p');
    assert.equal(calls[1].body.model, 'claude-test-model');
});

test('Gemini 402 without an Anthropic key fails once with a clear error', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    mock({ [GEMINI]: depleted });
    await assert.rejects(generateJson('p'), /Gemini HTTP 402.*ANTHROPIC_API_KEY is not set/s);
    assert.deepEqual(calls.map((c) => c.host), [GEMINI]);
});

test('other Gemini errors do not use the paid fallback', async () => {
    mock({ [GEMINI]: () => reply(400, { error: { code: 400 } }) });
    await assert.rejects(generateJson('p'), /Gemini HTTP 400/);
    assert.deepEqual(calls.map((c) => c.host), [GEMINI]);
});

test('a cut-off Claude reply is an error, not a partial draft', async () => {
    mock({ [GEMINI]: depleted, [ANTHROPIC]: () => claude('{"subject":"half"}', 'max_tokens') });
    await assert.rejects(generateJson('p', { retries: 0 }), /stopped early \(max_tokens\)/);
});
