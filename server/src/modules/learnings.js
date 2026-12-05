// Learnings: things you've learned, grouped into your own categories (e.g. Life, Communication).
//   /learnCategories           list / create / rename / delete (deleting also removes its learnings)
//   /learnCategories/reorder   { ids }   order of the categories
//   /learnings                 list / create / update / delete; each has title, description, categoryId,
//                              and optionally bookId (learned from that book; ?bookId= lists a book's learnings)
//   /learnings/reorder         { categoryId, ids }   order of the learnings inside one category
//   /learnings/:id/explain     POST: Gemini explains it (summary, example, where it helps); saved as `explain`
import { Router } from 'express';
import { crudRouter } from './crud.js';
import { wrap, bad } from '../lib/http.js';
import { today } from '../lib/dates.js';

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0);

// Saves a new order: position in `ids` becomes `order`. Only rows matching `scope` are touched.
async function saveOrder(store, collection, ids, scope = {}) {
  await Promise.all(ids.map((id, order) => store.update(collection, { _id: id, ...scope }, { order })));
}

export function learnCategoriesModule({ store }) {
  const r = Router();
  r.post('/reorder', wrap(async (req, res) => {
    if (!Array.isArray(req.body?.ids)) return bad(res, 'ids must be a list');
    await saveOrder(store, 'learnCategories', req.body.ids);
    res.json((await store.find('learnCategories')).sort(byOrder));
  }));
  // Deleting a category deletes the learnings inside it too.
  r.delete('/:id', wrap(async (req, res) => {
    const removedLearnings = await store.remove('learnings', { categoryId: req.params.id });
    res.json({ removed: await store.remove('learnCategories', { _id: req.params.id }), removedLearnings });
  }));
  r.use(crudRouter(store, 'learnCategories', {
    fields: ['title', 'emoji', 'color', 'order'],
    sort: byOrder,
    onCreate: async (doc) => { doc.order ??= await store.count('learnCategories'); doc.createdAt = Date.now(); },
  }));
  return r;
}

export function learningsModule({ store, gemini }) {
  const r = Router();
  // ✨ on a learning: Gemini explains it (in short, an example, where it helps). Saved on the learning as
  // `explain`, so opening it again is instant; POST again to make a fresh one.
  r.post('/:id/explain', wrap(async (req, res) => {
    const l = await store.findOne('learnings', { _id: req.params.id });
    if (!l) return res.status(404).json({ error: 'not found' });
    const [category, book] = await Promise.all([
      l.categoryId ? store.findOne('learnCategories', { _id: l.categoryId }) : null,
      l.bookId ? store.findOne('books', { _id: l.bookId }) : null,
    ]);
    const text = await gemini.explainLearning(l, { category, book });
    res.json(await store.update('learnings', { _id: l._id }, { explain: { text, generatedAt: Date.now(), model: gemini.model } }));
  }));
  r.post('/reorder', wrap(async (req, res) => {
    const { categoryId, ids } = req.body || {};
    if (!categoryId || !Array.isArray(ids)) return bad(res, 'categoryId and ids are required');
    await saveOrder(store, 'learnings', ids, { categoryId }); // can't move rows out of their category this way
    res.json((await store.find('learnings', { categoryId })).sort(byOrder));
  }));
  r.use(crudRouter(store, 'learnings', {
    fields: ['title', 'description', 'categoryId', 'order', 'bookId'],
    filters: { categoryId: String, bookId: String },
    // Changing the words makes a saved ✨ explanation out of date: drop it (the next ✨ makes a fresh one).
    prepare: (doc) => { if (doc.title !== undefined || doc.description !== undefined) doc.explain = null; },
    sort: byOrder,
    onCreate: async (doc) => {
      if (!doc.categoryId) throw Object.assign(new Error('categoryId is required'), { status: 400 });
      const cat = await store.findOne('learnCategories', { _id: doc.categoryId });
      if (!cat) throw Object.assign(new Error('category not found'), { status: 400 });
      doc.description = (doc.description || '').slice(0, 5000);
      if (doc.bookId && !(await store.findOne('books', { _id: doc.bookId }))) throw Object.assign(new Error('book not found'), { status: 400 });
      doc.bookId ||= null;
      doc.date = today();
      doc.createdAt = Date.now();
      doc.order ??= await store.count('learnings', { categoryId: doc.categoryId });
    },
  }));
  return r;
}
