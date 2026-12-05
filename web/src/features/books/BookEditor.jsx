// Add / edit a book: title, author, what kind of book (category), your note on what it's about,
// when you started, and when you finished (or "still reading").
import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { Sheet, SheetFoot, EmojiPicker, COLORS } from '../../components';
import { buzz, todayKey } from '../../lib';

const KINDS = ['Self-help', 'Business', 'Biography', 'Psychology', 'Fiction', 'History', 'Science', 'Spiritual', 'Health', 'Money'];
const ICONS = ['📘', '📗', '📕', '📙', '📚', '🧠', '💡', '💼', '💰', '🧘', '❤️', '🚀', '🌍', '⏳', '🎨', '🎵'];

export default function BookEditor({ book, onClose, onSave, onDelete }) {
  const isNew = !book?._id;
  const [f, setF] = useState(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!book) return;
    setConfirm(false);
    setF({
      title: book.title || '', author: book.author || '', category: book.category || '', about: book.about || '',
      emoji: book.emoji || '📘', color: book.color || COLORS[0],
      startedOn: book.startedOn || todayKey(), finished: !!book.finishedOn, finishedOn: book.finishedOn || todayKey(),
    });
  }, [book]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const badDates = f && f.finished && f.finishedOn < f.startedOn;
  const save = async () => {
    if (!f.title.trim() || badDates) return;
    buzz(18);
    await onSave({
      title: f.title.trim(), author: f.author.trim(), category: f.category.trim(), about: f.about.trim(),
      emoji: f.emoji, color: f.color, startedOn: f.startedOn, finishedOn: f.finished ? f.finishedOn : null,
    });
  };
  const on = { background: 'var(--tint)', color: 'var(--violet)' };
  return (
    <Sheet open={!!book} onClose={onClose} title={isNew ? 'New book' : 'Edit book'}>
      {f && (
        <>
          <label className="field-label">Title</label>
          <input className="input" {...(isNew ? { 'data-autofocus': true } : {})} placeholder="e.g. Atomic Habits" value={f.title} onChange={set('title')} />
          <label className="field-label">Author (optional)</label>
          <input className="input" placeholder="e.g. James Clear" value={f.author} onChange={set('author')} />

          <label className="field-label">What kind of book?</label>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {KINDS.map((k) => <button key={k} type="button" className="ghost-btn" style={f.category === k ? on : undefined} onClick={() => setF({ ...f, category: f.category === k ? '' : k })}>{k}</button>)}
          </div>
          <input className="input" style={{ marginTop: 8 }} placeholder="or type your own" value={KINDS.includes(f.category) ? '' : f.category} onChange={set('category')} />

          <label className="field-label">What is it about? (in your words)</label>
          <textarea className="input textarea" placeholder="e.g. How tiny daily habits add up to big changes." value={f.about} onChange={set('about')} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="field-label">Started on</label>
              <input className="input" type="date" value={f.startedOn} max={todayKey()} onChange={set('startedOn')} />
            </div>
            <div>
              <label className="field-label">Finished on</label>
              {f.finished
                ? <input className="input" type="date" value={f.finishedOn} min={f.startedOn} onChange={set('finishedOn')} />
                : <button type="button" className="input" style={{ textAlign: 'left', color: 'var(--ink-3)' }} onClick={() => setF({ ...f, finished: true, finishedOn: todayKey() })}>Still reading · tap when done</button>}
            </div>
          </div>
          {f.finished && <button type="button" className="tiny bold" style={{ color: 'var(--violet)', marginTop: 6 }} onClick={() => setF({ ...f, finished: false })}>I'm still reading it</button>}
          {badDates && <div className="no-time-msg" style={{ marginTop: 6 }}>Finish date is before the start date.</div>}

          <label className="field-label">Icon</label>
          <EmojiPicker value={f.emoji} onChange={set('emoji')} options={ICONS} />
          <label className="field-label">Colour</label>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            {COLORS.map((c) => <button key={c} type="button" className={`swatch ${f.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setF({ ...f, color: c })} aria-label={c} />)}
          </div>

          <SheetFoot style={{ display: 'grid', gridTemplateColumns: isNew ? '1fr' : '1fr auto', gap: 10 }}>
            {!confirm ? (
              <>
                <motion.button whileTap={{ scale: 0.97 }} className="primary-btn" onClick={save} disabled={!f.title.trim() || badDates}>{isNew ? 'Add book' : 'Save changes'}</motion.button>
                {!isNew && <button className="icon-btn" style={{ width: 50, height: 50, borderRadius: 16, color: '#e11d48' }} onClick={() => setConfirm(true)} aria-label="Delete book"><Trash2 size={19} /></button>}
              </>
            ) : (
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="small muted" style={{ textAlign: 'center', marginBottom: 10 }}>Delete this book? Its learnings stay in Learn.</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <button className="ghost-btn" style={{ height: 48 }} onClick={() => setConfirm(false)}>Cancel</button>
                  <button style={{ height: 48, borderRadius: 12, background: '#e11d48', color: '#fff', fontWeight: 700 }} onClick={onDelete}>Delete</button>
                </div>
              </div>
            )}
          </SheetFoot>
        </>
      )}
    </Sheet>
  );
}
