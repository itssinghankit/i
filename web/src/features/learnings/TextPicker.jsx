// Pick text from a photo like Google Lens / Translate: the text shows as normal paragraphs, and you
//   • slide your finger across words to highlight them (start sideways; then you can go down onto more lines), or
//   • tap the first word, then tap the last word: everything between is highlighted.
// Tap the only highlighted word again to clear. An up/down swipe still scrolls the page.
// onChange(text) gets the highlighted words, joined with spaces.
import { useEffect, useMemo, useRef, useState } from 'react';
import { buzz } from '../../lib';

// Short lines (a heading, a page number) stay on their own line; normal lines flow into one paragraph,
// like the page they came from.
function paragraphs(lines) {
  const words = [];
  const paras = [];
  let cur = null;
  lines.forEach((line) => {
    const ws = line.split(/\s+/).filter(Boolean);
    if (!ws.length) { cur = null; return; }
    const short = line.length < 22;
    if (short || !cur) { cur = { short, idx: [] }; paras.push(cur); }
    ws.forEach((w) => { cur.idx.push(words.length); words.push(w); });
    if (short) cur = null;
  });
  return { words, paras };
}

export default function TextPicker({ lines, onChange }) {
  const { words, paras } = useMemo(() => paragraphs(lines), [lines]);
  const [range, setRange] = useState(null); // { a, b } word indexes (either order)
  const drag = useRef(null);
  const lo = range ? Math.min(range.a, range.b) : -1;
  const hi = range ? Math.max(range.a, range.b) : -2;
  useEffect(() => { onChange(range ? words.slice(lo, hi + 1).join(' ') : ''); }, [range, words]);
  useEffect(() => { setRange(null); }, [lines]);

  const wordAt = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-i]');
    return el ? Number(el.dataset.i) : null;
  };
  const down = (e) => {
    const i = wordAt(e);
    drag.current = i == null ? null : { start: i, last: i, moved: false };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const j = wordAt(e);
    if (j == null || j === d.last) return;
    if (!d.moved) buzz(8);
    d.moved = true; d.last = j;
    setRange({ a: d.start, b: j });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const i = d.start;
    buzz(10);
    setRange((r) => {
      if (r && r.a === r.b && r.a === i) return null;          // tap the only highlighted word: clear
      if (r && r.a === r.b) return { a: r.a, b: i };            // second tap: highlight from the first word to this one
      return { a: i, b: i };                                    // first tap: just this word
    });
  };

  return (
    <div className="tp" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
      {paras.map((p, pi) => (
        <p key={pi} className={p.short ? 'tp-p short' : 'tp-p'}>
          {p.idx.map((i) => (
            <span key={i} data-i={i} className={`tp-w ${i >= lo && i <= hi ? 'on' : ''} ${i === lo ? 'first' : ''} ${i === hi ? 'last' : ''}`}>{words[i]}{' '}</span>
          ))}
        </p>
      ))}
    </div>
  );
}
