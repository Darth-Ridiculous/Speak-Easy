// Leitner scheduler. Dates are local YYYY-MM-DD strings, so string comparison works.
import { addDays } from './util.js';

const INTERVALS = [0, 1, 3, 7, 14, 30]; // days, for boxes 1 to 6
const TRICKY_LAPSES = 4;
const TRICKY_CLEARED_BOX = 4;

export function newEntry(today) {
  return { box: 1, due: today, learnedOn: today, lapses: 0 };
}

/** A card the placement quiz showed is already known. */
export function placedEntry(today) {
  const spread = 7 + Math.floor(Math.random() * 24); // 7 to 30 days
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

export function dueCards(pack, entries, today) {
  return learnedCards(pack, entries)
    .filter((card) => isDue(entries[card.id], today))
    .sort((a, b) => entries[a.id].due.localeCompare(entries[b.id].due) || a.index - b.index);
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

/** The next unlearned card: from the chosen topic first, then in teaching order. */
export const nextNewCard = (pack, entries, topicId) => newCards(pack, entries, topicId, 1)[0] || null;

/** The next unlearned cards, in the same order. */
export function newCards(pack, entries, topicId, count) {
  const topic = pack.topics.find((t) => t.id === topicId);
  const ordered = new Set([...(topic?.cards || []).map((id) => pack.byId.get(id)), ...pack.cards]);
  return [...ordered].filter((card) => !Object.hasOwn(entries, card.id)).slice(0, count);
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
