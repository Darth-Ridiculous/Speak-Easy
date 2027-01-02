// Views and hash router.
import * as store from '../store.js';
import { loadPacks } from '../packs.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { stopSpeaking } from '../speech.js';
import { todayStr } from '../util.js';
import {
  el, target, button, heading, announce, posLabel, sentenceBlock, trapCallout, verbTable,
  hero, statement, actions, row, wordHero, autoplay,
} from './dom.js';
import { questionView, feedbackView, flagButton } from './question.js';
import {
  homeNote, importControl, installView, shouldAskInstall,
} from './backup.js';
import { reminderView } from './reminder.js';
import { leaveTest, testView } from './test.js';
import { leaveListen, listenView } from './listen.js';
import { leaveTalk, talkView, talksView } from './talk.js';
import { installed, protectStorage } from '../platform.js';
import {
  leavePractice, practiceRows,
  verbsView, alphabetView, topicsView, trickyView, progressView,
} from './practice.js';
import { storiesView, storyView } from './stories.js';
import { leaveSpeaking, speakView } from './speak.js';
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
  stories: storiesView, story: storyView, speak: speakView, test: testView,
  listen: listenView, talks: talksView, talk: talkView,
};

const packById = (id) => packs.find((p) => p.id === id);
const activePack = () => packById(store.getState().settings.active);
// Routes look like #/name or #/name/id.
const routeParts = () => location.hash.replace(/^#\//, '').split('/');
const routeName = () => routeParts()[0] || 'home';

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
  setTimeout(() => {
    // The phone's status bar continues the colour of the page.
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--flood').trim();
  });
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
  view.replaceChildren(...[nodes].flat(Infinity).filter(Boolean));
  view.querySelector('h1')?.focus();
  window.scrollTo(0, 0);
}

function go(name) {
  if (routeParts().join('/') === name) render();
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
  stopSpeaking();
  leaveSpeaking(name);
  leaveTest(name);
  leaveListen(name);
  leaveTalk(name, routeParts()[1]);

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
    show(shouldAskInstall()
      ? installView({ skipLabel: 'Continue in the browser', onSkip: () => { store.dismissInstall(); render(); } })
      : onboardingView());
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
    show(settingsView({ packs, go, render, id: routeParts()[1] }));
  } else if (name === 'install') {
    show(installView({ skipLabel: 'Go to Home', onSkip: () => go('home') }));
  } else if (!pack) {
    show(missingPackView());
  } else if (name === 'reminder') {
    show(reminderView(context(pack)));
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
    const view = PRACTICE_VIEWS[name]({ ...context(pack), id: routeParts()[1] });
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
    statement('Words did not load'),
    el('p', {}, 'The word lists could not be downloaded. Check your connection, then try again.'),
    actions(button('Retry', retry, { class: 'primary' })),
  ];
}

function failedNotice() {
  if (failed.length === 0) return null;
  return el('div', { class: 'note stack' },
    el('p', {}, `Some word lists did not load (${failed.join(', ')}). Check your connection, then try again.`),
    button('Retry', retry));
}

function missingPackView() {
  return [
    hero(switcher(), heading('Words did not load', { class: 'display display-m' })),
    failedNotice(),
  ];
}

export async function start() {
  await load();

  if (store.wordCount() > 0) protectStorage().then(() => { if (routeName() === 'home') render(); });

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
  const start = (pack) => {
    const { settings } = store.getState();
    settings.primary = pack.id;
    settings.active = pack.id;
    store.save();
    protectStorage();
    go('home');
  };
  return [
    hero(
      heading('What do you want to speak?', { class: 'display display-m' }),
      el('p', {}, 'Your main language gets 5 new words a day, the others 2. You can change both later.'),
      installed() ? importControl('I have an exported file', render, { compact: true }) : null,
    ),
    el('div', { class: 'bands' }, packs.map((pack) => button([
      target(pack, 'span', pack.nativeName, { class: 'display' }),
      el('span', {}, pack.variant && pack.variant !== 'Standard' ? `${pack.name}, ${pack.variant}` : pack.name),
    ], () => start(pack), { class: 'band', style: `--band: ${pack.accent}` }))),
    failedNotice(),
  ];
}

function switcher() {
  const { active } = store.getState().settings;
  return el('div', { class: 'switcher', role: 'group', 'aria-label': 'Language' },
    packs.map((pack) => button(target(pack, 'span', pack.nativeName), () => {
      if (pack.id === store.getState().settings.active) return;
      store.getState().settings.active = pack.id;
      store.save();
      placement = null;
      go('home');
      announce(`${pack.name} selected`);
    }, { 'aria-pressed': String(pack.id === active), 'aria-label': pack.name })));
}

/* ---------- Home ---------- */

/** The one thing worth doing next: { title, text, label, route }. */
function nextStep(pack, { due, remaining, hasNew, lettersLeft }) {
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (due > 0) {
    return { title: `${plural(due, 'word')} to review`, label: 'Start review', route: 'review' };
  }
  if (lettersLeft > 0) {
    const all = pack.alphabet.letters.length;
    return {
      title: lettersLeft === all ? 'Read the alphabet first' : `${plural(lettersLeft, 'letter')} to go`,
      text: lettersLeft === all
        ? `${all} letters, four at a time. The words are much easier once you can read them.`
        : 'Four more take about two minutes.',
      label: 'Learn letters',
      route: 'alphabet',
    };
  }
  if (hasNew && remaining > 0) {
    return { title: `${plural(remaining, 'new word')} today`, label: 'Learn new word', route: 'learn' };
  }
  if (!hasNew) return { title: 'Every word learned', text: 'Keep reviewing. Words come back when they are due.' };
  return { title: 'Done for today', text: 'Nothing is due. Practice below, or come back tomorrow.' };
}

function homeView(pack) {
  const progress = store.langProgress(pack.id);
  const due = srs.dueCards(pack, progress.cards, todayStr()).length;
  const learned = srs.learnedCards(pack, progress.cards).length;
  const remaining = store.newRemaining(pack.id);
  const hasNew = srs.nextNewCard(pack, progress.cards, progress.topic) !== null;
  const streak = store.currentStreak();
  const lettersLeft = pack.newScript
    ? pack.alphabet.letters.filter((l) => !Object.hasOwn(progress.letters, l.id)).length : 0;
  const step = nextStep(pack, { due, remaining, hasNew, lettersLeft });

  let newValue = `${remaining} left today`;
  if (!hasNew) newValue = 'All learned';
  else if (store.quotaFor(pack.id) === 0) newValue = 'Off';
  else if (remaining === 0) newValue = 'Done today';

  return [
    hero(
      switcher(),
      heading(step.title, { class: 'display' }),
      step.text ? el('p', {}, step.text) : null,
      step.route ? button(step.label, () => go(step.route), { class: 'primary' }) : null,
      streak > 0 ? el('p', {}, streak === 1 ? 'Day 1 of a new streak' : `${streak} days in a row`) : null,
    ),
    homeNote(context(pack)),
    el('ul', { class: 'rows' },
      step.route !== 'learn' ? row('New words', newValue, () => go('learn')) : null,
      practiceRows(context(pack)),
      row('Your progress', `${learned} of ${pack.cards.length}`, () => go('progress'))),
    failedNotice(),
  ];
}

/* ---------- Placement ---------- */

function placementView(pack) {
  if (placement && placement.langId === pack.id) return placementQuestion(pack);
  return [
    hero(
      switcher(),
      heading(`Know some ${pack.name} already?`, { class: 'display display-m' }),
      el('p', {}, 'A short quiz finds where to begin, so you skip the words you know.'),
    ),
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
  const view = questionView(pack, question, (result) => answer(result.correct));
  return [
    hero(heading(`Level ${state.band + 1}, question ${state.position + 1} of ${state.cards.length}`), view.hero),
    el('div', { class: 'stack' }, view.body),
    button('I don’t know', () => answer(false), { class: 'quiet' }),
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
    end > 0
      ? statement(`You know about ${end} words`, el('p', {}, 'They are marked as known and come back for review now and then.'))
      : statement('Start at the beginning', el('p', {}, 'The first words are the ones you will use most.')),
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ]);
}

/* ---------- Learn ---------- */

function learnView(pack) {
  const progress = store.langProgress(pack.id);
  const card = srs.nextNewCard(pack, progress.cards, progress.topic);

  if (!card || store.newRemaining(pack.id) === 0) {
    let text = 'Today’s new words are done. Review what is due or come back tomorrow.';
    if (!card) text = 'You have added every word in this list. Keep reviewing.';
    else if (store.quotaFor(pack.id) === 0) text = 'New words are turned off. Raise the daily number in Settings.';
    return [
      statement('No new words now', el('p', {}, text)),
      actions(button('Go to Home', () => go('home'), { class: 'primary' })),
    ];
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

  const remaining = store.newRemaining(pack.id);
  autoplay(pack, card.word);
  return [
    wordHero(pack, card, remaining === 1 ? 'Last new word today' : `New word, ${remaining} left today`),
    el('article', { class: 'stack' },
      el('div', {},
        el('p', { class: 'answer' }, card.translation),
        el('p', { class: 'muted' }, posLabel(card))),
      sentenceBlock(pack, card),
      trapCallout(card),
      verbTable(pack, card)),
    flagButton(card),
    actions(add),
  ];
}

/* ---------- Answering ---------- */

/**
 * A question followed by its feedback. A card quizzed before it is due only
 * moves in the schedule if the answer is wrong.
 */
function gradedQuestion(pack, card, {
  title, nextLabel, onResult, onNext,
}) {
  const progress = store.langProgress(pack.id);
  const entry = progress.cards[card.id];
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

  const skip = button('Skip question', () => go('home'), { class: 'quiet' });
  return [
    ...gradedQuestion(pack, card, {
      title: 'Before you start',
      nextLabel: 'Continue to Home',
      onResult: () => { skip.hidden = true; },
      onNext: () => go('home'),
    }),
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
      statement('Nothing to review', el('p', {}, 'Learn a new word or come back tomorrow.')),
      actions(button('Go to Home', () => go('home'), { class: 'primary' })),
    ];
  }
  if (session.position >= session.queue.length) return summaryView(pack, session);

  const card = session.queue[session.position];
  const last = session.position === session.queue.length - 1;
  return gradedQuestion(pack, card, {
    title: `Review, ${session.position + 1} of ${session.queue.length}`,
    nextLabel: last ? 'See summary' : 'Next',
    onResult: (result) => {
      if (result.correct) session.correct += 1;
      else session.missed.push(card);
    },
    onNext: () => {
      session.position += 1;
      render();
    },
  });
}

function summaryView(pack, session) {
  return [
    statement(`${session.correct} of ${session.queue.length} right`,
      el('p', {}, session.missed.length ? 'The ones you missed come back today.' : 'Every one. They come back later and later.')),
    session.missed.length
      ? el('ul', { class: 'words' }, session.missed.map((card) => el('li', {},
        target(pack, 'strong', card.word), el('span', {}, card.translation))))
      : null,
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}
