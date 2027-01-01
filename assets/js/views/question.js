import { checkTyped } from '../quiz.js';
import {
  el, target, button, announce, posLabel, sentenceBlock, trapCallout,
} from './dom.js';

/** Renders a question; calls onAnswer({ correct, note }) exactly once. */
export function questionView(pack, question, onAnswer) {
  const { type, card, options } = question;
  let answered = false;
  const finish = (result) => {
    if (answered) return;
    answered = true;
    onAnswer(result);
  };

  if (type === 'typed') return typedQuestion(pack, card, finish);

  const meaning = type === 'mc-meaning';
  const buttons = options.map((option) => {
    const node = button(
      // Only the word itself is marked as target language, not the notes added later.
      meaning ? option.translation : target(pack, 'span', option.word),
      () => {
        if (answered) return;
        const correct = option.id === card.id;
        buttons.forEach((b, i) => {
          b.disabled = true;
          if (options[i].id === card.id) {
            b.classList.add('is-correct');
            b.append(' (correct answer)');
          } else if (b === node) {
            b.classList.add('is-wrong');
            b.append(' (your answer)');
          }
        });
        finish({ correct, note: '' });
      },
    );
    return node;
  });

  return el('div', { class: 'stack' },
    el('p', { class: 'muted' }, meaning ? 'What does this mean?' : `How do you say this in ${pack.name}?`),
    meaning
      ? target(pack, 'p', card.word, { class: 'word' })
      : el('p', { class: 'word' }, card.translation),
    el('p', { class: 'chip' }, posLabel(card)),
    el('div', { class: 'options', role: 'group', 'aria-label': 'Answers' }, buttons));
}

function typedQuestion(pack, card, finish) {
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
  const check = el('button', { type: 'submit', class: 'primary' }, 'Check answer');

  const form = el('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      if (!input.value.trim()) {
        hint.textContent = 'Type an answer first.';
        input.focus();
        return;
      }
      hint.textContent = '';
      input.readOnly = true;
      check.disabled = true;
      finish(checkTyped(input.value, card, pack.id));
    },
  },
  el('label', {}, `Type it in ${pack.name}`, input),
  hint,
  check);

  return el('div', { class: 'stack' },
    el('p', { class: 'word' }, card.translation),
    el('p', { class: 'chip' }, posLabel(card)),
    form);
}

/** Feedback shown after an answer, with the button that moves on. */
export function feedbackView(pack, card, result, nextLabel, onNext) {
  const verdict = result.correct ? 'Correct' : 'Not quite';
  announce([verdict, result.note, `Answer: ${card.word}, ${card.translation}`].filter(Boolean).join('. '));

  const next = button(nextLabel, onNext, { class: 'primary' });
  const node = el('div', { class: 'stack' },
    el('div', { class: `panel stack feedback ${result.correct ? 'is-correct' : 'is-wrong'}` },
      el('h2', {}, verdict),
      result.note ? el('p', {}, result.note) : null,
      el('p', {}, target(pack, 'strong', card.word), ` · ${card.translation}`),
      sentenceBlock(pack, card),
      trapCallout(card)),
    next);
  // Once the panel is in the page, put keyboard users on the next step.
  requestAnimationFrame(() => next.focus());
  return node;
}
