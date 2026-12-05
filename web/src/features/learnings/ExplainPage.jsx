// ✨ on a learning: Gemini explains it — in short, an example, and where / for what it helps.
// Saved on the learning, so it opens instantly next time; ↻ makes a fresh one.
import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Sparkles, RotateCcw } from 'lucide-react';
import { Page, RichText } from '../../components';
import { buzz } from '../../lib';
import { learningsApi } from './api.js';

export default function ExplainPage({ learning, open, onClose, onUpdated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ex = learning?.explain;
  const generate = async () => {
    setBusy(true); setError('');
    try { const updated = await learningsApi.explain(learning._id); buzz(25); onUpdated?.(updated); }
    catch (e) { setError(e.message || 'Could not explain it'); }
    setBusy(false);
  };
  useEffect(() => { if (open && learning && !learning.explain && !busy) generate(); }, [open]);

  return (
    <Page open={open} onClose={onClose} z={10} title="✨ Explained"
      actions={ex && !busy && <button className="icon-btn" onClick={generate} aria-label="Explain again"><RotateCcw size={18} /></button>}>
      {learning && (
        <div>
          <div className="small muted bold">Your learning</div>
          <h1 style={{ fontSize: 24, lineHeight: 1.25, whiteSpace: 'pre-wrap' }}>{learning.title}</h1>
          {busy && (
            <motion.div className="card" style={{ padding: 18, marginTop: 18, display: 'flex', gap: 12, alignItems: 'center' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }} style={{ display: 'inline-flex', color: 'var(--violet)' }}><Sparkles size={22} /></motion.span>
              <div>
                <div className="bold">Thinking about it…</div>
                <div className="tiny muted" style={{ marginTop: 2 }}>A summary, an example and where it helps. Takes a few seconds.</div>
              </div>
            </motion.div>
          )}
          {error && !busy && (
            <div className="card" style={{ padding: 16, marginTop: 18 }}>
              <div className="no-time-msg" style={{ fontSize: 14 }}>{error}</div>
              <button className="ghost-btn" style={{ marginTop: 10 }} onClick={generate}>Try again</button>
            </div>
          )}
          {ex && !busy && (
            <>
              <div className="card" style={{ padding: '4px 18px 12px', marginTop: 14 }}><RichText text={ex.text} /></div>
              <div className="tiny faint" style={{ textAlign: 'center', marginTop: 12 }}>Written by Gemini. ↻ for a fresh take.</div>
            </>
          )}
        </div>
      )}
    </Page>
  );
}
