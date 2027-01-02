// Makes one page with everything a language says, for a fluent speaker to check.
// Run from the repository root: node scripts/review-sheet.mjs <language id> <file to write>
import { readFileSync, writeFileSync } from 'node:fs';
import { readingOf } from '../assets/js/stories.js';

const [id, out] = process.argv.slice(2);
if (!id || !out) {
  console.error('Usage: node scripts/review-sheet.mjs <language id> <file to write>');
  process.exit(1);
}
const read = (name) => JSON.parse(readFileSync(`packs/${id}/${name}`, 'utf8'));
const meta = read('pack.json');
const load = (key) => (meta[key] ? read(meta[key]) : null);
const safe = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const own = (text) => `<span lang="${id}" dir="${meta.dir}">${safe(text)}</span>`;

let count = 0;
/** One thing to check: what it says, what it means, and remarks. */
const row = (key, text, meaning, more = '') => {
  count += 1;
  return `<tr><td><b>${own(text)}</b><br>${safe(meaning)}</td><td>${more}</td>
    <td><input data-key="${safe(key)}" data-text="${safe(text)}" aria-label="What is wrong with ${safe(text)}"></td></tr>`;
};
const section = (title, ask, rows) => (rows.length
  ? `<details><summary>${title} (${rows.length})</summary><p>${ask}</p><table>${rows.join('')}</table></details>` : '');

const sounds = load('readings')?.words;
const say = (text) => (sounds && readingOf(sounds, text) ? `Sounds like: ${safe(readingOf(sounds, text))}<br>` : '');
const cards = meta.decks.flatMap((deck) => read(deck).cards);
const verbs = load('verbs');
const verbOf = (card) => (verbs?.verbs[card.id]
  ? `<br>${own(verbs.verbs[card.id].map((form, i) => form && (verbs.personsLang ? form : `${verbs.persons[i]} ${form}`)).filter(Boolean).join(', '))}` : '');
const talks = load('conversations');

const body = [
  section('Words', 'Is this what people say today? Is the meaning right, and the sentence natural?', cards.map((c) => row(
    c.id, c.stressed || c.word, c.translation,
    `${say(c.word)}${own(c.sentence)}<br>${safe(c.sentenceTranslation)}${c.trap ? `<br><i>${safe(c.trap)}</i>` : ''}${verbOf(c)}`,
  ))),
  section('Alphabet', 'Is each sound described well for an English speaker?', (load('script')?.letters || [])
    .map((l) => row(l.id, `${l.upper} ${l.lower}`, l.sound, `${l.example ? `${own(l.example.word)}: ${safe(l.example.translation)}<br>` : ''}${safe(l.hint || l.note || '')}`))),
  section('Expressions', 'Do people really say this? Is the note about who to say it to right?', (load('expressions')?.expressions || [])
    .map((x) => row(x.id, x.text, x.meaning, `${say(x.text)}${safe(x.use)} ${x.who === 'friends' ? 'Only with friends.' : 'With anyone.'} ${safe(x.where)}<br>${own(x.example)}<br>${safe(x.exampleTranslation)}`))),
  section('Quotes', 'Is this the usual wording, and is the meaning right? Translations are marked.', (load('quotes')?.quotes || [])
    .map((q) => row(q.id, q.text, q.translation, `${say(q.text)}${safe([q.by, q.source].filter(Boolean).join(', ') || 'Proverb')}${q.from ? `<br>Our translation, first written in ${safe(q.from)}` : ''}`))),
  section('Conversations', 'Would a real person say these lines, and do the replies fit?', (talks?.conversations || [])
    .flatMap((t) => t.turns.map((turn, i) => row(
      `${t.id} line ${i + 1}`, turn.text, turn.translation,
      turn.replies.map((r) => `${own(r.text)}: ${safe(r.translation)}${r.answer ? `<br>Then: ${own(r.answer)} (${safe(r.answerTranslation)})` : ''}`).join('<br>'),
    )))),
  section('Stories', 'Is it correct and easy to read?', (load('stories')?.stories || [])
    .flatMap((s) => [row(s.id, s.title, s.titleTranslation), ...s.lines.map((l, i) => row(`${s.id} line ${i + 1}`, l.text, l.translation))])),
  section('Songs', 'Are these the words people know?', (load('songs')?.songs || [])
    .flatMap((s) => [row(s.id, s.title, s.titleTranslation, safe(s.origin)), ...s.lines.map((l, i) => row(`${s.id} line ${i + 1}`, l.text, l.translation))])),
].join('');

writeFileSync(out, `<!DOCTYPE html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(meta.name)} to check</title>
<style>
body { max-width: 60rem; margin: 0 auto; padding: 1rem; font: 1rem/1.5 system-ui, sans-serif; color-scheme: light dark }
summary { padding: .75rem 0; font-size: 1.25rem; font-weight: 600; cursor: pointer }
table { width: 100%; border-collapse: collapse } td { padding: .6rem .5rem; border-top: 1px solid #8886; vertical-align: top; width: 33% }
input { width: 100%; box-sizing: border-box; padding: .5rem; font: inherit } button { padding: .75rem 1.25rem; font: inherit }
@media (max-width: 40rem) { td { display: block; width: auto; border: 0; padding: .2rem 0 } tr { display: block; padding: .75rem 0; border-top: 1px solid #8886 } }
</style>
<h1>${safe(meta.name)} to check${meta.variant ? `, ${safe(meta.variant)}` : ''}</h1>
<p>Write what is wrong next to anything that is wrong, unnatural or old-fashioned. Leave the rest empty. Your notes stay on this device until you copy them.</p>
<p><button type="button">Copy my notes</button> <span role="status"></span></p>
${body}
<script>
const name = 'speak-easy-review-${id}';
const inputs = [...document.querySelectorAll('input')];
let saved = {};
try { saved = JSON.parse(localStorage.getItem(name)) || {}; } catch {}
for (const input of inputs) {
  input.value = saved[input.dataset.key] || '';
  input.addEventListener('input', () => {
    saved[input.dataset.key] = input.value;
    try { localStorage.setItem(name, JSON.stringify(saved)); } catch {}
  });
}
document.querySelector('button').addEventListener('click', async () => {
  const notes = inputs.filter((i) => i.value.trim()).map((i) => i.dataset.key + ' "' + i.dataset.text + '": ' + i.value.trim());
  const status = document.querySelector('[role=status]');
  if (!notes.length) { status.textContent = 'No notes yet'; return; }
  try { await navigator.clipboard.writeText(notes.join('\\n')); status.textContent = notes.length + ' copied'; }
  catch { prompt('Copy your notes', notes.join(' | ')); }
});
</script></html>
`);
console.log(`${meta.name}: ${count} things to check, in ${out}`);
