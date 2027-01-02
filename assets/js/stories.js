// Reading texts: splitting lines into words and looking up what each one means.
// Free of browser APIs, because scripts/validate-packs.mjs uses it too.

// A word keeps a trailing apostrophe, so French "j'aime" becomes "j'" and "aime".
const WORD = /[\p{L}\p{M}]+['’]?/gu;

const key = (word) => word.replaceAll('\u0301', '').replace('’', "'").toLowerCase();

/** A line as [{ text, isWord }], in order and with nothing lost. */
export function splitLine(line) {
  const parts = [];
  let end = 0;
  for (const match of line.matchAll(WORD)) {
    if (match.index > end) parts.push({ text: line.slice(end, match.index), isWord: false });
    parts.push({ text: match[0], isWord: true });
    end = match.index + match[0].length;
  }
  if (end < line.length) parts.push({ text: line.slice(end), isWord: false });
  return parts;
}

/** How to say a text, from a list of words and their sounds, or null if any word is not in it. */
export function readingOf(list, text) {
  let complete = true;
  const sounds = splitLine(text).map((part) => {
    if (!part.isWord) return part.text;
    complete &&= Object.hasOwn(list, key(part.text));
    return list[key(part.text)];
  });
  return complete ? sounds.join('') : null;
}

/**
 * Returns (story, word) => meaning or null. The story's own list wins, then the list
 * shared by the pack's stories, then the cards and their verb forms.
 */
export function meanings({ cards, verbs, hasArticles, words }) {
  const known = new Map();
  const add = (word, meaning) => {
    if (!known.has(key(word))) known.set(key(word), meaning);
  };
  for (const card of cards) {
    const parts = card.word.split(' ');
    if (parts.length === 1) add(parts[0], card.translation);
    else if (hasArticles && card.pos === 'noun' && parts.length === 2) add(parts[1], card.translation);
  }
  for (const card of cards) {
    for (const form of verbs[card.id] || []) if (form && !form.includes(' ')) add(form, card.translation);
  }
  const own = (list, word) => (list && Object.hasOwn(list, key(word)) ? list[key(word)] : null);
  return (story, word) => own(story.words, word) ?? own(words, word) ?? known.get(key(word)) ?? null;
}
