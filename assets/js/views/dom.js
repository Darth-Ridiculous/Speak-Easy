import { canSpeak, speak } from '../speech.js';
import * as store from '../store.js';
import { art } from './art.js';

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

/** Buttons that say a text at normal and at slow speed. `what` completes the spoken label. */
export function playButtons(pack, text, what = 'word') {
  if (!canSpeak(pack)) {
    return pack.audioLink && /^[\p{L}\p{M}]+$/u.test(text)
      ? el('a', { href: pack.audioLink.replace('{word}', encodeURIComponent(text)), target: '_blank', rel: 'noopener noreferrer', class: 'hear' }, `Hear it on ${pack.audioName}`)
      : null;
  }
  return el('div', { class: 'pair' },
    button('Listen', () => speak(pack, text), { class: 'listen', 'aria-label': `Listen to ${what}` }),
    button('Slowly', () => speak(pack, text, { slow: true }), { class: 'listen', 'aria-label': `Listen to ${what} slowly` }));
}

/** How to say a text, where the pack knows. */
export function soundsLike(pack, text) {
  const reading = pack.read(text);
  return reading ? el('p', { class: 'muted' }, 'Sounds like: ', reading) : null;
}

/** Says a word as it appears, unless turned off in Settings. */
export function autoplay(pack, text) {
  if (store.getState().settings.autoplay && canSpeak(pack)) speak(pack, text);
}

/** The word as the hero of a screen, with how to read and hear it. */
export function wordHero(pack, card, title) {
  return hero(
    heading(title),
    display(pack, card.stressed || card.word),
    card.romanization ? el('p', { class: 'reading' }, card.romanization) : null,
    playButtons(pack, card.word),
  );
}

/** The forms of a verb, closed until asked for. */
export function verbTable(pack, card) {
  const forms = Object.hasOwn(pack.verbs, card.id) ? pack.verbs[card.id] : null;
  if (!forms) return null;
  return el('details', {},
    el('summary', {}, `Forms (${pack.verbLabels[card.id] || 'present'})`),
    el('table', {}, el('tbody', {}, forms.map((form, i) => form && el('tr', {},
      el('th', { scope: 'row', lang: pack.personsLang }, pack.persons[i]), target(pack, 'td', form))))));
}

export function button(label, onclick, attrs = {}) {
  return el('button', { type: 'button', ...attrs, onclick }, label);
}

/** The microphone drawing; buttons using it need their own label. */
export function micIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, d] of [
    ['mic-shape', 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3'],
    ['stop-shape', 'M7 7h10v10H7z'],
  ]) {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('class', name);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

export const heading = (text, attrs = {}) => el('h1', { tabindex: '-1', ...attrs }, text);

/** The flood of colour at the top of every screen. It must be the first node of a view. */
export function hero(...children) {
  return el('header', { class: 'hero' }, children);
}

/** A hero led by a large statement. */
export const statement = (text, ...rest) => hero(heading(text, { class: sizeClass(text) }), rest);

/** The hero of a page to browse: smaller, so the choices start higher up. */
export const pageTitle = (text, ...rest) => hero(heading(text, { class: 'display display-s' }), rest);

/** Large type steps down for long words and phrases, so nothing breaks mid-word. */
export function sizeClass(text) {
  const longest = Math.max(...text.split(/[\s-]+/).map((w) => w.length));
  if (text.length <= 7 && longest <= 6) return 'display display-xl';
  if (text.length > 26 || longest > 15) return 'display display-s';
  if (text.length > 13 || longest > 10) return 'display display-m';
  return 'display';
}

/** Target-language text, or English when pack is null, set as the subject of the screen. */
export function display(pack, text, attrs = {}) {
  const props = { class: attrs.class || sizeClass(text), ...attrs };
  return pack ? target(pack, 'p', text, props) : el('p', props, text);
}

/** A blank in large type. fill(text) drops the answer into it. */
export function gapSlot() {
  const node = el('span', { class: 'gap' }, el('span', { class: 'sr-only', lang: 'en' }, ' blank '));
  const fill = (text) => {
    node.replaceChildren(el('span', { class: 'gap-word' }, text));
    node.classList.add('is-filled');
  };
  return { node, fill };
}

/** The main action, kept within thumb reach at the bottom of the screen. */
export const actions = (...children) => el('div', { class: 'actions' }, children);

/**
 * Scrolls down just far enough to show what has appeared from `top` to `bottom` above the main
 * action, which would otherwise be below the edge of a short screen. `top` always stays in view.
 */
export function bringUp(top, bottom = top) {
  const bar = document.querySelector('#view .actions');
  const gap = 12;
  const below = bottom.getBoundingClientRect().bottom + gap - (window.innerHeight - (bar?.offsetHeight || 0));
  const by = Math.min(below, top.getBoundingClientRect().top - gap);
  if (by <= 0) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollBy({ top: by, behavior: still ? 'auto' : 'smooth' });
}

/** Once a result is in the page: shows it, and puts keyboard users on the next step. */
export function showResult(next, top, bottom) {
  requestAnimationFrame(() => {
    if (!next.isConnected) return;
    next.focus({ preventScroll: true });
    bringUp(top, bottom);
  });
}

const DOUBLE_TAP = 500; // ms
const SAME_PLACE = 30; // px

/**
 * Ignores a second tap in the same place right after this one. The next screen often has a
 * button there, which a double tap would press before anyone has seen it.
 */
export function ignoreDoubleTap({ clientX, clientY }) {
  const done = () => document.removeEventListener('click', stop, true);
  const stop = (event) => {
    if (Math.hypot(event.clientX - clientX, event.clientY - clientY) > SAME_PLACE) {
      done(); // a tap elsewhere is meant
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  document.addEventListener('click', stop, true);
  setTimeout(done, DOUBLE_TAP);
}

/** A list row that opens something: label on the left, current value on the right. */
export function row(label, value, onclick) {
  return el('li', {}, button([el('span', {}, label), el('span', { class: 'value' }, value)], onclick, { class: 'row' }));
}

/** The maker's mark. */
export const monogram = () => el('img', {
  src: './assets/monogram.webp', alt: 'SH monogram', width: '192', height: '192', class: 'monogram',
});

/** A tile that opens something. Wide ones take a whole line, with the drawing at the side. */
export function card(drawing, label, value, onclick, { wide = false } = {}) {
  return el('li', { class: wide ? 'is-wide' : '' }, button([
    art(drawing),
    el('span', { class: 'card-text' }, el('span', { class: 'card-label' }, label), value ? el('span', { class: 'value' }, value) : null),
  ], onclick, { class: 'card' }));
}

export const cards = (...items) => el('ul', { class: 'cards' }, items);

/** The last seven days, with the ones that had some practice filled in. Null before the first. */
export function weekStrip() {
  const days = store.recentDays(7);
  if (!days.some((d) => d.active)) return null;
  const streak = store.currentStreak();
  let title = 'Your last seven days';
  if (streak > 0) title = streak === 1 ? 'Day 1 of a new streak' : `${streak} days in a row`;
  return el('section', { class: 'week' }, el('h2', {}, title),
    el('ol', {}, days.map(({ date, active }, i) => {
      const day = new Date(`${date}T12:00`);
      return el('li', { class: active ? 'is-active' : '', 'aria-current': i === 6 ? 'date' : null },
        el('span', { 'aria-hidden': 'true' }, day.toLocaleDateString('en', { weekday: 'short' }).slice(0, 2)),
        el('span', { class: 'sr-only' }, `${day.toLocaleDateString('en', { weekday: 'long' })}: ${active ? 'practiced' : 'no practice'}`));
    })));
}

/**
 * Asks before something that cannot be undone. The title names what is affected and the
 * safe choice has the focus. Resolves to true only if the confirm button was pressed.
 */
export function confirmAction({ title, text, action }) {
  return new Promise((resolve) => {
    const cancel = button('Cancel', () => dialog.close());
    const dialog = el('dialog', {
      role: 'alertdialog',
      'aria-labelledby': 'dialog-title',
      'aria-describedby': 'dialog-text',
      onclose: () => {
        dialog.remove();
        resolve(dialog.returnValue === 'confirm');
      },
      // A tap on the backdrop reaches the dialog itself, never its content.
      onclick: (event) => { if (event.target === dialog) dialog.close(); },
    }, el('div', { class: 'dialog-body' },
      el('h2', { id: 'dialog-title' }, title),
      el('p', { id: 'dialog-text' }, text),
      el('div', { class: 'dialog-actions' }, cancel,
        button(action, () => dialog.close('confirm'), { class: 'danger' }))));
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

/** One line of text edited where it stands. Enter or leaving saves, Escape cancels. */
export function inlineEdit({ value, placeholder, label, maxlength, onSave }) {
  let saved = value;
  const shown = el('span', {});
  const input = el('input', { type: 'text', maxlength, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': label });
  const show = button(shown, () => {
    input.value = saved;
    show.hidden = true;
    input.hidden = false;
    input.focus();
  }, { class: 'edit-show' });
  const refresh = () => {
    shown.textContent = saved || placeholder;
    show.classList.toggle('is-empty', !saved);
    show.setAttribute('aria-label', saved ? `${label}: ${saved}. Edit` : label);
  };
  const finish = (keep, refocus) => {
    if (input.hidden) return;
    const changed = keep && input.value.trim() !== saved;
    if (changed) saved = input.value.trim();
    input.hidden = true;
    show.hidden = false;
    refresh();
    if (refocus) show.focus();
    if (changed) onSave(saved);
  };
  input.hidden = true;
  input.addEventListener('blur', () => finish(true, false));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) finish(true, true);
    if (event.key === 'Escape') finish(false, true);
  });
  refresh();
  return el('div', { class: 'edit' }, show, input);
}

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
  if (card.own) return 'one of your words';
  return [POS[card.pos] || card.pos, GENDER[card.gender]].filter(Boolean).join(', ');
}

export function sentenceBlock(pack, card) {
  if (!card.sentence) return null;
  return el('div', { class: 'sentence' },
    target(pack, 'p', card.sentence, { class: 'lead' }),
    soundsLike(pack, card.sentence),
    el('p', { class: 'muted' }, card.sentenceTranslation || ''),
    playButtons(pack, card.sentence, 'sentence'));
}

export function trapCallout(card) {
  return card.trap ? el('p', { class: 'note' }, el('strong', {}, 'Watch out: '), card.trap) : null;
}
