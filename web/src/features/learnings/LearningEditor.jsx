// Add / edit a learning: what you learned (can be several lines, e.g. text read from a photo),
// details, category, and optionally the book it came from.
import { useEffect, useRef, useState } from 'react';
import { Plus, ChevronDown } from 'lucide-react';
import { Sheet, SheetFoot } from '../../components';
import { buzz } from '../../lib';

// A text box that grows with its text (up to ~8 lines), so a long quote stays readable and editable.
function GrowingText({ value, onChange, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 220)}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} className="input textarea" style={{ minHeight: 50, resize: 'none' }} value={value} onChange={onChange} {...rest} />;
}

export default function LearningEditor({ value, categories, books = [], onClose, onSave, onNewCategory, title }) {
  const [f, setF] = useState({ title: '', description: '', categoryId: '', bookId: null });
  useEffect(() => {
    if (value) setF({ title: value.title || '', description: value.description || '', categoryId: value.categoryId || categories[0]?._id || '', bookId: value.bookId || null });
  }, [value]);
  // Categories may arrive after the sheet opens (e.g. from a book's page): pick the first one then.
  useEffect(() => { if (value && !f.categoryId && categories[0]) setF((x) => ({ ...x, categoryId: categories[0]._id })); }, [categories]);
  const isNew = !value?._id;
  const save = async () => {
    if (!f.title.trim() || !f.categoryId) return;
    buzz(18);
    const data = {
      title: f.title.trim(), description: f.description.trim(), bookId: f.bookId || null,
      ...(isNew || f.categoryId !== value.categoryId ? { categoryId: f.categoryId } : {}),
    };
    await onSave(isNew ? { ...data, categoryId: f.categoryId } : data);
  };
  const reading = books.filter((b) => !b.finishedOn);
  const finished = books.filter((b) => b.finishedOn);
  return (
    <Sheet open={!!value} onClose={onClose} title={title || (isNew ? 'New learning' : 'Edit learning')}>
      <label className="field-label">What did you learn?</label>
      <GrowingText {...(value?.title ? {} : { 'data-autofocus': true })} placeholder="e.g. Listen to understand" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <label className="field-label">Details</label>
      <textarea className="input textarea" placeholder="What happened, why it matters, how to use it…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <label className="field-label">Category</label>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {categories.map((c) => (
          <button key={c._id} type="button" className={`chip ${f.categoryId === c._id ? 'on' : ''}`} style={f.categoryId === c._id ? { background: c.color || 'var(--violet)' } : undefined} onClick={() => setF({ ...f, categoryId: c._id })}>
            {c.emoji} {c.title}
          </button>
        ))}
        {onNewCategory && <button type="button" className="chip ghost" onClick={onNewCategory}><Plus size={14} /> New category</button>}
      </div>
      {books.length > 0 && (
        <>
          <label className="field-label" htmlFor="learning-book">Book</label>
          <div className="select-wrap">
            <select id="learning-book" className="input" value={f.bookId || ''} onChange={(e) => setF({ ...f, bookId: e.target.value || null })}>
              <option value="">No book</option>
              {reading.length > 0 && <optgroup label="Reading now">{reading.map((b) => <option key={b._id} value={b._id}>{b.emoji || '📘'} {b.title}</option>)}</optgroup>}
              {finished.length > 0 && <optgroup label="Finished">{finished.map((b) => <option key={b._id} value={b._id}>{b.emoji || '📘'} {b.title}</option>)}</optgroup>}
            </select>
            <ChevronDown size={18} className="select-arrow ic-3" />
          </div>
        </>
      )}
      <SheetFoot><button className="primary-btn" onClick={save} disabled={!f.title.trim() || !f.categoryId}>{isNew ? 'Save learning' : 'Save changes'}</button></SheetFoot>
    </Sheet>
  );
}
