import { meanings, readingOf } from './stories.js';

const requested = new Set();
const TIMEOUT = 30_000; // a connection that stalls must end in a Retry button, not an endless wait

async function fetchJson(url, options) {
  requested.add(url.href);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    const response = await fetch(url, { ...options, signal: abort.signal });
    if (!response.ok) throw new Error(`Request failed (${response.status}): ${url.href}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function isCard(card) {
  return card && typeof card.id === 'string'
    && typeof card.word === 'string' && typeof card.translation === 'string';
}

/** Supplementary data is optional: a pack without it still works. */
async function optional(path, packUrl) {
  if (!path) return null;
  try {
    return await fetchJson(new URL(path, packUrl));
  } catch (error) {
    console.warn(error);
    return null;
  }
}

/** Replies in a word file saved before they had ids were known by position, which is what those ids are. */
const labelled = (talk) => ({
  ...talk,
  turns: talk.turns.map((turn, i) => ({ ...turn, replies: turn.replies.map((r, j) => ({ id: `${i}:${j}`, ...r })) })),
});

/** What screens need to know about a language whose words are not loaded. */
const factsOf = (entry, meta) => ({
  id: entry.id,
  path: entry.path,
  name: meta.name || entry.id,
  nativeName: meta.nativeName || meta.name || entry.id,
  variant: meta.variant || '',
  dir: meta.dir === 'rtl' ? 'rtl' : 'ltr',
  accent: meta.accent || '',
});

/**
 * Loads all of a language. Its pack.json is asked for again, because a newer one may have been
 * saved since it was listed. The header tells the service worker that the language is in use.
 */
export async function loadPack(entry) {
  const packUrl = new URL(entry.path, document.baseURI);
  const meta = await fetchJson(packUrl, { headers: { 'X-Language': 'open' } });
  const [decks, cloze, verbs, topics, alphabet, reading, talks, spoken, skills, music, sounds, sayings] = await Promise.all([
    Promise.all(meta.decks.map((path) => fetchJson(new URL(path, packUrl)))),
    optional(meta.cloze, packUrl),
    optional(meta.verbs, packUrl),
    optional(meta.topics, packUrl),
    optional(meta.script, packUrl),
    optional(meta.stories, packUrl),
    optional(meta.conversations, packUrl),
    optional(meta.expressions, packUrl),
    optional(meta.abilities, packUrl),
    optional(meta.songs, packUrl),
    optional(meta.readings, packUrl),
    optional(meta.quotes, packUrl),
  ]);
  const read = (text) => (sounds && text ? readingOf(sounds.words, text) : null);
  const withReading = (item, text) => (sounds && !item.romanization ? { ...item, romanization: read(text) } : item);
  const cards = decks
    .flatMap((deck) => deck.cards)
    .filter(isCard)
    .map((card, index) => withReading({ ...card, cloze: cloze?.[card.id] ?? card.cloze ?? null, index }, card.word));
  if (cards.length === 0) throw new Error(`No cards in pack ${entry.id}`);

  const byId = new Map(cards.map((card) => [card.id, card]));
  return {
    ...factsOf(entry, meta),
    bandSize: Number.isInteger(meta.bandSize) && meta.bandSize > 0 ? meta.bandSize : 50,
    hasArticles: meta.hasArticles !== false,
    speechLang: meta.speechLang || entry.id,
    recognition: meta.recognition !== false, // false where no phone is known to understand the language
    audioLink: meta.audioLink || null, // recordings of single words elsewhere, for languages without a voice
    audioName: meta.audioName || '',
    read, // how to say a text, for packs that list the sounds of their words
    course: cards, // what the pack teaches; cards also holds the learner's own words, see own.js
    cards,
    byId,
    persons: verbs?.persons || [],
    personsLang: verbs?.personsLang || entry.id,
    verbsAlso: verbs?.also || {}, // other right forms, in the same order
    verbs: verbs?.verbs || {},
    verbLabels: verbs?.labels || {},
    topics: (topics?.topics || [])
      .map((topic) => ({ ...topic, cards: topic.cards.filter((id) => byId.has(id)) }))
      .filter((topic) => topic.cards.length > 0),
    alphabet: alphabet?.letters?.length ? {
      ...alphabet,
      letters: alphabet.letters.map((l) => (l.example ? { ...l, example: withReading(l.example, l.example.word) } : l)),
    } : null,
    // True when learners cannot read the script yet, so letters come before words.
    newScript: Boolean(alphabet?.letters?.length) && !alphabet.familiar,
    stories: reading?.stories || [],
    conversations: (talks?.conversations || []).map(labelled),
    expressions: (spoken?.expressions || []).map((x) => withReading(x, x.text)),
    quotes: (sayings?.quotes || []).map((q) => withReading(q, q.text)),
    abilities: skills?.abilities || [],
    songs: music?.songs || [],
    modernSongs: music?.modern || [],
    again: talks?.again || null, // what a partner says when they do not understand
    meaningOf: meanings({
      cards, verbs: verbs?.verbs || {}, hasArticles: meta.hasArticles !== false, words: reading?.words,
    }),
  };
}

/**
 * Lists every pack in the index with facts from its pack.json, without its words. Throws if
 * the index itself cannot be loaded; individual failures are reported in `failed`.
 */
export async function listPacks() {
  const index = await fetchJson(new URL('./packs/index.json', document.baseURI));
  const results = await Promise.allSettled(index.packs.map(
    async (entry) => factsOf(entry, await fetchJson(new URL(entry.path, document.baseURI))),
  ));
  const packs = [];
  const failed = [];
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      packs.push(result.value);
    } else {
      console.warn(result.reason);
      failed.push(index.packs[i].id);
    }
  });
  return { packs, failed };
}

/** Re-requests pack files so a newly installed service worker can cache them. */
export function warmCache() {
  for (const url of requested) fetch(url).catch(() => {});
}
