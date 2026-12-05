import { useEffect, useRef } from 'react';
import { RotateCw } from 'lucide-react';
import { buzz } from '../lib';

// Pull down at the top of a page to reload it (like most phone apps).
//   getScroller() – the page that is showing now (its scrolling element)
//   onRefresh()   – reload that page's data
// Works by watching touches: only when the page is already at the very top, and not inside a sheet,
// a full-screen page or a menu. The little circle is moved directly (no re-render while you pull).
const TRIGGER = 72; // px of pull (after the drag is slowed down) that triggers a reload

export function PullToRefresh({ getScroller, onRefresh }) {
  const dot = useRef(null);
  useEffect(() => {
    let startY = null, pull = 0, busy = false;
    const show = (p, spinning) => {
      const el = dot.current;
      if (!el) return;
      el.style.transform = `translate(-50%, ${Math.min(p, TRIGGER + 30) - 44}px) rotate(${p * 3}deg)`;
      el.style.opacity = String(Math.min(1, p / 40));
      el.classList.toggle('ready', p >= TRIGGER);
      el.classList.toggle('spinning', !!spinning);
    };
    const start = (e) => {
      if (busy || e.touches.length !== 1) return;
      const sc = getScroller();
      if (!sc || !sc.contains(e.target) || e.target.closest('.sheet, .page, .menu, .scrim') || sc.scrollTop > 0) { startY = null; return; }
      startY = e.touches[0].clientY; pull = 0;
      if (dot.current) dot.current.style.transition = 'none';
    };
    const move = (e) => {
      if (startY == null) return;
      const dy = e.touches[0].clientY - startY;
      const sc = getScroller();
      if (dy <= 0 || (sc && sc.scrollTop > 0)) { pull = 0; show(0); return; }
      const was = pull;
      pull = dy * 0.5; // resist a little, like a rubber band
      if (was < TRIGGER && pull >= TRIGGER) buzz(10);
      show(pull);
    };
    const end = async () => {
      if (startY == null) return;
      startY = null;
      if (dot.current) dot.current.style.transition = 'transform .25s ease, opacity .25s ease';
      if (pull < TRIGGER) { pull = 0; show(0); return; }
      busy = true;
      show(TRIGGER * 0.8, true);
      buzz(20);
      try { await onRefresh(); } catch { /* the page shows its own error */ }
      await new Promise((r) => setTimeout(r, 650)); // let the spin be seen
      busy = false; pull = 0; show(0);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, [getScroller, onRefresh]);
  return <div ref={dot} className="ptr" aria-hidden="true"><RotateCw size={20} /></div>;
}
