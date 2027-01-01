// Question generation and answer checking. Language-agnostic.
import { shuffle } from './util.js';

export const PLACEMENT_MAX_BANDS = 8;
export const PLACEMENT_QUESTIONS = 3;

/** 'mc-meaning' (target to English), 'mc-word' (English to target) or 'typed'. */
export function questionType(box, typedMode) {
  if (typedMode === 'always') return 'typed';
  if (box <= 2) return 'mc-meaning';
  if (box === 3 || typedMode === 'off') return 'mc-word';
  return 'typed';
}

const fold = (s) => s.normalize('NFC').trim().toLowerCase();

function distractors(pack, card, wanted = 3) {
  const words = new Set([fold(card.word)]);
  const translations = new Set([fold(card.translation)]);
  const picked = [];

  // "avoid" lists cards too close in meaning to be fair wrong answers; either card may declare it.
  const clashes = (a, b) => Array.isArray(a.avoid) && a.avoid.includes(b.id);

  const nearest = pack.cards
    .filter((c) => c.id !== card.id && !clashes(card, c) && !clashes(c, card))
    .sort((a, b) => Math.abs(a.index - card.index) - Math.abs(b.index - card.index));
  const samePos = nearest.filter((c) => c.pos === card.pos);

  const take = (candidates) => {
    for (const c of candidates) {
      if (picked.length >= wanted) return;
      const word = fold(c.word);
      const translation = fold(c.translation);
      if (words.has(word) || translations.has(translation)) continue;
      words.add(word);
      translations.add(translation);
      picked.push(c);
    }
  };

  take(shuffle(samePos.slice(0, 12)));
  take(samePos.slice(12));
  take(shuffle(nearest.slice(0, 12)));
  take(nearest.slice(12));
  return picked;
}

export function makeQuestion(pack, card, type) {
  const options = type === 'typed' ? [] : shuffle([card, ...distractors(pack, card)]);
  return { type, card, options };
}

function normalise(text, lang) {
  const clean = text
    .normalize('NFC')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[¿¡?!.,]/g, '') // punctuation is not what is being tested
    .replace(/\s+/g, ' ')
    .trim();
  try {
    return clean.toLocaleLowerCase(lang);
  } catch {
    return clean.toLowerCase();
  }
}

// Only the Latin/Greek/Cyrillic combining marks, so vowel signs in other scripts survive.
const stripAccents = (s) => s
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae')
  .normalize('NFC');

/** Removes a leading article: "la casa" gives "casa", "l'eau" gives "eau". */
function withoutArticle(word) {
  const match = word.match(/^(?:\p{L}{1,2}'|\S+ )(.+)$/u);
  return match ? match[1] : null;
}

/** Returns { correct, note } where note is extra advice for a correct answer. */
export function checkTyped(input, card, lang) {
  const given = normalise(input, lang);
  const answer = normalise(card.word, lang);
  if (!given) return { correct: false, note: '' };
  if (given === answer) return { correct: true, note: '' };

  const plainGiven = stripAccents(given);
  if (plainGiven === stripAccents(answer)) {
    return { correct: true, note: `Watch the accents: ${card.word}` };
  }

  const bare = card.pos === 'noun' ? withoutArticle(answer) : null;
  if (bare) {
    if (given === bare) {
      return { correct: true, note: `Remember the article: ${card.word}` };
    }
    if (plainGiven === stripAccents(bare)) {
      return { correct: true, note: `Watch the accents and remember the article: ${card.word}` };
    }
  }
  return { correct: false, note: '' };
}

export function bandCount(pack) {
  return Math.min(PLACEMENT_MAX_BANDS, Math.ceil(pack.cards.length / pack.bandSize));
}

export function sampleBand(pack, band) {
  const cards = pack.cards.slice(band * pack.bandSize, (band + 1) * pack.bandSize);
  return shuffle(cards).slice(0, PLACEMENT_QUESTIONS);
}

/** 2 of 3; scales down for a very short final band. */
export function bandPassed(correct, asked) {
  return correct >= Math.ceil((asked * 2) / 3);
}
