// The daily session: what is due, the new words, a little listening and speaking, and an expression.
import { dueCards, learnedCards, newCards } from './srs.js';
import { listenSession, speakSession } from './spoken.js';
import { shuffle, todayStr } from './util.js';
import { weakDue } from './weak.js';

// After a long break the pile comes back in portions.
export const REVIEWS_PER_SESSION = 20;
const EASY_REVIEWS = 10;
const EXTRA = 3; // sentences to hear, and things to say
const REVIEWS_BETWEEN = 4;
const SECONDS = { review: 10, learn: 20, listen: 15, speak: 15, expression: 25 };
const EXPRESSION_MIN_WORDS = 10;

/**
 * Steps in order: { type: 'review' | 'learn' | 'listen' | 'speak' | 'expression', card, ... }.
 * newCount is how many new words may be added; 0 while letters still come first.
 */
export function todayPlan(pack, progress, {
  newCount, canListen, canTalk, writing, expression,
}) {
  const { cards, today } = progress;
  const done = today.date === todayStr() ? today : {};
  const reviews = dueCards(pack, cards, todayStr()).slice(0, REVIEWS_PER_SESSION);
  const fresh = newCards(pack, progress, newCount);
  const listens = canListen && !done.listened
    ? listenSession(pack, cards, writing).slice(0, EXTRA).map((item) => ({ type: 'listen', ...item })) : [];

  const steps = [];
  reviews.forEach((card, i) => {
    steps.push({ type: 'review', card });
    if ((i + 1) % REVIEWS_BETWEEN === 0 && listens.length) steps.push(listens.shift());
  });
  steps.push(...listens, ...fresh.map((card) => ({ type: 'learn', card })));
  // New words are asked once more before the session ends.
  steps.push(...shuffle(fresh).map((card) => ({ type: 'review', card })));
  if (canTalk && !done.spoke) {
    const known = speakSession(learnedCards(pack, cards), cards);
    const say = [...fresh.map((card) => ({ card, kind: 'word' })), ...known].slice(0, EXTRA);
    const weak = weakDue(pack, progress).slice(0, EXTRA);
    const repeated = new Set(weak.map(({ card }) => card.id).filter(Boolean));
    steps.push(...[...weak, ...say.filter(({ card }) => !repeated.has(card.id))].map((item) => ({ type: 'speak', ...item })));
  }
  if (expression && !done.expression && learnedCards(pack, cards).length >= EXPRESSION_MIN_WORDS) {
    steps.push({ type: 'expression', expression });
  }
  return steps;
}

/** The first session after a long break: a few words that were known best, and nothing new. */
export const easyPlan = (pack, { cards }) => dueCards(pack, cards, todayStr())
  .sort((a, b) => cards[b.id].box - cards[a.id].box).slice(0, EASY_REVIEWS)
  .map((card) => ({ type: 'review', card }));

export const countSteps = (steps, type) => steps.filter((s) => s.type === type).length;
export const planMinutes = (steps) => Math.max(1, Math.round(steps.reduce((sum, s) => sum + SECONDS[s.type], 0) / 60));
