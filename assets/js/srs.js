// Leitner scheduler. Dates are local YYYY-MM-DD strings, so string comparison works.
import { addDays } from './util.js';
import { coreCards, goalTopics } from './goals.js';

const INTERVALS = [0, 1, 3, 7, 14, 30]; // days, for boxes 1 to 6
const TRICKY_LAPSES = 4;
const SPREAD_PER_DAY = 15;
const TRICKY_CLEARED_BOX = 4;

export function newEntry(today) {
  return { box: 1, due: today, learnedOn: today, lapses: 0 };
}

/** A card already known, by the placement quiz or the learner's word. Checked after 7 to `longest` days. */
export function placedEntry(today, longest = 30) {
  const spread = 7 + Math.floor(Math.random() * (longest - 6));
  return { box: 5, due: addDays(today, spread), learnedOn: today, lapses: 0 };
}

export function isDue(entry, today) {
  return entry.due <= today;
}

/** Updates an entry in place after an answer. */
export function grade(entry, correct, today) {
  entry.box = correct ? Math.min(6, entry.box + 1) : 1;
  if (!correct) entry.lapses += 1;
  entry.due = addDays(today, INTERVALS[entry.box - 1]);
}

export function learnedCards(pack, entries) {
  return pack.cards.filter((card) => Object.hasOwn(entries, card.id));
}

/** The same without the learner's own words: what stories and conversations count on. */
export const learnedCourse = (pack, entries) => pack.course.filter((card) => Object.hasOwn(entries, card.id));

export function dueCards(pack, entries, today) {
  return learnedCards(pack, entries)
    .filter((card) => isDue(entries[card.id], today))
    .sort((a, b) => entries[a.id].due.localeCompare(entries[b.id].due) || a.index - b.index);
}

const REVIEWS_FULL = 20;

/**
 * True when enough reviews wait to fill a session: adding words then would only make the pile
 * grow. Words met today do not count, so a day's new words never stop each other.
 */
export const reviewsFull = (pack, entries, today) => dueCards(pack, entries, today)
  .filter((card) => entries[card.id].learnedOn < today).length >= REVIEWS_FULL;

/** True when nothing is due and tomorrow's reviews leave room for `n` more words. */
export function roomForMore(pack, entries, today, n) {
  return dueCards(pack, entries, addDays(today, 1)).length + n <= REVIEWS_FULL
    && dueCards(pack, entries, today).length === 0;
}

export function latestLearned(pack, entries) {
  let best = null;
  let bestDate = '';
  // Insertion order breaks ties between words learned on the same day.
  for (const [id, entry] of Object.entries(entries)) {
    if (pack.byId.has(id) && entry.learnedOn >= bestDate) {
      best = pack.byId.get(id);
      bestDate = entry.learnedOn;
    }
  }
  return best;
}

/** Words missed often, until they have been answered well again. */
export function trickyCards(pack, entries) {
  return learnedCards(pack, entries).filter((card) => {
    const entry = entries[card.id];
    return entry.lapses >= TRICKY_LAPSES && entry.box < TRICKY_CLEARED_BOX;
  });
}

/**
 * The next unlearned cards: a topic picked by hand first, then the basics, then the topics
 * of the learner's goal, then the usual order.
 */
export function newCards(pack, progress, count) {
  const cardsOf = (topic) => (topic?.cards || []).map((id) => pack.byId.get(id));
  const ordered = new Set([
    ...cardsOf(pack.topics.find((t) => t.id === progress.topic)),
    ...coreCards(pack),
    ...goalTopics(pack, progress).flatMap(cardsOf),
    ...pack.cards,
  ]);
  return [...ordered].filter((card) => !Object.hasOwn(progress.cards, card.id)).slice(0, count);
}

export const nextNewCard = (pack, progress) => newCards(pack, progress, 1)[0] || null;

/**
 * After a long break, moves what is still due onto the days ahead so that no day is a pile.
 * Returns { moved, days }.
 */
export function spreadDue(pack, entries, today) {
  const due = dueCards(pack, entries, today);
  due.forEach((card, i) => { entries[card.id].due = addDays(today, 1 + Math.floor(i / SPREAD_PER_DAY)); });
  return { moved: due.length, days: Math.ceil(due.length / SPREAD_PER_DAY) };
}

/** Reviews falling due on each of the next days; overdue ones count as today. */
export function forecast(pack, entries, today, days) {
  const out = Array.from({ length: days }, (_, i) => ({ date: addDays(today, i), count: 0 }));
  for (const card of learnedCards(pack, entries)) {
    const { due } = entries[card.id];
    const slot = due <= today ? out[0] : out.find((d) => d.date === due);
    if (slot) slot.count += 1;
  }
  return out;
}
