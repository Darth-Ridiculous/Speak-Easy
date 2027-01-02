// Your words: the list, and the form to add or change one.
// Views take ctx: { pack, go, render, id }, where id is the word in the address.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { bare, findSame } from '../own.js';
import { canSpeak, speak } from '../speech.js';
import { todayStr } from '../util.js';
import {
  el, target, button, hero, heading, actions, row, announce, confirmAction, pageTitle,
} from './dom.js';

/** The value of the Your words tile. */
export function ownValue(pack) {
  const n = store.langProgress(pack.id).own.length;
  if (n === 0) return 'Add the first';
  return `${n} ${n === 1 ? 'word' : 'words'}`;
}

export function ownView({ pack, go }) {
  const { own } = store.langProgress(pack.id);
  return [
    pageTitle('Your words', el('p', {}, 'Add words you meet in real life. They join your reviews, games and speaking practice.')),
    own.length < store.OWN_KEPT
      ? button('Add a word', () => go('ownword'), { class: 'primary' })
      : el('p', {}, `You have ${own.length} words here, which is the most it can hold.`),
    own.length ? el('section', {}, el('ul', { class: 'rows' }, [...own].reverse().map((item) => row(
      [target(pack, 'span', item.word), el('span', { class: 'sub' }, item.translation)], 'Edit', () => go(`ownword/${item.id}`),
    )))) : null,
  ];
}

export function ownWordView({ pack, go, id }) {
  const { own, cards } = store.langProgress(pack.id);
  const item = own.find((w) => w.id === id);
  if (id ? !item : own.length >= store.OWN_KEPT) return null;

  const field = (name, label, { foreign, max = store.OWN_LENGTH.text }) => {
    const input = el('input', {
      type: 'text',
      value: item?.[name] || null,
      maxlength: String(max),
      autocomplete: 'off',
      'aria-describedby': `${name}-error`,
      ...(foreign ? { lang: pack.id, dir: pack.dir, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' } : {}),
    });
    const error = el('p', { class: 'field-error', id: `${name}-error`, hidden: true });
    const fail = (text) => {
      error.textContent = text;
      error.hidden = !text;
      if (text) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    };
    input.addEventListener('input', () => fail(''));
    return {
      input, fail, text: () => input.value.normalize('NFC').replace(/\s+/g, ' ').trim(), node: el('div', {}, el('label', {}, label, input), error),
    };
  };
  const short = { max: store.OWN_LENGTH.word };
  const word = field('word', `Word in ${pack.name}`, { foreign: true, ...short });
  const translation = field('translation', 'What it means in English', short);
  const sentence = field('sentence', `Sentence in ${pack.name}`, { foreign: true });
  const sentenceTranslation = field('sentenceTranslation', 'The sentence in English', {});

  const double = el('div', { class: 'note stack', role: 'status', hidden: true });
  const look = el('a', { target: '_blank', rel: 'noopener' }, 'Check it on Wiktionary');
  const listen = canSpeak(pack) ? button('Listen', () => speak(pack, word.text()), { class: 'listen', 'aria-label': 'Listen to the word' }) : null;
  const help = el('div', { class: 'gloss' }, listen, look);
  const refresh = () => {
    const text = word.text();
    help.hidden = !text;
    look.href = `https://en.wiktionary.org/wiki/${encodeURIComponent(bare(pack, text))}#${encodeURIComponent(pack.name)}`;
    const found = findSame(pack, text, id);
    double.hidden = !found;
    if (!found) return;
    const known = Object.hasOwn(cards, found.id);
    double.replaceChildren(
      el('p', {}, found.own ? 'You have already added this: ' : (known ? 'You already know this from the course: ' : 'The course teaches this word: '),
        target(pack, 'strong', found.word), `, ${found.translation}.`),
      found.own || known ? '' : button('Use the course word', () => {
        cards[found.id] = srs.newEntry(todayStr());
        store.recordActivity();
        store.save();
        announce(`Added ${found.word}`);
        go('own');
      }),
    );
  };
  word.input.addEventListener('input', refresh);

  const save = () => {
    const values = {
      word: word.text(), translation: translation.text(), sentence: sentence.text(), sentenceTranslation: sentenceTranslation.text(),
    };
    const found = findSame(pack, values.word, id);
    const problems = [
      [word, !/\p{L}/u.test(values.word) && `Write the word in ${pack.name}.`],
      [word, found?.own && 'You have already added this word.'],
      [translation, !values.translation && 'Write what it means.'],
      [sentence, !values.sentence && values.sentenceTranslation && `Write the sentence in ${pack.name} too, or clear its English.`],
      [sentenceTranslation, values.sentence && !values.sentenceTranslation && 'Write what the sentence means, or clear the sentence.'],
    ].filter(([, text]) => text);
    if (problems.length) {
      problems.reverse().forEach(([at, text]) => at.fail(text));
      more.open ||= problems.some(([at]) => at === sentence || at === sentenceTranslation);
      problems.at(-1)[0].input.focus();
      return;
    }
    store.saveOwn(pack.id, values, id);
    announce(`Saved ${values.word}`);
    go('own');
  };
  const remove = async () => {
    const sure = await confirmAction({
      title: `Delete “${item.word}”?`, text: 'Its review history is deleted too. This cannot be undone.', action: 'Delete word',
    });
    if (!sure) return;
    store.deleteOwn(pack.id, id);
    announce(`Deleted ${item.word}`);
    go('own');
  };

  const more = el('details', { open: Boolean(item?.sentence) },
    el('summary', {}, 'Add a sentence (optional)'),
    el('div', { class: 'stack' },
      el('p', { class: 'muted' }, 'With a sentence, the word also appears in listening and fill-in questions.'),
      sentence.node, sentenceTranslation.node));
  refresh();
  return [
    hero(heading(item ? 'Edit your word' : 'Add a word', { class: 'display display-s' }),
      el('p', {}, pack.hasArticles ? 'Include the article with a noun. Nobody checks these, so look it up if you are unsure.'
        : 'Nobody checks these, so look it up if you are unsure.')),
    el('form', {
      class: 'own-form',
      novalidate: true,
      onsubmit: (event) => { event.preventDefault(); save(); },
    },
    pack.newScript ? el('p', { class: 'muted' }, `You need a ${pack.name} keyboard on your phone to type the word.`) : null,
    word.node, help, double, translation.node, more,
    item ? button('Delete this word', remove, { class: 'quiet danger-text' }) : null,
    actions(el('button', { type: 'submit', class: 'primary' }, item ? 'Save changes' : 'Save word'))),
  ];
}
