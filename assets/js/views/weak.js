// Weak spots: the list, and a drill that repeats each one until it is said correctly.
// Views take ctx: { pack, go, render }.
import * as store from '../store.js';
import { textOf, weakDue, weakItems } from '../weak.js';
import { canRecognise, canRecord } from '../mic.js';
import { speakStep } from './speak.js';
import {
  el, target, button, statement, actions,
} from './dom.js';

const DRILL = 10;
let session = null; // { langId, items, position, total, said }

export function leaveWeak(route) {
  if (route !== 'weak') session = null;
}

const spots = (n) => `${n} weak ${n === 1 ? 'spot' : 'spots'}`;

/** The value of the Weak spots row, or null when there is nothing to work on. */
export function weakValue(pack) {
  const progress = store.langProgress(pack.id);
  if (!(canRecognise || canRecord) || weakItems(pack, progress).length === 0) return null;
  const due = weakDue(pack, progress).length;
  return due ? `${due} to fix` : 'Back tomorrow';
}

export function weakView(ctx) {
  const { pack, go, render } = ctx;
  const progress = store.langProgress(pack.id);
  const home = (main) => actions(button('Go to Home', () => go('home'), main ? { class: 'primary' } : {}));
  if (session?.langId === pack.id && session.position < session.items.length) {
    const item = session.items[session.position];
    return speakStep(ctx, item, {
      title: `Weak spots, ${session.items.length - session.position} left`,
      onMove: (right, tried) => {
        if (right) session.said += 1;
        else if (tried) session.items.push(item);
        session.position += 1;
        render();
      },
    });
  }

  const items = weakItems(pack, progress);
  const due = weakDue(pack, progress);
  const finished = session;
  session = null;
  const start = () => {
    const chosen = due.slice(0, DRILL);
    session = {
      langId: pack.id, items: chosen, position: 0, total: chosen.length, said: 0,
    };
    render();
  };
  let title = items.length ? spots(items.length) : 'No weak spots';
  let text = items.length
    ? 'Things you could not say yet. Each one leaves the list once you say it correctly on two different days.'
    : 'What you miss when you speak is collected here.';
  if (finished) {
    title = `${finished.said} of ${finished.total} said correctly`;
    text = items.length ? 'Say each one correctly on two different days and it leaves the list.' : 'Your list is empty. Well done.';
  }
  return [
    statement(title, el('p', {}, text)),
    due.length ? button(finished ? 'Keep going' : 'Practice these', start, { class: 'primary' }) : null,
    items.length && !due.length ? el('p', {}, 'You have said all of these correctly today. They come back tomorrow.') : null,
    items.length ? el('ul', { class: 'script' }, items.map((item) => {
      const line = textOf(item);
      return el('li', {}, target(pack, 'strong', line.text), el('span', { class: 'sub' },
        `${line.translation}${progress.weak[item.key].days ? ' Right once.' : ''}`));
    })) : null,
    home(!due.length),
  ];
}
