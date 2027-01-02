// Conversations: finding out which reply the learner gave. Also used by the pack check.
import { words } from './spoken.js';

const padded = (text) => ` ${words(text).join(' ')} `;

/**
 * The first reply with a key word or phrase in what was heard, or null. heard lists the
 * speech service's guesses, likeliest first. Order in the file matters: "no" before "yes".
 */
export function matchReply(heard, replies) {
  for (const text of heard.map(padded)) {
    const reply = replies.find((r) => r.keys.some((key) => text.includes(padded(key))));
    if (reply) return reply;
  }
  return null;
}
