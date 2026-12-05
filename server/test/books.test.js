// Books, learnings from a book, the Gemini summary and reading text from a photo.
// Gemini is replaced by a fake, so these tests never call Google. Dates come from today(), so any day works.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'i-books-')), 'db.json');
process.env.SEED_DEMO = 'true';
delete process.env.GEMINI_API_KEY;

const { openStore } = await import('../src/db/store.js');
const { seedIfEmpty } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');
const { today, addDays } = await import('../src/lib/dates.js');

const calls = [];
const fakeGemini = {
  model: 'fake-model',
  async summarizeBook(book, learnings) {
    calls.push({ book: book.title, learnings: learnings.map((l) => l.title) });
    return { text: `## Your learnings\n- ${learnings.length} saved`, sources: [{ title: 'Example', url: 'https://example.com' }] };
  },
  async explainLearning(l, { category, book }) { calls.push({ explain: l.title, category: category?.title, book: book?.title }); return '## In short\nIt works.'; },
  async readImage(base64, mimeType) { calls.push({ ocr: mimeType, size: base64.length }); return 'Line one\nLine two'; },
};

let server, noKeyServer, base, noKeyBase;
const call = async (method, url, body, b = base) => {
  const res = await fetch(b + url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  const store = await openStore();
  await seedIfEmpty(store, true);
  server = createApp(store, { gemini: fakeGemini }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  noKeyServer = createApp(store).listen(0); // real Gemini client, but no key set
  noKeyBase = `http://127.0.0.1:${noKeyServer.address().port}/api/v1`;
});
after(() => { server.close(); noKeyServer.close(); setTimeout(() => process.exit(0), 50); });

test('add, list and finish a book; dates are checked', async () => {
  const b = await call('POST', '/books', { title: 'Atomic Habits', author: 'James Clear', category: 'Self-help', about: 'Small habits, big results' });
  assert.equal(b.status, 201);
  assert.equal(b.body.startedOn, today(), 'starts today by default');
  assert.equal(b.body.finishedOn, null, 'still reading');
  assert.equal((await call('PATCH', `/books/${b.body._id}`, { finishedOn: 'tomorrow' })).status, 400);
  assert.equal((await call('PATCH', `/books/${b.body._id}`, { finishedOn: addDays(today(), -400) })).status, 400, 'cannot finish before starting');
  const done = await call('PATCH', `/books/${b.body._id}`, { finishedOn: today() });
  assert.equal(done.body.finishedOn, today());
  const reading = (await call('POST', '/books', { title: 'Deep Work', startedOn: addDays(today(), -3) })).body;
  const list = (await call('GET', '/books')).body;
  assert.ok(list.findIndex((x) => x._id === reading._id) < list.findIndex((x) => x._id === b.body._id), 'books being read come first');
});

test('learnings can come from a book; the book lists them; deleting the book keeps them', async () => {
  const book = (await call('POST', '/books', { title: 'Thinking, Fast and Slow' })).body;
  const cat = (await call('GET', '/learnCategories')).body[0];
  const l = await call('POST', '/learnings', { title: 'System 1 is fast', categoryId: cat._id, bookId: book._id });
  assert.equal(l.status, 201);
  assert.equal(l.body.bookId, book._id);
  assert.equal((await call('POST', '/learnings', { title: 'x', categoryId: cat._id, bookId: 'nope' })).status, 400);
  const plain = (await call('POST', '/learnings', { title: 'Not from a book', categoryId: cat._id })).body;
  assert.equal(plain.bookId, null);
  const fromBook = (await call('GET', `/learnings?bookId=${book._id}`)).body;
  assert.deepEqual(fromBook.map((x) => x.title), ['System 1 is fast']);

  await call('DELETE', `/books/${book._id}`);
  const still = (await call('GET', '/learnings')).body.find((x) => x._id === l.body._id);
  assert.ok(still, 'the learning is kept');
  assert.equal(still.bookId, null);
});

test('summary: uses the book and its learnings, and is saved on the book', async () => {
  const book = (await call('POST', '/books', { title: 'Sapiens', author: 'Yuval Noah Harari' })).body;
  const cat = (await call('GET', '/learnCategories')).body[0];
  await call('POST', '/learnings', { title: 'Stories unite people', categoryId: cat._id, bookId: book._id });
  const r = await call('POST', `/books/${book._id}/summary`);
  assert.equal(r.status, 200);
  assert.match(r.body.summary.text, /## Your learnings/);
  assert.equal(r.body.summary.learningsCount, 1);
  assert.equal(r.body.summary.sources[0].url, 'https://example.com');
  assert.deepEqual(calls.at(-1), { book: 'Sapiens', learnings: ['Stories unite people'] });
  // Saved: listing books returns it without calling Gemini again.
  const n = calls.length;
  assert.ok((await call('GET', '/books')).body.find((x) => x._id === book._id).summary.text);
  assert.equal(calls.length, n);
});

test('photo to text: returns the text; checks the input; big photos are accepted', async () => {
  const img = Buffer.alloc(900 * 1024, 7).toString('base64'); // ~1.2 MB of base64, over the normal 100 KB limit
  const r = await call('POST', '/ocr', { image: img, mimeType: 'image/jpeg' });
  assert.equal(r.status, 200);
  assert.equal(r.body.text, 'Line one\nLine two');
  assert.equal((await call('POST', '/ocr', { image: 'abc' })).status, 400);
  assert.equal((await call('POST', '/ocr', { image: img, mimeType: 'application/pdf' })).status, 400);
});

test('without a Gemini key: summary and photo reading say so clearly (503)', async () => {
  const book = (await call('POST', '/books', { title: 'No key book' }, noKeyBase)).body;
  const s = await call('POST', `/books/${book._id}/summary`, null, noKeyBase);
  assert.equal(s.status, 503);
  assert.match(s.body.error, /Gemini key not set/);
  const o = await call('POST', '/ocr', { image: 'x'.repeat(200) }, noKeyBase);
  assert.equal(o.status, 503);
});

test('✨ explain a learning: uses its category and book, and is saved on it', async () => {
  const book = (await call('POST', '/books', { title: 'Mindset' })).body;
  const cat = (await call('GET', '/learnCategories')).body[0];
  const l = (await call('POST', '/learnings', { title: 'Effort grows ability', categoryId: cat._id, bookId: book._id })).body;
  const r = await call('POST', `/learnings/${l._id}/explain`);
  assert.equal(r.status, 200);
  assert.match(r.body.explain.text, /In short/);
  assert.deepEqual(calls.at(-1), { explain: 'Effort grows ability', category: cat.title, book: 'Mindset' });
  assert.ok((await call('GET', '/learnings')).body.find((x) => x._id === l._id).explain.text, 'saved');
  assert.equal((await call('POST', '/learnings/nope/explain')).status, 404);
  // Editing the words drops the old explanation.
  assert.equal((await call('PATCH', `/learnings/${l._id}`, { title: 'Effort grows skill' })).body.explain, null);
  assert.equal((await call('POST', `/learnings/${l._id}/explain`, null, noKeyBase)).status, 503);
});
