// Add a learning from a photo (book page, note, screen):
//   1. take a photo or pick one   2. Gemini reads its text   3. slide across the words you want (like Google Lens)
//   4. Next → the learning editor opens with that text (editable) for your details, category and book.
import { useRef, useState } from 'react';
import { m as motion } from 'framer-motion';
import { Camera, Image as ImageIcon, Sparkles, RotateCcw } from 'lucide-react';
import { Page } from '../../components';
import TextPicker from './TextPicker.jsx';
import { buzz } from '../../lib';
import { booksApi } from '../books/api.js';

// Shrinks the photo on the phone (longest side 1600 px, JPEG) so it uploads fast and stays under the server's limit.
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.85);
    return { preview: dataUrl, base64: dataUrl.split(',')[1] };
  } finally { URL.revokeObjectURL(url); }
}

export default function PhotoLearning({ open, onClose, onNext }) {
  const camera = useRef(null);
  const gallery = useRef(null);
  const [step, setStep] = useState('pick'); // pick | reading | select
  const [preview, setPreview] = useState(null);
  const [lines, setLines] = useState([]);   // the photo's text, line by line
  const [text, setText] = useState('');      // the highlighted part
  const [error, setError] = useState('');
  const reset = () => { setStep('pick'); setPreview(null); setLines([]); setText(''); setError(''); };
  const close = () => { reset(); onClose(); };

  const read = async (file) => {
    if (!file) return;
    setError(''); setStep('reading');
    try {
      const { preview: p, base64 } = await shrink(file);
      setPreview(p);
      const { text } = await booksApi.readPhoto(base64, 'image/jpeg');
      const ls = text.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!ls.length) { setError('No text found in this photo. Try a clearer, closer photo.'); setStep('pick'); return; }
      setLines(ls); setText(''); setStep('select'); buzz(20);
    } catch (e) { setError(e.message || 'Could not read the photo'); setStep('pick'); }
  };

  return (
    <Page open={open} onClose={close} z={4} title="📷 Learning from a photo"
      actions={step === 'select' && <button className="icon-btn" onClick={reset} aria-label="Another photo"><RotateCcw size={18} /></button>}>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />

      {step === 'pick' && (
        <div>
          <p className="small muted" style={{ marginTop: 4 }}>Take a photo of a book page or note. I'll read the text, then you tap the words you want to keep.</p>
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            <motion.button whileTap={{ scale: 0.97 }} className="primary-btn row" style={{ justifyContent: 'center', gap: 8 }} onClick={() => camera.current?.click()}><Camera size={19} /> Take a photo</motion.button>
            <button className="ghost-btn row" style={{ height: 50, borderRadius: 16, justifyContent: 'center', gap: 8 }} onClick={() => gallery.current?.click()}><ImageIcon size={18} /> Choose from gallery</button>
          </div>
          {error && <div className="card no-time-msg" style={{ padding: 14, marginTop: 14, fontSize: 14 }}>{error}</div>}
        </div>
      )}

      {step === 'reading' && (
        <div>
          {preview && <img src={preview} alt="" style={{ width: '100%', maxHeight: 280, objectFit: 'contain', borderRadius: 16, background: 'var(--soft)' }} />}
          <div className="card row" style={{ padding: 16, marginTop: 14, gap: 12 }}>
            <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }} style={{ display: 'inline-flex', color: 'var(--violet)' }}><Sparkles size={22} /></motion.span>
            <div className="bold">Reading the text…</div>
          </div>
        </div>
      )}

      {step === 'select' && (
        <div style={{ paddingBottom: 90 }}>
          <div className="small muted">Slide your finger across the words you want, or tap the first word and then the last.</div>
          <div className="card" style={{ padding: '6px 16px', marginTop: 10 }}>
            <TextPicker lines={lines} onChange={setText} />
          </div>
          <div className="page-foot">
            <div className="tiny muted" style={{ marginBottom: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text ? `“${text}”` : 'Nothing highlighted yet'}</div>
            <motion.button whileTap={{ scale: 0.97 }} className="primary-btn" disabled={!text} onClick={() => { buzz(18); onNext(text); reset(); }}>Next</motion.button>
          </div>
        </div>
      )}
    </Page>
  );
}
