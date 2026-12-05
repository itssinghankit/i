// The script page of one sub-project (a full page). Top: the sub-project's name, ⋮ = gesture help.
// Then the video's title, then the boxes:
//   double-tap empty space  → a new script box (the voice-over), placed where you tapped
//   triple-tap empty space  → a scene box (see-through; notes about the shot, not read out)
//   swipe a box left        → asks "Delete this section?" first; deleted only if you tap Delete
//   swipe a script box right→ ✨ 3 better, human, storytelling ways to say it, in the same language
// Everything saves by itself shortly after you stop typing (and when you leave the page).
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { m as motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { MoreVertical, Trash2, Sparkles, Clapperboard } from 'lucide-react';
import { Page, Sheet, SheetFoot } from '../../components';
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
// Phones: a swipe that starts on a box's text is grabbed by Android (it cancels the page's pointer events after
// ~16 ms), so on touch screens the swipe is read from the raw touch movement instead: once the finger moves more
// sideways than up/down, the box keeps the gesture (preventDefault) and slides with it. Up/down still scrolls.
// Mouse (computer): framer-motion's drag does the same job.
const TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

// One box. Swipe it sideways: left past SWIPE = delete; right past SWIPE = rewrite (script boxes only).
const Box = memo(function Box({ block, focus, onText, onDelete, onRewrite }) {
  const x = useMotionValue(0);
  const delOpacity = useTransform(x, [-SWIPE, -20, 0], [1, 0.3, 0]);
  const aiOpacity = useTransform(x, [0, 20, SWIPE], [0, 0.3, 1]);
  const scene = block.kind === 'scene';
  const box = useRef(null);
  // Latest values for the touch handlers (they are attached once).
  const latest = useRef({});
  latest.current = { block, scene, onDelete, onRewrite };

  const finish = (dx) => {
    const { block: b, scene: sc, onDelete: del, onRewrite: rw } = latest.current;
    if (dx < -SWIPE) { buzz(25); animate(x, 0, { type: 'spring', stiffness: 500, damping: 35 }); del(b); return; } // asks first
    if (dx > SWIPE && !sc) { buzz(15); rw(b); }
    animate(x, 0, { type: 'spring', stiffness: 500, damping: 35 });
  };

  useEffect(() => {
    const el = box.current;
    if (!el || !TOUCH) return undefined;
    let sx = 0, sy = 0, dir = null, dx = 0, passed = false;
    const start = (e) => { if (e.touches.length !== 1) { dir = 'v'; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; dir = null; dx = 0; passed = false; };
    const move = (e) => {
      if (dir === 'v' || e.touches.length !== 1) return;
      const mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
      if (!dir) {
        if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my) * 1.2) { dir = 'h'; document.activeElement?.blur?.(); }
        else if (Math.abs(my) > 8) { dir = 'v'; return; } // a scroll: leave it to the page
        else return;
      }
      if (e.cancelable) e.preventDefault(); // this sideways gesture is ours, not Android's
      // Right swipes on a scene box only wobble (scenes can't be rewritten).
      const { scene: sc } = latest.current;
      dx = mx > 0 && sc ? mx * 0.25 : mx;
      x.set(Math.abs(dx) > SWIPE ? Math.sign(dx) * (SWIPE + (Math.abs(dx) - SWIPE) * 0.5) : dx);
      const over = Math.abs(dx) > SWIPE;
      if (over !== passed) { passed = over; if (over) buzz(8); }
    };
    const end = () => { if (dir === 'h') finish(dx); dir = null; };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);

  return (
    <motion.div data-box layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.2 }} className="sbox-wrap">
      <div className="sbox-under">
        <motion.span style={{ opacity: aiOpacity }} className="sbox-hint ai">{scene ? '' : <><Sparkles size={16} /> Rewrite</>}</motion.span>
        <motion.span style={{ opacity: delOpacity }} className="sbox-hint del"><Trash2 size={16} /> Delete</motion.span>
      </div>
      <motion.div ref={box} className={`sbox ${scene ? 'scene' : ''}`} style={{ x }}
        {...(TOUCH ? {} : { drag: 'x', dragDirectionLock: true, dragConstraints: { left: 0, right: 0 }, dragElastic: 0.7, onDragEnd: (_, info) => finish(info.offset.x) })}>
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
  const [confirmDel, setConfirmDel] = useState(null); // the box you swiped left: "Delete this section?"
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
    setTitle(sub.scriptTitle || ''); setBlocks(sub.blocks || []); setStatus(''); setConfirmDel(null); setFocusId(null);
    setTimeout(() => { loaded.current = true; }, 0);
  }, [open, sub?._id]);

  // While a script is open, ask the Android app to turn off press-and-hold text selection: it popped up Android's
  // round magnifier while swiping boxes. Turned back on when the page closes. (Older apps / browsers: nothing happens.)
  useEffect(() => {
    if (!open) return undefined;
    try { window.Android?.setLongPressSelect?.(false); } catch { /* older app */ }
    return () => { try { window.Android?.setLongPressSelect?.(true); } catch { /* older app */ } };
  }, [open]);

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
  const isEmptySpace = (t) => !t.closest('[data-box], input, textarea, button');
  const down = (e) => { taps.current.downX = e.clientX; taps.current.downY = e.clientY; };
  const up = (e) => {
    const tp = taps.current;
    if (!isEmptySpace(e.target) || Math.hypot(e.clientX - tp.downX, e.clientY - tp.downY) > 12) return; // a scroll, not a tap
    const now = performance.now();
    tp.n = now - tp.t < 400 && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 60 ? tp.n + 1 : 1; // real fingers: a bit slower, a bit wobbly
    tp.t = now; tp.x = e.clientX; tp.y = e.clientY;
    clearTimeout(tp.timer);
    const y = e.clientY;
    if (tp.n >= 3) { tp.n = 0; add('scene', y); return; }
    if (tp.n === 2) tp.timer = setTimeout(() => { tp.n = 0; add('script', y); }, 400);
  };

  const onText = useCallback((id, text) => setBlocks((b) => b.map((x) => (x.id === id ? { ...x, text } : x))), []);
  // Swipe left: ask first. Only "Delete" removes it.
  const onDelete = useCallback((block) => setConfirmDel(block), []);
  const reallyDelete = () => { const id = confirmDel.id; setBlocks((b) => b.filter((x) => x.id !== id)); setConfirmDel(null); buzz(25); };
  // Save what's on screen first: Gemini reads the whole script to continue the story without repeating it.
  const onRewrite = useCallback(async (block) => { if (!block.text.trim()) { buzz(40); return; } await flush(); setRewriting(block); }, [flush]);


  return (
    <>
      <Page open={open} onClose={close} z={4} title={sub?.title || ''}
        actions={<button className="icon-btn" onClick={() => setHelp(true)} aria-label="How the gestures work"><MoreVertical size={19} /></button>}>
        <div className="script-canvas" onPointerDown={down} onPointerUp={up}>
          <Grow className="script-title" value={title} onChange={setTitle} placeholder="Title of this video" />
          <div style={{ height: 14 }} />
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
      </Page>
      <RewriteSheet sub={sub} block={rewriting} onClose={() => setRewriting(null)}
        onPick={(text) => { onText(rewriting.id, text); setRewriting(null); buzz(20); }} />
      <GestureHelp open={help} onClose={() => setHelp(false)} />
      <Sheet open={!!confirmDel} onClose={() => setConfirmDel(null)} title={confirmDel?.kind === 'scene' ? 'Delete this scene?' : 'Delete this section?'}>
        {confirmDel && (
          <>
            <div className="sbox-quote" style={{ maxHeight: 160, overflow: 'hidden' }}>{confirmDel.text.trim() || <span className="faint">(empty box)</span>}</div>
            <div className="small muted" style={{ marginTop: 10 }}>This can't be undone.</div>
            <SheetFoot style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button className="ghost-btn" style={{ height: 50, borderRadius: 16, fontSize: 15 }} onClick={() => setConfirmDel(null)}>Cancel</button>
              <button style={{ height: 50, borderRadius: 16, background: '#e11d48', color: '#fff', fontWeight: 700, fontSize: 15 }} onClick={reallyDelete}>Delete</button>
            </SheetFoot>
          </>
        )}
      </Sheet>
    </>
  );
}
