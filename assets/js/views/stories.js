// Short stories that open as the learner's word count grows.
// Views take ctx: { pack, go, id }, where id is the story in the address.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { splitLine } from '../stories.js';
import { canSpeak, speak, stopSpeaking } from '../speech.js';
import {
  el, target, button, hero, heading, statement, actions, row, sizeClass,
  pageTitle,
} from './dom.js';
import { reportButton } from './report.js';

function shelf(pack) {
  const progress = store.langProgress(pack.id);
  const learned = srs.learnedCourse(pack, progress.cards).length;
  return pack.stories.map((story) => ({
    story, open: learned >= story.after, read: Object.hasOwn(progress.stories, story.id),
  }));
}

/** The first open story not read yet, or null. */
export const unreadStory = (pack) => shelf(pack).find((s) => s.open && !s.read)?.story || null;

/** The value of the Stories row on Home. */
export function storiesValue(pack) {
  const items = shelf(pack);
  const unread = items.filter((s) => s.open && !s.read).length;
  if (unread > 0) return `${unread} to read`;
  const next = items.find((s) => !s.open);
  return next ? `Next at ${next.story.after} words` : 'All read';
}

export function storiesView({ pack, go }) {
  const items = shelf(pack);
  const label = (story) => [
    target(pack, 'span', story.title),
    el('span', { class: 'sub' }, story.titleTranslation),
  ];
  return [
    pageTitle('Stories', el('p', {}, 'A new one opens as you learn more words. Tap any word in a story for its meaning.')),
    el('ul', { class: 'rows' }, items.map(({ story, open, read }) => (open
      ? row(label(story), read ? 'Read' : 'New', () => go(`story/${story.id}`))
      : el('li', { class: 'row' }, el('span', { class: 'muted' }, label(story)),
        el('span', { class: 'value' }, `At ${story.after} words`))))),
  ];
}

function credit({ source }) {
  if (!source) return el('p', { class: 'muted' }, 'Written for Speak-Easy. A fluent speaker has not checked it.');
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  return el('p', { class: 'muted' },
    `Story: ${source.author}. Translation: ${source.translator}. From the `,
    link(source.url, 'African Storybook'), ', ', link(source.licenseUrl, source.license), `. ${source.changes}`);
}

/** Turns the page to English: while held, or at each press, as chosen in Settings. */
export function englishButton(pack, page) {
  const hold = store.getState().settings.english === 'hold';
  const label = (on) => {
    if (hold) return on ? `Release for ${pack.name}` : 'Hold for English';
    return on ? `Show ${pack.name}` : 'Show English';
  };
  const node = button(label(false), null, { class: 'turn' });
  let on = false;
  const turn = (next) => {
    if (next === on) return;
    on = next;
    page.classList.toggle('is-english', on);
    node.classList.toggle('is-on', on);
    node.textContent = label(on);
  };
  if (!hold) {
    node.addEventListener('click', () => turn(!on));
    return node;
  }
  const isKey = (event) => event.key === ' ' || event.key === 'Enter';
  node.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    node.setPointerCapture(event.pointerId);
    turn(true);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) {
    node.addEventListener(name, () => turn(false));
  }
  node.addEventListener('contextmenu', (event) => event.preventDefault());
  node.addEventListener('keydown', (event) => {
    if (!isKey(event)) return;
    event.preventDefault();
    turn(true);
  });
  node.addEventListener('keyup', (event) => {
    if (!isKey(event)) return;
    event.preventDefault();
    turn(false);
  });
  // Screen readers activate a button without holding it, so for them each activation switches.
  node.addEventListener('click', (event) => { if (event.detail === 0) turn(!on); });
  return node;
}

export function storyView({ pack, go, id }) {
  const item = shelf(pack).find((s) => s.story.id === id);
  if (!item?.open) return null;
  const { story } = item;
  const sound = canSpeak(pack);

  const meaning = el('p', { class: 'meaning', role: 'status' }, 'Tap a word for its meaning.');
  let chosen = null;
  const lineButton = button('Hear the line', () => speak(pack, chosenLine.text), { class: 'quiet', hidden: true });
  let chosenLine = null;
  const choose = (node, text, line) => {
    chosenLine = line;
    lineButton.hidden = !sound;
    chosen?.removeAttribute('aria-pressed');
    chosen = node;
    node.setAttribute('aria-pressed', 'true');
    const plain = text.replace(/['’]$/, '’');
    meaning.replaceChildren(target(pack, 'strong', plain), ` ${[pack.read(text), pack.meaningOf(story, text)].filter(Boolean).join(', ')}`);
    if (sound) speak(pack, plain);
  };
  const wordNode = ({ text, isWord }, line) => {
    if (!isWord) return text;
    const node = button(text, () => choose(node, text, line), { class: 'tap' });
    return node;
  };

  // Both versions of a line share one box, so the page does not move when it turns.
  const page = el('div', { class: 'stack facing' }, story.lines.map((line) => el('div', {},
    target(pack, 'p', splitLine(line.text).map((part) => wordNode(part, line)), { class: 'lead story-line original' }),
    el('p', { class: 'lead story-line english' }, line.translation))));

  let playing = false;
  const listen = button('Listen to the story', () => {
    if (playing) {
      stopSpeaking();
      return;
    }
    speak(pack, story.lines.map((line) => line.text), {
      onEnd: () => {
        playing = false;
        listen.textContent = 'Listen to the story';
      },
    });
    playing = true;
    listen.textContent = 'Stop';
  }, { class: 'listen' });

  return [
    hero(
      heading(target(pack, 'span', story.title), { class: sizeClass(story.title) }),
      el('p', {}, story.titleTranslation),
      sound ? listen : null,
    ),
    page,
    credit(story),
    reportButton(pack, () => ({
      kind: 'story',
      id: story.id,
      text: story.title,
      translation: story.titleTranslation,
      // The line last tapped is the likeliest one to be wrong.
      context: chosenLine ? `Last line tapped: ${chosenLine.text} = ${chosenLine.translation}` : '',
    })),
    button(item.read ? 'Back to stories' : 'Finish story', () => {
      store.finishStory(pack.id, story.id);
      go('stories');
    }, { class: 'primary' }),
    actions(el('div', { class: 'gloss' }, meaning, lineButton), englishButton(pack, page)),
  ];
}
