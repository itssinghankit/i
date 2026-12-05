// Script: voice-over scripts for travel videos.
//   /scriptProjects          list / add / rename / delete a project (e.g. "Ladakh trip"); deleting removes its sub-projects
//   /scriptSubs              list (?projectId=) / add / edit / delete a sub-project (e.g. "Day 1 – Leh")
//                            a sub-project holds the script: title + blocks [{ id, kind: 'script' | 'scene', text }]
//                            'script' = a line of the voice-over; 'scene' = notes about the shot (not read out)
//   /scriptSubs/:id/rewrite  POST { blockId, text, ask? }: Gemini gives 3 better ways to say it, same language, fitting
//                            the whole script (it continues the story instead of repeating what was already said)
import { Router } from 'express';
import { crudRouter } from './crud.js';
import { wrap, bad } from '../lib/http.js';

const refuse = (msg) => { throw Object.assign(new Error(msg), { status: 400 }); };
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0);

// Keeps blocks tidy and bounded: known kinds only, text as a string, at most 300 blocks of 5000 characters.
function cleanBlocks(doc) {
  if (doc.blocks === undefined) return;
  if (!Array.isArray(doc.blocks)) refuse('blocks must be a list');
  if (doc.blocks.length > 300) refuse('too many boxes (300 max)');
  doc.blocks = doc.blocks.map((b) => ({
    id: String(b?.id || '').slice(0, 40) || refuse('each box needs an id'),
    kind: b?.kind === 'scene' ? 'scene' : 'script',
    text: String(b?.text ?? '').slice(0, 5000),
  }));
  doc.updatedAt = Date.now();
}

export function scriptProjectsModule({ store }) {
  const r = Router();
  r.delete('/:id', wrap(async (req, res) => {
    const removedSubs = await store.remove('scriptSubs', { projectId: req.params.id });
    res.json({ removed: await store.remove('scriptProjects', { _id: req.params.id }), removedSubs });
  }));
  r.use(crudRouter(store, 'scriptProjects', {
    fields: ['title', 'emoji', 'color', 'order'],
    sort: byOrder,
    onCreate: async (doc) => { doc.order ??= await store.count('scriptProjects'); doc.createdAt = Date.now(); },
  }));
  return r;
}

export function scriptSubsModule({ store, gemini }) {
  const r = Router();

  r.post('/:id/rewrite', wrap(async (req, res) => {
    const sub = await store.findOne('scriptSubs', { _id: req.params.id });
    if (!sub) return res.status(404).json({ error: 'not found' });
    const blocks = sub.blocks || [];
    const i = req.body?.blockId ? blocks.findIndex((b) => b.id === req.body.blockId) : -1;
    // The text on screen may be newer than the last save, so the app sends it too.
    const text = String(req.body?.text ?? blocks[i]?.text ?? '').trim();
    if (!text) return bad(res, 'nothing to rewrite');
    // The whole script goes along (scenes and lines, in order, the target marked), so Gemini continues the story
    // instead of re-describing the scene in every line. Very long scripts: the nearest lines first, within a budget.
    const story = blocks.map((b, k) => ({ kind: b.kind, text: (k === i ? text : b.text).trim(), target: k === i })).filter((b) => b.text);
    const t = story.findIndex((b) => b.target);
    const picked = t < 0 ? [] : [story[t]];
    let budget = 9000 - text.length;
    for (let k = t - 1; k >= 0 && budget > 0; k--) { budget -= story[k].text.length; if (budget > 0) picked.unshift(story[k]); }
    for (let k = t + 1, n = 0; t >= 0 && k < story.length && n < 4 && budget > 0; k++, n++) { budget -= story[k].text.length; if (budget > 0) picked.push(story[k]); }
    // ask: what the creator wants from these versions, typed in the sheet (e.g. "funnier", "mention the rain").
    const ask = String(req.body?.ask || '').trim().slice(0, 300);
    const variations = await gemini.rewriteScript(text, { title: sub.scriptTitle || sub.title, story: picked, ask });
    res.json({ variations });
  }));

  r.use(crudRouter(store, 'scriptSubs', {
    fields: ['projectId', 'title', 'scriptTitle', 'blocks', 'order'],
    filters: { projectId: String },
    sort: byOrder,
    prepare: (doc) => { cleanBlocks(doc); if (doc.scriptTitle !== undefined) doc.scriptTitle = String(doc.scriptTitle || '').slice(0, 300); },
    onCreate: async (doc) => {
      if (!doc.projectId || !(await store.findOne('scriptProjects', { _id: doc.projectId }))) refuse('project not found');
      doc.order ??= await store.count('scriptSubs', { projectId: doc.projectId });
      doc.scriptTitle ??= '';
      doc.blocks ??= [];
      doc.createdAt = Date.now();
    },
  }));
  return r;
}

// How often each tab is opened (only the production app reports it). One row per person.
//   GET  /usage        → { tabs: { home: 120, routine: 34, … } }
//   POST /usage/tab    { tab } → adds 1
export function usageModule({ store }) {
  const r = Router();
  const TABS = /^[a-zA-Z]{2,20}$/;
  r.get('/', wrap(async (req, res) => {
    const row = await store.findOne('usage', { name: 'tabs' });
    res.json({ tabs: row?.counts || {} });
  }));
  r.post('/tab', wrap(async (req, res) => {
    const tab = String(req.body?.tab || '');
    if (!TABS.test(tab)) return bad(res, 'unknown tab');
    const row = await store.findOne('usage', { name: 'tabs' });
    const counts = { ...(row?.counts || {}) };
    counts[tab] = (counts[tab] || 0) + 1;
    await store.upsert('usage', { name: 'tabs' }, { counts });
    res.json({ tab, count: counts[tab] });
  }));
  return r;
}
