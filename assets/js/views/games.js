// Three short games with a best score to beat.
// Views take ctx: { pack, go, render, id }, where id is the game in the address.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { canSpeak, speak } from '../speech.js';
import {
  GAME_MIN_WORDS, builderPoints, builderRounds, byStrength, dealPairs, earOptions, scramble,
} from '../games.js';
import { optionsView } from './question.js';
import {
  el, target, button, hero, heading, statement, actions, row, announce, playButtons, display,
} from './dom.js';

const LIVES = 3;
const MATCH_SECONDS = 60;
const MATCH_PENALTY = 2;
const PAIRS = 5;
const REFILL_AT = 3; // new pairs arrive together, so a new tile does not show its partner
const PAUSE_MS = 700;

const GAMES = {
  match: {
    name: 'Match',
    about: 'Pair words with their meanings',
    rules: `Pair each word with its meaning. You have ${MATCH_SECONDS} seconds, and a wrong pair costs ${MATCH_PENALTY}.`,
    unit: ['pair', 'pairs'],
    play: matchRound,
  },
  builder: {
    name: 'Builder',
    about: 'Put a sentence in order',
    rules: 'Put the words in order. Sentences get longer, and longer ones score more. You get a second try at each for half the points. Three failed sentences end the game.',
    unit: ['point', 'points'],
    play: builderRound,
  },
  ears: {
    name: 'Sharp ears',
    about: 'Hear a word and pick its meaning',
    rules: 'Hear a word and pick its meaning. After a few rounds the wrong answers sound more like it. Three misses end the game.',
    unit: ['word', 'words'],
    play: earsRound,
    sound: true,
  },
};

let game = null; // { id, langId, score, misses, missed: [cards], over, previous, ...own state }

export function leaveGame(route, id) {
  if (route !== 'game' || game?.id !== id) game = null;
}

const learned = (pack) => srs.learnedCards(pack, store.langProgress(pack.id).cards);
const bestOf = (pack, id) => store.langProgress(pack.id).best[id] || 0;
const points = ({ unit }, n) => `${n} ${unit[n === 1 ? 0 : 1]}`;

export function gamesView({ pack, go }) {
  if (learned(pack).length < GAME_MIN_WORDS) return null;
  return [
    statement('Games', el('p', {}, 'They use the words you have learned. Scores do not change your reviews.')),
    el('ul', { class: 'rows' }, Object.entries(GAMES).map(([id, { name, about, sound }]) => {
      const label = [el('span', {}, name), el('span', { class: 'sub' }, about)];
      if (sound && !canSpeak(pack)) {
        return el('li', { class: 'row' }, el('span', { class: 'muted' }, label), el('span', { class: 'value' }, `No ${pack.name} voice`));
      }
      return row(label, bestOf(pack, id) ? `Best ${bestOf(pack, id)}` : 'New', () => go(`game/${id}`));
    })),
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}

export function gameView(ctx) {
  const { pack, id } = ctx;
  const rules = Object.hasOwn(GAMES, id) ? GAMES[id] : null;
  if (!rules || learned(pack).length < GAME_MIN_WORDS || (rules.sound && !canSpeak(pack))) return null;
  if (!game || game.langId !== pack.id) return startView(ctx, rules);
  return game.over ? overView(ctx, rules) : rules.play(ctx);
}

function newGame({ pack, id, render }) {
  game = {
    id, langId: pack.id, score: 0, misses: 0, missed: [], over: false,
  };
  render();
}

function startView(ctx, rules) {
  const best = bestOf(ctx.pack, ctx.id);
  return [
    statement(rules.name, el('p', {}, best ? `Best: ${points(rules, best)}.` : 'No score yet.')),
    el('p', {}, rules.rules),
    actions(button('Start', () => newGame(ctx), { class: 'primary' })),
  ];
}

function endGame({ pack, render }) {
  game.over = true;
  game.previous = bestOf(pack, game.id);
  store.saveScore(pack.id, game.id, game.score);
  render();
}

function miss(card) {
  game.misses += 1;
  if (!game.missed.includes(card)) game.missed.push(card);
}

function overView(ctx, rules) {
  const { pack, go } = ctx;
  const { score, previous, missed } = game;
  let text = 'That is the score to beat.';
  if (previous && score > previous) text = `A new best. It was ${previous}.`;
  else if (previous && score === previous) text = 'The same as your best. One more beats it.';
  else if (previous) text = `Your best is ${previous}.`;
  else if (score === 0) text = 'Look at the words below and try again.';
  announce(`${points(rules, score)}. ${text}`);
  const whole = game.id === 'builder';
  return [
    statement(points(rules, score), el('p', {}, text)),
    missed.length ? el('h2', {}, 'Worth another look') : null,
    missed.length
      ? el('ul', { class: 'words' }, missed.map((card) => el('li', {},
        target(pack, 'strong', whole ? card.sentence : card.word), el('span', {}, whole ? card.sentenceTranslation : card.translation))))
      : null,
    button('All games', () => go('games')),
    actions(button('Play again', () => newGame(ctx), { class: 'primary' })),
  ];
}

const livesText = () => {
  const left = LIVES - game.misses;
  return `${left} ${left === 1 ? 'miss' : 'misses'} left`;
};

/* ---------- Match ---------- */

function matchRound(ctx) {
  const { pack } = ctx;
  const { cards } = store.langProgress(pack.id);
  const round = game;
  let queue = byStrength(learned(pack), cards);
  const board = new Map(); // card id: { card, word, meaning }, the two tiles of a pair
  let chosen = null; // { side, card, node }
  let left = MATCH_SECONDS * 1000;
  let seen = performance.now();

  const clock = el('span', {});
  const score = el('p', { class: 'score' });
  const slots = { word: [], meaning: [] };
  const columns = el('div', { class: 'match' });
  const showScore = () => { score.textContent = points(GAMES.match, round.score); };
  const showClock = () => { clock.textContent = `${Math.max(0, Math.ceil(left / 1000))} seconds left`; };

  const choose = (side, card, node) => {
    if (chosen?.side === side || !chosen) {
      chosen?.node.removeAttribute('aria-pressed');
      chosen = chosen?.node === node ? null : { side, card, node };
      if (chosen) node.setAttribute('aria-pressed', 'true');
      return;
    }
    const other = chosen;
    chosen = null;
    other.node.removeAttribute('aria-pressed');
    if (other.card.id === card.id) {
      round.score += 1;
      showScore();
      for (const tile of [other.node, node]) {
        tile.disabled = true;
        tile.classList.add('is-gone');
      }
      board.delete(card.id);
      if (PAIRS - board.size >= REFILL_AT) deal();
      return;
    }
    miss(side === 'word' ? card : other.card);
    left -= MATCH_PENALTY * 1000;
    showClock();
    for (const tile of [other.node, node]) {
      tile.classList.add('is-wrong');
      setTimeout(() => tile.classList.remove('is-wrong'), PAUSE_MS / 2);
    }
    announce('Not a pair');
  };

  function deal() {
    const onBoard = [...board.values()];
    const wanted = PAIRS - onBoard.length;
    let fresh = dealPairs(queue, onBoard, wanted);
    if (fresh.length < wanted) {
      queue = byStrength(learned(pack).filter((c) => !board.has(c.id) && !fresh.includes(c)), cards);
      fresh = [...fresh, ...dealPairs(queue, [...onBoard, ...fresh], wanted - fresh.length)];
    }
    for (const card of fresh) board.set(card.id, card);
    for (const side of ['word', 'meaning']) {
      const open = slots[side].filter((slot) => !slot.firstChild || slot.firstChild.disabled);
      const order = [...fresh].sort(() => Math.random() - 0.5);
      order.forEach((card, i) => {
        const tile = button(side === 'word' ? target(pack, 'span', card.word) : card.translation, () => choose(side, card, tile));
        open[i].replaceChildren(tile);
      });
    }
  }

  for (let i = 0; i < PAIRS; i += 1) {
    for (const side of ['word', 'meaning']) {
      const slot = el('div', {});
      slots[side].push(slot);
      columns.append(slot);
    }
  }
  deal();
  showScore();
  showClock();
  const timer = setInterval(() => {
    const now = performance.now();
    // A phone that was locked or switched away does not lose the time.
    left -= Math.min(now - seen, 1000);
    seen = now;
    if (game !== round || round.over) {
      clearInterval(timer);
      return;
    }
    showClock();
    if (left <= 0) {
      clearInterval(timer);
      endGame(ctx);
    }
  }, 200);

  return [hero(heading(clock), score), columns];
}

/* ---------- Builder ---------- */

function builderRound(ctx) {
  const { pack, render } = ctx;
  const round = game;
  if (!round.rounds?.length) round.rounds = builderRounds(learned(pack));
  if (round.rounds.length === 0) return [statement('No sentences yet', el('p', {}, 'Learn a few more words first.'))];
  const { card, tiles } = round.rounds[0];
  let tries = 0;

  const line = el('div', { class: 'tiles line', 'aria-label': 'Your sentence', role: 'group' });
  const bank = el('div', { class: 'tiles', 'aria-label': 'Words to place', role: 'group' });
  const result = el('div', { class: 'stack' });
  const check = button('Check order', () => judge(), { class: 'primary', disabled: true });
  const bar = actions(check);
  line.append(target(pack, 'span', tiles[0], { class: 'tile' }));
  bank.append(...scramble(tiles).map((text) => {
    const tile = button(target(pack, 'span', text), () => {
      (tile.parentNode === bank ? line : bank).append(tile);
      for (const node of line.children) node.classList.remove('is-wrong');
      check.disabled = bank.childElementCount > 0;
      tile.focus({ preventScroll: true });
    }, { class: 'tile' });
    return tile;
  }));

  const next = () => {
    round.rounds.shift();
    if (round.misses >= LIVES) endGame(ctx);
    else render();
  };
  const finish = (gained) => {
    for (const tile of line.querySelectorAll('button')) tile.disabled = true;
    const title = gained ? `Correct, ${points(GAMES.builder, gained)}` : 'Not quite';
    announce(title);
    result.replaceChildren(
      el('h2', { class: gained ? 'is-correct' : 'is-wrong' }, title),
      el('div', {}, target(pack, 'p', card.sentence, { class: 'answer' }), playButtons(pack, card.sentence, 'sentence')),
      gained ? '' : el('p', { class: 'muted' }, 'Word order can vary. This is the order on the card.'),
    );
    const on = button(round.misses >= LIVES ? 'See score' : 'Next', next, { class: 'primary' });
    bar.replaceChildren(on);
    on.focus({ preventScroll: true });
  };
  const judge = () => {
    tries += 1;
    const placed = [...line.children];
    const wrong = placed.filter((node, i) => node.textContent !== tiles[i]);
    if (wrong.length === 0) {
      const gained = builderPoints(tiles, tries);
      round.score += gained;
      finish(gained);
      return;
    }
    if (tries === 1) {
      for (const node of wrong) node.classList.add('is-wrong');
      result.replaceChildren(el('p', {}, 'The marked words are out of place. Tap them to move them, then check again.'));
      announce(`${wrong.length} words are out of place. One more try.`);
      check.disabled = true;
      return;
    }
    miss(card);
    finish(0);
  };

  return [
    hero(
      heading(`${points(GAMES.builder, round.score)}, ${livesText()}`),
      display(null, card.sentenceTranslation),
    ),
    line,
    bank,
    result,
    bar,
  ];
}

/* ---------- Sharp ears ---------- */

function earsRound(ctx) {
  const { pack, render } = ctx;
  const round = game;
  round.turn ??= 0;
  if (!round.queue?.length) round.queue = byStrength(learned(pack), store.langProgress(pack.id).cards);
  const card = round.queue[0];
  const bar = el('div', {});
  const next = () => {
    if (game !== round) return;
    round.queue.shift();
    round.turn += 1;
    if (round.misses >= LIVES) endGame(ctx);
    else render();
  };
  const options = optionsView(earOptions(card, learned(pack), round.turn, pack.id)
    .map((c) => ({ label: c.translation, correct: c.id === card.id })), (correct) => {
    if (correct) {
      round.score += 1;
      announce('Correct');
      setTimeout(next, PAUSE_MS);
      return;
    }
    miss(card);
    announce(`Not quite. ${card.word}, ${card.translation}`);
    const on = button(round.misses >= LIVES ? 'See score' : 'Next', next, { class: 'primary' });
    bar.append(target(pack, 'p', card.word, { class: 'answer' }), actions(on));
    on.focus({ preventScroll: true });
  });
  speak(pack, card.word);
  return [
    hero(
      heading(`${points(GAMES.ears, round.score)}, ${livesText()}`),
      el('p', { class: 'display display-m' }, 'What did you hear?'),
      button('Hear it again', () => speak(pack, card.word), { class: 'listen' }),
    ),
    options,
    bar,
  ];
}
