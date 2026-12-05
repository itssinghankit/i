// Books (from the More menu): what you're reading now and what you've finished.
// Tap a book to open its page; + adds one.
import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { Empty } from '../../components';
import { keepIfSame, fmt, todayKey } from '../../lib';
import { booksApi, daysBetween } from './api.js';
import BookEditor from './BookEditor.jsx';
import BookPage from './BookPage.jsx';

export function Books({ refreshKey }) {
  const [books, setBooks] = useState(null);
  const [counts, setCounts] = useState({});
  const [editing, setEditing] = useState(null); // null = closed, {} = new, a book = edit
  const [openId, setOpenId] = useState(null);
  const load = () => Promise.all([booksApi.list(), booksApi.learningsAll()]).then(([b, l]) => {
    keepIfSame(setBooks)(b);
    const c = {};
    l.forEach((x) => { if (x.bookId) c[x.bookId] = (c[x.bookId] || 0) + 1; });
    keepIfSame(setCounts)(c);
  });
  useEffect(() => { load(); }, [refreshKey]);

  const replace = (b) => setBooks((list) => list.map((x) => (x._id === b._id ? b : x)));
  const reading = (books || []).filter((b) => !b.finishedOn);
  const finished = (books || []).filter((b) => b.finishedOn);
  const open = (books || []).find((b) => b._id === openId) || null;

  const Card = ({ b }) => (
    <motion.button whileTap={{ scale: 0.98 }} className="card book-card" onClick={() => setOpenId(b._id)} style={{ marginBottom: 10 }}>
      <div className="book-spine" style={{ background: b.color || 'var(--violet)' }}>{b.emoji || '📘'}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="bold" style={{ fontSize: 16, lineHeight: 1.25 }}>{b.title}</div>
        {b.author && <div className="small muted" style={{ marginTop: 2 }}>{b.author}</div>}
        <div className="book-meta">
          {b.finishedOn
            ? `Finished ${fmt(b.finishedOn, { day: 'numeric', month: 'short', year: 'numeric' })} · ${daysBetween(b.startedOn, b.finishedOn)} days`
            : `Started ${fmt(b.startedOn, { day: 'numeric', month: 'short' })} · day ${daysBetween(b.startedOn, todayKey())}`}
          {counts[b._id] ? ` · ${counts[b._id]} learning${counts[b._id] > 1 ? 's' : ''}` : ''}
        </div>
      </div>
      {!b.finishedOn && <span className="reading-chip">Reading</span>}
    </motion.button>
  );

  return (
    <div>
      <div className="small muted bold">What I read</div>
      <div className="between"><h1>Books</h1>
        <motion.button whileTap={{ scale: 0.88 }} className="icon-btn" style={{ width: 46, height: 46, background: 'var(--grad)', color: '#fff', border: 0 }} onClick={() => setEditing({})} aria-label="Add book"><Plus size={22} /></motion.button>
      </div>
      {books && books.length === 0 && <Empty emoji="📚" text="Add the book you're reading. Save what it teaches you from the Learn tab." />}
      {reading.length > 0 && <><div className="section-label">Reading now · {reading.length}</div>{reading.map((b) => <Card key={b._id} b={b} />)}</>}
      {finished.length > 0 && <><div className="section-label">Finished · {finished.length}</div>{finished.map((b) => <Card key={b._id} b={b} />)}</>}

      <BookEditor book={editing} onClose={() => setEditing(null)}
        onSave={async (data) => {
          const saved = editing?._id ? await booksApi.update(editing._id, data) : await booksApi.create(data);
          setEditing(null); await load(); if (!editing?._id) setOpenId(saved._id);
        }}
        onDelete={async () => { await booksApi.remove(editing._id); setEditing(null); setOpenId(null); load(); }} />
      <BookPage book={open} books={books || []} onClose={() => setOpenId(null)} onEdit={setEditing} onChanged={(b) => { replace(b); }} />
    </div>
  );
}
