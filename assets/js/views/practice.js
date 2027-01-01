// Practice beyond the daily words: verb forms, letters, topics, tricky words and progress.
// Every view takes ctx: { pack, go, render, startReview }.
import * as store from '../store.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { todayStr } from '../util.js';
import {
  el, target, button, heading, playButton, verbTable,
} from './dom.js';
import { optionsView, typedForm, verdictView } from './question.js';

const TYPE_VERBS_FROM_BOX = 3;
const RETENTION_DAYS = 30;
const FORECAST_DAYS = 7;

let verbs = null; // { langId, questions, position, correct }
let letters = null; // { langId, fresh, steps, position, correct, asked }

/** Drops activities whose view the user has left. */
export function leavePractice(route) {
  if (route !== 'verbs') verbs = null;
  if (route !== 'alphabet') letters = null;
}

const homeButton = (ctx, attrs = {}) => button('Go to Home', () => ctx.go('home'), attrs);

/** Moves an entry only when it is due, or when the answer was wrong. */
function gradeEntry(entries, id, correct) {
  const today = todayStr();
  entries[id] ??= srs.newEntry(today);
  if (srs.isDue(entries[id], today) || !correct) srs.grade(entries[id], correct, today);
  store.recordActivity();
  store.save();
}

/* ---------- Verb forms ---------- */

export function verbsView(ctx) {
  const { pack } = ctx;
  const progress = store.langProgress(pack.id);
  const available = quiz.practiceVerbs(pack, progress.cards);
  if (available.length === 0) {
    return [
      heading('Practice verbs'),
      el('p', {}, 'No verbs to practice yet. Learn a few more words and they will appear here.'),
      homeButton(ctx, { class: 'primary' }),
    ];
  }
  if (!verbs || verbs.langId !== pack.id) {
    verbs = {
      langId: pack.id,
      questions: quiz.verbSession(available, pack, progress.verbs),
      position: 0,
      correct: 0,
    };
  }
  const session = verbs;
  if (session.position >= session.questions.length) {
    return [
      heading('Verbs done'),
      el('p', {}, `${session.correct} of ${session.questions.length} correct.`),
      button('Practice again', () => { verbs = null; ctx.render(); }),
      homeButton(ctx, { class: 'primary' }),
    ];
  }

  const { card, person } = session.questions[session.position];
  const form = quiz.verbForms(pack, card)[person];
  const last = session.position === session.questions.length - 1;
  const mode = store.typedModeFor(pack);
  const box = progress.verbs[card.id]?.box ?? 1;
  const typed = mode === 'always' || (mode === 'familiar' && box >= TYPE_VERBS_FROM_BOX);
  const holder = el('div', { class: 'stack' });

  const finish = (result) => {
    gradeEntry(progress.verbs, card.id, result.correct);
    if (result.correct) session.correct += 1;
    holder.append(verdictView({
      result,
      spoken: `${pack.persons[person]}, ${form}`,
      body: [
        el('p', {}, target(pack, 'span', `${pack.persons[person]} · `), target(pack, 'strong', form)),
        verbTable(pack, card),
      ],
      nextLabel: last ? 'See summary' : 'Next',
      onNext: () => { session.position += 1; ctx.render(); },
    }));
  };

  holder.append(
    target(pack, 'p', card.word, { class: 'word' }),
    el('p', { class: 'muted' }, [card.translation, pack.verbLabels[card.id] || 'present'].join(' · ')),
    target(pack, 'p', pack.persons[person], { class: 'translation' }),
    typed
      ? typedForm(pack, 'Type the verb form', (text) => quiz.checkVerb(text, pack, card, person), finish)
      : optionsView(
        quiz.verbOptions(pack, card, person)
          .map((text) => ({ label: target(pack, 'span', text), correct: text === form })),
        (correct) => finish({ correct, note: '' }),
      ),
  );
  return [
    heading('Practice verbs'),
    el('p', { class: 'muted' }, `${pack.name} · ${session.position + 1} of ${session.questions.length}`),
    holder,
  ];
}

/* ---------- Alphabet ---------- */

const both = (letter) => (letter.lower === letter.upper ? letter.upper : `${letter.upper} ${letter.lower}`);

const letterQuestions = (list) => [
  ...list.map((letter) => ({ kind: 'sound', letter })),
  ...list.map((letter) => ({ kind: 'letter', letter })),
];

function letterDetails(pack, letter) {
  const { example } = letter;
  return [
    el('p', { class: 'translation' }, letter.sound),
    letter.note ? el('p', { class: 'callout' }, letter.note) : null,
    example
      ? el('p', {}, target(pack, 'strong', example.stressed || example.word),
        ` · ${example.romanization} · ${example.translation}`)
      : null,
    example ? playButton(pack, example.word, 'Play word') : null,
  ];
}

export function alphabetView(ctx) {
  const { pack } = ctx;
  if (!pack.alphabet) return null;
  return letters && letters.langId === pack.id ? letterStep(ctx) : alphabetOverview(ctx);
}

function alphabetOverview(ctx) {
  const { pack } = ctx;
  const entries = store.langProgress(pack.id).letters;
  const all = pack.alphabet.letters;
  const next = quiz.nextLetters(pack, entries);
  const due = quiz.dueLetters(pack, entries, todayStr());
  const met = all.filter((l) => Object.hasOwn(entries, l.id)).length;
  const begin = (steps) => () => {
    letters = { langId: pack.id, steps, position: 0, correct: 0, asked: 0 };
    ctx.render();
  };
  const chart = [...all].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return [
    heading(`${pack.alphabet.name} alphabet`),
    el('p', {}, `Learned ${met} of ${all.length} letters`),
    next.length
      ? button(`Learn ${next.length} new letters`,
        begin([...next.map((letter) => ({ kind: 'learn', letter })), ...letterQuestions(next)]),
        { class: 'primary' })
      : null,
    due.length
      ? button(`Review ${due.length} ${due.length === 1 ? 'letter' : 'letters'}`, begin(letterQuestions(due)),
        { class: next.length ? '' : 'primary' })
      : null,
    el('section', { class: 'panel stack' },
      el('h2', {}, 'All letters'),
      el('ul', { class: 'letters' }, chart.map((letter) => el('li', {},
        target(pack, 'strong', both(letter)),
        el('span', { class: 'muted' }, letter.latin || '–'))))),
    homeButton(ctx),
  ];
}

function letterStep(ctx) {
  const { pack } = ctx;
  const entries = store.langProgress(pack.id).letters;
  const session = letters;
  if (session.position >= session.steps.length) {
    const left = pack.alphabet.letters.filter((l) => !Object.hasOwn(entries, l.id)).length;
    return [
      heading('Letters done'),
      el('p', {}, `${session.correct} of ${session.asked} correct.`),
      el('p', {}, left ? `${left} letters still to learn.` : 'You have met every letter.'),
      button('Back to the alphabet', () => { letters = null; ctx.render(); }, { class: 'primary' }),
      homeButton(ctx),
    ];
  }

  const { kind, letter } = session.steps[session.position];
  const advance = () => { session.position += 1; ctx.render(); };
  const where = el('p', { class: 'muted' },
    `${pack.name} · ${session.position + 1} of ${session.steps.length}`);

  if (kind === 'learn') {
    const group = pack.alphabet.groups?.find((g) => g.id === letter.group);
    return [
      heading('New letter'),
      where,
      el('article', { class: 'panel panel-accent stack' },
        target(pack, 'p', both(letter), { class: 'letter' }),
        letterDetails(pack, letter)),
      group ? el('p', { class: 'muted' }, `${group.title}. ${group.intro || ''}`) : null,
      button('Next', advance, { class: 'primary' }),
    ];
  }

  const bySound = kind === 'sound';
  const holder = el('div', { class: 'stack' });
  const finish = (correct) => {
    session.asked += 1;
    if (correct) session.correct += 1;
    // Each letter is asked twice; the second question settles the schedule unless the first was missed.
    session.missed ??= new Set();
    if (!correct) session.missed.add(letter.id);
    if (!correct || (!bySound && !session.missed.has(letter.id))) gradeEntry(entries, letter.id, correct);
    else { store.recordActivity(); store.save(); }
    holder.append(verdictView({
      result: { correct, note: '' },
      spoken: `${letter.upper}, ${letter.sound}`,
      body: [target(pack, 'p', both(letter), { class: 'word' }), ...letterDetails(pack, letter)],
      nextLabel: session.position === session.steps.length - 1 ? 'See summary' : 'Next',
      onNext: advance,
    }));
  };
  holder.append(
    el('p', { class: 'muted' }, bySound ? 'Which sound does this letter make?' : 'Which letter makes this sound?'),
    bySound
      ? target(pack, 'p', both(letter), { class: 'letter' })
      : el('p', { class: 'word' }, letter.sound),
    optionsView(
      quiz.letterOptions(pack, letter, entries).map((option) => ({
        label: bySound ? option.sound : target(pack, 'span', both(option)),
        correct: option.id === letter.id,
      })),
      finish,
    ),
  );
  return [heading('Letters'), where, holder];
}

/* ---------- Topics ---------- */

export function topicsView(ctx) {
  const { pack } = ctx;
  const progress = store.langProgress(pack.id);
  const choose = (id) => () => {
    store.setTopic(pack.id, id);
    ctx.go('home');
  };
  return [
    heading('Topics'),
    el('p', {}, 'Choose a topic and its words come first. After that, the usual order carries on.'),
    ...pack.topics.map((topic) => {
      const learned = topic.cards.filter((id) => Object.hasOwn(progress.cards, id)).length;
      const done = learned === topic.cards.length;
      const current = progress.topic === topic.id && !done;
      return el('section', { class: 'panel stack' },
        el('h2', {}, topic.name),
        el('p', { class: 'muted' }, `Learned ${learned} of ${topic.cards.length} words`),
        current ? el('p', {}, 'This topic comes first now.') : null,
        current
          ? button('Return to the usual order', choose(null))
          : !done && button('Learn this topic first', choose(topic.id), { 'aria-label': `Learn ${topic.name} first` }));
    }),
    homeButton(ctx),
  ];
}

/* ---------- Tricky words ---------- */

export function trickyView(ctx) {
  const { pack } = ctx;
  const { cards } = store.langProgress(pack.id);
  const tricky = srs.trickyCards(pack, cards);
  if (tricky.length === 0) {
    return [
      heading('Tricky words'),
      el('p', {}, 'No tricky words right now. Words you miss four times are collected here.'),
      homeButton(ctx, { class: 'primary' }),
    ];
  }
  return [
    heading('Tricky words'),
    el('p', {}, 'A memory hook of your own works better than another repeat: a picture, a rhyme, a word it sounds like.'),
    button('Practice these words', () => ctx.startReview(tricky), { class: 'primary' }),
    ...tricky.map((card) => {
      const input = el('input', { type: 'text', maxlength: '200', autocomplete: 'off' });
      input.value = cards[card.id].hook || '';
      const status = el('p', { class: 'muted', role: 'status' });
      return el('form', {
        class: 'panel',
        onsubmit: (event) => {
          event.preventDefault();
          store.setHook(pack.id, card.id, input.value);
          status.textContent = 'Saved.';
        },
      },
      el('p', {}, target(pack, 'strong', card.word), ` · ${card.translation}`),
      el('p', { class: 'muted' }, `Missed ${cards[card.id].lapses} times`),
      el('label', {}, 'Your memory hook', input),
      el('button', { type: 'submit' }, 'Save hook'),
      status);
    }),
    homeButton(ctx),
  ];
}

/* ---------- Progress ---------- */

const dayName = (date, i) => {
  if (i === 0) return 'Today';
  if (i === 1) return 'Tomorrow';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en', { weekday: 'long' });
};

function table(caption, rows) {
  return el('table', { class: 'panel' }, el('caption', {}, caption),
    el('tbody', {}, rows.map(([label, value]) => el('tr', {},
      el('th', { scope: 'row' }, label), el('td', {}, String(value))))));
}

export function progressView(ctx) {
  const { pack } = ctx;
  const { cards } = store.langProgress(pack.id);
  const learned = srs.learnedCards(pack, cards);
  const { right, wrong } = store.reviewTotals(pack.id, RETENTION_DAYS);
  const asked = right + wrong;
  const inBoxes = (from, to) => learned
    .filter((c) => cards[c.id].box >= from && cards[c.id].box <= to).length;

  return [
    heading('Your progress'),
    el('p', {}, asked
      ? `You remembered ${Math.round((right / asked) * 100)}% of ${asked} scheduled reviews in the last ${RETENTION_DAYS} days.`
      : 'Finish a review to see how much you remember.'),
    table('Words', [
      ['New or relearning', inBoxes(1, 2)],
      ['Getting familiar', inBoxes(3, 4)],
      ['Well known', inBoxes(5, 6)],
      ['Not started', pack.cards.length - learned.length],
    ]),
    table('Reviews in the next 7 days', srs.forecast(pack, cards, todayStr(), FORECAST_DAYS)
      .map((day, i) => [dayName(day.date, i), day.count])),
    homeButton(ctx),
  ];
}

/* ---------- Links on Home ---------- */

export function practiceLinks(ctx) {
  const { pack } = ctx;
  const progress = store.langProgress(pack.id);
  const tricky = srs.trickyCards(pack, progress.cards).length;
  const links = [
    quiz.practiceVerbs(pack, progress.cards).length > 0 && ['Practice verbs', 'verbs'],
    pack.topics.length > 0 && ['Choose a topic', 'topics'],
    tricky > 0 && [`Work on tricky words (${tricky})`, 'tricky'],
    ['See your progress', 'progress'],
  ].filter(Boolean);
  return el('section', { class: 'panel stack' },
    el('h2', {}, 'More practice'),
    links.map(([label, route]) => button(label, () => ctx.go(route))));
}

export function alphabetPanel(ctx) {
  const { pack } = ctx;
  if (!pack.alphabet) return null;
  const entries = store.langProgress(pack.id).letters;
  const total = pack.alphabet.letters.length;
  const met = pack.alphabet.letters.filter((l) => Object.hasOwn(entries, l.id)).length;
  const due = quiz.dueLetters(pack, entries, todayStr()).length;
  return el('section', { class: 'panel panel-accent stack' },
    el('h2', {}, `${pack.alphabet.name} alphabet`),
    el('p', {}, met < total
      ? `Learned ${met} of ${total} letters. Start here: the words are much easier once you can read them.`
      : `All ${total} letters learned.${due ? ` ${due} due for review.` : ''}`),
    button(met === 0 ? 'Start the alphabet' : 'Open the alphabet', () => ctx.go('alphabet'),
      { class: met < total ? 'primary' : '' }));
}

