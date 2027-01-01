import { canSpeak, speak } from '../speech.js';

// Tiny DOM helpers. Strings are always added as text nodes, never parsed as HTML.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** An element holding target-language text. */
export function target(pack, tag, text, attrs = {}) {
  return el(tag, { ...attrs, lang: pack.id, dir: pack.dir }, text);
}

export function playButton(pack, text, label) {
  return canSpeak(pack) ? button(label, () => speak(pack, text), { class: 'quiet' }) : null;
}

/** The word, how to read it where the script is new, and its sound. */
export function wordBlock(pack, card, attrs = {}) {
  return el('div', { class: 'word-block' },
    target(pack, 'p', card.stressed || card.word, { class: 'word', ...attrs }),
    card.romanization ? el('p', { class: 'muted' }, card.romanization) : null,
    playButton(pack, card.word, 'Play word'));
}

/** The forms of a verb, closed until asked for. */
export function verbTable(pack, card) {
  const forms = Object.hasOwn(pack.verbs, card.id) ? pack.verbs[card.id] : null;
  if (!forms) return null;
  return el('details', {},
    el('summary', {}, `Forms (${pack.verbLabels[card.id] || 'present'})`),
    el('table', {}, el('tbody', {}, forms.map((form, i) => form && el('tr', {},
      target(pack, 'th', pack.persons[i], { scope: 'row' }), target(pack, 'td', form))))));
}

export function button(label, onclick, attrs = {}) {
  return el('button', { type: 'button', ...attrs, onclick }, label);
}

export const heading = (text) => el('h1', { tabindex: '-1' }, text);

export function announce(text) {
  const region = document.getElementById('announce');
  region.textContent = '';
  // A short delay makes screen readers repeat identical messages.
  setTimeout(() => { region.textContent = text; }, 50);
}

const POS = {
  noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', pron: 'pronoun',
  prep: 'preposition', conj: 'conjunction', det: 'determiner', num: 'number',
  interj: 'interjection', phrase: 'phrase',
};
const GENDER = { m: 'masculine', f: 'feminine', n: 'neuter', pl: 'plural only' };

export function posLabel(card) {
  return [POS[card.pos] || card.pos, GENDER[card.gender]].filter(Boolean).join(' · ');
}

export function sentenceBlock(pack, card) {
  if (!card.sentence) return null;
  return el('div', {},
    target(pack, 'p', card.sentence),
    el('p', { class: 'muted' }, card.sentenceTranslation || ''),
    playButton(pack, card.sentence, 'Play sentence'));
}

export function trapCallout(card) {
  return card.trap ? el('p', { class: 'callout' }, el('strong', {}, 'Watch out: '), card.trap) : null;
}
