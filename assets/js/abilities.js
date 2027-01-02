// What a learner can do: they remember the words and have finished a conversation that uses them.
import { goalOf } from './goals.js';

const KNOWN_BOX = 3; // remembered on at least two separate occasions
const ENOUGH = 0.8;
const needed = (cards) => Math.ceil(cards.length * ENOUGH);

/** Every ability as { id, text, topic, talk, known, need, talked, done }, in teaching order. */
export function abilities(pack, progress) {
  return pack.abilities.map(({
    id, text, topic, cards, talk,
  }) => {
    const need = needed(cards);
    const known = Math.min(need, cards.filter((card) => progress.cards[card]?.box >= KNOWN_BOX).length);
    const talked = Object.hasOwn(progress.talks, talk);
    return {
      id, text, topic, talk, known, need, talked, done: talked && known === need,
    };
  });
}

/** The ability to work toward: the one furthest along, with the learner's goal deciding ties. */
export function nextAbility(pack, progress) {
  const topics = goalOf(progress)?.topics || [];
  const open = abilities(pack, progress).filter((a) => !a.done);
  const rank = (a) => a.known / a.need + (a.talked ? 0.5 : 0) + (topics.includes(a.topic) ? 0.1 : 0);
  return open.sort((a, b) => rank(b) - rank(a))[0] || null;
}

/** How many more words must be learned before a conversation opens; 0 when it is open. */
export function wordsToGo(pack, progress, talk) {
  if (Object.hasOwn(progress.talks, talk.id)) return 0;
  if (talk.after !== undefined) {
    return Math.max(0, talk.after - pack.course.filter((c) => Object.hasOwn(progress.cards, c.id)).length);
  }
  return pack.abilities.filter((a) => a.talk === talk.id).reduce((sum, { cards }) => sum
    + Math.max(0, needed(cards) - cards.filter((id) => Object.hasOwn(progress.cards, id)).length), 0);
}
