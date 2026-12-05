// Detail of one learning: title, description, category, the book it came from and the day it was added.
// The round ✨ button (top right) opens Gemini's explanation of it on a new page (onExplain).
import { useState } from 'react';
import { m as motion } from 'framer-motion';
import { Pencil, Trash2, CalendarDays, Sparkles, BookOpen } from 'lucide-react';
import { Sheet, SheetFoot } from '../../components';
import { fmt } from '../../lib';

export default function LearningSheet({ learning, category, book, onClose, onEdit, onDelete, onExplain }) {
  const [confirm, setConfirm] = useState(false);
  const l = learning;
  return (
    <Sheet open={!!l} onClose={() => { setConfirm(false); onClose(); }}>
      {l && (
        <div>
          <div className="between" style={{ alignItems: 'flex-start', gap: 10 }}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {category && (
                <span className="cat-pill" style={{ background: `${category.color || '#7c3aed'}1f`, color: category.color || 'var(--violet)' }}>
                  {category.emoji} {category.title}
                </span>
              )}
              {book && <span className="cat-pill row" style={{ gap: 5, background: 'var(--soft)', color: 'var(--ink-2)' }}><BookOpen size={13} /> {book.title}</span>}
            </div>
            {onExplain && (
              <motion.button whileTap={{ scale: 0.86 }} className="icon-btn" onClick={onExplain} aria-label="Explain this learning"
                style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--grad)', color: '#fff', border: 0, flex: 'none', boxShadow: '0 6px 16px rgba(124,58,237,.35)' }}>
                <Sparkles size={20} />
              </motion.button>
            )}
          </div>
          <h2 style={{ fontSize: 24, lineHeight: 1.25, margin: '12px 0 8px', whiteSpace: 'pre-wrap' }}>{l.title}</h2>
          <div className="row small muted" style={{ gap: 6 }}><CalendarDays size={15} /> Added {fmt(l.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <div className="learning-body">{l.description?.trim() ? l.description : <span className="faint">No description yet.</span>}</div>
          {!confirm ? (
            <SheetFoot style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10 }}>
              <button className="primary-btn" onClick={onEdit} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><Pencil size={17} /> Edit</button>
              <button className="icon-btn" style={{ width: 50, height: 50, borderRadius: 16, color: '#e11d48' }} onClick={() => setConfirm(true)} aria-label="Delete"><Trash2 size={19} /></button>
            </SheetFoot>
          ) : (
            <SheetFoot>
              <div className="small muted" style={{ textAlign: 'center', marginBottom: 10 }}>Delete this learning?</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button className="ghost-btn" style={{ height: 48 }} onClick={() => setConfirm(false)}>Cancel</button>
                <button style={{ height: 48, borderRadius: 12, background: '#e11d48', color: '#fff', fontWeight: 700 }} onClick={() => { setConfirm(false); onDelete(); }}>Delete</button>
              </div>
            </SheetFoot>
          )}
        </div>
      )}
    </Sheet>
  );
}
