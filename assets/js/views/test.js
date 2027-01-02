// Skill test: turn English sentences into the language, half aloud and half in writing.
// It never changes the review schedule, because a sentence can be right in several ways.
import * as store from '../store.js';
import { bestVerdict, judgeTranslation, testSession } from '../spoken.js';
import { sentenceKey } from '../weak.js';
import { speakStep } from './speak.js';
import { typedForm } from './question.js';
import {
  el, target, button, hero, heading, statement, display, actions, announce, playButtons, showResult,
} from './dom.js';

let session = null; // { langId, items, position, answers: [{ item, right }] }

export function leaveTest(route) {
  if (route !== 'test') session = null;
}

export function testView(ctx) {
  const { pack, go, render } = ctx;
  if (!session || session.langId !== pack.id) {
    // Languages in another script need an extra keyboard, so writing follows that setting.
    const items = testSession(pack, store.langProgress(pack.id).cards, store.typedModeFor(pack) !== 'off');
    if (items.length === 0) return null;
    session = { langId: pack.id, items, position: 0, answers: [] };
  }
  if (session.position >= session.items.length) return resultView(pack, go, render);

  const item = session.items[session.position];
  const title = `Skill test, ${session.position + 1} of ${session.items.length}`;
  const onMove = (right) => {
    session.answers.push({ item, right });
    session.position += 1;
    if (session.position === session.items.length) store.saveTest(pack.id, score());
    render();
  };
  return item.kind === 'translate'
    ? speakStep(ctx, item, { title, onMove, test: true })
    : writeStep(pack, item, title, (right) => {
      store.noteSaid(pack.id, sentenceKey(item.card), right);
      store.save();
      onMove(right);
    });
}

function score() {
  const of = (kind) => session.answers.filter((a) => a.item.kind === kind);
  const right = (list) => list.filter((a) => a.right).length;
  return {
    spoken: right(of('translate')),
    spokenOf: of('translate').length,
    written: right(of('write')),
    writtenOf: of('write').length,
  };
}

function writeStep(pack, { card }, title, onMove) {
  const holder = el('div', { class: 'stack' });
  const giveUp = button('I don’t know', () => finish('wrong'), { class: 'quiet' });
  const finish = (outcome) => {
    const right = outcome === 'right';
    giveUp.remove();
    const verdict = { right: 'Correct', close: 'Close', wrong: 'Not quite' }[outcome];
    announce(`${verdict}. Answer: ${card.sentence}`);
    const next = button('Next', () => onMove(right), { class: 'primary' });
    const title = el('h2', { class: right ? 'is-correct' : 'is-wrong' }, verdict);
    const answer = el('div', {}, target(pack, 'p', card.sentence, { class: 'answer' }), playButtons(pack, card.sentence, 'sentence'));
    holder.append(
      title,
      answer,
      right ? '' : el('div', {},
        el('p', { class: 'muted' }, 'A sentence can often be said in more than one way.'),
        button('Mine is right too', () => onMove(true), { class: 'quiet' })),
      actions(next),
    );
    showResult(next, title, answer);
  };
  holder.append(typedForm(pack, `Write it in ${pack.name}`,
    (text) => bestVerdict(pack, card, (sentence) => judgeTranslation(text, sentence, pack.id)), finish), giveUp);
  return [hero(heading(title), display(null, card.sentenceTranslation)), holder];
}

function resultView(pack, go, render) {
  const { spoken, spokenOf, written, writtenOf } = score();
  const missed = session.answers.filter((a) => !a.right);
  const parts = [
    spokenOf ? `Speaking: ${spoken} of ${spokenOf}.` : '',
    writtenOf ? `Writing: ${written} of ${writtenOf}.` : '',
  ];
  return [
    statement(`${spoken + written} of ${spokenOf + writtenOf} right`, el('p', {}, parts.filter(Boolean).join(' '))),
    missed.length
      ? el('ul', { class: 'words' }, missed.map(({ item: { card } }) => el('li', {},
        target(pack, 'strong', card.sentence), el('span', {}, card.sentenceTranslation))))
      : null,
    button('Take another test', () => { session = null; render(); }),
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}
