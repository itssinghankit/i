// Swipe a script box right → this sheet: Gemini's 3 better ways to say it (same language, human,
// storytelling). Tap one to put it in the box.
// Under the versions: a box to tell Gemini what you want ("funnier", "shorter", "mention the rain").
// While it has text, the bottom button splits into Cancel (left) and Generate (right: 3 new versions following
// your wish), and "3 new versions" hides;
// empty it and they slide back into a single Cancel. Cancel always keeps the box as it was.
import { useEffect, useRef, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Sparkles, RotateCcw, Wand2 } from 'lucide-react';
import { Sheet, SheetFoot } from '../../components';
import { buzz } from '../../lib';
import { scriptApi } from './api.js';

const LABELS = ['Version 1', 'Version 2', 'Version 3'];

export default function RewriteSheet({ sub, block, onClose, onPick }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState('');
  const loading = !list && !error;
  const askRef = useRef(null);
  const load = async (wish = '') => {
    setList(null); setError('');
    try { setList((await scriptApi.rewrite(sub._id, block.id, block.text, wish.trim())).variations); }
    catch (e) { setError(e.message || 'Could not get new versions'); }
  };
  useEffect(() => { if (block) { setAsk(''); load(); } }, [block?.id]);
  // The wish box grows with its text.
  useEffect(() => { const el = askRef.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; } }, [ask, list]);
  const two = ask.trim().length > 0;
  const generate = () => { if (!two || loading) return; buzz(18); askRef.current?.blur(); load(ask); };

  return (
    <Sheet open={!!block} onClose={onClose} title="✨ Better ways to say it">
      {block && (
        <>
          <div className="small muted">Now:</div>
          <div className="sbox-quote">{block.text}</div>
          {loading && (
            <div className="card row" style={{ padding: 16, marginTop: 12, gap: 12 }}>
              <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }} style={{ display: 'inline-flex', color: 'var(--violet)' }}><Sparkles size={20} /></motion.span>
              <div className="small bold">{ask.trim() ? 'Writing 3 versions the way you asked…' : 'Writing 3 versions in the same language…'}</div>
            </div>
          )}
          {error && (
            <div className="card" style={{ padding: 14, marginTop: 12 }}>
              <div className="no-time-msg" style={{ fontSize: 14 }}>{error}</div>
              <button className="ghost-btn" style={{ marginTop: 10 }} onClick={() => load(ask)}>Try again</button>
            </div>
          )}
          {list && (
            <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
              {list.map((v, i) => (
                <motion.button key={`${i}-${v}`} className="card rewrite-option" whileTap={{ scale: 0.98 }}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} onClick={() => onPick(v)}>
                  <div className="tiny bold" style={{ color: 'var(--violet)', marginBottom: 4 }}>{LABELS[i]}</div>
                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{v}</div>
                </motion.button>
              ))}
            </div>
          )}
          {!loading && (
            <>
              <label className="field-label" htmlFor="rewrite-ask">Want something different? Tell Gemini</label>
              <textarea id="rewrite-ask" ref={askRef} rows={1} className="input textarea rewrite-ask" value={ask} maxLength={300}
                placeholder="e.g. funnier, shorter, mention the rain"
                onChange={(e) => setAsk(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); generate(); } }} />
              {/* With a wish typed, Generate (bottom right) does this job, so this hides */}
              {!two && (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
                  <button className="ghost-btn row" style={{ gap: 6 }} onClick={() => load()}><RotateCcw size={14} /> 3 new versions</button>
                </div>
              )}
            </>
          )}
          <SheetFoot>
            
            <div className={`rewrite-foot ${two ? 'two' : ''}`}>
              <button className="ghost-btn" style={{ width: '100%', height: 50, borderRadius: 16, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden' }} onClick={onClose}>
                {two ? 'Cancel' : 'Cancel · keep it as it is'}
              </button>
              <div className="rewrite-gen">
                <button className="primary-btn row" style={{ justifyContent: 'center', gap: 6 }} onClick={generate} disabled={loading} tabIndex={two ? 0 : -1} aria-hidden={!two}>
                  <Wand2 size={17} /> Generate
                </button>
              </div>
            </div>
          </SheetFoot>
        </>
      )}
    </Sheet>
  );
}
