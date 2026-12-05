import { createPortal } from 'react-dom';
import { m as motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { soft } from './motion.js';

// A full-screen page that slides in from the right over the current tab (e.g. a book, its summary).
// Has its own back button and scrolls on its own. `actions` sit on the right of the top bar.
// Pages can stack (a summary opens over a book); later ones sit on top.
export function Page({ open, onClose, title, actions, children, z = 0 }) {
  const host = typeof document !== 'undefined' && document.querySelector('.frame');
  const node = (
    <AnimatePresence>
      {open && (
        <motion.div className="page" style={{ zIndex: 35 + z }}
          initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={soft}>
          <div className="page-bar">
            <button className="icon-btn" onClick={onClose} aria-label="Back"><ArrowLeft size={20} /></button>
            <div className="page-title">{title}</div>
            <div className="row" style={{ gap: 6 }}>{actions}</div>
          </div>
          <div className="page-body">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  return host ? createPortal(node, host) : node;
}
