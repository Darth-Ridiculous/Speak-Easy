// The quote of the day. Every pack has its own list, see README.md.
import { daysBetween, todayStr } from './util.js';

export const QUOTE_KINDS = {
  proverb: { one: 'Proverb', many: 'Proverbs' },
  author: { one: 'Older author', many: 'Older authors' },
  stoic: { one: 'Stoic philosopher', many: 'Stoic philosophers' },
  zen: { one: 'Zen teacher', many: 'Zen teachers' },
};

/**
 * The same quote all day, then the next one. Null if the pack has none. `off` lists hidden
 * kinds; a pack with nothing else shows them anyway.
 */
export function quoteOfDay(pack, off = []) {
  const chosen = pack.quotes.filter((q) => !off.includes(q.kind));
  const quotes = chosen.length ? chosen : pack.quotes;
  return quotes[daysBetween('2027-01-01', todayStr()) % quotes.length] || quotes[0] || null;
}
