// What the games ask. Only learned words are used, and nothing here touches the schedule.
import { shuffle } from './util.js';
import { distance, judgeWord, words } from './spoken.js';

export const GAME_MIN_WORDS = 10;
const MIN_TILES = 3;
const MAX_TILES = 10;
const EASY_ROUNDS = 5;

const clash = (a, b) => a.translation.toLowerCase() === b.translation.toLowerCase()
  || a.word === b.word || Boolean(a.avoid?.includes(b.id)) || Boolean(b.avoid?.includes(a.id));

/** Best known words first, roughly, so a game gets harder as it goes. */
export function byStrength(cards, entries) {
  return cards.map((card) => ({ card, rank: entries[card.id].box + Math.random() * 3 }))
    .sort((a, b) => b.rank - a.rank).map(({ card }) => card);
}

/** Takes count cards off the queue that can share a board with the ones already on it. */
export function dealPairs(queue, board, count) {
  const dealt = [];
  for (let i = 0; i < queue.length && dealt.length < count;) {
    if ([...board, ...dealt].some((c) => clash(c, queue[i]))) i += 1;
    else dealt.push(...queue.splice(i, 1));
  }
  return dealt;
}

/** The words of a sentence as tiles, without the capital and punctuation that give the order away. */
export function sentenceTiles({ sentence, sentenceTranslation }) {
  const tiles = sentence.split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  // A name keeps its capital; it is spelled the same in the English.
  if (tiles.length && !sentenceTranslation.includes(tiles[0])) tiles[0] = tiles[0].charAt(0).toLowerCase() + tiles[0].slice(1);
  return tiles;
}

/** Sentences for Builder: shortest first, shuffled among those of one length. */
export function builderRounds(cards) {
  return shuffle(cards.filter((c) => c.sentence && c.sentenceTranslation))
    .map((card) => ({ card, tiles: sentenceTiles(card) }))
    .filter(({ tiles }) => tiles.length >= MIN_TILES && tiles.length <= MAX_TILES)
    .sort((a, b) => a.tiles.length - b.tiles.length);
}

/** All but the first tile, never already in order. */
export function scramble(tiles) {
  const rest = tiles.slice(1);
  if (new Set(rest).size < 2) return rest;
  let mixed;
  do mixed = shuffle(rest); while (mixed.every((tile, i) => tile === rest[i]));
  return mixed;
}

/** First try earns a point a word, the second half of that. */
export const builderPoints = (tiles, tries) => (tries === 1 ? tiles.length : Math.ceil(tiles.length / 2));

const SOUNDS = {
  es: [[/h/g, ''], [/v/g, 'b'], [/z/g, 's'], [/c(?=[ei])/g, 's'], [/ll/g, 'y']],
  fr: [[/h/g, ''], [/eau|au/g, 'o'], [/ai|ei/g, 'e'], [/qu/g, 'k'], [/c(?=[eiy])/g, 's'], [/[ae][nm](?![aeiouy])/g, 'A'],
    [/y/g, 'i'], [/(.)\1/g, '$1'], [/e?[sxtdpz]*$/, ''], [/e$/, '']],
};

/** A rough spelling of the sound, so words that sound the same are never offered together. */
export const soundKey = (text, lang) => words(text)
  .map((word) => (SOUNDS[lang] || []).reduce((out, [from, to]) => out.replace(from, to), word)).join(' ');

/** Four meanings for a heard word. After a few rounds the wrong ones sound more and more like it. */
export function earOptions(card, cards, round, lang) {
  const key = soundKey(card.word, lang);
  const others = shuffle(cards.filter((c) => c.id !== card.id && !clash(c, card) && soundKey(c.word, lang) !== key));
  if (round >= EASY_ROUNDS) {
    const near = new Map(others.map((c) => [c.id, distance(soundKey(c.word, lang), key)]));
    others.sort((a, b) => near.get(a.id) - near.get(b.id));
  }
  return shuffle([card, ...dealPairs(others, [card], 3)]);
}

/* ---------- Chain ---------- */

const MIN_LETTERS = 3; // shorter words are rarely recognized on their own

/** Words a speech service can tell apart in a list. Spoken numbers run together as digits. */
export function chainWords(cards, lang) {
  const sounds = new Set();
  return cards.filter((card) => {
    const key = soundKey(card.word, lang);
    if (card.pos === 'num' || words(card.word).at(-1).length < MIN_LETTERS || sounds.has(key)) return false;
    sounds.add(key);
    return true;
  });
}

/** How many words of the chain were heard in order, before the first one missing. */
export function matchChain(heard, chain, pack) {
  const sounds = (text, card) => judgeWord([text], card, pack) !== 'wrong'
    || soundKey(text, pack.id) === soundKey(card.word, pack.id);
  return Math.max(0, ...heard.map((text) => {
    const said = words(text);
    let from = 0;
    let matched = 0;
    for (const card of chain) {
      const longest = words(card.word).length + 1; // a word may be heard as two
      let end = 0;
      for (let to = from + 1; to <= said.length && !end; to += 1) {
        for (let size = 1; size <= Math.min(longest, to - from) && !end; size += 1) {
          if (sounds(said.slice(to - size, to).join(' '), card)) end = to;
        }
      }
      if (!end) break;
      from = end;
      matched += 1;
    }
    return matched;
  }));
}

/** The words of a chain among a few that are not in it, to tap in order. */
export function chainTiles(chain, pool, extra = 3) {
  const own = [...new Set(chain)];
  return shuffle([...own, ...shuffle(pool.filter((c) => !own.includes(c))).slice(0, extra)]);
}
