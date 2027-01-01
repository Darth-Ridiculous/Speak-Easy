import * as quiz from '../quiz.js';
import * as store from '../store.js';
import {
  el, target, button, announce, posLabel, sentenceBlock, trapCallout, wordBlock, verbTable,
} from './dom.js';

/** Answer buttons. options: [{ label, correct }]. Calls onAnswer(correct) exactly once. */
export function optionsView(options, onAnswer) {
  let answered = false;
  const buttons = options.map(({ label, correct }) => {
    const node = button(label, () => {
      if (answered) return;
      answered = true;
      buttons.forEach((b, i) => {
        b.disabled = true;
        if (options[i].correct) {
          b.classList.add('is-correct');
          b.append(' (correct answer)');
        } else if (b === node) {
          b.classList.add('is-wrong');
          b.append(' (your answer)');
        }
      });
      onAnswer(correct);
    });
    return node;
  });
  return el('div', { class: 'options', role: 'group', 'aria-label': 'Answers' }, buttons);
}

/** A text answer. check(text) returns { correct, note }. Calls onAnswer(result) exactly once. */
export function typedForm(pack, label, check, onAnswer) {
  const input = el('input', {
    type: 'text',
    lang: pack.id,
    dir: pack.dir,
    autocapitalize: 'off',
    autocomplete: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: 'done',
  });
  const hint = el('p', { class: 'muted', role: 'status' });
  const submit = el('button', { type: 'submit', class: 'primary' }, 'Check answer');
  let answered = false;

  return el('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      if (answered) return;
      if (!input.value.trim()) {
        hint.textContent = 'Type an answer first.';
        input.focus();
        return;
      }
      answered = true;
      hint.textContent = '';
      input.readOnly = true;
      submit.disabled = true;
      onAnswer(check(input.value));
    },
  }, el('label', {}, label, input), hint, submit);
}

/** Renders a word question; calls onAnswer({ correct, note }) exactly once. */
export function questionView(pack, question, onAnswer) {
  const { type, card, options } = question;
  const chosen = (correct) => onAnswer({ correct, note: '' });
  const word = (text) => target(pack, 'span', text);

  if (type === 'typed') {
    return el('div', { class: 'stack' },
      el('p', { class: 'word' }, card.translation),
      el('p', { class: 'chip' }, posLabel(card)),
      typedForm(pack, `Type it in ${pack.name}`, (text) => quiz.checkTyped(text, card, pack), onAnswer));
  }

  if (type === 'cloze' || type === 'mc-cloze') {
    const [before, after] = quiz.splitCloze(card);
    return el('div', { class: 'stack' },
      el('p', { class: 'muted' }, 'Fill the gap.'),
      target(pack, 'p', [
        before,
        el('span', { 'aria-hidden': 'true' }, '_____'),
        el('span', { class: 'sr-only', lang: 'en' }, ' blank '),
        after,
      ], { class: 'translation' }),
      el('p', { class: 'muted' }, card.sentenceTranslation),
      el('p', { class: 'chip' }, `${card.translation} · ${posLabel(card)}`),
      type === 'cloze'
        ? typedForm(pack, 'Type the missing word', (text) => quiz.checkCloze(text, card, pack), onAnswer)
        // Lower case, so a capital letter does not give away the start of the sentence.
        : optionsView(options.map((o) => ({
          label: word(o.cloze.toLocaleLowerCase(pack.id)), correct: o.id === card.id,
        })), chosen));
  }

  const meaning = type === 'mc-meaning';
  return el('div', { class: 'stack' },
    el('p', { class: 'muted' }, meaning ? 'What does this mean?' : `How do you say this in ${pack.name}?`),
    meaning
      ? target(pack, 'p', card.word, { class: 'word' })
      : el('p', { class: 'word' }, card.translation),
    el('p', { class: 'chip' }, posLabel(card)),
    optionsView(options.map((o) => ({
      label: meaning ? o.translation : word(o.word), correct: o.id === card.id,
    })), chosen));
}

/** The result panel and the button that moves on. */
export function verdictView({
  result, spoken, body, extra = null, nextLabel, onNext,
}) {
  const verdict = result.correct ? 'Correct' : 'Not quite';
  announce([verdict, result.note, `Answer: ${spoken}`].filter(Boolean).join('. '));
  const next = button(nextLabel, onNext, { class: 'primary' });
  // Once the panel is in the page, put keyboard users on the next step.
  requestAnimationFrame(() => next.focus());
  return el('div', { class: 'stack' },
    el('div', { class: `panel stack feedback ${result.correct ? 'is-correct' : 'is-wrong'}` },
      el('h2', {}, verdict),
      result.note ? el('p', {}, result.note) : null,
      body),
    next,
    extra);
}

/** Lets the learner collect cards that look wrong; Settings lists them. */
export function flagButton(card) {
  const label = () => (store.isFlagged(card.id) ? 'Remove flag' : 'Flag a mistake in this card');
  const node = button(label(), () => {
    store.toggleFlag(card.id);
    node.textContent = label();
    announce(store.isFlagged(card.id) ? 'Flagged. See Settings for the list.' : 'Flag removed');
  }, { class: 'quiet' });
  return node;
}

export function feedbackView(pack, card, result, nextLabel, onNext) {
  const { hook } = store.langProgress(pack.id).cards[card.id] || {};
  return verdictView({
    result,
    spoken: `${card.word}, ${card.translation}`,
    body: [
      wordBlock(pack, card),
      el('p', {}, card.translation),
      sentenceBlock(pack, card),
      hook ? el('p', {}, el('strong', {}, 'Your hook: '), hook) : null,
      trapCallout(card),
      verbTable(pack, card),
    ],
    extra: flagButton(card),
    nextLabel,
    onNext,
  });
}
