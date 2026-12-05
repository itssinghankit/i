// Add or rename a project / sub-project (with an icon for projects), and delete when editing.
import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { Sheet, SheetFoot, EmojiPicker } from '../../components';
import { buzz } from '../../lib';

const ICONS = ['🏔️', '🏖️', '🌴', '🏜️', '🌆', '🛕', '🚂', '✈️', '🚗', '🏍️', '⛺', '🌊', '🍜', '🎒', '🗺️', '🎬'];

export default function NameSheet({ value, what, withIcon, deleteNote, onClose, onSave, onDelete }) {
  const isNew = !value?._id;
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState(ICONS[0]);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { if (value) { setTitle(value.title || ''); setEmoji(value.emoji || ICONS[0]); setConfirm(false); } }, [value]);
  const save = async () => { if (!title.trim()) return; buzz(18); await onSave({ title: title.trim(), ...(withIcon ? { emoji } : {}) }); };
  return (
    <Sheet open={!!value} onClose={onClose} title={isNew ? `New ${what}` : `Edit ${what}`}>
      <label className="field-label">Name</label>
      <input className="input" data-autofocus placeholder={withIcon ? 'e.g. Ladakh trip' : 'e.g. Day 1 – Leh to Nubra'} value={title}
        onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
      {withIcon && (<><label className="field-label">Icon</label><EmojiPicker value={emoji} onChange={setEmoji} options={ICONS} /></>)}
      <SheetFoot style={{ display: 'grid', gridTemplateColumns: isNew ? '1fr' : '1fr auto', gap: 10 }}>
        {!confirm ? (
          <>
            <motion.button whileTap={{ scale: 0.97 }} className="primary-btn" onClick={save} disabled={!title.trim()}>{isNew ? `Add ${what}` : 'Save'}</motion.button>
            {!isNew && <button className="icon-btn" style={{ width: 50, height: 50, borderRadius: 16, color: '#e11d48' }} onClick={() => setConfirm(true)} aria-label={`Delete ${what}`}><Trash2 size={19} /></button>}
          </>
        ) : (
          <div style={{ gridColumn: '1 / -1' }}>
            <div className="small muted" style={{ textAlign: 'center', marginBottom: 10 }}>Delete this {what}? {deleteNote}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button className="ghost-btn" style={{ height: 48 }} onClick={() => setConfirm(false)}>Cancel</button>
              <button style={{ height: 48, borderRadius: 12, background: '#e11d48', color: '#fff', fontWeight: 700 }} onClick={onDelete}>Delete</button>
            </div>
          </div>
        )}
      </SheetFoot>
    </Sheet>
  );
}
