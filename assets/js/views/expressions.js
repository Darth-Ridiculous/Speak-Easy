// What people really say: everyday talk and sayings that textbooks leave out.
// Views take ctx: { pack, go, render, id }, where id is the expression in the address.
import * as store from '../store.js';
import { shuffle } from '../util.js';
import { optionsView } from './question.js';
import {
  el, target, button, hero, heading, display, statement, actions, row, playButtons, autoplay, announce,
  pageTitle, soundsLike, showResult,
} from './dom.js';
import { reportButton } from './report.js';

const QUIZ_MIN = 4;
const QUIZ_SIZE = 10;
const KINDS = { everyday: 'Everyday talk', culture: 'Sayings and culture' };
const WHO = {
  anyone: 'Anyone, strangers included',
  friends: 'Friends and family. Too casual for a boss, an official or an elder you have just met.',
};

let quiz = null; // { langId, queue, position, right }

export function leaveExpressions(route) {
  if (route !== 'expressionquiz') quiz = null;
}

const report = (pack, x) => reportButton(pack, () => ({
  kind: 'expression', id: x.id, text: x.text, translation: x.meaning, context: x.example,
}));

const seen = (pack) => store.langProgress(pack.id).expressions;
const met = (pack) => pack.expressions.filter((x) => Object.hasOwn(seen(pack), x.id));

/** The first expression not seen yet, or null. */
export const newExpression = (pack) => pack.expressions.find((x) => !Object.hasOwn(seen(pack), x.id)) || null;

/** The value of the Expressions row. */
export const expressionsValue = (pack) => `${met(pack).length} of ${pack.expressions.length} seen`;

export function expressionsView({ pack, go }) {
  if (!pack.expressions.length) return null;
  return [
    pageTitle('Expressions', el('p', {}, 'What people say day to day, where they say it, and who you can say it to.')),
    Object.entries(KINDS).map(([kind, title]) => {
      const items = pack.expressions.filter((x) => x.kind === kind);
      if (!items.length) return null;
      return el('section', {}, el('h2', {}, title), el('ul', { class: 'rows' }, items.map((x) => row(
        [target(pack, 'span', x.text), el('span', { class: 'sub' }, x.meaning)],
        Object.hasOwn(seen(pack), x.id) ? '' : 'New',
        () => go(`expression/${x.id}`),
      ))));
    }),
    el('p', { class: 'muted' }, 'A fluent speaker has not checked these yet.'),
    met(pack).length >= QUIZ_MIN
      ? actions(button('Quiz me', () => go('expressionquiz'), { class: 'primary' })) : null,
  ];
}

/** One expression in full, and marks it as seen. */
export function expressionStep(pack, x, { title, label, onNext }) {
  store.seeExpression(pack.id, x.id);
  autoplay(pack, x.text);
  const facts = [
    ['Word for word', x.literal],
    ['Textbook version', x.textbook && target(pack, 'span', x.textbook)],
    ['Say it to', WHO[x.who]],
    ['Where', x.where],
  ].filter(([, value]) => value);
  return [
    hero(
      heading(title),
      display(pack, x.text),
      x.romanization ? el('p', { class: 'reading' }, x.romanization) : null,
      playButtons(pack, x.text, 'expression'),
    ),
    el('article', { class: 'stack' },
      el('p', { class: 'answer' }, x.meaning),
      el('p', {}, x.use),
      el('dl', { class: 'facts' }, facts.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))),
      el('div', { class: 'sentence' },
        target(pack, 'p', x.example, { class: 'lead' }),
        soundsLike(pack, x.example),
        el('p', { class: 'muted' }, x.exampleTranslation),
        playButtons(pack, x.example, 'example'))),
    report(pack, x),
    actions(button(label, onNext, { class: 'primary' })),
  ];
}

export function expressionView({ pack, go, id }) {
  const index = pack.expressions.findIndex((x) => x.id === id);
  if (index < 0) return null;
  const next = pack.expressions[index + 1];
  return [
    ...expressionStep(pack, pack.expressions[index], {
      title: 'Expression',
      label: next ? 'Next expression' : 'All expressions',
      onNext: () => go(next ? `expression/${next.id}` : 'expressions'),
    }),
    next ? button('All expressions', () => go('expressions'), { class: 'quiet' }) : null,
  ];
}

/** Three wrong meanings, none of which would also be right. */
function quizOptions(pack, x) {
  const wrong = [];
  for (const other of shuffle(pack.expressions)) {
    if (wrong.length === 3) break;
    if (other.id !== x.id && !x.avoid?.includes(other.id)) wrong.push(other);
  }
  return shuffle([x, ...wrong]).map((o) => ({ label: o.meaning, correct: o.id === x.id }));
}

export function expressionQuizView({ pack, go, render }) {
  if (met(pack).length < QUIZ_MIN) return null;
  if (!quiz || quiz.langId !== pack.id) {
    quiz = {
      langId: pack.id, queue: shuffle(met(pack)).slice(0, QUIZ_SIZE), position: 0, right: 0,
    };
  }
  const { queue, position } = quiz;
  if (position >= queue.length) {
    return [
      statement(`${quiz.right} of ${queue.length} right`, el('p', {}, 'See more expressions to make the quiz longer.')),
      button('Quiz me again', () => { quiz = null; render(); }),
      actions(button('All expressions', () => go('expressions'), { class: 'primary' })),
    ];
  }
  const x = queue[position];
  const after = el('div', { class: 'stack' });
  autoplay(pack, x.text);
  return [
    hero(
      heading(`What do they mean? ${position + 1} of ${queue.length}`),
      display(pack, x.text),
      playButtons(pack, x.text, 'expression'),
    ),
    optionsView(quizOptions(pack, x), (right) => {
      if (right) quiz.right += 1;
      announce(right ? 'Correct' : `Not quite. It means: ${x.meaning}`);
      const next = button(position === queue.length - 1 ? 'See result' : 'Next', () => {
        quiz.position += 1;
        render();
      }, { class: 'primary' });
      after.append(el('p', {}, x.use), report(pack, x), actions(next));
      showResult(next, after.firstChild);
    }),
    after,
  ];
}
