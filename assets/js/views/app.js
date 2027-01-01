// Views and hash router.
import * as store from '../store.js';
import { loadPacks } from '../packs.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { todayStr } from '../util.js';
import {
  el, target, button, heading, announce, posLabel, sentenceBlock, trapCallout, wordBlock, verbTable,
} from './dom.js';
import { questionView, feedbackView, flagButton } from './question.js';
import { backupReminder } from './backup.js';
import {
  leavePractice, practiceLinks, alphabetPanel,
  verbsView, alphabetView, topicsView, trickyView, progressView,
} from './practice.js';
import { settingsView } from './settings.js';

let packs = [];
let failed = [];
let loadError = false;

// In-progress activities. Each is dropped when the user leaves its view.
let pop = null; // { langId, cardId }
let review = null; // { langId, queue, position, correct, missed }
let placement = null; // { langId, band, cards, position, correct }

const PRACTICE_VIEWS = {
  verbs: verbsView, alphabet: alphabetView, topics: topicsView, tricky: trickyView, progress: progressView,
};

const packById = (id) => packs.find((p) => p.id === id);
const activePack = () => packById(store.getState().settings.active);
const routeName = () => location.hash.replace(/^#\//, '') || 'home';

/* ---------- Shell ---------- */

// White text needs a 4.5:1 contrast ratio on the accent to use it as a fill.
function whiteReadableOn(hex) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const full = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5;
}

function applyAccent(pack) {
  const root = document.documentElement;
  if (pack?.accent && CSS.supports('color', pack.accent)) {
    root.style.setProperty('--accent', pack.accent);
    root.toggleAttribute('data-accent-fill', false);
    if (!whiteReadableOn(pack.accent)) root.setAttribute('data-accent-fill', 'off');
  } else {
    root.style.removeProperty('--accent');
    root.removeAttribute('data-accent-fill');
  }
}

function showNotice() {
  const notice = document.getElementById('notice');
  const text = store.getStorageWarning();
  notice.textContent = text;
  notice.hidden = !text;
}

function show(nodes) {
  const view = document.getElementById('view');
  view.replaceChildren(...[nodes].flat().filter(Boolean));
  view.querySelector('h1')?.focus();
  window.scrollTo(0, 0);
}

function go(name) {
  if (routeName() === name) render();
  else location.hash = `#/${name}`;
}

function redirect(name) {
  history.replaceState(null, '', `#/${name}`);
  render();
}

const context = (pack) => ({
  pack, go, render, startReview: (queue) => startReview(pack, queue),
});

export function render() {
  const nav = document.getElementById('nav');
  const { settings } = store.getState();
  const name = routeName();

  if (name !== 'pop') pop = null;
  if (name !== 'review') review = null;
  if (name !== 'placement') placement = null;
  leavePractice(name);

  if (loadError || packs.length === 0) {
    nav.hidden = true;
    applyAccent(null);
    show(loadErrorView());
    showNotice();
    return;
  }

  if (!settings.primary) {
    nav.hidden = true;
    applyAccent(null);
    show(onboardingView());
    showNotice();
    return;
  }

  nav.hidden = false;
  for (const link of nav.querySelectorAll('a')) {
    if (link.dataset.route === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  // A pack that has been removed from the index should not strand the user.
  if (!activePack() && !failed.includes(settings.active)) {
    settings.active = (packById(settings.primary) || packs[0]).id;
    store.save();
  }
  const pack = activePack();
  applyAccent(pack);

  if (name === 'settings') {
    // Settings must stay reachable to change the primary language.
    show(settingsView(packs, render));
  } else if (!pack) {
    show(missingPackView());
  } else if (!store.langProgress(pack.id).placementDone) {
    if (name !== 'placement') {
      redirect('placement');
      return;
    }
    show(placementView(pack));
  } else if (name === 'learn') {
    show(learnView(pack));
  } else if (name === 'review') {
    show(reviewView(pack));
  } else if (name === 'pop') {
    const view = popView(pack);
    if (!view) {
      redirect('home');
      return;
    }
    show(view);
  } else if (Object.hasOwn(PRACTICE_VIEWS, name)) {
    const view = PRACTICE_VIEWS[name](context(pack));
    if (!view) {
      redirect('home');
      return;
    }
    show(view);
  } else if (name === 'home') {
    show(homeView(pack));
  } else {
    redirect('home');
    return;
  }
  showNotice();
}

/* ---------- Loading ---------- */

async function load() {
  try {
    const result = await loadPacks();
    packs = result.packs;
    failed = result.failed;
    loadError = false;
  } catch (error) {
    console.warn(error);
    loadError = true;
  }
}

async function retry(event) {
  event.currentTarget.disabled = true;
  announce('Loading');
  await load();
  render();
  if (loadError || failed.length) announce('Words could not be loaded. Check your connection and retry.');
}

function loadErrorView() {
  return [
    heading('Words did not load'),
    el('p', {}, 'The word lists could not be downloaded. Check your connection, then try again.'),
    button('Retry', retry, { class: 'primary' }),
  ];
}

function failedNotice() {
  if (failed.length === 0) return null;
  return el('div', { class: 'panel stack' },
    el('p', {}, `Some word lists did not load (${failed.join(', ')}). Check your connection, then try again.`),
    button('Retry', retry));
}

function missingPackView() {
  return [
    heading('Words did not load'),
    switcher(),
    failedNotice(),
  ];
}

export async function start() {
  await load();

  // Pop quiz on launch.
  const { settings } = store.getState();
  let initial = routeName() === 'pop' ? 'home' : routeName();
  if (!loadError && settings.primary && preparePop()) initial = 'pop';
  history.replaceState(null, '', `#/${initial}`);

  window.addEventListener('hashchange', render);
  render();

  // Phones often resume an app instead of relaunching it.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (routeName() === 'home') {
      if (hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000 && preparePop()) go('pop');
      else render();
    }
  });
}

/* ---------- Onboarding and language switching ---------- */

function onboardingView() {
  const choices = packs.map((pack, i) => {
    const radio = el('input', { type: 'radio', name: 'primary', value: pack.id, checked: i === 0 });
    return el('label', { class: 'choice' }, radio,
      el('span', {}, `${pack.name} (`, target(pack, 'span', pack.nativeName), ')',
        pack.variant ? ` · ${pack.variant}` : ''));
  });

  const form = el('form', {
    onsubmit: (event) => {
      event.preventDefault();
      const id = new FormData(form).get('primary');
      const { settings } = store.getState();
      settings.primary = id;
      settings.active = id;
      store.save();
      go('home');
    },
  },
  el('fieldset', { class: 'panel' }, el('legend', {}, 'Primary language'), choices),
  el('button', { type: 'submit', class: 'primary' }, 'Start learning'));

  return [
    heading('Choose your main language'),
    el('p', {}, 'Your main language gets 5 new words a day and the others get 2. You can change this in Settings.'),
    form,
    failedNotice(),
  ];
}

function switcher() {
  const { active } = store.getState().settings;
  return el('div', { class: 'switcher', role: 'group', 'aria-label': 'Language' },
    packs.map((pack) => button(pack.name, () => {
      if (pack.id === store.getState().settings.active) return;
      store.getState().settings.active = pack.id;
      store.save();
      placement = null;
      go('home');
      announce(`${pack.name} selected`);
    }, { 'aria-pressed': String(pack.id === active) })));
}

/* ---------- Home ---------- */

function homeView(pack) {
  const progress = store.langProgress(pack.id);
  const today = todayStr();
  const due = srs.dueCards(pack, progress.cards, today).length;
  const learned = srs.learnedCards(pack, progress.cards).length;
  const remaining = store.newRemaining(pack.id);
  const hasNew = srs.nextNewCard(pack, progress.cards, progress.topic) !== null;
  const streak = store.currentStreak();
  const lettersLeft = Boolean(pack.alphabet) && quiz.nextLetters(pack, progress.letters).length > 0;

  let newText;
  if (!hasNew) newText = 'You have added every word in this list. Keep reviewing.';
  else if (remaining > 0) newText = `New words left today: ${remaining}`;
  else if (store.quotaFor(pack.id) === 0) newText = 'New words are turned off. Raise the daily number in Settings.';
  else newText = 'Today’s new words are done. Come back tomorrow.';

  let reviewText = `Reviews due: ${due}`;
  if (due === 0) {
    reviewText = hasNew && remaining > 0
      ? 'Nothing to review. Learn a new word or come back tomorrow.'
      : 'Nothing to review. Come back tomorrow.';
  }

  return [
    heading(`${pack.name} practice`),
    switcher(),
    el('p', {}, `Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`),
    backupReminder(render),
    alphabetPanel(context(pack)),
    el('section', { class: 'panel panel-accent stack' },
      el('p', {}, reviewText),
      due > 0 ? button('Review', () => go('review'), { class: 'primary' }) : null),
    el('section', { class: 'panel stack' },
      el('p', {}, newText),
      hasNew && remaining > 0
        ? button('Learn new word', () => go('learn'), { class: due > 0 || lettersLeft ? '' : 'primary' })
        : null),
    el('div', {},
      el('p', { class: 'muted' }, `Learned ${learned} of ${pack.cards.length} words`),
      el('progress', { max: pack.cards.length, value: learned, 'aria-label': 'Words learned' })),
    practiceLinks(context(pack)),
    failedNotice(),
  ];
}

/* ---------- Placement ---------- */

function placementView(pack) {
  if (placement && placement.langId === pack.id) return placementQuestion(pack);
  return [
    heading(`Starting ${pack.name}`),
    switcher(),
    el('p', {}, 'Already know some words? A short quiz finds where to begin.'),
    button('Find my level', () => {
      placement = {
        langId: pack.id, band: 0, cards: quiz.sampleBand(pack, 0), position: 0, correct: 0,
      };
      render();
    }, { class: 'primary' }),
    button('Start from the beginning', () => {
      const progress = store.langProgress(pack.id);
      progress.placementDone = true;
      store.save();
      go('home');
    }),
  ];
}

function placementQuestion(pack) {
  const state = placement;
  const card = state.cards[state.position];
  const question = quiz.makeQuestion(pack, card, 'mc-meaning');

  const answer = (correct) => {
    if (placement !== state) return;
    store.recordActivity();
    store.save();
    if (correct) state.correct += 1;
    state.position += 1;
    if (state.position < state.cards.length) {
      render();
      return;
    }
    const passed = quiz.bandPassed(state.correct, state.cards.length);
    if (passed && state.band + 1 < quiz.bandCount(pack)) {
      state.band += 1;
      state.cards = quiz.sampleBand(pack, state.band);
      state.position = 0;
      state.correct = 0;
      render();
      return;
    }
    finishPlacement(pack, state.band + (passed ? 1 : 0));
  };

  // Placement moves straight on, without showing feedback.
  return [
    heading('Find your level'),
    el('p', { class: 'muted' },
      `Level ${state.band + 1}, question ${state.position + 1} of ${state.cards.length}`),
    questionView(pack, question, (result) => answer(result.correct)),
    button('I don’t know', () => answer(false)),
  ];
}

function finishPlacement(pack, passedBands) {
  const progress = store.langProgress(pack.id);
  const today = todayStr();
  const end = Math.min(pack.cards.length, passedBands * pack.bandSize);
  for (const card of pack.cards.slice(0, end)) {
    if (!Object.hasOwn(progress.cards, card.id)) progress.cards[card.id] = srs.placedEntry(today);
  }
  progress.placementDone = true;
  store.save();
  placement = null;

  show([
    heading('Your starting point'),
    el('p', {}, end > 0
      ? `${end} words are marked as known. They will come back for review now and then.`
      : 'You will start with the first words.'),
    button('Go to Home', () => go('home'), { class: 'primary' }),
  ]);
}

/* ---------- Learn ---------- */

function learnView(pack) {
  const progress = store.langProgress(pack.id);
  const card = srs.nextNewCard(pack, progress.cards, progress.topic);
  const title = heading('New word');

  if (!card || store.newRemaining(pack.id) === 0) {
    let text = 'Today’s new words are done. Review what is due or come back tomorrow.';
    if (!card) text = 'You have added every word in this list. Keep reviewing.';
    else if (store.quotaFor(pack.id) === 0) text = 'New words are turned off. Raise the daily number in Settings.';
    return [title, el('p', {}, text), button('Go to Home', () => go('home'), { class: 'primary' })];
  }

  const add = button('Add to my words', () => {
    add.disabled = true;
    if (Object.hasOwn(progress.cards, card.id)) return;
    progress.cards[card.id] = srs.newEntry(todayStr());
    store.countNewWord(pack.id);
    store.recordActivity();
    store.save();
    render();
    announce(`Added ${card.word}`);
  }, { class: 'primary' });

  return [
    title,
    el('article', { class: 'panel panel-accent stack' },
      wordBlock(pack, card),
      el('p', { class: 'translation' }, card.translation),
      el('p', { class: 'chip' }, posLabel(card)),
      sentenceBlock(pack, card),
      trapCallout(card),
      verbTable(pack, card)),
    add,
    el('p', { class: 'muted' }, `New words left today: ${store.newRemaining(pack.id)}`),
    flagButton(card),
  ];
}

/* ---------- Answering ---------- */

/**
 * A question followed by its feedback. A card quizzed before it is due only
 * moves in the schedule if the answer is wrong.
 */
function gradedQuestion(pack, card, nextLabel, onResult, onNext) {
  const progress = store.langProgress(pack.id);
  const entry = progress.cards[card.id];
  const type = quiz.questionType(card, entry.box, store.typedModeFor(pack));
  const holder = el('div', { class: 'stack' });

  holder.append(questionView(pack, quiz.makeQuestion(pack, card, type), (result) => {
    const today = todayStr();
    const due = srs.isDue(entry, today);
    if (due) store.logReview(pack.id, result.correct);
    if (due || !result.correct) srs.grade(entry, result.correct, today);
    store.recordActivity();
    store.save();
    showNotice();
    onResult(result);
    holder.append(feedbackView(pack, card, result, nextLabel, onNext));
  }));
  return holder;
}

/* ---------- Pop quiz ---------- */

function preparePop() {
  const pack = activePack();
  if (!pack) return false;
  const progress = store.langProgress(pack.id);
  if (!progress.placementDone) return false;
  const card = srs.dueCards(pack, progress.cards, todayStr())[0]
    || srs.latestLearned(pack, progress.cards);
  if (!card) return false;
  pop = { langId: pack.id, cardId: card.id };
  return true;
}

function popView(pack) {
  const card = pop && pop.langId === pack.id ? pack.byId.get(pop.cardId) : null;
  if (!card || !store.langProgress(pack.id).cards[card.id]) return null;

  const skip = button('Skip question', () => go('home'));
  return [
    heading('Pop quiz'),
    el('p', { class: 'muted' }, pack.name),
    gradedQuestion(pack, card, 'Continue to Home', () => { skip.hidden = true; }, () => go('home')),
    skip,
  ];
}

/* ---------- Review ---------- */

// The queue is built once, so a missed card is not asked again in this session.
const newReview = (pack, queue) => ({
  langId: pack.id, queue, position: 0, correct: 0, missed: [],
});

function startReview(pack, queue) {
  review = newReview(pack, queue);
  go('review');
}

function reviewView(pack) {
  if (!review || review.langId !== pack.id) {
    const { cards } = store.langProgress(pack.id);
    review = newReview(pack, srs.dueCards(pack, cards, todayStr()));
  }
  const session = review;

  if (session.queue.length === 0) {
    return [
      heading('Review'),
      el('p', {}, 'Nothing to review. Learn a new word or come back tomorrow.'),
      button('Go to Home', () => go('home'), { class: 'primary' }),
    ];
  }
  if (session.position >= session.queue.length) return summaryView(pack, session);

  const card = session.queue[session.position];
  const last = session.position === session.queue.length - 1;
  return [
    heading('Review'),
    el('p', { class: 'muted' }, `${pack.name} · ${session.position + 1} of ${session.queue.length}`),
    gradedQuestion(
      pack,
      card,
      last ? 'See summary' : 'Next',
      (result) => {
        if (result.correct) session.correct += 1;
        else session.missed.push(card);
      },
      () => {
        session.position += 1;
        render();
      },
    ),
  ];
}

function summaryView(pack, session) {
  return [
    heading('Review done'),
    el('p', {}, `${session.correct} of ${session.queue.length} correct.`),
    session.missed.length
      ? el('section', { class: 'panel stack' },
        el('h2', {}, 'To practice again'),
        el('ul', {}, session.missed.map((card) => el('li', {},
          target(pack, 'strong', card.word), ` · ${card.translation}`))))
      : null,
    button('Go to Home', () => go('home'), { class: 'primary' }),
  ];
}
