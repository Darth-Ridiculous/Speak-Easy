// Home and the daily session it starts.
// Views take ctx: { pack, go, render }.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { canSpeak } from '../speech.js';
import { canRecognise, canRecord } from '../mic.js';
import { countSteps, planMinutes, todayPlan } from '../today.js';
import { GAME_MIN_WORDS } from '../games.js';
import { todayStr } from '../util.js';
import {
  el, target, button, hero, heading, statement, actions, row,
} from './dom.js';
import { gradedQuestion, newWordStep } from './lesson.js';
import { listenStep } from './listen.js';
import { speakStep } from './speak.js';
import { homeNote } from './backup.js';
import { storiesValue, unreadStory } from './stories.js';
import { expressionStep, newExpression } from './expressions.js';
import { freshTalk } from './talk.js';

const PARTS = { listen: 'listened', speak: 'spoke', expression: 'expression' }; // as saved for today

let session = null; // { langId, steps, position, asked, right, missed }

export function leaveToday(route) {
  if (route !== 'today') session = null;
}

const count = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const sentence = (parts) => `${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}.`;

/** Languages in a new script teach their letters before new words. */
function lettersLeft(pack, progress) {
  return pack.newScript ? pack.alphabet.letters.filter((l) => !Object.hasOwn(progress.letters, l.id)).length : 0;
}

function plan(pack) {
  const progress = store.langProgress(pack.id);
  return todayPlan(pack, progress, {
    newCount: lettersLeft(pack, progress) > 0 ? 0 : store.newRemaining(pack.id),
    canListen: canSpeak(pack),
    canTalk: canRecognise || canRecord,
    expression: newExpression(pack),
    writing: store.typedModeFor(pack) !== 'off',
  });
}

/** What to offer once the session is done: { text, label, route }. */
function afterToday(pack) {
  const story = unreadStory(pack);
  if (story) return { text: `There is a story you have not read: ${story.titleTranslation}.`, label: 'Read the story', route: `story/${story.id}` };
  const talk = freshTalk(pack);
  if (talk) return { text: `There is a conversation you have not tried: ${talk.titleTranslation}.`, label: 'Start the conversation', route: `talk/${talk.id}` };
  if (srs.learnedCards(pack, store.langProgress(pack.id).cards).length >= GAME_MIN_WORDS) {
    return { text: 'Play a game and beat your score, or come back tomorrow.', label: 'Play a game', route: 'games' };
  }
  return { text: 'Come back tomorrow for more.' };
}

/** The one thing worth doing next: { title, text, label, route }. */
function nextStep(pack) {
  const progress = store.langProgress(pack.id);
  const steps = plan(pack);
  const letters = lettersLeft(pack, progress);
  const due = countSteps(steps, 'review') > 0;
  if (letters > 0 && !due) {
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
  if (steps.length === 0) return { title: 'Done for today', ...afterToday(pack) };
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
    text: sentence(parts),
    label: progress.today.date === todayStr() ? 'Continue today’s session' : 'Start today’s session',
    route: 'today',
  };
}

export function homeView(ctx, { switcher, notice }) {
  const { pack, go } = ctx;
  const progress = store.langProgress(pack.id);
  const learned = srs.learnedCards(pack, progress.cards).length;
  const streak = store.currentStreak();
  const step = nextStep(pack);
  return [
    hero(
      switcher,
      heading(step.title, { class: 'display' }),
      step.text ? el('p', {}, step.text) : null,
      step.route ? button(step.label, () => go(step.route), { class: 'primary' }) : null,
      streak > 0 ? el('p', {}, streak === 1 ? 'Day 1 of a new streak' : `${streak} days in a row`) : null,
    ),
    homeNote(ctx),
    el('ul', { class: 'rows' },
      row('Practice', 'Pick one skill', () => go('practice')),
      learned >= GAME_MIN_WORDS
        ? row('Games', 'Beat your score', () => go('games'))
        : el('li', { class: 'row' }, el('span', { class: 'muted' }, 'Games'), el('span', { class: 'value' }, `At ${GAME_MIN_WORDS} words`)),
      pack.stories.length ? row('Stories', storiesValue(pack), () => go('stories')) : null,
      row('Your progress', `${learned} of ${pack.cards.length}`, () => go('progress'))),
    notice,
  ];
}

export function todayView(ctx) {
  const { pack, render } = ctx;
  if (!session || session.langId !== pack.id) {
    const steps = plan(pack);
    if (steps.length === 0) return null;
    store.startToday(pack.id);
    session = {
      langId: pack.id, steps, position: 0, asked: 0, right: 0, missed: [],
    };
  }
  if (session.position >= session.steps.length) return endView(ctx);

  const step = session.steps[session.position];
  const title = `Today, ${session.position + 1} of ${session.steps.length}`;
  const last = session.position === session.steps.length - 1;
  const next = () => {
    const { type } = step;
    session.position += 1;
    const more = session.steps.slice(session.position).some((s) => s.type === type);
    if (!more && PARTS[type]) store.finishTodayPart(pack.id, PARTS[type]);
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

  if (step.type === 'learn') return newWordStep(pack, step.card, { title: `${title}: new word`, onAdded: next });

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

function endView({ pack, go, render }) {
  const { asked, right, missed } = session;
  const more = plan(pack);
  const due = countSteps(more, 'review');
  const after = due ? null : afterToday(pack);
  return [
    statement(asked ? `${right} of ${asked} right` : 'Done for today', el('p', {}, missed.length
      ? 'These were the hard ones. They come back sooner.' : 'That is today’s session done.')),
    missed.length
      ? el('ul', { class: 'words' }, missed.map((card) => el('li', {},
        target(pack, 'strong', card.word), el('span', {}, card.translation))))
      : null,
    due ? el('p', {}, `${count(due, 'more review')} ${due === 1 ? 'is' : 'are'} due. You can do them now or leave them for later.`) : null,
    due ? button('Keep going', () => { session = null; render(); }) : null,
    after ? el('p', {}, after.text) : null,
    after?.route ? button(after.label, () => go(after.route)) : null,
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}
