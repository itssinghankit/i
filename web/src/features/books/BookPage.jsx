// One book: when you started (and finished), what it's about, then every learning you saved from it.
// Buttons: Generate summary (Gemini), Edit, Mark as finished, Add a learning from this book.
import { useEffect, useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Pencil, Sparkles, Plus, CalendarDays, CheckCircle2, ChevronDown } from 'lucide-react';
import { Page, Empty } from '../../components';
import { fmt, todayKey, buzz } from '../../lib';
import { learningsApi } from '../learnings/api.js';
import LearningEditor from '../learnings/LearningEditor.jsx';
import { booksApi, daysBetween } from './api.js';
import SummaryPage from './SummaryPage.jsx';

const long = (d) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });

export default function BookPage({ book, books, onClose, onEdit, onChanged }) {
  const [learnings, setLearnings] = useState([]);
  const [categories, setCategories] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const load = () => book && Promise.all([booksApi.learnings(book._id), learningsApi.categories()]).then(([l, c]) => {
    setLearnings(l.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
    setCategories(c);
  });
  useEffect(() => { if (book) { setOpenId(null); load(); } else setSummaryOpen(false); }, [book?._id]);
  const cat = (id) => categories.find((c) => c._id === id);
  const finish = async () => { buzz(25); onChanged(await booksApi.update(book._id, { finishedOn: todayKey() })); };

  const b = book;
  const reading = b && !b.finishedOn;
  return (
    <>
      <Page open={!!b} onClose={onClose} title={b?.title || ''}
        actions={b && <button className="icon-btn" onClick={() => onEdit(b)} aria-label="Edit book"><Pencil size={18} /></button>}>
        {b && (
          <div>
            <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
              <div className="book-spine" style={{ background: b.color || 'var(--violet)', width: 64, height: 84, fontSize: 32 }}>{b.emoji || '📘'}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h1 style={{ fontSize: 24, lineHeight: 1.2 }}>{b.title}</h1>
                {b.author && <div className="small muted" style={{ marginTop: 4 }}>by {b.author}</div>}
                {b.category && <span className="cat-pill" style={{ marginTop: 8, display: 'inline-block', background: `${b.color || '#7c3aed'}1f`, color: b.color || 'var(--violet)' }}>{b.category}</span>}
              </div>
            </div>

            <div className="card" style={{ padding: 14, marginTop: 16, display: 'grid', gap: 8 }}>
              <div className="row small" style={{ gap: 8 }}><CalendarDays size={16} className="ic-3" /> Started {long(b.startedOn)}</div>
              {reading
                ? <div className="row small" style={{ gap: 8 }}><span className="reading-chip">Reading now</span><span className="muted">day {daysBetween(b.startedOn, todayKey())}</span></div>
                : <div className="row small" style={{ gap: 8 }}><CheckCircle2 size={16} color="#16a34a" /> Finished {long(b.finishedOn)} · took {daysBetween(b.startedOn, b.finishedOn)} days</div>}
            </div>

            <div className="section-label">What it's about</div>
            <div className="card learning-body" style={{ padding: 14, marginTop: 0 }}>{b.about?.trim() || <span className="faint">No note yet. Tap ✏️ to add what it's about.</span>}</div>

            <div style={{ display: 'grid', gridTemplateColumns: reading ? '1fr 1fr' : '1fr', gap: 10, marginTop: 14 }}>
              <motion.button whileTap={{ scale: 0.97 }} className="primary-btn row" style={{ justifyContent: 'center', gap: 8 }} onClick={() => setSummaryOpen(true)}>
                <Sparkles size={18} /> {b.summary ? 'Summary' : 'Generate summary'}
              </motion.button>
              {reading && <button className="ghost-btn" style={{ height: 50, borderRadius: 16 }} onClick={finish}>✓ Mark as finished</button>}
            </div>

            <div className="section-head">
              <div className="section-label">Learnings from this book · {learnings.length}</div>
              <button className="ghost-btn row" style={{ gap: 4, background: 'var(--tint)', color: 'var(--violet)' }} onClick={() => setAdding({ bookId: b._id, categoryId: categories[0]?._id })}>
                <Plus size={15} /> Add
              </button>
            </div>
            {learnings.length === 0 ? <Empty emoji="📝" text="Nothing yet. Add what this book taught you (here or in the Learn tab)." /> : (
              <div className="card list">
                {learnings.map((l) => {
                  const c = cat(l.categoryId);
                  const on = openId === l._id;
                  return (
                    <div key={l._id} className="item" style={{ display: 'block', cursor: 'pointer' }} onClick={() => setOpenId(on ? null : l._id)}>
                      <div className="row" style={{ gap: 10 }}>
                        <div className="title" style={{ flex: 1, whiteSpace: 'pre-wrap' }}>{l.title}</div>
                        <motion.span animate={{ rotate: on ? 180 : 0 }} className="ic-3" style={{ display: 'inline-flex' }}><ChevronDown size={18} /></motion.span>
                      </div>
                      <div className="meta">{c ? `${c.emoji} ${c.title} · ` : ''}{fmt(l.date, { day: 'numeric', month: 'short' })}</div>
                      <AnimatePresence initial={false}>
                        {on && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                            <div className="small" style={{ marginTop: 8, whiteSpace: 'pre-wrap', color: 'var(--ink-2)', lineHeight: 1.5 }}>{l.description?.trim() || <span className="faint">No details.</span>}</div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Page>

      <SummaryPage open={summaryOpen && !!b} book={b} learningsCount={learnings.length} onClose={() => setSummaryOpen(false)} onUpdated={onChanged}
        savedTitles={learnings.map((l) => l.title)}
        onSaveIdea={(idea) => setAdding({ bookId: b._id, categoryId: categories[0]?._id, title: idea })} />
      <LearningEditor value={adding} categories={categories} books={books} onClose={() => setAdding(null)}
        onSave={async (data) => { await learningsApi.create(data); setAdding(null); load(); }} />
    </>
  );
}
