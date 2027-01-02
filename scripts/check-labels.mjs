// Checks that the ids of conversation replies still mean what they meant in earlier versions.
// Learners' weak spots are saved under them, so a changed id brings back the wrong sentence.
// Run from the repository root: node scripts/check-labels.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1e8 }).trim();
const problems = new Set();

/** Conversation id: Map of reply id to text. Versions from before replies had ids give none. */
const replies = (data) => new Map(data.conversations.map((talk) => [talk.id,
  new Map(talk.turns.flatMap((turn) => turn.replies).filter((r) => r.id).map((r) => [r.id, r.text]))]));

for (const { path } of JSON.parse(readFileSync('packs/index.json', 'utf8')).packs) {
  const name = JSON.parse(readFileSync(path, 'utf8')).conversations;
  const file = name && join(dirname(path), name).replaceAll('\\', '/');
  if (!file || !existsSync(file)) continue;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const now = replies(data);
  const retired = new Map(data.conversations.map((talk) => [talk.id, talk.retired || []]));
  for (const commit of git('log', '--format=%H', '--diff-filter=AM', '--', file).split('\n').filter(Boolean)) {
    for (const [talk, before] of replies(JSON.parse(git('show', `${commit}:${file}`)))) {
      const current = now.get(talk);
      if (!current) continue; // the whole conversation is gone, and its weak spots with it
      for (const [id, text] of before) {
        if (!current.has(id)) {
          if (!retired.get(talk).includes(id)) problems.add(`${talk}: reply ${id} "${text}" is gone. Put its id back, or add it to "retired".`);
        } else if (current.get(id) !== text) {
          const moved = [...current].find(([other, t]) => t === text && before.get(other) !== text);
          if (moved) problems.add(`${talk}: "${text}" had id ${id} and now has ${moved[0]}. A reply keeps its id when it moves.`);
        }
      }
    }
  }
}
if (problems.size) {
  console.error([...problems].join('\n'));
  process.exit(1);
}
console.log('Every reply kept its id.');
