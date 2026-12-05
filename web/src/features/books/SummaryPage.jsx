// "Generate summary" for a book (Gemini): your learnings from it, what the book is about, the author,
// and (at the bottom) more learnings from the book that you haven't saved yet, each with "+ Save".
// Each section says where it came from: your saved learnings, Google Search, or Gemini's own knowledge.
// The summary is saved on the book, so it opens instantly next time; ↻ asks Gemini again.
import { useEffect, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Sparkles, RotateCcw, ExternalLink, Plus, Check } from 'lucide-react';
import { Page, RichText } from '../../components';
import { fmt, buzz } from '../../lib';
import { booksApi } from './api.js';

// Splits Gemini's text into its "## " sections: [{ heading, body }].
function sections(text) {
  const out = [];
  text.split('\n').forEach((line) => {
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) out.push({ heading: h[1].trim(), body: [] });
    else if (out.length) out[out.length - 1].body.push(line);
    else if (line.trim()) out.push({ heading: '', body: [line] });
  });
  return out.map((x) => ({ ...x, body: x.body.join('\n').trim() }));
}
const isMine = (h) => /your learnings/i.test(h);
const isMore = (h) => /more learnings|ideas worth/i.test(h); // older summaries called it "Ideas worth noting"
const bullets = (body) => body.split('\n').map((l) => l.match(/^\s*[-*•]\s+(.*)$/)?.[1]?.replace(/\*\*/g, '').trim()).filter(Boolean);
const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === b.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export default function SummaryPage({ book, open, onClose, onUpdated, learningsCount, savedTitles = [], onSaveIdea }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const s = book?.summary;
  const generate = async () => {
    setBusy(true); setError('');
    try {
      const updated = await booksApi.summarize(book._id);
      buzz(25); onUpdated?.(updated);
    } catch (e) { setError(e.message || 'Could not make a summary'); }
    setBusy(false);
  };
  // First time: make one straight away.
  useEffect(() => { if (open && book && !book.summary && !busy) generate(); }, [open]);
  const stale = s && learningsCount != null && learningsCount !== s.learningsCount;

  return (
    <Page open={open} onClose={onClose} z={2} title={book ? `${book.emoji || '📘'} Summary` : 'Summary'}
      actions={s && !busy && <button className="icon-btn" onClick={generate} aria-label="Regenerate summary"><RotateCcw size={18} /></button>}>
      {book && (
        <div>
          <h1 style={{ fontSize: 26, lineHeight: 1.2 }}>{book.title}</h1>
          {book.author && <div className="small muted" style={{ marginTop: 4 }}>by {book.author}</div>}

          {busy && (
            <motion.div className="card" style={{ padding: 18, marginTop: 18, display: 'flex', gap: 12, alignItems: 'center' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }} style={{ display: 'inline-flex', color: 'var(--violet)' }}><Sparkles size={22} /></motion.span>
              <div>
                <div className="bold">Reading your learnings and looking up the book…</div>
                <div className="tiny muted" style={{ marginTop: 2 }}>Usually takes a few seconds.</div>
              </div>
            </motion.div>
          )}
          {error && !busy && (
            <div className="card" style={{ padding: 16, marginTop: 18 }}>
              <div className="no-time-msg" style={{ fontSize: 14 }}>{error}</div>
              <button className="ghost-btn" style={{ marginTop: 10 }} onClick={generate}>Try again</button>
            </div>
          )}

          {s && !busy && (
            <>
              {stale && (
                <button className="card row" style={{ padding: '10px 14px', marginTop: 14, gap: 8, width: '100%', textAlign: 'left', color: 'var(--violet)' }} onClick={generate}>
                  <RotateCcw size={16} /> <span className="small bold">You added learnings since this summary. Tap to update it.</span>
                </button>
              )}
              {sections(s.text).map((sec, i) => {
                const from = isMine(sec.heading) ? { label: 'From your saved learnings', tone: 'mine' }
                  : s.searched === false ? { label: "From Gemini's own knowledge", tone: 'ai' }
                  : { label: 'From Google Search', tone: 'web' };
                return (
                  <div key={i} className="card" style={{ padding: '14px 18px 8px', marginTop: 12 }}>
                    {sec.heading && <div className="between" style={{ gap: 8, alignItems: 'flex-start' }}>
                      <h3 style={{ fontSize: 16, margin: 0 }}>{sec.heading}</h3>
                      <span className={`src-tag ${from.tone}`}>{from.label}</span>
                    </div>}
                    {isMore(sec.heading) && onSaveIdea ? (
                      <div style={{ margin: '8px 0 6px' }}>
                        <div className="tiny muted" style={{ marginBottom: 6 }}>Not in your learnings yet. Save the ones that ring true.</div>
                        {bullets(sec.body).map((idea) => {
                          const saved = savedTitles.some((t) => same(t, idea));
                          return (
                            <div key={idea} className="idea-row">
                              <div className="small" style={{ flex: 1, lineHeight: 1.5, color: 'var(--ink-2)' }}>{idea}</div>
                              {saved
                                ? <span className="idea-saved"><Check size={14} /> Saved</span>
                                : <button className="ghost-btn row idea-save" onClick={() => onSaveIdea(idea)}><Plus size={14} /> Save</button>}
                            </div>
                          );
                        })}
                      </div>
                    ) : <RichText text={sec.body} />}
                  </div>
                );
              })}
              {s.searched === false && <div className="tiny muted" style={{ marginTop: 8, textAlign: 'center' }}>Google Search wasn't available this time (your free Gemini plan doesn't include it), so Gemini wrote these from what it knows. ↻ to try again.</div>}
              {s.sources?.length > 0 && (
                <>
                  <div className="section-label">From the web</div>
                  <div className="card list">
                    {s.sources.map((src) => (
                      <a key={src.url} className="item" href={src.url} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
                        <div className="small" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{src.title}</div>
                        <ExternalLink size={15} className="ic-3" />
                      </a>
                    ))}
                  </div>
                </>
              )}
              <div className="tiny faint" style={{ textAlign: 'center', marginTop: 14 }}>
                Made {fmt(new Date(s.generatedAt).toISOString().slice(0, 10), { day: 'numeric', month: 'short' })} by Gemini from {s.learningsCount} learning{s.learningsCount === 1 ? '' : 's'}. Check facts that matter.
              </div>
            </>
          )}
        </div>
      )}
    </Page>
  );
}
