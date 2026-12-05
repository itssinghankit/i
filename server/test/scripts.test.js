// Script projects, sub-projects with script/scene boxes, the Gemini rewrite, and tab click counts.
// Gemini is a fake, so nothing calls Google.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'i-scripts-')), 'db.json');
process.env.SEED_DEMO = 'true';
delete process.env.GEMINI_API_KEY;

const { openStore } = await import('../src/db/store.js');
const { seedIfEmpty } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');

let lastRewrite = null;
const fakeGemini = {
  model: 'fake',
  async rewriteScript(text, ctx) { lastRewrite = { text, ...ctx }; return [`${text} (1)`, `${text} (2)`, `${text} (3)`]; },
};

let server, noKey, base, noKeyBase;
const call = async (method, url, body, b = base) => {
  const res = await fetch(b + url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  const store = await openStore();
  await seedIfEmpty(store, true);
  server = createApp(store, { gemini: fakeGemini }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  noKey = createApp(store).listen(0);
  noKeyBase = `http://127.0.0.1:${noKey.address().port}/api/v1`;
});
after(() => { server.close(); noKey.close(); setTimeout(() => process.exit(0), 50); });

test('projects hold sub-projects; deleting a project removes them', async () => {
  const p = (await call('POST', '/scriptProjects', { title: 'Ladakh trip', emoji: '🏔️' })).body;
  assert.equal((await call('POST', '/scriptSubs', { title: 'x', projectId: 'nope' })).status, 400);
  const s1 = (await call('POST', '/scriptSubs', { title: 'Day 1 – Leh', projectId: p._id })).body;
  const s2 = (await call('POST', '/scriptSubs', { title: 'Day 2 – Nubra', projectId: p._id })).body;
  assert.deepEqual(s1.blocks, []);
  assert.equal(s1.scriptTitle, '');
  const list = (await call('GET', `/scriptSubs?projectId=${p._id}`)).body;
  assert.deepEqual(list.map((x) => x.title), ['Day 1 – Leh', 'Day 2 – Nubra']);
  const del = (await call('DELETE', `/scriptProjects/${p._id}`)).body;
  assert.equal(del.removedSubs, 2);
  assert.equal((await call('GET', `/scriptSubs?projectId=${p._id}`)).body.length, 0);
  assert.ok(s2._id);
});

test('a sub-project saves its title and boxes; boxes are checked', async () => {
  const p = (await call('POST', '/scriptProjects', { title: 'Goa' })).body;
  const s = (await call('POST', '/scriptSubs', { title: 'Beach day', projectId: p._id })).body;
  const blocks = [
    { id: 'a', kind: 'scene', text: 'Drone shot of the coast at sunrise' },
    { id: 'b', kind: 'script', text: 'सुबह की पहली किरण के साथ हम बीच पर पहुँचे।' },
    { id: 'c', kind: 'weird', text: 42 },
  ];
  const saved = (await call('PATCH', `/scriptSubs/${s._id}`, { scriptTitle: 'Goa in one day', blocks })).body;
  assert.equal(saved.scriptTitle, 'Goa in one day');
  assert.deepEqual(saved.blocks.map((b) => [b.id, b.kind, b.text]), [
    ['a', 'scene', 'Drone shot of the coast at sunrise'], ['b', 'script', blocks[1].text], ['c', 'script', '42'],
  ]);
  assert.ok(saved.updatedAt);
  assert.equal((await call('PATCH', `/scriptSubs/${s._id}`, { blocks: 'nope' })).status, 400);
  assert.equal((await call('PATCH', `/scriptSubs/${s._id}`, { blocks: [{ kind: 'script', text: 'no id' }] })).status, 400);
});

test('rewrite: 3 versions, with the video title and the whole script (target marked) as context', async () => {
  const p = (await call('POST', '/scriptProjects', { title: 'Kerala' })).body;
  const s = (await call('POST', '/scriptSubs', { title: 'Backwaters', projectId: p._id })).body;
  await call('PATCH', `/scriptSubs/${s._id}`, { scriptTitle: 'A day on a houseboat', blocks: [
    { id: '1', kind: 'script', text: 'We woke up early.' },
    { id: '2', kind: 'scene', text: 'Slow pan over the water' },
    { id: '3', kind: 'script', text: 'The water was calm.' },
    { id: '4', kind: 'script', text: 'Then lunch arrived.' },
  ] });
  const r = await call('POST', `/scriptSubs/${s._id}/rewrite`, { blockId: '3', text: 'The water was so calm.' });
  assert.equal(r.status, 200);
  assert.equal(r.body.variations.length, 3);
  // The whole script goes along, in order, with the line being rewritten marked (and its newest text).
  assert.equal(lastRewrite.text, 'The water was so calm.');
  assert.equal(lastRewrite.title, 'A day on a houseboat');
  assert.deepEqual(lastRewrite.story.map((b) => [b.kind, b.text, !!b.target]), [
    ['script', 'We woke up early.', false],
    ['scene', 'Slow pan over the water', false],
    ['script', 'The water was so calm.', true],
    ['script', 'Then lunch arrived.', false],
  ]);
  await call('POST', `/scriptSubs/${s._id}/rewrite`, { blockId: '3', text: 'The water was so calm.', ask: '  make it funny  ' });
  assert.equal(lastRewrite.ask, 'make it funny', 'your wish is passed on, trimmed');
  assert.equal((await call('POST', `/scriptSubs/${s._id}/rewrite`, { text: '   ' })).status, 400);
  assert.equal((await call('POST', `/scriptSubs/nope/rewrite`, { text: 'x' })).status, 404);
  assert.equal((await call('POST', `/scriptSubs/${s._id}/rewrite`, { text: 'x' }, noKeyBase)).status, 503);
});

test('tab clicks are counted up', async () => {
  assert.deepEqual((await call('GET', '/usage')).body, { tabs: {} });
  await call('POST', '/usage/tab', { tab: 'home' });
  await call('POST', '/usage/tab', { tab: 'home' });
  const r = await call('POST', '/usage/tab', { tab: 'script' });
  assert.equal(r.body.count, 1);
  assert.deepEqual((await call('GET', '/usage')).body.tabs, { home: 2, script: 1 });
  assert.equal((await call('POST', '/usage/tab', { tab: 'x; drop' })).status, 400);
});
