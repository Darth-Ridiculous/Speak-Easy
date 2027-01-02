// Weak spots: what the learner could not say, kept until they say it on two different days.
import { todayStr } from './util.js';

/** A word, a sentence or a conversation reply as a key that can be saved. */
export const wordKey = (card) => `word:${card.id}`;
export const sentenceKey = (card) => card.key || `sentence:${card.id}`;
export const replyKey = (talk, reply) => `reply:${talk.id}:${reply.id}`;

function itemFor(pack, key) {
  const [type, id, ...label] = key.split(':'); // a reply's label has a colon of its own
  if (type !== 'reply') {
    const card = pack.byId.get(id);
    if (!card || (type === 'sentence' && !card.sentence)) return null;
    return { key, card, kind: type === 'word' ? 'recall' : 'translate' };
  }
  const reply = pack.conversations.find((t) => t.id === id)?.turns.flatMap((t) => t.replies)
    .find((r) => r.id === label.join(':'));
  return reply ? { key, card: { key, sentence: reply.text, sentenceTranslation: reply.translation }, kind: 'translate' } : null;
}

/** Everything to work on, as items for speakStep, longest waiting first. */
export const weakItems = (pack, progress) => Object.keys(progress.weak)
  .map((key) => itemFor(pack, key)).filter(Boolean);

/** Those not yet said correctly today. */
export const weakDue = (pack, progress) => weakItems(pack, progress)
  .filter(({ key }) => progress.weak[key].last !== todayStr());

export const textOf = ({ card, kind }) => (kind === 'recall'
  ? { text: card.word, translation: card.translation }
  : { text: card.sentence, translation: card.sentenceTranslation });
