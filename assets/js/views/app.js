// Views and hash router.
import * as store from '../store.js';
import {
  failed, isLoaded, listLanguages, loadError, openLanguage, packs,
} from '../languages.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { stopSpeaking } from '../speech.js';
import { stopTune } from '../tune.js';
import { todayStr } from '../util.js';
import {
  el, target, button, heading, announce, hero, statement, actions, monogram,
} from './dom.js';
import { tabIcon } from './art.js';
import { questionView } from './question.js';
import { bringControl, importControl, installView } from './backup.js';
import { reminderView } from './reminder.js';
import { gradedQuestion, moreWords, newPaused, newWordStep, showNotice } from './lesson.js';
import { homeView, leaveToday, todayView } from './today.js';
import {
  expressionQuizView, expressionsView, expressionView, leaveExpressions,
} from './expressions.js';
import { gameView, gamesView, leaveGame } from './games.js';
import { goalView, intakeStep, planView } from './intake.js';
import { leaveTest, testView } from './test.js';
import { leaveListen, listenView } from './listen.js';
import { joinOwn } from '../own.js';
import { ownView, ownWordView } from './own.js';
import { leaveWeak, weakView } from './weak.js';
import { leaveTalk, talkView, talksView } from './talk.js';
import { installed, protectStorage } from '../platform.js';
import {
  leavePractice, practiceView,
  verbsView, alphabetView, topicsView, trickyView, progressView,
} from './practice.js';
import { storiesView, storyView } from './stories.js';
import { songView, songsView } from './songs.js';
import { leaveSpeaking, speakView } from './speak.js';
import { settingsNeeds, settingsView } from './settings.js';
import { quoteView } from './quote.js';
import { showFailure } from './crash.js';
import { quoteOfDay } from '../quotes.js';

const QUICK = 150; // ms: words saved on the device are there sooner, so nothing flashes by
const SLOW = 1000; // ms until an opening that waits for words offers the other languages

let waiting = null; // what the page is waiting for; any other screen ends the wait

// In-progress activities. Each is dropped when the user leaves its view.
let pop = null; // { langId, cardId }
let review = null; // { langId, queue, position, correct, missed }
let opening = false; // true while the quote is the first screen of the day
let placement = null; // { langId, band, cards, position, correct }

const PRACTICE_VIEWS = {
  verbs: verbsView, alphabet: alphabetView, topics: topicsView, tricky: trickyView, progress: progressView,
  stories: storiesView, story: storyView, songs: songsView, song: songView, speak: speakView, test: testView,
  listen: listenView, talks: talksView, talk: talkView, weak: weakView, own: ownView, ownword: ownWordView,
  goal: goalView, plan: planView,
  today: todayView, practice: practiceView, games: gamesView, game: gameView,
  expressions: expressionsView, expression: expressionView, expressionquiz: expressionQuizView,
};

// Pages to browse show the tabs. Everything else is one task at a time, with a way out.
const TABS = {
  home: 'Home', practice: 'Practice', games: 'Games', songs: 'Music', progress: 'Progress',
};
const BROWSE = [...Object.keys(TABS), 'stories', 'talks', 'expressions', 'topics', 'own', 'settings'];
// Where a page belongs: the tab it lights up, and for tasks where Close leads.
const PARENT = {
  stories: 'practice', talks: 'practice', expressions: 'practice', topics: 'practice', learn: 'practice', speak: 'practice',
  test: 'practice', listen: 'practice', weak: 'practice', tricky: 'practice', verbs: 'practice', alphabet: 'practice',
  own: 'practice', ownword: 'own', story: 'stories', talk: 'talks', expression: 'expressions', expressionquiz: 'expressions', game: 'games', song: 'songs',
};

const packById = (id) => packs.find((p) => p.id === id);
const activeEntry = () => packById(store.getState().settings.active); // maybe without its words
const activePack = () => (isLoaded(activeEntry()) ? activeEntry() : undefined);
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
    // The next language's colour is the second one on the page.
    const pair = packs[(packs.indexOf(pack) + 1) % packs.length].accent;
    if (pair !== pack.accent && whiteReadableOn(pair)) root.style.setProperty('--pair', pair);
    else root.style.removeProperty('--pair');
    root.toggleAttribute('data-accent-fill', false);
    if (!whiteReadableOn(pack.accent)) root.setAttribute('data-accent-fill', 'off');
  } else {
    root.style.removeProperty('--accent');
    root.removeAttribute('data-accent-fill');
  }
}

function showNav(name, pack) {
  const tabs = document.getElementById('tabs');
  const settingsLink = document.getElementById('settings-link');
  const close = document.getElementById('close');
  const ready = Boolean(pack) && store.langProgress(pack.id).placementDone;
  const browsing = ready && BROWSE.includes(name);
  document.getElementById('nav').hidden = false;
  tabs.hidden = !browsing;
  settingsLink.hidden = ready && !browsing;
  if (name === 'settings') settingsLink.setAttribute('aria-current', 'page');
  else settingsLink.removeAttribute('aria-current');
  close.hidden = browsing || (!ready && name !== 'settings');
  close.href = `#/${PARENT[name] || 'home'}`;
  if (!browsing) return;
  const active = PARENT[name] || name;
  tabs.replaceChildren(...Object.entries(TABS).filter(([route]) => route !== 'songs' || !isLoaded(pack) || pack.songs.length)
    .map(([route, label]) => el('a', { href: `#/${route}`, 'aria-current': route === active ? 'page' : null },
      tabIcon(route), el('span', {}, label))));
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

/** Shows the screen for the address, or says that it could not. */
export function render() {
  try {
    draw();
  } catch (error) {
    waiting = null;
    showFailure(error);
  }
}

function draw() {
  waiting = null;
  const nav = document.getElementById('nav');
  const tabs = document.getElementById('tabs');
  const { settings } = store.getState();
  const name = routeName();

  if (name !== 'pop') pop = null;
  if (name !== 'quote') opening = false;
  if (name !== 'review') review = null;
  if (name !== 'placement') placement = null;
  leavePractice(name);
  stopSpeaking();
  stopTune();
  leaveSpeaking(name);
  leaveTest(name);
  leaveListen(name);
  leaveToday(name);
  leaveExpressions(name);
  leaveGame(name, routeParts()[1]);
  leaveTalk(name, routeParts()[1]);
  leaveWeak(name);

  if (loadError || packs.length === 0) {
    nav.hidden = true;
    tabs.hidden = true;
    applyAccent(null);
    show(loadErrorView());
    showNotice();
    return;
  }

  if (!settings.primary) {
    nav.hidden = true;
    tabs.hidden = true;
    applyAccent(null);
    show(onboardingView());
    showNotice();
    return;
  }

  // A pack that has been removed from the index should not strand the user.
  if (!activeEntry() && !failed.includes(settings.active)) {
    settings.active = (packById(settings.primary) || packs[0]).id;
    store.save();
  }
  const absent = missingFor(name);
  if (absent.length) {
    waitFor(absent, name, render, QUICK);
    return;
  }
  packs.filter(isLoaded).forEach(joinOwn);
  const pack = activePack();
  applyAccent(activeEntry());
  showNav(name, activeEntry());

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
  } else if (name === 'quote') {
    const view = quoteView(context(pack), {
      label: opening ? 'Continue' : 'Go to Home',
      onNext: () => go(opening && preparePop() ? 'pop' : 'home'),
    });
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
    show(homeView(context(pack), { switcher: switcher(), notice: failedNotice() }));
  } else {
    redirect('home');
    return;
  }
  showNotice();
}

/* ---------- Loading ---------- */

const NOT_LOADED = 'Words could not be loaded. Check your connection and retry.';

/** Languages whose words this page needs and does not have yet. */
function missingFor(name) {
  let needed = packs.filter((pack) => pack === activeEntry());
  if (name === 'settings') needed = settingsNeeds(packs, routeParts()[1]);
  if (name === 'install') needed = [];
  return needed.filter((pack) => !isLoaded(pack));
}

/** Loads languages, then goes on, or says that they did not load. After `delay` the page says it is loading. */
async function waitFor(absent, name, next, delay) {
  const turn = {};
  waiting = turn;
  const page = (nodes) => {
    applyAccent(activeEntry());
    showNav(name, activeEntry());
    show(nodes);
    showNotice();
  };
  setTimeout(() => {
    if (waiting !== turn) return;
    page(hero(name === 'settings' ? null : switcher(), el('p', {}, 'Loading your words…')));
    announce('Loading');
  }, delay);
  const loaded = await Promise.all(absent.map(openLanguage));
  if (waiting !== turn) return; // the learner went elsewhere meanwhile
  waiting = null;
  if (loaded.every(Boolean)) {
    next();
    return;
  }
  page(missingPackView(absent.filter((_, i) => !loaded[i])));
  announce(NOT_LOADED);
}

async function retry(event) {
  event.currentTarget.disabled = true;
  announce('Loading');
  if (loadError || failed.length) await listLanguages();
  render();
  if (loadError || failed.length) announce(NOT_LOADED);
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

function missingPackView(absent = []) {
  const inSettings = routeName() === 'settings';
  return [
    hero(inSettings ? null : switcher(), heading('Words did not load', { class: 'display display-m' })),
    absent.length ? el('div', { class: 'note stack' },
      el('p', {}, `${absent.map((pack) => pack.name).join(' and ')} could not be downloaded. A language needs internet the first time you open it, and works without it after that. Check your connection, then try again.`),
      button('Retry', retry)) : failedNotice(),
    inSettings ? actions(button('Back to Settings', () => go('settings'))) : null,
  ];
}

/** The first screen. The quote of the day comes first, then a pop quiz. */
function launch() {
  try {
    const route = !loadError && store.getState().settings.primary && launchRoute();
    if (route) redirect(route);
    else render();
  } catch (error) {
    showFailure(error);
  }
}

export async function start() {
  await listLanguages();
  history.replaceState(null, '', `#/${routeName() === 'pop' ? 'home' : routeName()}`);

  if (store.wordCount() > 0) protectStorage().then(() => { if (routeName() === 'home' && !waiting) render(); });

  window.addEventListener('hashchange', render);
  const absent = store.getState().settings.primary ? missingFor(routeName()) : [];
  if (absent.length) waitFor(absent, routeName(), launch, SLOW);
  else launch();

  // Phones often resume an app instead of relaunching it.
  let hiddenAt = 0;
  // Another window may have saved progress. Hidden ones wait, so they do not speak.
  const catchUp = () => { if (!document.hidden && store.catchUp()) render(); };
  window.addEventListener('storage', catchUp);
  window.addEventListener('pageshow', catchUp);
  document.addEventListener('visibilitychange', () => {
    catchUp();
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (routeName() === 'home') {
      const route = hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000 && launchRoute();
      if (route) go(route);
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
      monogram(),
      el('p', { class: 'muted' }, 'Speak easy. Meet the world.'),
      heading('What do you want to speak?', { class: 'display display-m' }),
      el('p', {}, 'Pick one to start. You can add the others later.'),
      installed() ? [bringControl(render), importControl('I have an exported file', render, { compact: true })] : null,
    ),
    el('div', { class: 'bands' }, packs.map((pack) => {
      const band = button([
        target(pack, 'span', pack.nativeName, { class: 'display' }),
        el('span', {}, pack.variant && pack.variant !== 'Standard' ? `${pack.name}, ${pack.variant}` : pack.name),
      ], () => start(pack), { class: 'band' });
      band.style.setProperty('--band', pack.accent); // a style attribute is refused by the page's security policy
      return band;
    })),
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

/* ---------- Placement ---------- */

function placementView(pack) {
  if (placement && placement.langId === pack.id) return placementQuestion(pack);
  const question = intakeStep(context(pack), switcher());
  if (question) return question;
  return [
    hero(
      switcher(),
      heading(`Know some ${pack.name} already?`, { class: 'display display-m' }),
      el('p', {}, 'Question 3 of 3. A short quiz finds your level. If you know the basics, you skip straight to the words for your goal.'),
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
      go('plan');
    }),
    button('Back', () => { store.clearQuota(pack.id); render(); }, { class: 'quiet' }),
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
  const end = Math.min(pack.course.length, passedBands * pack.bandSize);
  for (const card of pack.course.slice(0, end)) {
    if (!Object.hasOwn(progress.cards, card.id)) progress.cards[card.id] = srs.placedEntry(today);
  }
  progress.placementDone = true;
  store.save();
  go('plan');
}

/* ---------- Learn ---------- */

function learnView(pack) {
  const progress = store.langProgress(pack.id);
  const card = srs.nextNewCard(pack, progress);

  if (!card || store.newRemaining(pack.id) === 0) {
    let text = 'Today’s new words are done. Review what is due or come back tomorrow.';
    if (!card) text = 'You have added every word in this list. Keep reviewing.';
    else if (store.quotaFor(pack.id) === 0) text = 'New words are turned off. Raise the daily number in Settings.';
    const more = moreWords(pack, render);
    if (more) text = 'Today’s new words are done. Want a few more?';
    return [
      statement(more ? 'Well done' : 'No new words now', el('p', {}, text)),
      more ? button(more.label, more.start) : null,
      actions(button('Go to Home', () => go('home'), { class: 'primary' })),
    ];
  }

  if (newPaused(pack)) {
    return [
      statement('Make them stick', el('p', {}, 'You have learned so many words that it pays to practice them first. New words are back when fewer than 20 reviews are waiting.')),
      actions(button('Start today’s session', () => go('today'), { class: 'primary' })),
    ];
  }

  const remaining = store.newRemaining(pack.id);
  return newWordStep(pack, card, {
    title: remaining === 1 ? 'Last new word today' : `New word, ${remaining} left today`,
    onAdded: render,
    onKnown: () => { render(); return render; },
  });
}

/* ---------- Opening the app ---------- */

/** What to show before the learner's own choice: 'quote', 'pop' or null. */
function launchRoute() {
  const pack = activePack();
  if (pack && store.langProgress(pack.id).placementDone && store.quoteDue() && quoteOfDay(pack, store.getState().quotes.off)) {
    store.quoteShown();
    opening = true;
    return 'quote';
  }
  return preparePop() ? 'pop' : null;
}

/* ---------- Pop quiz ---------- */

function preparePop() {
  const pack = activePack();
  if (!pack) return false;
  const progress = store.langProgress(pack.id);
  // Someone back after a long break is welcomed, not tested.
  if (!progress.placementDone || store.comeback()) return false;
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
