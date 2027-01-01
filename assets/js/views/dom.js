// Tiny DOM helpers. Strings are always added as text nodes, never parsed as HTML.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** An element holding target-language text. */
export function target(pack, tag, text, attrs = {}) {
  return el(tag, { ...attrs, lang: pack.id, dir: pack.dir }, text);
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
const GENDER = { m: 'masculine', f: 'feminine' };

export function posLabel(card) {
  return [POS[card.pos] || card.pos, GENDER[card.gender]].filter(Boolean).join(' · ');
}

export function sentenceBlock(pack, card) {
  if (!card.sentence) return null;
  return el('div', {},
    target(pack, 'p', card.sentence),
    el('p', { class: 'muted' }, card.sentenceTranslation || ''));
}

export function trapCallout(card) {
  return card.trap ? el('p', { class: 'callout' }, el('strong', {}, 'Watch out: '), card.trap) : null;
}
