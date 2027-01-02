// Comparing what a speech service heard with what should have been said.
import { shuffle } from './util.js';

export const SPEAK_SESSION = 10;
export const TEST_SESSION = 10;
const TEST_MIN_WORDS = 5;
const WRITTEN_CLOSE = 0.6;
const SENTENCE_RIGHT = 0.8;
const SENTENCE_CLOSE = 0.5;

// Speech services write numbers as digits; the English side tells which digits to expect.
const NUMBERS = Object.fromEntries([
  ...['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
    'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'].map((word, i) => [word, i]),
  ...['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'].map((word, i) => [word, 20 + 10 * i]),
  ['one hundred', 100], ['a thousand', 1000],
]);

/** Letters only: capitals, accents, punctuation and hyphens are spelling, not speech. */
export const words = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replaceAll('œ', 'oe').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const plain = (text) => words(text).join('');

export function distance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** 'right', 'close' or 'wrong' for a word. The article may be left out, but not be wrong. */
export function judgeWord(heard, card, pack) {
  const accepted = [plain(card.word)];
  if (pack.hasArticles && card.pos === 'noun') accepted.push(words(card.word).slice(1).join(''));
  if (card.pos === 'num' && Object.hasOwn(NUMBERS, card.translation)) accepted.push(String(NUMBERS[card.translation]));
  const said = heard.map(plain);
  if (said.some((text) => accepted.includes(text))) return 'right';
  const close = said.some((text) => accepted.some((want) => want.length >= 4
    && distance(text, want) <= Math.max(1, Math.floor(want.length / 4))));
  return close ? 'close' : 'wrong';
}

/** The same for a sentence, by the share of its words that were heard. */
export function judgeSentence(heard, sentence) {
  const wanted = words(sentence);
  const share = Math.max(0, ...heard.map((text) => {
    const said = words(text);
    return wanted.filter((word) => {
      const at = said.indexOf(word);
      if (at >= 0) said.splice(at, 1);
      return at >= 0;
    }).length / wanted.length;
  }));
  if (share >= SENTENCE_RIGHT) return 'right';
  return share >= SENTENCE_CLOSE ? 'close' : 'wrong';
}

// Spanish verbs already show who is speaking, so these may be left out.
const OPTIONAL = { es: ['yo', 'nosotros', 'nosotras'] };

/** The same for a written translation, where word order counts too. */
export function judgeTranslation(text, sentence, lang) {
  const needed = (t) => words(t).filter((word) => !OPTIONAL[lang]?.includes(word));
  const said = needed(text);
  const wanted = needed(sentence);
  if (said.join(' ') === wanted.join(' ')) return 'right';
  // Words in common, in the same order.
  let previous = Array(wanted.length + 1).fill(0);
  for (const word of said) {
    const current = [0];
    wanted.forEach((want, j) => {
      current.push(word === want ? previous[j] + 1 : Math.max(previous[j + 1], current[j]));
    });
    previous = current;
  }
  return previous.at(-1) / Math.max(said.length, wanted.length) >= WRITTEN_CLOSE ? 'close' : 'wrong';
}

const RANK = ['wrong', 'close', 'right'];

/** The best verdict against every sentence in the pack with the same English as this card's. */
export function bestVerdict(pack, card, judge) {
  const same = pack.cards.filter((c) => c.sentence && c.sentenceTranslation === card.sentenceTranslation);
  return [card, ...same].map((c) => judge(c.sentence))
    .reduce((best, verdict) => (RANK.indexOf(verdict) > RANK.indexOf(best) ? verdict : best));
}

/** Sentences of learned words, alternately said and written. Empty until there are enough. */
export function testSession(pack, entries, writing) {
  const ready = pack.cards.filter((c) => Object.hasOwn(entries, c.id) && c.sentence && c.sentenceTranslation);
  if (ready.length < TEST_MIN_WORDS) return [];
  return shuffle(ready).slice(0, TEST_SESSION)
    .map((card, i) => ({ card, kind: writing && i % 2 === 1 ? 'write' : 'translate' }));
}

/** The sentence itself and three others of about its length, so length gives nothing away. */
function meaningOptions(card, ready) {
  const gap = (c) => Math.abs(c.sentenceTranslation.length - card.sentenceTranslation.length);
  const seen = new Set([card.sentenceTranslation]);
  const others = ready.filter((c) => !seen.has(c.sentenceTranslation) && seen.add(c.sentenceTranslation))
    .sort((a, b) => gap(a) - gap(b)).slice(0, 8);
  return shuffle([card, ...shuffle(others).slice(0, 3)]);
}

/** Sentences to hear: pick the meaning or, every other time if writing is on, write it down. */
export function listenSession(pack, entries, writing) {
  const ready = pack.cards.filter((c) => Object.hasOwn(entries, c.id) && c.sentence && c.sentenceTranslation);
  if (ready.length < TEST_MIN_WORDS) return [];
  return shuffle(ready).slice(0, TEST_SESSION)
    .map((card, i) => ({ card, options: writing && i % 2 === 1 ? null : meaningOptions(card, ready) }));
}

/** New words are repeated, then their sentences; familiar words are said from the English. */
export function speakSession(cards, entries) {
  return shuffle(cards).slice(0, SPEAK_SESSION).map((card) => {
    const { box } = entries[card.id];
    if (box >= 3) return { card, kind: 'recall' };
    return { card, kind: box === 2 && card.sentence ? 'sentence' : 'word' };
  });
}
