// Question generation and answer checking. Language-agnostic.
import { shuffle } from './util.js';

export const PLACEMENT_MAX_BANDS = 8;
export const PLACEMENT_QUESTIONS = 3;

/**
 * 'mc-meaning' (target to English), 'mc-word' (English to target), 'typed',
 * or a sentence with a gap: 'cloze' (typed) and 'mc-cloze'.
 */
export function questionType(card, box, typedMode) {
  const gap = card.cloze && card.sentence && (box === 4 || box === 6);
  if (gap) return typedMode === 'off' ? 'mc-cloze' : 'cloze';
  if (typedMode === 'always') return 'typed';
  if (box <= 2) return 'mc-meaning';
  if (box === 3 || typedMode === 'off') return 'mc-word';
  return 'typed';
}

const fold = (s) => s.normalize('NFC').trim().toLowerCase();

function distractors(pack, card, { wanted = 3, textOf = (c) => c.word } = {}) {
  const words = new Set([fold(textOf(card))]);
  const translations = new Set([fold(card.translation)]);
  const picked = [];

  // "avoid" lists cards too close in meaning to be fair wrong answers; either card may declare it.
  const clashes = (a, b) => Array.isArray(a.avoid) && a.avoid.includes(b.id);

  const nearest = pack.cards
    .filter((c) => c.id !== card.id && textOf(c) && !clashes(card, c) && !clashes(c, card))
    .sort((a, b) => Math.abs(a.index - card.index) - Math.abs(b.index - card.index));
  const samePos = nearest.filter((c) => c.pos === card.pos);

  const take = (candidates) => {
    for (const c of candidates) {
      if (picked.length >= wanted) return;
      const word = fold(textOf(c));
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
  if (type === 'typed' || type === 'cloze') return { type, card, options: [] };
  const extra = type === 'mc-cloze' ? { textOf: (c) => c.cloze } : {};
  return { type, card, options: shuffle([card, ...distractors(pack, card, extra)]) };
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Splits a sentence around the card's word: [before, after]. */
export function splitCloze(card) {
  const whole = new RegExp(
    `(?<![\\p{L}\\p{M}])${escapeRegExp(card.cloze)}(?![\\p{L}\\p{M}])`, 'u',
  );
  const match = whole.exec(card.sentence);
  const at = match ? match.index : card.sentence.indexOf(card.cloze);
  return [card.sentence.slice(0, at), card.sentence.slice(at + card.cloze.length)];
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

/** Compares typed text with one or more accepted forms, the first being the model answer. */
export function checkForm(input, forms, lang) {
  const given = normalise(input, lang);
  if (!given) return { correct: false, note: '' };
  const accepted = forms.map((form) => normalise(form, lang));
  if (accepted.includes(given)) return { correct: true, note: '' };
  if (accepted.some((form) => stripAccents(form) === stripAccents(given))) {
    return { correct: true, note: `Watch the accents: ${forms[0]}` };
  }
  return { correct: false, note: '' };
}

/** Checks a word typed into the gap of a sentence. */
export function checkCloze(input, card, pack) {
  const article = card.pos === 'noun' && pack.hasArticles
    ? card.word.slice(0, Math.max(0, card.word.length - card.cloze.length)) : '';
  // The sentence already shows the article, so typing it again is not a mistake.
  const forms = article + card.cloze === card.word ? [card.cloze, card.word] : [card.cloze];
  const result = checkForm(input, forms, pack.id);
  if (!result.correct && checkTyped(input, card, pack).correct) {
    return { correct: false, note: `Right word, but the form needed here is “${card.cloze}”.` };
  }
  return result;
}

/** Returns { correct, note } where note is extra advice for a correct answer. */
export function checkTyped(input, card, pack) {
  const lang = pack.id;
  const given = normalise(input, lang);
  const answer = normalise(card.word, lang);
  if (!given) return { correct: false, note: '' };
  if (given === answer) return { correct: true, note: '' };

  const plainGiven = stripAccents(given);
  if (plainGiven === stripAccents(answer)) {
    return { correct: true, note: `Watch the accents: ${card.word}` };
  }

  const bare = card.pos === 'noun' && pack.hasArticles ? withoutArticle(answer) : null;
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
  return Math.min(PLACEMENT_MAX_BANDS, Math.ceil(pack.course.length / pack.bandSize));
}

export function sampleBand(pack, band) {
  const cards = pack.course.slice(band * pack.bandSize, (band + 1) * pack.bandSize);
  return shuffle(cards).slice(0, PLACEMENT_QUESTIONS);
}

/** 2 of 3; scales down for a very short final band. */
export function bandPassed(correct, asked) {
  return correct >= Math.ceil((asked * 2) / 3);
}

/* ---------- Verb forms ---------- */

const MIN_FORMS = 3;
const VERB_QUESTIONS = 10;

export function verbForms(pack, card) {
  return Object.hasOwn(pack.verbs, card.id) ? pack.verbs[card.id] : null;
}

/** Learned verbs with enough forms to ask about. */
export function practiceVerbs(pack, entries) {
  return pack.cards.filter((card) => Object.hasOwn(entries, card.id)
    && new Set((verbForms(pack, card) || []).filter(Boolean)).size >= MIN_FORMS);
}

/** Questions for one session: verbs due soonest first, each round with another person. */
export function verbSession(verbs, pack, verbEntries) {
  const dueOf = (card) => verbEntries[card.id]?.due ?? '';
  const ordered = shuffle(verbs)
    .sort((a, b) => dueOf(a).localeCompare(dueOf(b)))
    .slice(0, VERB_QUESTIONS)
    .map((card) => ({
      card,
      persons: shuffle(verbForms(pack, card).map((form, i) => (form ? i : -1)).filter((i) => i >= 0)),
    }));
  const questions = [];
  for (let round = 0; questions.length < VERB_QUESTIONS; round += 1) {
    const open = ordered.filter((v) => round < v.persons.length);
    if (open.length === 0) break;
    questions.push(...open.map((v) => ({ card: v.card, person: v.persons[round] })));
  }
  return questions.slice(0, VERB_QUESTIONS);
}

export function verbOptions(pack, card, person) {
  const forms = verbForms(pack, card);
  const others = [...new Set(forms.filter((f) => f && f !== forms[person]))];
  return shuffle([forms[person], ...shuffle(others).slice(0, 3)]);
}

/** Accepts the form alone or with its pronoun: "suis", "je suis", "j'ai". */
export function checkVerb(input, pack, card, person) {
  const form = verbForms(pack, card)[person];
  const pronouns = pack.persons[person].split(' / ');
  const elided = pronouns.filter((p) => p.endsWith('e')).map((p) => `${p.slice(0, -1)}'${form}`);
  const also = pack.verbsAlso[card.id]?.[person] || [];
  return checkForm(input, [form, ...also, ...pronouns.map((p) => `${p} ${form}`), ...elided], pack.id);
}

/* ---------- Letters ---------- */

export const LETTERS_PER_LESSON = 4;

export function nextLetters(pack, entries) {
  return pack.alphabet.letters
    .filter((letter) => !Object.hasOwn(entries, letter.id))
    .slice(0, LETTERS_PER_LESSON);
}

export function dueLetters(pack, entries, today) {
  return pack.alphabet.letters.filter((l) => Object.hasOwn(entries, l.id) && entries[l.id].due <= today);
}

/** Wrong answers come from letters already met, topped up from the next ones in order. */
export function letterOptions(pack, letter, entries) {
  // Letters that share a sound list each other under "avoid"; either may declare it.
  const clashes = (a, b) => Boolean(a.avoid?.includes(b.id));
  const others = pack.alphabet.letters
    .filter((l) => l.id !== letter.id && !clashes(l, letter) && !clashes(letter, l));
  const met = shuffle(others.filter((l) => Object.hasOwn(entries, l.id)));
  const rest = others.filter((l) => !Object.hasOwn(entries, l.id));
  return shuffle([letter, ...[...met, ...rest].slice(0, 3)]);
}
