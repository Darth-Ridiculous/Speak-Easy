// The two steps every lesson is made of: meeting a new word and answering a question.
import * as store from '../store.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { coreCards } from '../goals.js';
import { todayStr } from '../util.js';
import {
  el, target, button, heading, announce, posLabel, sentenceBlock, trapCallout, verbTable, hero, actions, wordHero, autoplay,
} from './dom.js';
import { questionView, feedbackView } from './question.js';
import { reportWord } from './report.js';

/** Shows a storage problem above the page, if there is one. */
export function showNotice() {
  const notice = document.getElementById('notice');
  notice.textContent = store.getStorageWarning();
  notice.hidden = !notice.textContent;
}

const KNOWN_LONGEST = 28; // days before a word the learner says they know is checked
const DOUBLE_TAP = 500; // ms
let knownAt = -DOUBLE_TAP;

/** Under the hero of the screen that followed, until the learner answers or moves on. */
function offerUndo(pack, card, undo) {
  document.querySelector('#view .hero').after(el('div', { class: 'note undo' },
    el('p', {}, target(pack, 'strong', card.word), ' comes back in 1 to 4 weeks.'),
    button('Undo', undo, { class: 'quiet' })));
}

/**
 * A word seen for the first time. Calls onAdded() once it is in the learner's words, or
 * onKnown() if they knew it already: it is not taught, and leaves room for another today.
 * onKnown() shows what comes next and returns a function that brings this word back.
 */
export function newWordStep(pack, card, { title, onAdded, onKnown }) {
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
  // Everyone goes through the basics, so those cannot be skipped.
  const known = coreCards(pack).includes(card) ? null : button('I already know this', () => {
    // The next word's button appears in the same place, so a double tap would skip a word unseen.
    if (performance.now() - knownAt < DOUBLE_TAP) return;
    knownAt = performance.now();
    known.disabled = true;
    if (Object.hasOwn(cards, card.id)) return;
    cards[card.id] = srs.placedEntry(todayStr(), KNOWN_LONGEST);
    store.recordActivity();
    store.save();
    const bringBack = onKnown();
    offerUndo(pack, card, () => {
      delete cards[card.id];
      store.save();
      bringBack();
      announce(`${card.word} is a new word again`);
    });
    announce(`${card.word} comes back in 1 to 4 weeks. You can undo this.`);
  }, { class: 'quiet' });

  autoplay(pack, card.word);
  return [
    wordHero(pack, card, title),
    el('article', { class: 'stack' },
      el('div', {},
        el('p', { class: 'answer' }, card.translation),
        el('p', { class: 'muted' }, posLabel(card))),
      known, // up here, where the bar at the bottom does not cover it
      sentenceBlock(pack, card),
      trapCallout(card),
      verbTable(pack, card)),
    reportWord(pack, card),
    actions(el('p', { class: 'muted' }, 'Say it aloud, then go on. It comes back as a question.'), add),
  ];
}

/** The way out of a screen that stays empty until more words are learned. */
export function learnAction({ pack, go }) {
  const ready = store.newRemaining(pack.id) > 0 && srs.nextNewCard(pack, store.langProgress(pack.id));
  return actions(ready
    ? button('Learn a new word', () => go('learn'), { class: 'primary' })
    : button('Go to Home', () => go('home'), { class: 'primary' }));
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
    document.querySelector('#view .undo')?.remove(); // it would bring this question back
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
