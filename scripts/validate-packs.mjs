// Checks every language pack. Run from the repository root: node scripts/validate-packs.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { matchReply } from '../assets/js/talk.js';
import { parseNotes } from '../assets/js/tune.js';
import { QUOTE_KINDS } from '../assets/js/quotes.js';
import { meanings, readingOf, splitLine } from '../assets/js/stories.js';

const POS = new Set(['noun', 'verb', 'adj', 'adv', 'pron', 'prep', 'conj', 'det', 'num', 'interj', 'phrase']);
const GENDERS = new Set(['m', 'f', 'n', 'pl']);
const REQUIRED = ['id', 'word', 'translation', 'pos', 'sentence', 'sentenceTranslation'];
const problems = [];
const fail = (where, text) => problems.push(`${where}: ${text}`);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

function read(path) {
  if (!existsSync(path)) {
    fail(path, 'file is missing');
    return null;
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(path, `not valid JSON (${error.message})`);
    return null;
  }
}

function unique(items, key, where) {
  const seen = new Map();
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) fail(where, `"${value}" is used by both ${seen.get(value)} and ${item.id}`);
    seen.set(value, item.id);
  }
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wholeWord = (text, word) => [...text.matchAll(
  new RegExp(`(?<![\\p{L}\\p{M}])${escape(word)}(?![\\p{L}\\p{M}])`, 'gu'),
)].length;

function checkPack(entry) {
  const meta = read(entry.path);
  if (!meta) return;
  const folder = dirname(entry.path);
  const load = (name) => (name ? read(join(folder, name)) : null);
  if (meta.id !== entry.id) fail(entry.path, `id is "${meta.id}", the index says "${entry.id}"`);
  for (const key of ['name', 'nativeName', 'accent']) if (!isText(meta[key])) fail(entry.path, `${key} is missing`);

  const cards = (meta.decks || []).flatMap((deck) => load(deck)?.cards || []);
  if (cards.length === 0) fail(entry.path, 'has no cards');
  const ids = new Set(cards.map((c) => c.id));
  const cloze = load(meta.cloze);

  for (const card of cards) {
    for (const key of REQUIRED) if (!isText(card[key])) fail(card.id, `${key} is missing`);
    // Settings tells by it which language a marked card is in, before that language is loaded.
    if (!String(card.id).startsWith(`${entry.id}-`)) fail(card.id, `the id must begin with "${entry.id}-"`);
    if (!POS.has(card.pos)) fail(card.id, `unknown part of speech "${card.pos}"`);
    if (card.pos === 'noun' ? !GENDERS.has(card.gender) : card.gender !== null) {
      fail(card.id, `gender ${card.gender} does not fit a ${card.pos}`);
    }
    if (card.trap !== null && !isText(card.trap)) fail(card.id, 'trap must be null or text');
    for (const other of card.avoid || []) if (!ids.has(other)) fail(card.id, `avoid lists unknown card ${other}`);
    if (card.stressed && card.stressed.replaceAll('\u0301', '') !== card.word) fail(card.id, 'stressed does not match word');
    if (cloze && !Object.hasOwn(cloze, card.id)) fail(card.id, 'has no entry in the cloze file');
    const gap = cloze?.[card.id] ?? card.cloze ?? null;
    if (gap !== null && wholeWord(card.sentence, gap) !== 1) {
      fail(card.id, `gap "${gap}" does not occur exactly once in "${card.sentence}"`);
    }
  }
  unique(cards, (c) => c.id, `${entry.id} ids`);
  unique(cards, (c) => c.word, `${entry.id} words`);
  unique(cards, (c) => c.translation, `${entry.id} translations`);

  const verbs = load(meta.verbs);
  if (verbs) {
    for (const [id, forms] of Object.entries(verbs.verbs)) {
      if (!ids.has(id)) fail(meta.verbs, `unknown card ${id}`);
      if (forms.length !== verbs.persons.length) fail(id, `${forms.length} verb forms for ${verbs.persons.length} persons`);
      if (!forms.every((f) => f === null || isText(f))) fail(id, 'verb forms must be null or text');
    }
    for (const card of cards) {
      if (card.pos === 'verb' && !Object.hasOwn(verbs.verbs, card.id)) fail(card.id, 'verb has no forms');
    }
  }

  for (const [id, lists] of Object.entries(verbs?.also || {})) {
    if (lists.length !== verbs.verbs[id]?.length) fail(id, 'other verb forms do not line up with the persons');
  }
  if (meta.audioLink && !(meta.audioLink.startsWith('https://') && meta.audioLink.includes('{word}') && isText(meta.audioName))) {
    fail(entry.path, 'audioLink needs https, {word} and an audioName');
  }
  for (const topic of load(meta.topics)?.topics || []) {
    if (!isText(topic.id) || !isText(topic.name)) fail(entry.id, 'a topic has no id or name');
    for (const id of topic.cards) if (!ids.has(id)) fail(`${entry.id} topic ${topic.id}`, `unknown card ${id}`);
    if (new Set(topic.cards).size !== topic.cards.length) fail(`${entry.id} topic ${topic.id}`, 'lists a card twice');
  }

  const letters = load(meta.script)?.letters;
  if (letters) {
    for (const l of letters) {
      for (const key of ['id', 'upper', 'lower', 'sound']) if (!isText(l[key])) fail(l.id, `${key} is missing`);
    }
    const letterIds = new Set(letters.map((l) => l.id));
    for (const l of letters) {
      for (const other of l.avoid || []) if (!letterIds.has(other)) fail(l.id, `avoid lists unknown letter ${other}`);
    }
    unique(letters, (l) => l.id, `${entry.id} letter ids`);
    unique(letters, (l) => l.sound, `${entry.id} letter sounds`);
  }
  const reading = load(meta.stories);
  if (reading) {
    const meaningOf = meanings({
      cards, verbs: verbs?.verbs || {}, hasArticles: meta.hasArticles !== false, words: reading.words,
    });
    for (const story of reading.stories) {
      for (const key of ['id', 'title', 'titleTranslation']) if (!isText(story[key])) fail(story.id, `${key} is missing`);
      if (!Number.isInteger(story.after) || story.after < 0 || story.after > cards.length) fail(story.id, 'after must be a number of words in this pack');
      if (story.source) {
        for (const key of ['author', 'translator', 'url', 'license', 'licenseUrl', 'changes']) {
          if (!isText(story.source[key])) fail(story.id, `source ${key} is missing`);
        }
      }
      for (const line of story.lines) {
        if (!isText(line.text) || !isText(line.translation)) fail(story.id, 'a line has no text or translation');
        for (const part of splitLine(line.text)) {
          if (part.isWord && !meaningOf(story, part.text)) fail(story.id, `no meaning for "${part.text}"`);
        }
      }
    }
    unique(reading.stories, (s) => s.id, `${entry.id} story ids`);
  }
  const talks = load(meta.conversations);
  if (talks) {
    if (!isText(talks.again?.text) || !isText(talks.again?.translation)) fail(entry.id, 'conversations need an again line');
    for (const talk of talks.conversations) {
      for (const key of ['id', 'title', 'titleTranslation', 'partner', 'setting']) if (!isText(talk[key])) fail(talk.id, `${key} is missing`);
      if (talk.after !== undefined && (!Number.isInteger(talk.after) || talk.after < 0 || talk.after > cards.length)) fail(talk.id, 'after must be a number of words in this pack');
      const labels = talk.turns.flatMap((turn) => turn.replies || []);
      for (const { id, text } of labels) {
        if (!isText(id) || !/^[\w:-]+$/.test(id)) fail(talk.id, `"${text}" needs an id`);
        if (talk.retired?.includes(id)) fail(talk.id, `reply id ${id} belonged to a removed reply`);
      }
      unique(labels.map(({ id, text }) => ({ key: id, id: `"${text}"` })), (r) => r.key, `${talk.id} reply ids`);
      for (const turn of talk.turns) {
        for (const key of ['text', 'translation', 'goal']) if (!isText(turn[key])) fail(talk.id, `a turn has no ${key}`);
        if (!turn.replies?.length) fail(talk.id, `no replies to "${turn.text}"`);
        for (const reply of turn.replies || []) {
          if (!isText(reply.text) || !isText(reply.translation)) fail(talk.id, 'a reply has no text or translation');
          if (isText(reply.answer) !== isText(reply.answerTranslation)) fail(talk.id, `"${reply.text}" has half an answer`);
          // A suggested reply that is taken for another one would get the wrong answer.
          if (matchReply([reply.text], turn.replies) !== reply) fail(talk.id, `"${reply.text}" is not recognized as itself`);
        }
      }
    }
    unique(talks.conversations, (t) => t.id, `${entry.id} conversation ids`);
  }
  const expressions = load(meta.expressions)?.expressions || [];
  for (const x of expressions) {
    for (const key of ['id', 'text', 'meaning', 'where', 'use', 'example', 'exampleTranslation']) if (!isText(x[key])) fail(x.id, `${key} is missing`);
    if (!['everyday', 'culture'].includes(x.kind)) fail(x.id, 'kind must be everyday or culture');
    if (!['anyone', 'friends'].includes(x.who)) fail(x.id, 'who must be anyone or friends');
    for (const id of x.avoid || []) if (!expressions.some((o) => o.id === id)) fail(x.id, `avoid lists ${id}, which does not exist`);
    if (expressions.length - 1 - (x.avoid?.length || 0) < 3) fail(x.id, 'too few other expressions for a quiz');
  }
  unique(expressions, (x) => x.id, `${entry.id} expression ids`);
  unique(expressions, (x) => x.meaning, `${entry.id} expression meanings`);
  const abilities = load(meta.abilities)?.abilities || [];
  for (const a of abilities) {
    if (!isText(a.id) || !isText(a.text)) fail(entry.id, 'an ability has no id or text');
    if (!a.cards?.length) fail(a.id, 'an ability needs cards');
    for (const id of a.cards || []) if (!ids.has(id)) fail(`${entry.id} ability ${a.id}`, `unknown card ${id}`);
  }
  for (const a of abilities) if (!talks?.conversations.some((t) => t.id === a.talk)) fail(`${entry.id} ability ${a.id}`, 'its talk does not exist');
  for (const t of talks?.conversations || []) {
    if (t.after === undefined && !abilities.some((a) => a.talk === t.id)) fail(t.id, 'needs after, or an ability that opens it');
  }
  unique(abilities, (a) => a.id, `${entry.id} ability ids`);
  const quotes = load(meta.quotes)?.quotes || [];
  for (const q of quotes) {
    for (const key of ['id', 'text', 'translation']) if (!isText(q[key])) fail(q.id, `${key} is missing`);
    if (!Object.hasOwn(QUOTE_KINDS, q.kind)) fail(q.id, `unknown kind "${q.kind}"`);
    if (q.kind !== 'proverb' && !(isText(q.by) && isText(q.source))) fail(q.id, 'needs by and source');
    if (['stoic', 'zen'].includes(q.kind) && !isText(q.from)) fail(q.id, 'needs from, the language it was first written in');
  }
  unique(quotes, (q) => q.id, `${entry.id} quote ids`);
  unique(quotes, (q) => q.text, `${entry.id} quotes`);
  const sounds = load(meta.readings)?.words;
  if (sounds) {
    const texts = [
      ...cards.flatMap((c) => [c.word, c.sentence]),
      ...(letters || []).map((l) => l.example?.word),
      ...expressions.flatMap((x) => [x.text, x.example]),
      ...quotes.map((q) => q.text),
      ...(reading?.stories || []).flatMap((s) => [s.title, ...s.lines.map((l) => l.text)]),
      ...(talks?.conversations || []).flatMap((t) => t.turns)
        .flatMap((turn) => [turn.text, ...turn.replies.flatMap((r) => [r.text, r.answer])]),
    ].filter(Boolean);
    for (const text of texts) if (readingOf(sounds, text) === null) fail(meta.readings, `a word has no sound in "${text}"`);
  }
  const music = load(meta.songs);
  for (const song of music?.songs || []) {
    for (const key of ['id', 'title', 'titleTranslation', 'origin']) if (!isText(song[key])) fail(song.id, `${key} is missing`);
    const tuned = song.lines.filter((line) => line.notes).length;
    if (tuned && (tuned < song.lines.length || !(song.bpm > 0))) fail(song.id, 'a tune needs bpm and notes on every line');
    for (const line of song.lines) {
      if (!isText(line.text) || !isText(line.translation)) fail(song.id, 'a line has no text or translation');
      try {
        if (line.notes) parseNotes(line.notes);
      } catch (error) {
        fail(song.id, error.message);
      }
    }
  }
  unique(music?.songs || [], (s) => s.id, `${entry.id} song ids`);
  for (const song of music?.modern || []) {
    for (const key of ['title', 'artist', 'about']) if (!isText(song[key])) fail(`${entry.id} modern song`, `${key} is missing`);
    if (!song.words?.length || song.words.some((w) => !isText(w.text) || !isText(w.meaning))) fail(song.title, 'needs words with meanings');
  }
  console.log(`${entry.id}: ${music?.songs.length || 0} songs, ${expressions.length} expressions, ${quotes.length} quotes, ${talks?.conversations.length || 0} conversations, ${reading?.stories.length || 0} stories, ${cards.length} cards, ${Object.keys(verbs?.verbs || {}).length} verbs, ${letters?.length || 0} letters`);
}

// Every file the service worker precaches must exist, or offline support fails to install.
const shell = readFileSync('sw.js', 'utf8').match(/const SHELL = \[([\s\S]*?)\];/)[1];
for (const [, path] of shell.matchAll(/'\.\/([^']+)'/g)) if (!existsSync(path)) fail('sw.js', `${path} is missing`);

for (const entry of read('packs/index.json')?.packs || []) checkPack(entry);
if (problems.length) {
  console.error(`\n${problems.length} problems\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('All packs are valid.');
