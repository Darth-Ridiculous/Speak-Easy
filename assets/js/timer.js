// Time spent using the app, for the activity figures on Progress. Kept on the device.
import * as store from './store.js';

const IDLE = 90_000; // a longer gap between touches is time away, not time spent
const SAVE_EVERY = 10_000;

let last = 0;
let pending = 0;

function flush() {
  const seconds = Math.floor(pending / 1000);
  if (!seconds) return;
  pending -= seconds * 1000;
  store.addTime(seconds);
}

function touch() {
  if (document.hidden || !store.getState().settings.primary) return;
  const now = Date.now();
  if (last && now - last < IDLE) pending += now - last;
  last = now;
  if (pending >= SAVE_EVERY) flush();
}

export function startTimer() {
  for (const type of ['pointerdown', 'keydown', 'input', 'scroll']) {
    document.addEventListener(type, touch, { capture: true, passive: true });
  }
  const leave = () => {
    flush();
    last = 0;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  window.addEventListener('pagehide', leave);
}
