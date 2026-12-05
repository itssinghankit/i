// The Gemini helper's model fallback: busy (503/429) or slow models are skipped for the next one;
// a real error (e.g. bad key) stops at once. fetch is replaced, so nothing calls Google.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { geminiClient } from '../src/lib/gemini.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const ok = (text) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const err = (status, message) => ({ ok: false, status, statusText: 'x', json: async () => ({ error: { message } }) });
// Pretend Gemini: answers per model name.
function fake(byModel) {
  const asked = [];
  globalThis.fetch = async (url, opts) => {
    const model = decodeURIComponent(url.match(/models\/([^:]+):/)[1]);
    asked.push(model);
    const r = byModel[model];
    if (r === 'hang') return new Promise((_, bad) => opts.signal.addEventListener('abort', () => bad(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    return r;
  };
  return asked;
}
const client = () => geminiClient({ geminiKey: 'k', geminiModel: 'a', geminiFallbackModels: ['b', 'c'] });

test('a busy model is skipped for the next one', async () => {
  const asked = fake({ a: err(503, 'high demand'), b: ok('## In short\nfrom b') });
  assert.match(await client().explainLearning({ title: 't' }), /from b/);
  assert.deepEqual(asked, ['a', 'b']);
});

test('a slow model is given up on, and the next one answers', async () => {
  const asked = fake({ a: 'hang', b: ok('["one","two","three"]') });
  const t = Date.now();
  assert.deepEqual(await client().rewriteScript('hello'), ['one', 'two', 'three']);
  assert.deepEqual(asked, ['a', 'b']);
  assert.ok(Date.now() - t < 16000, 'gave up on the slow one after its own limit');
});

test('a real error (bad key) stops at once, without trying other models', async () => {
  const asked = fake({ a: err(400, 'API key not valid'), b: ok('x') });
  await assert.rejects(client().explainLearning({ title: 't' }), (e) => e.status === 502 && /API key not valid/.test(e.message));
  assert.deepEqual(asked, ['a']);
});

test('all models busy: a clear "busy" error', async () => {
  fake({ a: err(503, 'high demand'), b: err(429, 'quota'), c: err(503, 'high demand') });
  await assert.rejects(client().explainLearning({ title: 't' }), (e) => e.status === 504 && /Gemini/.test(e.message));
});

test('book summary: if web search is refused (quota), it is written without search and says so', async () => {
  const asked = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    asked.push(body.tools ? 'search' : 'plain');
    return body.tools ? err(429, 'You exceeded your current quota') : ok('## Your learnings\n- x');
  };
  const r = await client().summarizeBook({ title: 'Book' }, []);
  assert.equal(r.searched, false);
  assert.deepEqual(r.sources, []);
  assert.match(r.text, /Your learnings/);
  assert.deepEqual(asked, ['search', 'search', 'search', 'plain']);
});

test('script rewrite: list markers Gemini copies from the script are removed', async () => {
  fake({ a: ok('["- jaise hi wahan pahuncha", ">>> wahan reach kiya", "phir kya"]') });
  assert.deepEqual(await client().rewriteScript('x'), ['jaise hi wahan pahuncha', 'wahan reach kiya', 'phir kya']);
});
