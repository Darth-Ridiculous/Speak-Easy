import { todayStr, addDays, daysBetween } from './util.js';
import { QUOTE_KINDS } from './quotes.js';
import { APP_VERSION } from './version.js';

const KEY = 'speakeasy.v1';
const SPARE = 'speakeasy.v1.spare'; // the last good save from an earlier opening or day
const TYPED_MODES = ['off', 'familiar', 'always'];
const LOG_DAYS = 90;
const HOOK_LENGTH = 200;
const BACKUP_DAYS = 30;
// Sooner where the browser itself may clear progress.
const RISKY_FIRST_DAYS = 2;
const RISKY_DAYS = 14;
const RISKY_MIN_WORDS = 5;
const TESTS_KEPT = 20;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SNOOZE_DAYS = 7;
const BACKUP_MIN_WORDS = 20;
const AWAY_DAYS = 7;
const WEAK_DAYS = 2; // days a weak spot must be said correctly before it is gone
const WEAK_KEPT = 50;
export const OWN_KEPT = 300;
export const OWN_LENGTH = { word: 60, text: 160 };
const OWN_ID = /^own-[a-z0-9]+$/;
export const NOTE_LENGTH = 500;
const REPORTS_KEPT = 100;
const REPORT_TEXT = {
  key: 40, date: 10, lang: 10, kind: 20, id: 60, text: 300, translation: 300, context: 1000, note: NOTE_LENGTH,
  version: 10,
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ACTIVITY_DAYS = 400;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = (v) => typeof v === 'string' && DATE.test(v);
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const clampQuota = (v) => Math.min(20, Math.max(0, Math.round(v)));

function emptyState() {
  return {
    settings: { primary: null, active: null, quotas: {}, typed: {}, autoplay: true, english: 'hold' },
    progress: {},
    streak: { lastDate: null, count: 0 },
    backup: { since: null, last: null, snoozed: null },
    installDismissed: false,
    away: { date: null, days: 0 }, // the last return after a long break
    reminder: { declined: false, time: null, words: true },
    flags: {}, // cards marked before reports could be sent
    quotes: { daily: true, off: [], shown: null }, // the daily quote, see quotes.js
    reports: [], // mistake reports, oldest first, see report.js
    activity: {}, // date: { seconds, words, done }, all languages together
  };
}

const clipReport = (raw) => Object.fromEntries(Object.entries(REPORT_TEXT)
  .map(([name, max]) => [name, typeof raw[name] === 'string' ? raw[name].slice(0, max) : '']));

// The oldest sent ones make room first, so nothing still waiting is lost early.
function trimReports(reports) {
  let extra = reports.length - REPORTS_KEPT;
  return reports.filter((r) => !(r.sent && extra > 0 && (extra -= 1) >= 0)).slice(-REPORTS_KEPT);
}

function emptyProgress() {
  return {
    cards: {},
    verbs: {},
    letters: {},
    stories: {}, // story id: date finished
    log: {},
    topic: null,
    goal: null, // why they are learning, see goals.js
    placementDone: false,
    tests: [], // skill tests, oldest first
    listening: [], // listening tests, oldest first
    talks: {}, // conversation id: date finished
    expressions: {}, // expression id: date first seen
    own: [], // words they added: { id, word, translation, sentence, sentenceTranslation }, see own.js
    weak: {}, // what they could not say: key: { days said correctly, last of those days }, see weak.js
    best: {}, // game id: highest score
    today: { date: null, listened: false, spoke: false, expression: false, easy: false, paused: false }, // the daily session
    newToday: { date: null, count: 0, extra: 0 }, // extra: asked for on top of the daily number
  };
}

function sanitizeEntries(raw) {
  const out = {};
  for (const [id, c] of Object.entries(isObject(raw) ? raw : {})) {
    if (!isObject(c) || !isDate(c.due)) continue;
    out[id] = {
      box: Number.isInteger(c.box) ? Math.min(6, Math.max(1, c.box)) : 1,
      due: c.due,
      learnedOn: isDate(c.learnedOn) ? c.learnedOn : c.due,
      lapses: count(c.lapses),
    };
    if (typeof c.hook === 'string' && c.hook) out[id].hook = c.hook.slice(0, HOOK_LENGTH);
  }
  return out;
}

function sanitizeOwn(raw) {
  const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const ids = new Set();
  return (Array.isArray(raw) ? raw : []).filter((w) => isObject(w) && typeof w.id === 'string' && OWN_ID.test(w.id))
    .map((w) => ({
      id: w.id,
      word: text(w.word, OWN_LENGTH.word),
      translation: text(w.translation, OWN_LENGTH.word),
      sentence: text(w.sentence, OWN_LENGTH.text),
      sentenceTranslation: text(w.sentenceTranslation, OWN_LENGTH.text),
    }))
    .filter((w) => w.word && w.translation && !ids.has(w.id) && ids.add(w.id)).slice(0, OWN_KEPT);
}

/** Rebuilds a state object, dropping anything malformed. */
function sanitize(raw) {
  const out = emptyState();
  if (!isObject(raw)) return out;

  const s = isObject(raw.settings) ? raw.settings : {};
  if (typeof s.primary === 'string') out.settings.primary = s.primary;
  if (typeof s.active === 'string') out.settings.active = s.active;
  out.settings.autoplay = s.autoplay !== false;
  if (s.english === 'press') out.settings.english = 'press';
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
    if (typeof p.topic === 'string') clean.topic = p.topic;
    if (typeof p.goal === 'string') clean.goal = p.goal;
    if (isObject(p.newToday) && isDate(p.newToday.date)) {
      clean.newToday = { date: p.newToday.date, count: count(p.newToday.count), extra: count(p.newToday.extra) };
    }
    clean.cards = sanitizeEntries(p.cards);
    clean.verbs = sanitizeEntries(p.verbs);
    clean.letters = sanitizeEntries(p.letters);
    clean.tests = (Array.isArray(p.tests) ? p.tests : []).filter((t) => isObject(t) && isDate(t.date))
      .slice(-TESTS_KEPT).map((t) => ({
        date: t.date,
        spoken: count(t.spoken),
        spokenOf: count(t.spokenOf),
        written: count(t.written),
        writtenOf: count(t.writtenOf),
      }));
    clean.listening = (Array.isArray(p.listening) ? p.listening : []).filter((t) => isObject(t) && isDate(t.date))
      .slice(-TESTS_KEPT).map((t) => ({ date: t.date, right: count(t.right), of: count(t.of) }));
    for (const [id, date] of Object.entries(isObject(p.expressions) ? p.expressions : {})) if (isDate(date)) clean.expressions[id] = date;
    for (const [game, score] of Object.entries(isObject(p.best) ? p.best : {})) clean.best[game] = count(score);
    clean.own = sanitizeOwn(p.own);
    for (const [key, w] of Object.entries(isObject(p.weak) ? p.weak : {})) {
      if (isObject(w)) clean.weak[key] = { days: Math.min(WEAK_DAYS - 1, count(w.days)), last: isDate(w.last) ? w.last : null };
    }
    if (isObject(p.today) && isDate(p.today.date)) {
      clean.today = {
        date: p.today.date,
        listened: p.today.listened === true,
        spoke: p.today.spoke === true,
        expression: p.today.expression === true,
        easy: p.today.easy === true,
        paused: p.today.paused === true,
      };
    }
    for (const [talk, date] of Object.entries(isObject(p.talks) ? p.talks : {})) {
      if (isDate(date)) clean.talks[talk] = date;
    }
    for (const [story, date] of Object.entries(isObject(p.stories) ? p.stories : {})) {
      if (isDate(date)) clean.stories[story] = date;
    }
    for (const [date, day] of Object.entries(isObject(p.log) ? p.log : {})) {
      if (isDate(date) && isObject(day)) {
        clean.log[date] = { right: count(day.right), wrong: count(day.wrong) };
      }
    }
    out.progress[id] = clean;
  }

  if (isObject(raw.streak) && isDate(raw.streak.lastDate)) {
    out.streak = { lastDate: raw.streak.lastDate, count: count(raw.streak.count) };
  }
  if (isObject(raw.backup)) {
    for (const key of Object.keys(out.backup)) {
      if (isDate(raw.backup[key])) out.backup[key] = raw.backup[key];
    }
  }
  if (isObject(raw.away) && isDate(raw.away.date)) out.away = { date: raw.away.date, days: count(raw.away.days) };
  out.installDismissed = raw.installDismissed === true;
  if (isObject(raw.reminder)) {
    const { declined, time, words } = raw.reminder;
    out.reminder = {
      declined: declined === true,
      time: typeof time === 'string' && TIME.test(time) ? time : null,
      words: words !== false,
    };
  }
  for (const [id, date] of Object.entries(isObject(raw.flags) ? raw.flags : {})) {
    if (isDate(date)) out.flags[id] = date;
  }
  if (isObject(raw.quotes)) {
    const { daily, off, shown } = raw.quotes;
    const hidden = Object.keys(QUOTE_KINDS).filter((kind) => Array.isArray(off) && off.includes(kind));
    out.quotes = {
      daily: daily !== false,
      off: hidden.length < Object.keys(QUOTE_KINDS).length ? hidden : [],
      shown: isDate(shown) ? shown : null,
    };
  }
  out.reports = trimReports((Array.isArray(raw.reports) ? raw.reports : []).filter(isObject)
    .map((r) => ({ ...clipReport(r), sent: r.sent === true }))
    .filter((r) => r.key && r.id));
  for (const [date, day] of Object.entries(isObject(raw.activity) ? raw.activity : {})) {
    if (isDate(date) && isObject(day)) {
      out.activity[date] = { seconds: Math.min(86400, count(day.seconds)), words: count(day.words), done: count(day.done) };
    }
  }
  return out;
}

let warning = '';
let saved = null; // the text last read or written here, to notice what another window saved
let spareDay = null;

/** A save as a clean state, or null if it is missing or damaged. */
function parse(text) {
  try {
    const raw = JSON.parse(text);
    return isObject(raw) && isObject(raw.settings) && isObject(raw.progress) ? sanitize(raw) : null;
  } catch {
    return null;
  }
}

function keepSpare(text) {
  spareDay = todayStr();
  try {
    localStorage.setItem(SPARE, text);
  } catch {
    // No room for a spare; the save itself matters more.
  }
}

function read() {
  let spare;
  try {
    saved = localStorage.getItem(KEY);
    spare = localStorage.getItem(SPARE);
  } catch {
    warning = 'This browser is blocking storage, so progress will be lost when you close the app.';
    return emptyState();
  }
  const good = parse(saved);
  if (good) {
    keepSpare(saved);
    return good;
  }
  const restored = parse(spare);
  if (restored) {
    spareDay = todayStr();
    warning = 'The last save was damaged, so your progress came back from a spare copy. Your most recent answers may be missing.';
    return restored;
  }
  if (saved !== null) {
    warning = 'Saved progress could not be read, so this is a fresh start. '
      + 'If you have an exported file, import it in Settings.';
  }
  return emptyState();
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Both windows changed a list: this one's items, then what the other added. */
function joinLists(mine, base, theirs) {
  const idOf = (item) => item?.id && !item.key ? item.id : item?.key || JSON.stringify(item);
  const known = new Set([...mine, ...(base || [])].map(idOf));
  return [...mine, ...theirs.filter((item) => !known.has(idOf(item)))];
}

/**
 * Brings what another window changed since `base` into `mine`. Edited in place, because
 * screens hold on to parts of the state. Where both changed the same value, mine stays.
 */
function merge(mine, base, theirs) {
  for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const [m, b, t] = [mine, base, theirs].map((o) => (Object.hasOwn(o, key) ? o[key] : undefined));
    if (same(t, b) || same(t, m)) continue;
    if (isObject(m) && isObject(t)) merge(m, isObject(b) ? b : {}, t);
    else if (same(m, b)) {
      if (t === undefined) delete mine[key];
      else mine[key] = t;
    } else if (Array.isArray(m) && Array.isArray(t)) mine[key] = joinLists(m, b, t);
  }
}

let state = read();

export const getState = () => state;
export const getStorageWarning = () => warning;

/** Takes in what another window saved. Returns true if there was anything. */
export function catchUp() {
  let text;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return false;
  }
  if (text === saved) return false;
  const theirs = parse(text);
  if (!theirs) return false;
  merge(state, parse(saved) || emptyState(), theirs);
  saved = text;
  return true;
}

export function save() {
  catchUp();
  if (saved && spareDay !== todayStr()) keepSpare(saved);
  const text = JSON.stringify(state);
  try {
    try {
      localStorage.setItem(KEY, text);
    } catch {
      localStorage.removeItem(SPARE); // it may be what fills the space
      localStorage.setItem(KEY, text);
    }
    saved = text;
    return true;
  } catch {
    warning = 'Progress could not be saved on this device. Export it from Settings to keep a copy.';
    return false;
  }
}

// So that the next opening finds a good save again.
if (warning && state.settings.primary) save();

export function langProgress(id) {
  if (!Object.hasOwn(state.progress, id)) state.progress[id] = emptyProgress();
  return state.progress[id];
}

export function quotaFor(id) {
  return state.settings.quotas[id] ?? (id === state.settings.primary ? 5 : 2);
}

export const hasQuota = (id) => Object.hasOwn(state.settings.quotas, id);

export function clearQuota(id) {
  delete state.settings.quotas[id];
  save();
}

export function setGoal(id, goal) {
  langProgress(id).goal = goal;
  save();
}

export function setQuota(id, value) {
  state.settings.quotas[id] = clampQuota(value);
  save();
}

/** Languages in another script start with typing off: it needs an extra phone keyboard. */
export function typedModeFor(pack) {
  return state.settings.typed[pack.id] ?? (pack.newScript ? 'off' : 'familiar');
}

export function setTypedMode(id, mode) {
  if (!TYPED_MODES.includes(mode)) return;
  state.settings.typed[id] = mode;
  save();
}

export function setAutoplay(on) {
  state.settings.autoplay = on;
  save();
}

/** How stories switch to English: 'hold' while pressed, or 'press' to switch each time. */
export function setEnglishMode(mode) {
  state.settings.english = mode === 'press' ? 'press' : 'hold';
  save();
}

export function finishStory(id, storyId) {
  langProgress(id).stories[storyId] = todayStr();
  recordActivity();
  save();
}

export function newRemaining(id) {
  const { newToday } = langProgress(id);
  const { count: used, extra = 0 } = newToday.date === todayStr() ? newToday : { count: 0 };
  return Math.max(0, quotaFor(id) + extra - used);
}

/** Makes room for more new words today, for a learner who asks for them. */
export function addExtraWords(id, n) {
  const progress = langProgress(id);
  const today = todayStr();
  if (progress.newToday.date !== today) progress.newToday = { date: today, count: 0, extra: 0 };
  progress.newToday.extra = (progress.newToday.extra || 0) + n;
  save();
}

function activityToday() {
  const today = todayStr();
  if (!Object.hasOwn(state.activity, today)) {
    state.activity[today] = { seconds: 0, words: 0, done: 0 };
    const oldest = addDays(today, -ACTIVITY_DAYS);
    for (const date of Object.keys(state.activity)) if (date < oldest) delete state.activity[date];
  }
  return state.activity[today];
}

/** Adds time spent in the app to today's figures. This runs as the app is put away. */
export function addTime(seconds) {
  catchUp(); // so that time from two windows adds up
  activityToday().seconds += seconds;
  if (saved !== null) save(); // before the first save there is nothing to keep
}

/** The last n days, oldest first: { date, active, seconds, words, done }. */
export function activityDays(n) {
  return recentDays(n).map(({ date, active }) => {
    const day = state.activity[date] ?? { seconds: 0, words: 0, done: 0 };
    return { date, ...day, active: active || day.done > 0 };
  });
}

export function countNewWord(id) {
  activityToday().words += 1;
  const progress = langProgress(id);
  const today = todayStr();
  if (progress.newToday.date !== today) progress.newToday = { date: today, count: 0, extra: 0 };
  progress.newToday.count += 1;
}

/** Days since the last activity if this is a return after a long break, for the whole of that day; else 0. */
export function comeback() {
  const today = todayStr();
  if (state.away.date === today) return state.away.days;
  const { lastDate } = state.streak;
  const days = lastDate && wordCount() > 0 ? daysBetween(lastDate, today) : 0;
  return days >= AWAY_DAYS ? days : 0;
}

/** The last n days, oldest first: { date, active }. Uses the streak and the review log. */
export function recentDays(n) {
  const today = todayStr();
  const { lastDate, count: length } = state.streak;
  const logs = Object.values(state.progress).map((p) => p.log);
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - n + 1);
    const inStreak = Boolean(lastDate) && date <= lastDate && daysBetween(date, lastDate) < length;
    return { date, active: inStreak || logs.some((log) => Object.hasOwn(log, date)) };
  });
}

/** Counts today towards the streak. Call save() afterwards. */
export function recordActivity() {
  const today = todayStr();
  const { streak } = state;
  activityToday().done += 1;
  if (streak.lastDate === today) return;
  const days = comeback();
  if (days) state.away = { date: today, days };
  streak.count = streak.lastDate === addDays(today, -1) ? streak.count + 1 : 1;
  streak.lastDate = today;
}

/** Logs a scheduled review, for the retention figure. Call save() afterwards. */
export function logReview(id, correct) {
  const { log } = langProgress(id);
  const today = todayStr();
  log[today] ??= { right: 0, wrong: 0 };
  log[today][correct ? 'right' : 'wrong'] += 1;
  const oldest = addDays(today, -LOG_DAYS);
  for (const date of Object.keys(log)) if (date < oldest) delete log[date];
}

export function reviewTotals(id, days) {
  const from = addDays(todayStr(), 1 - days);
  const totals = { right: 0, wrong: 0 };
  for (const [date, day] of Object.entries(langProgress(id).log)) {
    if (date < from) continue;
    totals.right += day.right;
    totals.wrong += day.wrong;
  }
  return totals;
}

export function setHook(id, cardId, text) {
  const entry = langProgress(id).cards[cardId];
  if (!entry) return;
  const hook = text.trim().slice(0, HOOK_LENGTH);
  if (hook) entry.hook = hook;
  else delete entry.hook;
  save();
}

export function setTopic(id, topicId) {
  langProgress(id).topic = topicId;
  save();
}

export const isFlagged = (cardId) => Object.hasOwn(state.flags, cardId);

export function removeFlag(cardId) {
  delete state.flags[cardId];
  save();
}

/**
 * Changes the saved list of reports and nothing else. A report can follow a failure that left
 * progress in memory half changed, so the rest of the save is written back exactly as it was.
 */
function writeReports(change) {
  catchUp(); // what another window saved stays
  state.reports = change(state.reports);
  try {
    const text = localStorage.getItem(KEY);
    // A save that cannot be read is left alone: the report then lasts until the app closes.
    const raw = text === null ? emptyState() : JSON.parse(text);
    raw.reports = change(Array.isArray(raw.reports) ? raw.reports : []);
    const next = JSON.stringify(raw);
    localStorage.setItem(KEY, next);
    saved = next;
  } catch {
    warning ||= 'Your report could not be saved on this device.';
  }
}

/** Keeps a report until it is sent. Returns its key. */
export function addReport(details) {
  const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const report = { ...clipReport({ ...details, key, date: todayStr(), version: APP_VERSION }), sent: false };
  writeReports((reports) => trimReports([...reports, report]));
  return key;
}

export function markSent(key) {
  writeReports((reports) => reports.map((r) => (r.key === key ? { ...r, sent: true } : r)));
}

export function clearReports() {
  state.flags = {};
  state.reports = [];
  save();
}

export const wordCount = () => Object.values(state.progress)
  .reduce((sum, p) => sum + Object.keys(p.cards).length, 0);

/** True when there is enough progress to lose and no recent export. */
export function backupDue(risky = false) {
  const today = todayStr();
  const { backup } = state;
  if (wordCount() < (risky ? RISKY_MIN_WORDS : BACKUP_MIN_WORDS)) return false;
  if (!backup.since) {
    backup.since = today;
    save();
  }
  if (backup.snoozed && addDays(backup.snoozed, SNOOZE_DAYS) > today) return false;
  if (backup.last) return addDays(backup.last, risky ? RISKY_DAYS : BACKUP_DAYS) <= today;
  return addDays(backup.since, risky ? RISKY_FIRST_DAYS : BACKUP_DAYS) <= today;
}

/** True until today's quote has been shown at launch, unless turned off. */
export const quoteDue = () => state.quotes.daily && state.quotes.shown !== todayStr();

export function quoteShown() {
  state.quotes.shown = todayStr();
  save();
}

export function setDailyQuote(on) {
  state.quotes.daily = on;
  save();
}

/** Shows or hides one kind of quote. The last kind stays on. */
export function setQuoteKind(kind, on) {
  const off = state.quotes.off.filter((k) => k !== kind);
  if (!on) off.push(kind);
  if (off.length >= Object.keys(QUOTE_KINDS).length) return;
  state.quotes.off = off;
  save();
}

export const installDismissed = () => state.installDismissed;
export function dismissInstall() {
  state.installDismissed = true;
  save();
}

/** True until the learner has answered whether they want reminders, once they have begun. */
export const reminderDue = () => !state.reminder.declined && !state.reminder.time && wordCount() > 0;
export function setReminder(time, words) {
  state.reminder = { declined: false, time, words };
  save();
}
export function declineReminder() {
  state.reminder.declined = true;
  save();
}

export function seeExpression(id, expression) {
  const { expressions } = langProgress(id);
  if (Object.hasOwn(expressions, expression)) return;
  expressions[expression] = todayStr();
  recordActivity();
  save();
}

/** Keeps a game score if it is the best so far. */
export function saveScore(id, game, score) {
  const { best } = langProgress(id);
  best[game] = Math.max(best[game] || 0, score);
  recordActivity();
  save();
}

export function startToday(id) {
  const progress = langProgress(id);
  if (progress.today.date === todayStr()) return;
  progress.today = {
    date: todayStr(), listened: false, spoke: false, expression: false, easy: false, paused: false,
  };
  save();
}

/** Marks the 'listened', 'spoke', 'expression' or 'easy' part of today's session as done, or new words as 'paused' today. */
export function finishTodayPart(id, part) {
  startToday(id);
  langProgress(id).today[part] = true;
  save();
}

/** Keeps a listening test result: { right, of }. */
export function saveListening(id, result) {
  const progress = langProgress(id);
  progress.listening = [...progress.listening, { date: todayStr(), ...result }].slice(-TESTS_KEPT);
  recordActivity();
  save();
}

/**
 * Notes an attempt at saying something, see weak.js. A miss makes it a weak spot; saying it
 * correctly on enough different days clears it. Call save() afterwards.
 */
export function noteSaid(id, key, right) {
  const { weak } = langProgress(id);
  if (!right) {
    weak[key] = { days: 0, last: null };
    Object.keys(weak).slice(0, -WEAK_KEPT).forEach((old) => { delete weak[old]; });
    return;
  }
  const spot = weak[key];
  if (!spot || spot.last === todayStr()) return;
  spot.days += 1;
  spot.last = todayStr();
  if (spot.days >= WEAK_DAYS) delete weak[key];
}

/** Adds a word of the learner's own, or changes the one with this id. The list is replaced, never edited. */
export function saveOwn(id, values, wordId) {
  const progress = langProgress(id);
  if (wordId) {
    progress.own = progress.own.map((w) => (w.id === wordId ? { ...w, ...values } : w));
  } else {
    const key = `own-${Date.now().toString(36)}`;
    progress.own = [...progress.own, { id: key, ...values }];
    progress.cards[key] = { box: 1, due: todayStr(), learnedOn: todayStr(), lapses: 0 };
    recordActivity();
  }
  save();
}

export function deleteOwn(id, wordId) {
  const progress = langProgress(id);
  progress.own = progress.own.filter((w) => w.id !== wordId);
  delete progress.cards[wordId];
  delete progress.weak[`word:${wordId}`];
  delete progress.weak[`sentence:${wordId}`];
  save();
}

/** Call save() afterwards. */
export function finishTalk(id, talkId) {
  langProgress(id).talks[talkId] = todayStr();
}

/** Keeps a skill test result: { spoken, spokenOf, written, writtenOf }. */
export function saveTest(id, result) {
  const progress = langProgress(id);
  progress.tests = [...progress.tests, { date: todayStr(), ...result }].slice(-TESTS_KEPT);
  recordActivity();
  save();
}

export function backupDone() {
  state.backup.last = todayStr();
  save();
}

export function snoozeBackup() {
  state.backup.snoozed = todayStr();
  save();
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
  catchUp(); // the file replaces what other windows saved too
  state = sanitize(raw);
  warning = '';
  save();
  return true;
}
