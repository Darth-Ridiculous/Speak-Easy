// Leitner scheduler. Dates are local YYYY-MM-DD strings, so string comparison works.
import { addDays } from './util.js';

const INTERVALS = [0, 1, 3, 7, 14, 30]; // days, for boxes 1 to 6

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

export function nextNewCard(pack, entries, start) {
  const fresh = (card) => !Object.hasOwn(entries, card.id);
  return pack.cards.slice(start).find(fresh) || pack.cards.find(fresh) || null;
}
