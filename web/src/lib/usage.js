// Counts how often each tab is opened, to see which ones you use most (Account → "Most used").
// Only the real app counts: not on your Mac (localhost / home network) and not in the debug Android app.
import { api } from './api.js';

function isProduction() {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.local') || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h)) return false;
  try { if (window.Android?.isDebug?.()) return false; } catch { /* older app: not debug */ }
  return true;
}
const PROD = isProduction();

/** Adds 1 to this tab's count. Never blocks or breaks the app (sent in the background, errors ignored). */
export function countTab(tab) {
  if (!PROD) return;
  api.post('/usage/tab', { tab }).catch(() => {});
}
export const countsTabs = PROD;
