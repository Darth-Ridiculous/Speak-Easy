// Listening test: understand a sentence by ear, or write down what was said.
// Like the skill test, it never changes the review schedule.
import * as store from '../store.js';
import { canSpeak, speak } from '../speech.js';
import { judgeTranslation, listenSession } from '../spoken.js';
import { optionsView, typedForm } from './question.js';
import {
  el, target, button, hero, heading, statement, actions, announce, playButtons, showResult,
} from './dom.js';

let session = null; // { langId, items, position, answers: [{ card, right }] }

export function leaveListen(route) {
  if (route !== 'listen') session = null;
}

export function listenView(ctx) {
  const { pack, go, render } = ctx;
  if (!canSpeak(pack)) {
    return [
      statement('No voice for this language', el('p', {}, `This device has no ${pack.name} voice. Add one in its settings, under text to speech, then come back.`)),
      actions(button('Go to Home', () => go('home'), { class: 'primary' })),
    ];
  }
  if (!session || session.langId !== pack.id) {
    const items = listenSession(pack, store.langProgress(pack.id).cards, store.typedModeFor(pack) !== 'off');
    if (items.length === 0) return null;
    session = { langId: pack.id, items, position: 0, answers: [] };
  }
  if (session.position >= session.items.length) return resultView(pack, go, render);
  const item = session.items[session.position];
  return listenStep(pack, item, {
    title: `Listening, ${session.position + 1} of ${session.items.length}`,
    nextLabel: session.position === session.items.length - 1 ? 'See result' : 'Next',
    onAnswer: (right) => session.answers.push({ card: item.card, right }),
    onNext: () => {
      session.position += 1;
      if (session.position === session.items.length) {
        store.saveListening(pack.id, { right: rightCount(), of: session.items.length });
      }
      render();
    },
  });
}

const rightCount = () => session.answers.filter((a) => a.right).length;

/** One sentence to hear. Calls onAnswer(right) at once and onNext() when the learner moves on. */
export function listenStep(pack, { card, options }, {
  title, nextLabel, onAnswer, onNext,
}) {
  const holder = el('div', { class: 'stack' });
  const finish = (outcome) => {
    const right = outcome === 'right';
    giveUp.remove();
    store.recordActivity();
    store.save();
    onAnswer(right);
    const verdict = { right: 'Correct', close: 'Close', wrong: 'Not quite' }[outcome];
    announce(`${verdict}. Answer: ${card.sentence}`);
    const next = button(nextLabel, onNext, { class: 'primary' });
    const title = el('h2', { class: right ? 'is-correct' : 'is-wrong' }, verdict);
    const answer = el('div', {}, target(pack, 'p', card.sentence, { class: 'answer' }), el('p', { class: 'muted' }, card.sentenceTranslation));
    holder.append(title, answer, actions(next));
    showResult(next, title, answer);
  };
  const giveUp = button('I don’t know', () => finish('wrong'), { class: 'quiet' });
  holder.append(options
    ? optionsView(options.map((o) => ({ label: o.sentenceTranslation, correct: o.id === card.id })),
      (correct) => finish(correct ? 'right' : 'wrong'))
    : typedForm(pack, 'Write what you hear', (text) => judgeTranslation(text, card.sentence), finish),
  options ? '' : giveUp);

  speak(pack, card.sentence); // opening this test is asking for sound, whatever the setting
  return [
    hero(
      heading(title),
      el('p', { class: 'display display-m' }, options ? 'What does it mean?' : 'What did you hear?'),
      playButtons(pack, card.sentence, 'sentence'),
      el('p', {}, 'Hear nothing? Turn the volume up and check that an iPhone is not in silent mode.'),
    ),
    holder,
  ];
}

function resultView(pack, go, render) {
  const missed = session.answers.filter((a) => !a.right);
  return [
    statement(`${rightCount()} of ${session.items.length} understood`, el('p', {}, missed.length
      ? 'Listen to these again, slowly if it helps.' : 'You understood every sentence.')),
    missed.map(({ card }) => el('div', {},
      target(pack, 'p', card.sentence, { class: 'lead' }),
      el('p', { class: 'muted' }, card.sentenceTranslation),
      playButtons(pack, card.sentence, 'sentence'))),
    button('Take another test', () => { session = null; render(); }),
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}
