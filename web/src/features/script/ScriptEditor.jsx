// The script page of one sub-project (a full page). Top: the sub-project's name, ⋮ = gesture help.
// Then the video's title, then the boxes:
//   double-tap empty space  → a new script box (the voice-over), placed where you tapped
//   triple-tap empty space  → a scene box (see-through; notes about the shot, not read out)
//   swipe a box left        → delete it (Undo shows for a few seconds)
//   swipe a script box right→ ✨ 3 better, human, storytelling ways to say it, in the same language
// Everything saves by itself shortly after you stop typing (and when you leave the page).
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { m as motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { MoreVertical, Trash2, Sparkles, Clapperboard } from 'lucide-react';
import { Page } from '../../components';
import { buzz } from '../../lib';
import { scriptApi, newId } from './api.js';
import RewriteSheet from './RewriteSheet.jsx';
import GestureHelp from './GestureHelp.jsx';

const SWIPE = 90; // px a box must travel to count as a swipe

// A text box that grows with its text.
function Grow({ value, onChange, autoFocus, placeholder, className }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }, [value]);
  useEffect(() => { if (autoFocus) setTimeout(() => ref.current?.focus({ preventScroll: false }), 250); }, [autoFocus]);
  return <textarea ref={ref} rows={1} className={className} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />;
}

// One box. Drag it sideways: left past SWIPE = delete; right past SWIPE = rewrite (script boxes only).
const Box = memo(function Box({ block, focus, onText, onDelete, onRewrite }) {
  const x = useMotionValue(0);
  const delOpacity = useTransform(x, [-SWIPE, -20, 0], [1, 0.3, 0]);
  const aiOpacity = useTransform(x, [0, 20, SWIPE], [0, 0.3, 1]);
  const scene = block.kind === 'scene';
  const end = (_, info) => {
    if (info.offset.x < -SWIPE) { buzz(25); animate(x, -500, { duration: 0.18 }).then(() => onDelete(block)); return; }
    if (info.offset.x > SWIPE && !scene) { buzz(15); onRewrite(block); }
    animate(x, 0, { type: 'spring', stiffness: 500, damping: 35 });
  };
  return (
    <motion.div data-box layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.2 }} className="sbox-wrap">
      <div className="sbox-under">
        <motion.span style={{ opacity: aiOpacity }} className="sbox-hint ai">{scene ? '' : <><Sparkles size={16} /> Rewrite</>}</motion.span>
        <motion.span style={{ opacity: delOpacity }} className="sbox-hint del"><Trash2 size={16} /> Delete</motion.span>
      </div>
      <motion.div className={`sbox ${scene ? 'scene' : ''}`} style={{ x }} drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.7} onDragEnd={end}>
        {scene && <div className="sbox-label"><Clapperboard size={13} /> Scene</div>}
        <Grow className="sbox-text" value={block.text} autoFocus={focus} placeholder={scene ? 'What we see: the shot, place, mood…' : 'What you say here…'} onChange={(t) => onText(block.id, t)} />
      </motion.div>
    </motion.div>
  );
});

export default function ScriptEditor({ sub, open, onClose, onSaved }) {
  const [title, setTitle] = useState('');
  const [blocks, setBlocks] = useState([]);
  const [focusId, setFocusId] = useState(null);
  const [status, setStatus] = useState('');        // '' | 'saving' | 'saved' | 'error'
  const [undo, setUndo] = useState(null);           // { block, index } just deleted
  const [rewriting, setRewriting] = useState(null); // the script box being rewritten
  const [help, setHelp] = useState(false);
  const loaded = useRef(false);
  const timer = useRef(null);
  const pending = useRef(null);
  const listRef = useRef(null);

  // Open: take this sub-project's saved title and boxes.
  useEffect(() => {
    if (!open || !sub) return;
    loaded.current = false;
    setTitle(sub.scriptTitle || ''); setBlocks(sub.blocks || []); setStatus(''); setUndo(null); setFocusId(null);
    setTimeout(() => { loaded.current = true; }, 0);
  }, [open, sub?._id]);

  // Save a little after the last change, and right away when leaving.
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const data = pending.current;
    if (!data || !sub) return;
    pending.current = null;
    setStatus('saving');
    try { const saved = await scriptApi.updateSub(sub._id, data); setStatus('saved'); onSaved?.(saved); } catch { setStatus('error'); pending.current = data; }
  }, [sub?._id]);
  useEffect(() => {
    if (!loaded.current || !sub) return;
    pending.current = { scriptTitle: title, blocks };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  }, [title, blocks]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = () => { flush(); onClose(); };

  // Double / triple tap on empty space. A double waits a moment in case a third tap follows.
  const taps = useRef({ n: 0, t: 0, x: 0, y: 0, timer: null, downX: 0, downY: 0 });
  const add = (kind, y) => {
    const boxes = [...(listRef.current?.querySelectorAll('[data-box]') || [])];
    let at = boxes.findIndex((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 > y; });
    if (at < 0) at = boxes.length;
    const block = { id: newId(), kind, text: '' };
    buzz(kind === 'scene' ? 22 : 14);
    setBlocks((b) => [...b.slice(0, at), block, ...b.slice(at)]);
    setFocusId(block.id);
  };
  const isEmptySpace = (t) => !t.closest('[data-box], input, textarea, button, .undo-bar');
  const down = (e) => { taps.current.downX = e.clientX; taps.current.downY = e.clientY; };
  const up = (e) => {
    const tp = taps.current;
    if (!isEmptySpace(e.target) || Math.hypot(e.clientX - tp.downX, e.clientY - tp.downY) > 12) return; // a scroll, not a tap
    const now = performance.now();
    tp.n = now - tp.t < 330 && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 45 ? tp.n + 1 : 1;
    tp.t = now; tp.x = e.clientX; tp.y = e.clientY;
    clearTimeout(tp.timer);
    const y = e.clientY;
    if (tp.n >= 3) { tp.n = 0; add('scene', y); return; }
    if (tp.n === 2) tp.timer = setTimeout(() => { tp.n = 0; add('script', y); }, 330);
  };

  const onText = useCallback((id, text) => setBlocks((b) => b.map((x) => (x.id === id ? { ...x, text } : x))), []);
  const onDelete = useCallback((block) => {
    setBlocks((b) => {
      const index = b.findIndex((x) => x.id === block.id);
      if (index >= 0) setUndo({ block, index });
      return b.filter((x) => x.id !== block.id);
    });
  }, []);
  useEffect(() => { if (!undo) return undefined; const t = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(t); }, [undo]);
  // Undo puts the text back as a fresh box (new id): the deleted one had been slid off-screen by the swipe.
  const restore = () => { const back = { ...undo.block, id: newId() }; setBlocks((b) => [...b.slice(0, undo.index), back, ...b.slice(undo.index)]); setUndo(null); buzz(12); };
  // Save what's on screen first: Gemini reads the whole script to continue the story without repeating it.
  const onRewrite = useCallback(async (block) => { if (!block.text.trim()) { buzz(40); return; } await flush(); setRewriting(block); }, [flush]);

  const words = blocks.filter((b) => b.kind === 'script').reduce((n, b) => n + (b.text.trim() ? b.text.trim().split(/\s+/).length : 0), 0);

  return (
    <>
      <Page open={open} onClose={close} z={4} title={sub?.title || ''}
        actions={<button className="icon-btn" onClick={() => setHelp(true)} aria-label="How the gestures work"><MoreVertical size={19} /></button>}>
        <div className="script-canvas" onPointerDown={down} onPointerUp={up}>
          <Grow className="script-title" value={title} onChange={setTitle} placeholder="Title of this video" />
          <div className="tiny faint" style={{ margin: '2px 2px 14px', minHeight: 16 }}>
            {[
              status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved (offline?) · will retry' : '',
              words > 0 ? `${words} words · about ${Math.max(1, Math.round(words / 2.5))} s to say` : '',
            ].filter(Boolean).join(' · ')}
          </div>
          <div ref={listRef}>
            <AnimatePresence initial={false}>
              {blocks.map((b) => <Box key={b.id} block={b} focus={focusId === b.id} onText={onText} onDelete={onDelete} onRewrite={onRewrite} />)}
            </AnimatePresence>
          </div>
          {blocks.length === 0 && (
            <div className="script-empty">
              <div style={{ fontSize: 30 }}>👆👆</div>
              <div className="bold" style={{ marginTop: 6 }}>Double-tap to add a script box</div>
              <div className="small muted" style={{ marginTop: 4 }}>Triple-tap for scene notes · ⋮ for all gestures</div>
            </div>
          )}
        </div>
        <AnimatePresence>
          {undo && (
            <motion.div className="undo-bar" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}>
              <span>Box deleted</span>
              <button onClick={restore}>Undo</button>
            </motion.div>
          )}
        </AnimatePresence>
      </Page>
      <RewriteSheet sub={sub} block={rewriting} onClose={() => setRewriting(null)}
        onPick={(text) => { onText(rewriting.id, text); setRewriting(null); buzz(20); }} />
      <GestureHelp open={help} onClose={() => setHelp(false)} />
    </>
  );
}
