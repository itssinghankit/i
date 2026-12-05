// Books you read, and what you learned from them.
//   /books                 list / add / edit / delete
//                          fields: title, author, category (what kind of book), about (your note on what it's about),
//                          emoji, color, startedOn (YYYY-MM-DD), finishedOn (YYYY-MM-DD or null = still reading)
//   /books/:id/summary     POST: Gemini writes a summary (your learnings from this book + what the book and author
//                          are about, looked up on Google). Saved on the book, so opening it again costs nothing.
//   /ocr                   POST { image: base64, mimeType }: the text in a photo (for a new learning)
// Learnings link to a book with bookId (see learnings.js). Deleting a book keeps its learnings, unlinked.
import { Router } from 'express';
import express from 'express';
import { crudRouter } from './crud.js';
import { wrap, bad } from '../lib/http.js';
import { isKey, today } from '../lib/dates.js';

const refuse = (msg) => { throw Object.assign(new Error(msg), { status: 400 }); };
const cleanDates = (doc) => {
  for (const k of ['startedOn', 'finishedOn']) {
    if (doc[k] === undefined) continue;
    if (doc[k] === '' || doc[k] === null) { doc[k] = null; continue; }
    if (!isKey(doc[k])) refuse(`${k} must be YYYY-MM-DD`);
  }
  if (doc.startedOn && doc.finishedOn && doc.finishedOn < doc.startedOn) refuse('finished before it was started');
  if (doc.about !== undefined) doc.about = String(doc.about || '').slice(0, 2000);
};

export function booksModule({ store, gemini }) {
  const r = Router();

  r.post('/:id/summary', wrap(async (req, res) => {
    const book = await store.findOne('books', { _id: req.params.id });
    if (!book) return res.status(404).json({ error: 'not found' });
    const learnings = (await store.find('learnings', { bookId: book._id })).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const { text, sources = [], searched = true, model } = await gemini.summarizeBook(book, learnings);
    const summary = { text, sources: sources.slice(0, 8), searched, generatedAt: Date.now(), learningsCount: learnings.length, model: model || gemini.model };
    res.json(await store.update('books', { _id: book._id }, { summary }));
  }));

  // Editing dates: check them together with the saved ones (e.g. only finishedOn sent, startedOn already saved).
  r.patch('/:id', wrap(async (req, res, next) => {
    const book = await store.findOne('books', { _id: req.params.id });
    if (!book) return res.status(404).json({ error: 'not found' });
    const startedOn = req.body.startedOn !== undefined ? req.body.startedOn || null : book.startedOn;
    const finishedOn = req.body.finishedOn !== undefined ? req.body.finishedOn || null : book.finishedOn;
    if (startedOn && finishedOn && isKey(startedOn) && isKey(finishedOn) && finishedOn < startedOn) return bad(res, 'finished before it was started');
    next();
  }));

  // Deleting a book keeps its learnings (they just aren't linked to a book any more).
  r.delete('/:id', wrap(async (req, res) => {
    await store.updateMany('learnings', { bookId: req.params.id }, { bookId: null });
    res.json({ removed: await store.remove('books', { _id: req.params.id }) });
  }));

  r.use(crudRouter(store, 'books', {
    fields: ['title', 'author', 'category', 'about', 'emoji', 'color', 'startedOn', 'finishedOn'],
    prepare: cleanDates,
    // Reading now first (newest started first), then finished ones (newest finished first).
    sort: (a, b) => Number(!!a.finishedOn) - Number(!!b.finishedOn)
      || (b.finishedOn || '').localeCompare(a.finishedOn || '')
      || (b.startedOn || '').localeCompare(a.startedOn || ''),
    onCreate: (doc) => { doc.startedOn ||= today(); doc.finishedOn ||= null; doc.createdAt = Date.now(); },
  }));
  return r;
}

// Photos are sent as base64 JSON (phones resize them to ~1600 px first, so usually 200–600 KB).
export function ocrModule({ gemini }) {
  const r = Router();
  r.post('/', express.json({ limit: '4mb' }), wrap(async (req, res) => {
    const { image, mimeType = 'image/jpeg' } = req.body || {};
    if (typeof image !== 'string' || image.length < 100) return bad(res, 'image (base64) is required');
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(mimeType)) return bad(res, 'unsupported image type');
    res.json({ text: await gemini.readImage(image.replace(/^data:[^,]+,/, ''), mimeType) });
  }));
  return r;
}
