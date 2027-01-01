import { todayStr, addDays } from './util.js';

const KEY = 'speakeasy.v1';
const TYPED_MODES = ['off', 'familiar', 'always'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = (v) => typeof v === 'string' && DATE.test(v);
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const clampQuota = (v) => Math.min(20, Math.max(0, Math.round(v)));

function emptyState() {
  return {
    settings: { primary: null, active: null, quotas: {}, typed: {} },
    progress: {},
    streak: { lastDate: null, count: 0 },
  };
}

function emptyProgress() {
  return { cards: {}, placementDone: false, start: 0, newToday: { date: null, count: 0 } };
}

/** Rebuilds a state object, dropping anything malformed. */
function sanitize(raw) {
  const out = emptyState();
  if (!isObject(raw)) return out;

  const s = isObject(raw.settings) ? raw.settings : {};
  if (typeof s.primary === 'string') out.settings.primary = s.primary;
  if (typeof s.active === 'string') out.settings.active = s.active;
  for (const [id, v] of Object.entries(isObject(s.quotas) ? s.quotas : {})) {
    if (Number.isFinite(v)) out.settings.quotas[id] = clampQuota(v);
  }
  for (const [id, v] of Object.entries(isObject(s.typed) ? s.typed : {})) {
    if (TYPED_MODES.includes(v)) out.settings.typed[id] = v;
  }

  for (const [id, p] of Object.entries(isObject(raw.progress) ? raw.progress : {})) {
    if (!isObject(p)) continue;
    const clean = emptyProgress();
    clean.placementDone = p.placementDone === true;
    clean.start = count(p.start);
    if (isObject(p.newToday) && isDate(p.newToday.date)) {
      clean.newToday = { date: p.newToday.date, count: count(p.newToday.count) };
    }
    for (const [cardId, c] of Object.entries(isObject(p.cards) ? p.cards : {})) {
      if (!isObject(c) || !isDate(c.due)) continue;
      clean.cards[cardId] = {
        box: Number.isInteger(c.box) ? Math.min(6, Math.max(1, c.box)) : 1,
        due: c.due,
        learnedOn: isDate(c.learnedOn) ? c.learnedOn : c.due,
        lapses: count(c.lapses),
      };
    }
    out.progress[id] = clean;
  }

  if (isObject(raw.streak) && isDate(raw.streak.lastDate)) {
    out.streak = { lastDate: raw.streak.lastDate, count: count(raw.streak.count) };
  }
  return out;
}

let warning = '';

function read() {
  let text;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    warning = 'This browser is blocking storage, so progress will be lost when you close the app.';
    return emptyState();
  }
  if (text === null) return emptyState();
  try {
    return sanitize(JSON.parse(text));
  } catch {
    warning = 'Saved progress could not be read, so this is a fresh start. '
      + 'If you have an exported file, import it in Settings.';
    return emptyState();
  }
}

let state = read();

export const getState = () => state;
export const getStorageWarning = () => warning;

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    warning = 'Progress could not be saved on this device. Export it from Settings to keep a copy.';
    return false;
  }
}

export function langProgress(id) {
  if (!Object.hasOwn(state.progress, id)) state.progress[id] = emptyProgress();
  return state.progress[id];
}

export function quotaFor(id) {
  return state.settings.quotas[id] ?? (id === state.settings.primary ? 5 : 2);
}

export function setQuota(id, value) {
  state.settings.quotas[id] = clampQuota(value);
  save();
}

export function typedModeFor(id) {
  return state.settings.typed[id] ?? 'familiar';
}

export function setTypedMode(id, mode) {
  if (!TYPED_MODES.includes(mode)) return;
  state.settings.typed[id] = mode;
  save();
}

export function newRemaining(id) {
  const { newToday } = langProgress(id);
  const used = newToday.date === todayStr() ? newToday.count : 0;
  return Math.max(0, quotaFor(id) - used);
}

export function countNewWord(id) {
  const progress = langProgress(id);
  const today = todayStr();
  if (progress.newToday.date !== today) progress.newToday = { date: today, count: 0 };
  progress.newToday.count += 1;
}

/** Counts today towards the streak. Call save() afterwards. */
export function recordActivity() {
  const today = todayStr();
  const { streak } = state;
  if (streak.lastDate === today) return;
  streak.count = streak.lastDate === addDays(today, -1) ? streak.count + 1 : 1;
  streak.lastDate = today;
}

export function currentStreak() {
  const today = todayStr();
  const { lastDate, count: days } = state.streak;
  return lastDate === today || lastDate === addDays(today, -1) ? days : 0;
}

export function resetLanguage(id) {
  delete state.progress[id];
  save();
}

export function exportData() {
  return JSON.stringify(state, null, 2);
}

/** Replaces all data with an exported file. Returns false if the text is not one. */
export function importData(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return false;
  }
  if (!isObject(raw) || !isObject(raw.settings) || !isObject(raw.progress)) return false;
  state = sanitize(raw);
  warning = '';
  save();
  return true;
}
