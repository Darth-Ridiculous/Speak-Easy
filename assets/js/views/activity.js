// The activity calendar on Progress: a square per day, what was done, and a word of encouragement.
import * as store from '../store.js';
import { el } from './dom.js';

const WEEKS = 12;
const BUSY = 10; // things done in a day for the second shade
const VERY_BUSY = 30; // and for the third

const asDate = (date) => new Date(`${date}T12:00`);
const format = (date, options) => asDate(date).toLocaleDateString('en-US', options);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const total = (days, key) => days.reduce((sum, day) => sum + day[key], 0);

function duration(seconds) {
  if (seconds === 0) return '0 min';
  if (seconds < 60) return 'under 1 min';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function level(day) {
  if (!day.active) return 0;
  if (day.done >= VERY_BUSY) return 3;
  return day.done >= BUSY ? 2 : 1;
}

function describe(day) {
  const when = format(day.date, { weekday: 'long', month: 'short', day: 'numeric' });
  if (!day.active) return `${when}: a rest day.`;
  // Days from before this was counted are only known to have been practiced.
  if (!day.done) return `${when}: practiced.`;
  const words = day.words ? `${plural(day.words, 'new word')}, ` : '';
  return `${when}: ${duration(day.seconds)}, ${words}${plural(day.done, 'thing')} done.`;
}

// Only what really happened, and only good news: no comparisons that can go down, no nagging.
function encouragement(days, week) {
  if (!days.some((d) => d.active)) return 'Answer one question and today’s square fills in.';
  const lines = [];
  const streak = store.currentStreak();
  if (streak > 1) lines.push(`${streak} days in a row.`);
  const words = total(week, 'words');
  if (words) lines.push(`${plural(words, 'new word')} in the last seven days. Nicely done.`);
  else if (total(week, 'seconds') >= 60) lines.push(`${duration(total(week, 'seconds'))} put in over the last seven days. That counts.`);
  return lines.join(' ') || 'Everything you have practiced is still here. Good to see you.';
}

function calendar(days, show) {
  // Columns are weeks starting on Monday, so the first one is filled from its Monday.
  const cells = days.map((day) => {
    const cell = el('button', {
      type: 'button', class: `day level-${level(day)}`, tabindex: '-1', 'aria-label': describe(day),
    });
    cell.addEventListener('click', () => select(cell));
    return cell;
  });
  let chosen = cells.at(-1);
  function select(cell) {
    chosen.tabIndex = -1;
    chosen.removeAttribute('aria-pressed');
    chosen = cell;
    cell.tabIndex = 0;
    cell.setAttribute('aria-pressed', 'true');
    show(describe(days[cells.indexOf(cell)]));
  }
  select(chosen);
  // One stop for the Tab key; the arrows move by day and by week.
  const steps = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
  return el('div', {
    class: 'heat',
    role: 'group',
    'aria-label': `Your last ${WEEKS} weeks, one square a day. Use the arrow keys to move.`,
    onkeydown: (event) => {
      const next = cells[cells.indexOf(chosen) + steps[event.key]];
      if (!(event.key in steps)) return;
      event.preventDefault();
      if (!next) return;
      select(next);
      next.focus();
    },
  }, cells);
}

export function activitySection() {
  const today = store.activityDays(1)[0].date;
  const sinceMonday = (asDate(today).getDay() + 6) % 7;
  const days = store.activityDays((WEEKS - 1) * 7 + sinceMonday + 1);
  const week = days.slice(-7);

  const detail = el('p', { class: 'heat-detail', 'aria-live': 'polite' });
  const row = (label, read) => el('tr', {}, el('th', { scope: 'row' }, label),
    el('td', {}, read(week)), el('td', {}, read(days)));

  return el('section', { class: 'stack activity' },
    el('h2', {}, 'Your activity'),
    el('p', { class: 'lead' }, encouragement(days, week)),
    el('div', {},
      el('p', { class: 'muted heat-months' },
        el('span', {}, format(days[0].date, { month: 'short', day: 'numeric' })), el('span', {}, 'Today')),
      calendar(days, (text) => { detail.textContent = text; }),
      el('p', { class: 'muted heat-key', 'aria-hidden': 'true' }, 'Less',
        [0, 1, 2, 3].map((n) => el('span', { class: `day level-${n}` })), 'More')),
    detail,
    el('table', {},
      el('caption', {}, 'Time and effort, all languages'),
      el('thead', {}, el('tr', {}, el('td', {}),
        el('th', { scope: 'col' }, 'Last 7 days'), el('th', { scope: 'col' }, `Last ${WEEKS} weeks`))),
      el('tbody', {},
        row('Active time', (d) => duration(total(d, 'seconds'))),
        row('New words', (d) => String(total(d, 'words'))),
        row('Things done', (d) => String(total(d, 'done'))),
        row('Days practiced', (d) => String(d.filter((x) => x.active).length)))));
}
