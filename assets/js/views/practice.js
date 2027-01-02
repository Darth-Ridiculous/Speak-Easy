// Practice beyond the daily words: verb forms, letters, topics, tricky words and progress.
// Every view takes ctx: { pack, go, render, startReview }.
import * as store from '../store.js';
import * as srs from '../srs.js';
import * as quiz from '../quiz.js';
import { todayStr } from '../util.js';
import {
  el, target, button, heading, playButtons, autoplay, verbTable, hero, statement, display, actions, row, gapSlot, sizeClass,
  inlineEdit, announce, card, cards, pageTitle,
} from './dom.js';
import { abilities, wordsToGo } from '../abilities.js';
import { goalOf } from '../goals.js';
import { SPEAK_SESSION, testSession } from '../spoken.js';
import { expressionsValue } from './expressions.js';
import { talksValue } from './talk.js';
import { storiesValue } from './stories.js';
import { ownValue } from './own.js';
import { weakValue } from './weak.js';
import { learnAction, newPaused } from './lesson.js';
import { activitySection } from './activity.js';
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

const homeAction = (ctx) => actions(button('Go to Home', () => ctx.go('home'), { class: 'primary' }));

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
      statement('No verbs yet', el('p', {}, 'Learn a few more words and they appear here.')),
      learnAction(ctx),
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
      statement(`${session.correct} of ${session.questions.length} right`),
      button('Practice more verbs', () => { verbs = null; ctx.render(); }),
      homeAction(ctx),
    ];
  }

  const { card, person } = session.questions[session.position];
  const form = quiz.verbForms(pack, card)[person];
  const last = session.position === session.questions.length - 1;
  const mode = store.typedModeFor(pack);
  const box = progress.verbs[card.id]?.box ?? 1;
  const typed = mode === 'always' || (mode === 'familiar' && box >= TYPE_VERBS_FROM_BOX);
  const holder = el('div', { class: 'stack' });

  const gap = gapSlot();
  const finish = (result) => {
    gap.fill(form);
    autoplay(pack, form);
    gradeEntry(progress.verbs, card.id, result.correct);
    if (result.correct) session.correct += 1;
    holder.append(verdictView({
      result,
      spoken: pack.personsLang === pack.id ? `${pack.persons[person]}, ${form}` : form,
      body: [
        playButtons(pack, form, 'verb form'),
        verbTable(pack, card),
      ],
      nextLabel: last ? 'See summary' : 'Next',
      onNext: () => { session.position += 1; ctx.render(); },
    }));
  };

  holder.append(typed
    ? typedForm(pack, 'Type the verb form', (text) => quiz.checkVerb(text, pack, card, person), finish)
    : optionsView(
      quiz.verbOptions(pack, card, person)
        .map((text) => ({ label: target(pack, 'span', text), correct: text === form })),
      (correct) => finish({ correct, note: '' }),
    ));
  return [
    hero(
      heading(`Verbs, ${session.position + 1} of ${session.questions.length}`),
      display(pack, [el('span', { 'data-person': '', lang: pack.personsLang }, pack.persons[person]), pack.personsLang === pack.id ? ' ' : ': ', gap.node], {
        class: sizeClass(`${pack.persons[person]} ${form}`),
      }),
      el('p', { class: 'reading' }, target(pack, 'strong', card.word, { 'data-verb': '' }), `, ${card.translation}`,
        pack.verbLabels[card.id] ? ` (${pack.verbLabels[card.id]})` : ''),
    ),
    holder,
  ];
}

/* ---------- Alphabet ---------- */

// A letter shows both cases; a pair such as "ch" reads better in one.
const both = (letter) => ([...letter.upper].length > 1 || letter.lower === letter.upper
  ? letter.lower : `${letter.upper} ${letter.lower}`);

const letterQuestions = (list) => [
  ...list.map((letter) => ({ kind: 'sound', letter })),
  ...list.map((letter) => ({ kind: 'letter', letter })),
];

function letterDetails(pack, letter) {
  const { example } = letter;
  return [
    el('p', { class: 'answer' }, letter.sound),
    letter.name
      ? el('div', {},
        el('p', {}, 'Name of the letter: ', target(pack, 'strong', letter.name)),
        playButtons(pack, letter.name, 'the letter name'))
      : null,
    letter.note ? el('p', { class: 'note' }, letter.note) : null,
    example
      ? el('div', {},
        target(pack, 'p', example.stressed || example.word, { class: 'lead' }),
        el('p', { class: 'muted' }, [example.romanization, example.translation].filter(Boolean).join(', ')),
        playButtons(pack, example.word))
      : null,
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
    statement(`${met} of ${all.length} letters`, el('p', {}, pack.alphabet.intro || `The ${pack.alphabet.name} alphabet`)),
    next.length
      ? button(`Learn ${next.length} new letters`,
        begin([...next.map((letter) => ({ kind: 'learn', letter })), ...letterQuestions(next)]),
        { class: 'primary' })
      : null,
    due.length
      ? button(`Review ${due.length} ${due.length === 1 ? 'letter' : 'letters'}`, begin(letterQuestions(due)),
        { class: next.length ? '' : 'primary' })
      : null,
    el('ul', { class: 'letters', 'aria-label': 'All letters' }, chart.map((letter) => el('li',
      { class: Object.hasOwn(entries, letter.id) ? 'is-met' : '' },
      target(pack, 'strong', both(letter)),
      el('span', {}, (letter.latin ?? letter.name) || '–')))),
  ];
}

function letterStep(ctx) {
  const { pack } = ctx;
  const entries = store.langProgress(pack.id).letters;
  const session = letters;
  if (session.position >= session.steps.length) {
    const left = pack.alphabet.letters.filter((l) => !Object.hasOwn(entries, l.id)).length;
    return [
      statement(`${session.correct} of ${session.asked} right`,
        el('p', {}, left ? `${left} letters still to learn.` : 'You have met every letter.')),
      button('Back to the alphabet', () => { letters = null; ctx.render(); }),
      homeAction(ctx),
    ];
  }

  const { kind, letter } = session.steps[session.position];
  const advance = () => { session.position += 1; ctx.render(); };
  const where = `${session.position + 1} of ${session.steps.length}`;

  if (kind === 'learn') {
    const group = pack.alphabet.groups?.find((g) => g.id === letter.group);
    return [
      hero(
        heading(`New letter, ${where}`),
        target(pack, 'p', both(letter), { class: 'display letter' }),
        group ? el('p', {}, group.intro || group.title) : null,
      ),
      el('article', { class: 'stack' }, letterDetails(pack, letter)),
      actions(button('Next', advance, { class: 'primary' })),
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
      body: [bySound ? null : target(pack, 'p', both(letter), { class: 'answer' }), ...letterDetails(pack, letter)],
      nextLabel: session.position === session.steps.length - 1 ? 'See summary' : 'Next',
      onNext: advance,
    }));
  };
  holder.append(optionsView(
    quiz.letterOptions(pack, letter, entries).map((option) => ({
      label: bySound ? option.sound : target(pack, 'span', both(option)),
      correct: option.id === letter.id,
    })),
    finish,
  ));
  return [
    hero(
      heading(`Letters, ${where}`),
      bySound
        ? target(pack, 'p', both(letter), { class: 'display letter' })
        : display(null, letter.sound),
      el('p', {}, bySound ? 'Which sound does it make?' : 'Which letter makes this sound?'),
    ),
    holder,
  ];
}

/* ---------- Topics ---------- */

export function topicsView(ctx) {
  const { pack } = ctx;
  const progress = store.langProgress(pack.id);
  const choose = (id) => () => {
    store.setTopic(pack.id, id);
    ctx.go('home');
  };
  const learnedIn = (topic) => topic.cards.filter((id) => Object.hasOwn(progress.cards, id)).length;
  const current = pack.topics.find((t) => t.id === progress.topic && learnedIn(t) < t.cards.length);
  return [
    statement(current ? current.name : 'Pick a topic',
      el('p', {}, current
        ? 'These words come first now. Pick another topic, or go back to your plan.'
        : 'Its words come first. After that, your plan carries on.')),
    current ? button('Return to my plan', choose(null)) : button('Change my goal', () => ctx.go('goal')),
    el('ul', { class: 'rows' }, pack.topics.filter((t) => t !== current).map((topic) => {
      const learned = learnedIn(topic);
      const done = learned === topic.cards.length;
      return done
        ? el('li', { class: 'row' }, el('span', {}, topic.name), el('span', { class: 'value' }, 'All learned'))
        : row(topic.name, `${learned} of ${topic.cards.length}`, choose(topic.id));
    })),
  ];
}

/* ---------- Tricky words ---------- */

export function trickyView(ctx) {
  const { pack } = ctx;
  const { cards } = store.langProgress(pack.id);
  const tricky = srs.trickyCards(pack, cards);
  if (tricky.length === 0) {
    return [
      statement('No tricky words', el('p', {}, 'Words you miss four times are collected here.')),
      homeAction(ctx),
    ];
  }
  return [
    statement(tricky.length === 1 ? '1 tricky word' : `${tricky.length} tricky words`,
      el('p', {}, 'Give each one a memory hook: a picture, a rhyme, a word it sounds like.')),
    button('Practice these words', () => ctx.startReview(tricky), { class: 'primary' }),
    el('ul', { class: 'words entries' }, tricky.map((card) => el('li', {},
      el('div', {},
        target(pack, 'p', card.word, { class: 'answer' }),
        el('p', { class: 'muted' }, `${card.translation}. Missed ${cards[card.id].lapses} times.`)),
      inlineEdit({
        value: cards[card.id].hook || '',
        placeholder: 'Add a memory hook',
        label: `Memory hook for ${card.word}`,
        maxlength: '200',
        onSave: (text) => {
          store.setHook(pack.id, card.id, text);
          announce('Saved');
        },
      })))),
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
  return el('div', {}, el('table', {}, el('caption', {}, caption),
    el('tbody', {}, rows.map(([label, value]) => el('tr', {},
      el('th', { scope: 'row' }, label), el('td', {}, String(value)))))));
}

const shortDate = (date) => new Date(`${date}T12:00`)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function progressView(ctx) {
  const { pack, go } = ctx;
  const { cards, tests, listening } = store.langProgress(pack.id);
  const learned = srs.learnedCards(pack, cards);
  const { right, wrong } = store.reviewTotals(pack.id, RETENTION_DAYS);
  const asked = right + wrong;
  const all = abilities(pack, store.langProgress(pack.id));
  const done = all.filter((x) => x.done);
  const open = all.filter((x) => !x.done && (x.known > 0 || x.talked));
  const talkOpen = (x) => !x.talked && wordsToGo(pack, store.langProgress(pack.id), pack.conversations.find((t) => t.id === x.talk)) === 0;
  const wordsLeft = (x) => (x.known < x.need ? `${x.known} of ${x.need} words remembered` : 'Words remembered');
  const label = (x) => [el('span', {}, x.text), el('span', { class: 'sub' }, `${wordsLeft(x)}${x.talked ? ', conversation done' : ''}`)];
  const inBoxes = (from, to) => learned
    .filter((c) => cards[c.id].box >= from && cards[c.id].box <= to).length;

  return [
    statement(learned.length === 1 ? '1 word so far' : `${learned.length} words so far`, el('p', {}, asked
      ? `You remembered ${Math.round((right / asked) * 100)}% of ${asked} scheduled reviews in the last ${RETENTION_DAYS} days.`
      : 'Finish a review to see how much you remember.')),
    activitySection(),
    done.length ? el('section', {}, el('h2', {}, 'You can'), el('ul', { class: 'words' }, done.map((x) => el('li', {}, x.text)))) : null,
    open.length ? el('section', { class: 'stack' },
      el('h2', {}, 'Working on'),
      el('p', {}, 'Remember the words and finish the conversation.'),
      el('ul', { class: 'rows' }, open.map((x) => (talkOpen(x)
        ? row(label(x), 'Talk', () => go(`talk/${x.talk}`))
        : el('li', { class: 'row' }, el('span', {}, label(x))))))) : null,
    table('Words', [
      ['New or relearning', inBoxes(1, 2)],
      ['Getting familiar', inBoxes(3, 4)],
      ['Well known', inBoxes(5, 6)],
      ['Not started', pack.cards.length - learned.length],
    ]),
    tests.length ? table('Recent skill tests', tests.slice(-5).reverse().map((t) => [
      shortDate(t.date),
      `${t.spoken + t.written} of ${t.spokenOf + t.writtenOf}`,
    ])) : null,
    listening.length ? table('Recent listening tests', listening.slice(-5).reverse()
      .map((t) => [shortDate(t.date), `${t.right} of ${t.of}`])) : null,
    table('Reviews in the next 7 days', srs.forecast(pack, cards, todayStr(), FORECAST_DAYS)
      .map((day, i) => [dayName(day.date, i), day.count])),
  ];
}

/* ---------- Practice page ---------- */

export function practiceView(ctx) {
  const { pack } = ctx;
  const progress = store.langProgress(pack.id);
  const open = (route) => () => ctx.go(route);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const known = srs.learnedCards(pack, progress.cards).length;
  const tricky = srs.trickyCards(pack, progress.cards).length;
  const verbCount = quiz.practiceVerbs(pack, progress.cards).length;
  const topic = pack.topics.find((t) => t.id === progress.topic);
  const ready = testSession(pack, progress.cards, false).length;
  const test = progress.tests.at(-1);
  const heard = progress.listening.at(-1);
  const remaining = store.newRemaining(pack.id);

  const weak = weakValue(pack);

  let newValue = `${remaining} left today`;
  if (!srs.nextNewCard(pack, progress)) newValue = 'All learned';
  else if (store.quotaFor(pack.id) === 0) newValue = 'Off';
  else if (remaining === 0) newValue = 'Done today';
  else if (newPaused(pack)) newValue = 'After some reviews';

  let alphabet = null;
  if (pack.alphabet) {
    const due = quiz.dueLetters(pack, progress.letters, todayStr()).length;
    alphabet = card('alphabet', 'Alphabet', due ? `${due} to review`
      : `${Object.keys(progress.letters).length} of ${pack.alphabet.letters.length}`, open('alphabet'));
  }
  const group = (title, ...items) => (items.some(Boolean)
    ? el('section', {}, el('h2', {}, title), cards(items)) : null);

  return [
    pageTitle('Practice', el('p', {}, 'Extra work on one skill. Today’s session already covers the basics.')),
    weak ? cards(card('weak', 'Weak spots', weak, open('weak'), { wide: true })) : null,
    group(
      'Speak',
      pack.conversations.length ? card('talks', 'Conversations', talksValue(pack), open('talks')) : null,
      known ? card('speak', 'Speaking', plural(Math.min(SPEAK_SESSION, known), 'word'), open('speak')) : null,
      ready ? card('test', 'Skill test', test ? `${test.spoken + test.written} of ${test.spokenOf + test.writtenOf} last time`
        : plural(ready, 'sentence'), open('test')) : null,
    ),
    group(
      'Listen and read',
      pack.stories.length ? card('stories', 'Stories', storiesValue(pack), open('stories')) : null,
      ready ? card('listen', 'Listening test', heard ? `${heard.right} of ${heard.of} last time` : plural(ready, 'sentence'), open('listen')) : null,
    ),
    group(
      'Words and letters',
      card('learn', 'New words', newValue, open('learn')),
      card('own', 'Your words', ownValue(pack), open('own')),
      pack.expressions.length ? card('expressions', 'Expressions', expressionsValue(pack), open('expressions')) : null,
      tricky ? card('tricky', 'Tricky words', String(tricky), open('tricky')) : null,
      verbCount ? card('verbs', 'Verb forms', plural(verbCount, 'verb'), open('verbs')) : null,
      alphabet,
      pack.topics.length ? card('topics', 'Topic', topic ? topic.name : (goalOf(progress)?.label || 'Usual order'), open('topics')) : null,
    ),
  ];
}
