// The two steps every lesson is made of: meeting a new word and answering a question.
import * as store from '../store.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { todayStr } from '../util.js';
import {
  el, button, heading, announce, posLabel, sentenceBlock, trapCallout, verbTable, hero, actions, wordHero, autoplay,
} from './dom.js';
import { questionView, feedbackView } from './question.js';
import { reportWord } from './report.js';

/** Shows a storage problem above the page, if there is one. */
export function showNotice() {
  const notice = document.getElementById('notice');
  notice.textContent = store.getStorageWarning();
  notice.hidden = !notice.textContent;
}

/** A word seen for the first time. Calls onAdded() once it is in the learner's words. */
export function newWordStep(pack, card, { title, onAdded }) {
  const { cards } = store.langProgress(pack.id);
  const add = button('Got it, next', () => {
    add.disabled = true;
    if (Object.hasOwn(cards, card.id)) return;
    cards[card.id] = srs.newEntry(todayStr());
    store.countNewWord(pack.id);
    store.recordActivity();
    store.save();
    onAdded();
    announce(`Added ${card.word}`);
  }, { class: 'primary' });

  autoplay(pack, card.word);
  return [
    wordHero(pack, card, title),
    el('article', { class: 'stack' },
      el('div', {},
        el('p', { class: 'answer' }, card.translation),
        el('p', { class: 'muted' }, posLabel(card))),
      sentenceBlock(pack, card),
      trapCallout(card),
      verbTable(pack, card)),
    reportWord(pack, card),
    actions(el('p', { class: 'muted' }, 'Say it aloud, then go on. It comes back as a question.'), add),
  ];
}

/**
 * A question followed by its feedback. A card quizzed before it is due only
 * moves in the schedule if the answer is wrong.
 */
export function gradedQuestion(pack, card, {
  title, nextLabel, onResult, onNext,
}) {
  const entry = store.langProgress(pack.id).cards[card.id];
  const type = quiz.questionType(card, entry.box, store.typedModeFor(pack));
  const holder = el('div', { class: 'stack' });

  const view = questionView(pack, quiz.makeQuestion(pack, card, type), (result) => {
    const today = todayStr();
    const due = srs.isDue(entry, today);
    if (due) store.logReview(pack.id, result.correct);
    if (due || !result.correct) srs.grade(entry, result.correct, today);
    store.recordActivity();
    store.save();
    showNotice();
    onResult(result);
    holder.append(feedbackView(pack, card, result, nextLabel, onNext));
  });
  holder.append(...[view.body].flat());
  return [hero(heading(title), view.hero), holder];
}
