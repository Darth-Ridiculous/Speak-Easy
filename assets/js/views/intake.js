// The first questions about a language, and the plan they lead to.
// Views take ctx: { pack, go, render }.
import * as store from '../store.js';
import * as srs from '../srs.js';
import {
  GOALS, PACES, coreCards, goalOf, goalTopics,
} from '../goals.js';
import {
  el, button, hero, heading, statement, actions,
} from './dom.js';

const choices = (items, onPick, current) => el('div', { class: 'options replies' }, items.map((item) => button(
  [el('span', {}, item.label), el('span', { class: 'sub' }, item.about)],
  () => onPick(item),
  current === undefined ? {} : { 'aria-pressed': String(item === current) },
)));

/** The question to ask next, or null once only the level is left. */
export function intakeStep({ pack, render }, switcher) {
  const progress = store.langProgress(pack.id);
  if (!progress.goal) {
    return [
      hero(switcher, heading(`Why ${pack.name}?`, { class: 'display display-m' }),
        el('p', {}, 'Question 1 of 3. Your answer decides which words come first after the basics.')),
      choices(GOALS, ({ id }) => { store.setGoal(pack.id, id); render(); }),
    ];
  }
  if (!store.hasQuota(pack.id)) {
    return [
      hero(switcher, heading('How much time do you have?', { class: 'display display-m' }),
        el('p', {}, 'Question 2 of 3. A little every day beats a lot once a week. You can change this in Settings.')),
      choices(PACES, ({ quota }) => { store.setQuota(pack.id, quota); render(); }),
      button('Back', () => { store.setGoal(pack.id, null); render(); }, { class: 'quiet' }),
    ];
  }
  return null;
}

/** Changing the goal later, or setting it for the first time. */
export function goalView({ pack, go }) {
  const progress = store.langProgress(pack.id);
  return [
    statement(`Why ${pack.name}?`, el('p', {}, 'Your answer decides which new words come first after the basics. Words you have learned stay as they are.')),
    choices(GOALS, ({ id }) => { store.setGoal(pack.id, id); go('plan'); }, goalOf(progress)),
    actions(button('Go to Home', () => go('home'))),
  ];
}

export function planView({ pack, go }) {
  const progress = store.langProgress(pack.id);
  const known = srs.learnedCards(pack, progress.cards).length;
  const basics = coreCards(pack).filter((c) => !Object.hasOwn(progress.cards, c.id)).length;
  const topics = goalTopics(pack, progress);
  const quota = store.quotaFor(pack.id);
  const letters = pack.newScript && pack.alphabet.letters.some((l) => !Object.hasOwn(progress.letters, l.id));
  const days = quota ? Math.ceil(basics / quota) : 0;
  const first = pack.conversations[0];
  const story = pack.stories[0];
  const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

  const steps = [
    letters ? `The ${pack.name} alphabet, four letters at a time.` : null,
    basics > 0 ? `${basics} basic words that every conversation needs${days ? `. About ${days} ${days === 1 ? 'day' : 'days'}` : ''}.` : null,
    topics.length ? `Words for your goal: ${topics.map((t) => lower(t.name)).join(', then ')}.` : null,
    topics.length ? 'Then the other words, most useful first.' : 'The other words, most useful first.',
  ].filter(Boolean);
  return [
    statement('Your plan', el('p', {}, known
      ? `You know about ${known} words${basics === 0 ? ', so the basics are done' : ''}.`
      : 'Basics first, because you need them for everything else.')),
    el('ol', { class: 'steps' }, steps.map((text) => el('li', {}, text))),
    first && story && known < first.after
      ? el('p', {}, `Your first conversation opens at ${first.after} words and your first story at ${story.after}.`) : null,
    el('p', {}, quota ? `${quota} new ${quota === 1 ? 'word' : 'words'} a day.` : 'New words are off. Turn them on in Settings.'),
    button('Change my goal', () => go('goal'), { class: 'quiet' }),
    actions(button(letters ? 'Start with the alphabet' : 'Start today’s session', () => go(letters ? 'alphabet' : 'today'), { class: 'primary' }),
      button('Go to Home', () => go('home'))),
  ];
}
