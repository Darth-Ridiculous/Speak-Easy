// Words the learner adds. They join the pack's cards, so every exercise can use them.
import { words } from './spoken.js';
import { getState } from './store.js';

const NONE = [];

const same = (a, b) => words(a).join(' ') === words(b).join(' ');

/** The articles a pack uses, read off its nouns. */
const articles = (pack) => new Set(pack.hasArticles
  ? pack.course.filter((c) => c.pos === 'noun').map((c) => words(c.word)).filter((w) => w.length > 1).map((w) => w[0]) : []);

/** The word without a leading article. */
export function bare(pack, text) {
  const parts = text.trim().split(/(?<=['’])|\s+/);
  return parts.length > 1 && articles(pack).has(words(parts[0])[0]) ? parts.slice(1).join(' ') : text.trim();
}

/** The part of the sentence that can be left blank, or null if the word is not in it as written. */
function clozeIn(pack, { word, sentence }) {
  if (!sentence) return null;
  const core = bare(pack, word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{M}])${core}(?![\\p{L}\\p{M}])`, 'iu').exec(sentence)?.[0] || null;
}

/** Brings the pack's cards in line with the saved words. Cheap when nothing has changed. */
export function joinOwn(pack) {
  const own = getState().progress[pack.id]?.own || NONE;
  if (pack.ownSource === own) return;
  pack.ownSource = own;
  const cards = own.map((item, i) => ({
    ...item,
    own: true,
    pos: bare(pack, item.word) === item.word ? 'own' : 'noun', // a noun may be answered without its article
    cloze: clozeIn(pack, item),
    index: pack.course.length + i,
  }));
  pack.cards = [...pack.course, ...cards];
  pack.byId = new Map(pack.cards.map((card) => [card.id, card]));
}

/** A card with the same word, with or without its article, other than the one being edited. */
export const findSame = (pack, text, id) => pack.cards
  .find((c) => c.id !== id && words(text).length > 0 && (same(c.word, text) || same(bare(pack, c.word), bare(pack, text)))) || null;
