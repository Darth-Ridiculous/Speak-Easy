import * as quiz from '../quiz.js';
import * as store from '../store.js';
import {
  el, target, button, announce, posLabel, sentenceBlock, trapCallout, verbTable, display, playButtons, autoplay,
  actions, gapSlot,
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
          b.append(el('span', { class: 'mark' }, 'Correct answer'));
        } else if (b === node) {
          b.classList.add('is-wrong');
          b.append(el('span', { class: 'mark' }, 'Your answer'));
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

/**
 * A word question as { hero, body }: what is asked goes in the flood at the top, the
 * answers below it. Calls onAnswer({ correct, note }) exactly once.
 */
export function questionView(pack, question, onAnswer) {
  const { type, card, options } = question;
  const chosen = (correct) => onAnswer({ correct, note: '' });
  const word = (text) => target(pack, 'span', text);

  if (type === 'typed') {
    return {
      hero: [display(null, card.translation), el('p', {}, posLabel(card))],
      body: typedForm(pack, `Type it in ${pack.name}`, (text) => quiz.checkTyped(text, card, pack), onAnswer),
    };
  }

  if (type === 'cloze' || type === 'mc-cloze') {
    const [before, after] = quiz.splitCloze(card);
    const gap = gapSlot();
    // The right word drops into the sentence once the question is answered.
    const fill = (result) => {
      gap.fill(card.cloze);
      onAnswer(result);
    };
    return {
      hero: [
        target(pack, 'p', [before, gap.node, after], { class: 'display display-s' }),
        el('p', {}, card.sentenceTranslation),
      ],
      body: [
        el('p', {}, 'Missing word: ', el('strong', {}, card.translation)),
        type === 'cloze'
          ? typedForm(pack, 'Type the missing word', (text) => quiz.checkCloze(text, card, pack), fill)
          // Lower case, so a capital letter does not give away the start of the sentence.
          : optionsView(options.map((o) => ({
            label: word(o.cloze.toLocaleLowerCase(pack.id)), correct: o.id === card.id,
          })), (correct) => fill({ correct, note: '' })),
      ],
    };
  }

  const meaning = type === 'mc-meaning';
  return {
    hero: [
      meaning ? display(pack, card.word) : display(null, card.translation),
      meaning ? playButtons(pack, card.word) : null,
      el('p', {}, meaning ? 'What does it mean?' : `Which is the ${pack.name} word?`),
    ],
    body: optionsView(options.map((o) => ({
      label: meaning ? o.translation : word(o.word), correct: o.id === card.id,
    })), chosen),
  };
}

/** The result panel and the button that moves on. */
export function verdictView({
  result, spoken, body, extra = null, nextLabel, onNext,
}) {
  const verdict = result.correct ? 'Correct' : 'Not quite';
  announce([verdict, result.note, `Answer: ${spoken}`].filter(Boolean).join('. '));
  const next = button(nextLabel, onNext, { class: 'primary' });
  // Once the result is in the page, put keyboard users on the next step.
  requestAnimationFrame(() => next.focus({ preventScroll: true }));
  return el('div', { class: 'stack verdict' },
    el('h2', { class: result.correct ? 'is-correct' : 'is-wrong' }, verdict),
    result.note ? el('p', {}, result.note) : null,
    body,
    extra,
    actions(next));
}

/** Lets the learner collect cards that look wrong; Settings lists them. */
export function flagButton(card) {
  if (card.own) return null; // they can edit it themselves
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
  autoplay(pack, card.word);
  return verdictView({
    result,
    spoken: `${card.word}, ${card.translation}`,
    body: [
      el('div', {},
        target(pack, 'p', card.stressed || card.word, { class: 'answer' }),
        el('p', {}, [card.romanization, card.translation].filter(Boolean).join(', ')),
        playButtons(pack, card.word)),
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
