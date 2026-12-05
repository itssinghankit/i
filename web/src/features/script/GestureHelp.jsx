// ⋮ on a script page: what each gesture does, for when you forget.
import { Sheet } from '../../components';

const GESTURES = [
  ['👆👆', 'Double-tap empty space', 'Adds a script box (what you say) right where you tapped.'],
  ['👆👆👆', 'Triple-tap empty space', 'Adds a scene box (see-through): notes about the shot, place or mood. Not part of the voice-over.'],
  ['👈', 'Swipe a box left', 'Asks "Delete this section?" first. It is deleted only if you tap Delete.'],
  ['👉', 'Swipe a script box right', '✨ Gemini writes 3 better ways to say it, in the same language, like a real person telling a story. Tap one to use it, or Cancel to keep yours.'],
  ['✍️', 'Tap a box', 'Edit its text. Everything saves by itself.'],
];

export default function GestureHelp({ open, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="Gestures">
      <div className="card list">
        {GESTURES.map(([icon, what, does]) => (
          <div key={what} className="item" style={{ alignItems: 'flex-start' }}>
            <div style={{ fontSize: 22, width: 44, flex: 'none', textAlign: 'center' }}>{icon}</div>
            <div style={{ flex: 1 }}>
              <div className="bold">{what}</div>
              <div className="small muted" style={{ marginTop: 2, lineHeight: 1.45 }}>{does}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="tiny faint" style={{ textAlign: 'center', margin: '12px 0 4px' }}>Scene boxes can be deleted the same way; only script boxes can be rewritten.</div>
    </Sheet>
  );
}
