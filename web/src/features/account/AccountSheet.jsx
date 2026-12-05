import { useEffect, useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { LogOut, ShieldCheck, Smartphone, Globe, Info, Sun, Moon, SunMoon } from 'lucide-react';
import { api, getThemePref, setThemePref } from '../../lib';
import { Sheet, Segmented } from '../../components';

// Account: who is signed in, where the data lives, app version, and Sign out (with a confirm step).
// Names for the "Most used tabs" list.
const TAB_NAMES = { home: 'Today', routine: 'Routine', learnings: 'Learn', resolutions: 'Goals', books: 'Books', script: 'Script', needs: 'Needs vs Wants', wantToBe: 'Who I want to be', insights: 'Insights' };

export default function Account({ open, onClose, user, onSignOut }) {
  const [confirm, setConfirm] = useState(false);
  const [health, setHealth] = useState(null);
  const [theme, setTheme] = useState(getThemePref);
  const [usage, setUsage] = useState(null);
  useEffect(() => {
    if (!open) return;
    setConfirm(false);
    api.get('/health').then(setHealth).catch(() => setHealth(null));
    api.get('/usage').then((u) => setUsage(u.tabs)).catch(() => setUsage(null));
  }, [open]);

  const inApp = typeof window !== 'undefined' && !!window.Android;
  let appVersion = null;
  try { appVersion = window.Android?.appVersion?.() || null; } catch { /* old app */ }

  return (
    <Sheet open={open} onClose={onClose} title="Account">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '4px 0 18px' }}>
        {user?.picture
          ? <img src={user.picture} alt="" referrerPolicy="no-referrer" style={{ width: 84, height: 84, borderRadius: '50%', objectFit: 'cover', boxShadow: '0 0 0 4px var(--surface), 0 0 0 6px var(--tint)' }} />
          : <div style={{ width: 84, height: 84, borderRadius: '50%', background: 'var(--grad)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 34, fontWeight: 800 }}>{user ? (user.name || '?')[0] : 'i'}</div>}
        <div className="bold" style={{ fontSize: 20, marginTop: 12 }}>{user ? user.name : 'Not signed in'}</div>
        <div className="small muted" style={{ marginTop: 2 }}>{user ? user.email : 'Sign-in is turned off on this server'}</div>
      </div>

      <div className="section-label" style={{ marginTop: 0 }}>Appearance</div>
      <Segmented layoutId="theme-pill" value={theme} onChange={(v) => { setTheme(v); setThemePref(v); }}
        options={[
          { value: 'system', label: <span className="row" style={{ justifyContent: 'center', gap: 6 }}><SunMoon size={16} /> Auto</span> },
          { value: 'light', label: <span className="row" style={{ justifyContent: 'center', gap: 6 }}><Sun size={16} /> Light</span> },
          { value: 'dark', label: <span className="row" style={{ justifyContent: 'center', gap: 6 }}><Moon size={16} /> Dark</span> },
        ]} />
      <div className="tiny faint" style={{ textAlign: 'center', margin: '8px 0 18px' }}>
        {inApp ? 'Also changes the home-screen widget. Auto follows your phone.' : 'Auto follows your device.'}
      </div>

      {usage && Object.keys(usage).length > 0 && (
        <>
          <div className="section-label" style={{ marginTop: 0 }}>Most used tabs</div>
          <div className="card" style={{ padding: '10px 14px', boxShadow: 'none', marginBottom: 18 }}>
            {Object.entries(usage).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tab, n], i, all) => (
              <div key={tab} className="row small" style={{ gap: 10, padding: '5px 0' }}>
                <span style={{ width: 92, flex: 'none' }}>{TAB_NAMES[tab] || tab}</span>
                <span style={{ flex: 1, height: 8, borderRadius: 9, background: 'var(--soft)', overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${(n / all[0][1]) * 100}%`, background: 'var(--grad)', borderRadius: 9 }} />
                </span>
                <span className="bold" style={{ width: 40, textAlign: 'right' }}>{n}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="card list" style={{ boxShadow: 'none' }}>
        <Row icon={<ShieldCheck size={18} color="#16a34a" />} label="Signed in with" value={user ? 'Google' : '—'} />
        <Row icon={<Globe size={18} color="#6366f1" />} label="Your data" value={health?.store === 'mongodb' ? 'Private to this account (cloud)' : health ? 'This computer only (local)' : '…'} />
        <Row icon={<Smartphone size={18} color="#ec4899" />} label="App" value={inApp ? `Android ${appVersion ? 'v' + appVersion : ''}` : 'Website'} />
        <Row icon={<Info size={18} color="currentColor" className="ic-3" />} label="Made by" value="itssinghankit" />
      </div>

      {onSignOut && (
        <AnimatePresence mode="wait" initial={false}>
          {!confirm ? (
            <motion.button key="out" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} whileTap={{ scale: 0.97 }}
              onClick={() => setConfirm(true)}
              style={{ marginTop: 18, width: '100%', height: 50, borderRadius: 16, background: 'var(--bad-soft)', color: '#e11d48', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <LogOut size={18} /> Log out
            </motion.button>
          ) : (
            <motion.div key="confirm" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ marginTop: 18 }}>
              <div className="small muted" style={{ textAlign: 'center', marginBottom: 10 }}>Log out of this device? Your data stays safe in your account.</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button className="ghost-btn" style={{ height: 48, fontSize: 15 }} onClick={() => setConfirm(false)}>Cancel</button>
                <motion.button whileTap={{ scale: 0.97 }} onClick={() => { onClose(); onSignOut(); }}
                  style={{ height: 48, borderRadius: 12, background: '#e11d48', color: '#fff', fontWeight: 700 }}>Log out</motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </Sheet>
  );
}

function Row({ icon, label, value }) {
  return (
    <div className="item" style={{ gap: 12 }}>
      <span style={{ width: 32, height: 32, borderRadius: 10, background: 'var(--soft)', display: 'grid', placeItems: 'center', flex: 'none' }}>{icon}</span>
      <span className="small muted" style={{ flex: 1 }}>{label}</span>
      <span className="small bold" style={{ textAlign: 'right' }}>{value}</span>
    </div>
  );
}
