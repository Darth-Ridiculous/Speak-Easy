// What a learner can do with the words they remember.
import { goalOf } from './goals.js';

const KNOWN_BOX = 3; // remembered on at least two separate occasions
const ENOUGH = 0.8;

/** Every ability as { id, text, topic, known, of, done }, in teaching order. */
export function abilities(pack, progress) {
  return pack.abilities.map(({ id, text, topic, cards }) => {
    const known = cards.filter((card) => progress.cards[card]?.box >= KNOWN_BOX).length;
    return {
      id, text, topic, known, of: cards.length, done: known >= Math.ceil(cards.length * ENOUGH),
    };
  });
}

/** The ability to work toward: the one furthest along, with the learner's goal deciding ties. */
export function nextAbility(pack, progress) {
  const topics = goalOf(progress)?.topics || [];
  const open = abilities(pack, progress).filter((a) => !a.done);
  const rank = (a) => a.known / a.of + (topics.includes(a.topic) ? 0.1 : 0);
  return open.sort((a, b) => rank(b) - rank(a))[0] || null;
}
