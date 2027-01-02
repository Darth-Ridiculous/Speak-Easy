// Counts users without knowing who they are, and only those who said yes. On each day they open the app it sends that date,
// and whether this is the phone's first, to the same script as mistake reports. There is no name
// or lasting id. A day spent offline waits on the device. Home asks once; Settings can change the answer.
// Kept apart from progress, so an exported file does not carry "already counted" to a new phone.
import { REPORT_URL, deliver } from './report.js';
import { todayStr } from './util.js';

const KEY = 'speakeasy.count.v1';
const KEPT = 60;

let running = null;

// Null when the browser blocks storage: counting then would make every opening a new phone.
function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) || {};
    // null until they answer. `off` is how the first version stored a switch turned off.
    let agreed = raw.off === true ? false : null;
    if (typeof raw.agreed === 'boolean') agreed = raw.agreed;
    return {
      agreed,
      counted: raw.counted === true,
      last: typeof raw.last === 'string' ? raw.last : null,
      waiting: Array.isArray(raw.waiting) ? raw.waiting.filter((m) => m?.key && m.date) : [],
    };
  } catch {
    return null;
  }
}

function write(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// Oldest first. Stops at the first failure and tries again later.
async function run() {
  for (;;) {
    const now = read();
    const message = now?.agreed && now.waiting[0];
    if (!message || !await deliver({ type: 'count', ...message })) return;
    // Read again: the switch may have been turned off while this was on its way.
    const state = read();
    if (!state || !write({ ...state, waiting: state.waiting.filter((m) => m.key !== message.key) })) return;
  }
}

export function sendCounts() {
  if (!REPORT_URL || !navigator.onLine) return Promise.resolve();
  running ??= run().finally(() => { running = null; });
  return running;
}

/** Notes that the app was used today, once a day, and sends what is waiting. */
export function countToday() {
  const state = read();
  const date = todayStr();
  if (!state?.agreed) return Promise.resolve();
  if (state.last !== date) {
    const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const waiting = [...state.waiting, { key, date, first: !state.counted }];
    // The phone's first day is never dropped, or it would not be in the total.
    if (waiting.length > KEPT) waiting.splice(1, waiting.length - KEPT);
    if (!write({ ...state, counted: true, last: date, waiting })) return Promise.resolve();
  }
  return sendCounts();
}

export const counting = () => read()?.agreed === true;
/** True until they have said yes or no. */
export const countUnasked = () => read()?.agreed === null;

export function setCounting(on) {
  const state = read();
  if (!state) return;
  if (on) {
    write({ ...state, agreed: true });
    countToday();
    return;
  }
  // If the first day never got out, this phone has not been counted yet.
  const unsentFirst = state.waiting.some((m) => m.first);
  write({
    agreed: false, counted: state.counted && !unsentFirst, last: unsentFirst ? null : state.last, waiting: [],
  });
}
