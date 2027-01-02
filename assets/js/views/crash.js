// What the learner sees when the app fails. A screen that could not be shown gets a full page.
// A failure that leaves the screen standing gets a small notice, so nobody is thrown out of a
// session. Both offer a report, which is only made when the button is tapped.
import * as store from '../store.js';
import { sendReports } from '../report.js';
import { crashReport, isAppFailure } from '../crash.js';
import {
  el, button, statement, actions, announce,
} from './dom.js';

const SENDS = 'Reporting sends the error, where in the app it happened, the screen, the language, the date and the app version to the people who look after Speak-Easy. No name or account, and none of your words or progress.';
const PLAIN = 'Something went wrong. Close Speak-Easy and open it again.';

const reported = new Set(); // failures already reported since the app was opened
const dismissed = new Set(); // and those the learner waved away

const identity = (report) => `${report.id} ${report.text} ${report.context}`;

/** The button that makes the report, then says what became of it. */
function reportControl(report) {
  if (reported.has(identity(report))) return el('p', {}, 'You have reported this problem. Thank you.');
  const node = button('Report this problem', async () => {
    node.disabled = true;
    try {
      const key = store.addReport(report);
      reported.add(identity(report));
      node.textContent = 'Sending report';
      await sendReports();
      const sent = store.getState().reports.some((r) => r.key === key && r.sent);
      node.textContent = sent ? 'Report sent' : 'Report saved. It will be sent later';
      announce(sent ? 'Report sent. Thank you.' : 'Report saved on this device. It will be sent later.');
    } catch (error) {
      console.warn(error); // a failure here must not start another round
      node.textContent = 'Report could not be made';
    }
  });
  return node;
}

// In place where possible. Home itself, or an app that has not started, needs a fresh start.
function goHome() {
  if (['', '#/', '#/home'].includes(location.hash)) location.reload();
  else location.hash = '#/home';
}

/** In place of a screen that could not be shown. */
export function showFailure(error, filename, line) {
  console.warn(error);
  const view = document.getElementById('view');
  try {
    document.getElementById('crash-notice')?.remove();
    for (const id of ['nav', 'tabs', 'notice']) document.getElementById(id).hidden = true;
    const report = crashReport(error, filename, line);
    const page = el('div', { class: 'stack', 'data-crash': true },
      el('p', { class: 'muted' }, SENDS),
      reportControl(report));
    view.replaceChildren(
      statement('Something went wrong', el('p', {}, 'This screen could not be shown. Your saved progress is still on this device.')),
      page,
      actions(button('Go to Home', goHome, { class: 'primary' })),
    );
    view.querySelector('h1').focus();
    window.scrollTo(0, 0);
  } catch (second) {
    console.warn(second);
    view.textContent = PLAIN;
  }
}

/** Above a screen that still stands. One at a time. */
function showCrashNotice(error, filename, line) {
  console.warn(error);
  if (document.getElementById('crash-notice')) return;
  const report = crashReport(error, filename, line);
  if (dismissed.has(identity(report)) || reported.has(identity(report))) return;
  const notice = el('div', { id: 'crash-notice', class: 'notice stack' },
    el('p', {}, 'Something went wrong. You can carry on. If a button does nothing, close Speak-Easy and open it again.'),
    el('p', { class: 'muted' }, SENDS),
    reportControl(report),
    button('Not now', () => { dismissed.add(identity(report)); notice.remove(); }, { class: 'quiet' }));
  document.getElementById('view').before(notice);
  announce('Something went wrong. You can report this problem.');
}

function onFailure(error, filename, line) {
  try {
    const view = document.getElementById('view');
    if (view.querySelector('[data-crash]')) return; // the learner has been told
    if (view.querySelector('h1')) showCrashNotice(error, filename, line);
    else showFailure(error, filename, line);
  } catch (second) {
    console.warn(second);
    document.getElementById('view').textContent = PLAIN;
  }
}

/** Catches what no screen caught itself. Call once, before the app starts. */
export function watchForFailures() {
  window.addEventListener('error', ({ error, filename, lineno }) => {
    if (isAppFailure(error, filename)) onFailure(error, filename, lineno);
  });
  window.addEventListener('unhandledrejection', ({ reason }) => {
    if (isAppFailure(reason)) onFailure(reason);
  });
}
