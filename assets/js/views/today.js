// Home and the daily session it starts.
// Views take ctx: { pack, go, render }.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { canSpeak } from '../speech.js';
import { canCheck, canRecord } from '../mic.js';
import {
  countSteps, easyPlan, planMinutes, todayPlan,
} from '../today.js';
import { GAME_MIN_WORDS } from '../games.js';
import { abilities, nextAbility } from '../abilities.js';
import { todayStr } from '../util.js';
import {
  el, target, button, hero, heading, statement, actions, card, cards, weekStrip,
} from './dom.js';
import { gradedQuestion, moreWords, newPaused, newWordStep } from './lesson.js';
import { listenStep } from './listen.js';
import { speakStep } from './speak.js';
import { homeNote, installNote } from './backup.js';
import { unreadStory } from './stories.js';
import { expressionStep, newExpression } from './expressions.js';
import { freshTalk } from './talk.js';
import { weakValue } from './weak.js';
import { weakDue } from '../weak.js';
import { quoteOfDay } from '../quotes.js';

const PARTS = { listen: 'listened', speak: 'spoke', expression: 'expression' }; // as saved for today

let session = null; // { langId, steps, position, added, asked, right, missed }

export function leaveToday(route) {
  if (route !== 'today') session = null;
}

const count = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const sentence = (parts) => `${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}.`;

/** Languages in a new script teach their letters before new words. */
function lettersLeft(pack, progress) {
  return pack.newScript ? pack.alphabet.letters.filter((l) => !Object.hasOwn(progress.letters, l.id)).length : 0;
}

const easyDone = ({ today }) => today.easy && today.date === todayStr();

/** True on the first day back after a long break, while reviews are waiting. */
function isEasy(pack) {
  const progress = store.langProgress(pack.id);
  return store.comeback() > 0 && !easyDone(progress) && easyPlan(pack, progress).length > 0;
}

/** True when today is for the words already learned. Settled once a day, so that finishing means finished. */
function isPaused(pack) {
  const progress = store.langProgress(pack.id);
  if (lettersLeft(pack, progress) > 0 || store.newRemaining(pack.id) === 0 || !srs.nextNewCard(pack, progress)) return false;
  return (progress.today.paused && progress.today.date === todayStr()) || newPaused(pack);
}

function plan(pack) {
  const progress = store.langProgress(pack.id);
  if (isEasy(pack)) return easyPlan(pack, progress);
  if (easyDone(progress)) return [];
  return todayPlan(pack, progress, {
    newCount: lettersLeft(pack, progress) > 0 || isPaused(pack) ? 0 : store.newRemaining(pack.id),
    canListen: canSpeak(pack),
    canTalk: canCheck(pack) || canRecord,
    expression: newExpression(pack),
    writing: store.typedModeFor(pack) !== 'off',
  });
}

const SOON = 10; // words; anything further off is no encouragement

/** What a few more words will open, or ''. */
function opensNext(pack) {
  const known = srs.learnedCourse(pack, store.langProgress(pack.id).cards).length;
  const all = srs.learnedCards(pack, store.langProgress(pack.id).cards).length;
  const nth = (i, word) => (i === 0 ? `Your first ${word} opens` : `A new ${word} opens`);
  const [next] = [
    { text: 'Games open', left: GAME_MIN_WORDS - all },
    ...pack.conversations.map((t, i) => ({ text: nth(i, 'conversation'), left: t.after - known })),
    ...pack.stories.map((s, i) => ({ text: nth(i, 'story'), left: s.after - known })),
  ].filter(({ left }) => left > 0 && left <= SOON).sort((a, b) => a.left - b.left);
  return next ? `${next.text} after ${count(next.left, 'more word')}.` : '';
}

/** More new words, unless letters still come first. They make a short session of their own. */
const extraWords = (pack, then) => (lettersLeft(pack, store.langProgress(pack.id)) > 0 ? null : moreWords(pack, then));

/** What to offer once the session is done: { text, label, route }. */
function afterToday(pack) {
  const story = unreadStory(pack);
  if (story) return { text: `There is a story you have not read: “${story.titleTranslation}”`, label: 'Read the story', route: `story/${story.id}` };
  const talk = freshTalk(pack);
  if (talk) return { text: `There is a conversation you have not finished: “${talk.titleTranslation}”`, label: 'Start the conversation', route: `talk/${talk.id}` };
  if (srs.learnedCards(pack, store.langProgress(pack.id).cards).length >= GAME_MIN_WORDS) {
    return { text: 'Play a game and beat your score, or come back tomorrow.', label: 'Play a game', route: 'games' };
  }
  return { text: 'Come back tomorrow for more.' };
}

/** The one thing worth doing next: { title, text, label, route }, or start() in place of a route. */
function nextStep(pack, go) {
  const progress = store.langProgress(pack.id);
  const steps = plan(pack);
  const letters = lettersLeft(pack, progress);
  const due = countSteps(steps, 'review') > 0;
  if (isEasy(pack)) {
    return {
      title: 'Welcome back',
      text: `No catching up needed. Start with ${count(steps.length, 'word')} you knew well. Nothing new today.`,
      label: 'Start an easy session',
      route: 'today',
    };
  }
  if (letters > 0 && !due && !easyDone(progress)) {
    const all = pack.alphabet.letters.length;
    return {
      title: letters === all ? 'Read the alphabet first' : `${count(letters, 'letter')} to go`,
      text: letters === all
        ? `${all} letters, four at a time. The words are much easier once you can read them.`
        : 'Four more take about two minutes.',
      label: 'Learn letters',
      route: 'alphabet',
    };
  }
  if (steps.length === 0) {
    const after = afterToday(pack);
    const more = after.route ? null : extraWords(pack, () => go('today'));
    return {
      title: 'Done for today',
      ...after,
      ...(after.route ? {} : { text: `${opensNext(pack)} ${after.text}`.trim() }),
      ...(more && { label: more.label, start: more.start }),
    };
  }
  const fresh = countSteps(steps, 'learn');
  const reviews = countSteps(steps, 'review') - fresh; // each new word is also asked once
  const parts = [
    reviews && count(reviews, 'review'),
    fresh && count(fresh, 'new word'),
    countSteps(steps, 'listen') && `${countSteps(steps, 'listen')} to hear`,
    countSteps(steps, 'speak') && `${countSteps(steps, 'speak')} to say`,
    countSteps(steps, 'expression') && '1 expression',
  ].filter(Boolean);
  return {
    title: `${count(planMinutes(steps), 'minute')} today`,
    text: `${sentence(parts)}${isPaused(pack) ? ' You have learned plenty, so today makes it stick. New words are back soon.' : ''}`,
    label: progress.today.date === todayStr() ? 'Continue today’s session' : 'Start today’s session',
    route: 'today',
  };
}

/** Things waiting outside the daily session. */
function extras(pack) {
  const weak = weakDue(pack, store.langProgress(pack.id)).length > 0 && weakValue(pack);
  const story = unreadStory(pack);
  const talk = freshTalk(pack);
  return [
    weak && { art: 'weak', label: 'Weak spots', value: weak, route: 'weak' },
    talk && { art: 'talks', label: talk.titleTranslation, value: 'Conversation', route: `talk/${talk.id}` },
    story && { art: 'stories', label: story.titleTranslation, value: 'Story', route: `story/${story.id}` },
  ].filter(Boolean);
}

export function homeView(ctx, { switcher, notice }) {
  const { pack, go } = ctx;
  const progress = store.langProgress(pack.id);
  const learned = srs.learnedCards(pack, progress.cards).length;
  const step = nextStep(pack, go);
  const latest = abilities(pack, progress).filter((a) => a.done).at(-1);
  const upcoming = nextAbility(pack, progress);
  const quote = quoteOfDay(pack, store.getState().quotes.off);
  let ability = '';
  if (latest) ability = `You can ${latest.text}`;
  else if (upcoming) ability = `First goal: ${upcoming.text}`;
  return [
    hero(
      switcher,
      heading(step.title, { class: step.title.length <= 16 ? 'display display-l' : 'display' }),
      step.text ? el('p', {}, step.text) : null,
      step.label ? button(step.label, step.start || (() => go(step.route)), { class: 'primary' }) : null,
    ),
    homeNote(ctx),
    weekStrip(),
    el('section', { class: 'posters' }, el('h2', {}, 'Also for you'), cards(
      extras(pack).filter((x) => x.route !== step.route)
        .map((x) => card(x.art, [x.label, x.sub ? el('span', { class: 'sub' }, x.sub) : null], x.value, () => go(x.route), { wide: true })),
      quote && card('expressions', 'Quote of the day', quote.by || 'Proverb', () => go('quote'), { wide: true }),
      card('progress', ability || 'See what you have learned', `${count(learned, 'word')} so far`, () => go('progress'), { wide: true }),
    )),
    notice,
  ];
}

const canDo = (pack) => abilities(pack, store.langProgress(pack.id)).filter((a) => a.done).map((a) => a.text);

export function todayView(ctx) {
  const { pack, render } = ctx;
  if (!session || session.langId !== pack.id) {
    const steps = plan(pack);
    if (steps.length === 0) return null;
    const easy = isEasy(pack);
    const paused = isPaused(pack);
    store.startToday(pack.id);
    if (paused && !easy) store.finishTodayPart(pack.id, 'paused');
    session = {
      langId: pack.id, steps, position: 0, added: 0, asked: 0, right: 0, missed: [], easy, spread: null, before: canDo(pack),
    };
  }
  if (session.position >= session.steps.length) return endView(ctx);

  const step = session.steps[session.position];
  const title = `${session.easy ? 'Welcome back' : 'Today'}, ${session.position + 1} of ${session.steps.length}`;
  const last = session.position === session.steps.length - 1;
  const next = () => {
    const { type } = step;
    session.position += 1;
    const more = session.steps.slice(session.position).some((s) => s.type === type);
    if (session.easy && session.position === session.steps.length) {
      session.spread = srs.spreadDue(pack, store.langProgress(pack.id).cards, todayStr());
      store.finishTodayPart(pack.id, 'easy');
    }
    if (!more && PARTS[type]) store.finishTodayPart(pack.id, PARTS[type]);
    // Parts the day's first words have only now made possible wait for tomorrow, so finished means finished.
    if (!session.easy && session.position === session.steps.length) {
      for (const part of Object.values(PARTS)) store.finishTodayPart(pack.id, part);
    }
    render();
  };
  // Some places are wrong for sound; the rest of the session goes on without it.
  const drop = (label) => button(label, () => {
    const { type } = step;
    session.steps = session.steps.filter((s, i) => i < session.position || s.type !== type);
    store.finishTodayPart(pack.id, PARTS[type]);
    render();
  }, { class: 'quiet' });
  const tally = (right) => {
    session.asked += 1;
    if (right) session.right += 1;
  };

  // A word they know already makes way for the next new one, here and later in the session.
  const swap = () => {
    const before = session.steps;
    const taken = new Set(session.steps.map((s) => s.card));
    const other = srs.newCards(pack, store.langProgress(pack.id), taken.size + 1).find((c) => !taken.has(c));
    session.steps = session.steps.filter((s) => other || s.card !== step.card)
      .map((s) => (s.card === step.card ? { ...s, card: other } : s));
    render();
    return () => { session.steps = before; render(); };
  };

  if (step.type === 'learn') return newWordStep(pack, step.card, { title: `${title}: new word`, onAdded: () => { session.added += 1; next(); }, onKnown: swap });

  if (step.type === 'expression') {
    return expressionStep(pack, step.expression, { title: `${title}: expression`, label: last ? 'Finish' : 'Next', onNext: next });
  }

  if (step.type === 'listen') {
    const cannot = drop('I can’t listen now');
    return [listenStep(pack, step, {
      title, nextLabel: last ? 'Finish' : 'Next', onAnswer: (right) => { tally(right); cannot.remove(); }, onNext: next,
    }), cannot];
  }

  if (step.type === 'speak') {
    const nodes = speakStep(ctx, step, { title, onMove: next });
    nodes.splice(-1, 0, drop('I can’t speak now'));
    return nodes;
  }

  return gradedQuestion(pack, step.card, {
    title: step.again ? `${title}: once more` : title,
    nextLabel: 'Next', // a miss adds a step, so this may not be the last one
    onResult: ({ correct }) => {
      if (step.again) return;
      tally(correct);
      if (correct) return;
      session.missed.push(step.card);
      session.steps.push({ type: 'review', card: step.card, again: true });
    },
    onNext: next,
  });
}

function endView(ctx) {
  const { pack, go, render } = ctx;
  const {
    added, asked, right, missed, easy, spread, before,
  } = session;
  const gained = canDo(pack).filter((text) => !before.includes(text));
  const streak = store.currentStreak();
  const total = srs.learnedCards(pack, store.langProgress(pack.id).cards).length;
  let text = `${streak > 1 ? `${streak} days in a row and ` : ''}${count(total, 'word')} so far.`;
  if (easy) {
    text = spread.moved
      ? `Good to have you back. The other ${count(spread.moved, 'review')} ${spread.moved === 1 ? 'is' : 'are'} spread over the next ${spread.days === 1 ? 'day' : `${spread.days} days`}.`
      : 'Good to have you back. That is enough for today.';
  }
  const more = plan(pack);
  const due = countSteps(more, 'review');
  const after = due ? null : afterToday(pack);
  // After a hard session, rest serves better than more words.
  const extra = due || right * 2 < asked ? null : extraWords(pack, () => { session = null; render(); });
  const opens = due ? '' : opensNext(pack);
  return [
    // What was gained comes first, and a score only when it is good news.
    statement(added ? count(added, 'new word') : 'Well done', el('p', {}, text),
      asked && right * 2 >= asked ? el('p', {}, `You got ${right} of ${asked} right.`) : null),
    gained.length ? el('p', { class: 'answer' }, `Now you can ${sentence(gained)}`) : null,
    missed.length ? el('p', {}, 'These come back soon, so they get a little more practice.') : null,
    missed.length
      ? el('ul', { class: 'words' }, missed.map((card) => el('li', {},
        target(pack, 'strong', card.word), el('span', {}, card.translation))))
      : null,
    due ? el('p', {}, `${count(due, 'more review')} ${due === 1 ? 'is' : 'are'} due. You can do them now or leave them for later.`) : null,
    due ? button('Keep going', () => { session = null; render(); }) : null,
    after ? el('p', {}, `${opens} ${after.text}`.trim()) : null,
    after?.route ? button(after.label, () => go(after.route)) : null,
    extra ? button(extra.label, extra.start) : null,
    installNote(ctx),
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}
