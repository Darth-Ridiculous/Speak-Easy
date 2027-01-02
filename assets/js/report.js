// Sends mistake reports. The app has no server, so a form service emails them to whoever
// looks after the words. A report waits on the device until the service has taken it.
import * as store from './store.js';

// The access key from web3forms.com. It is meant to be public: it stands in for the
// email address, which stays with the service. Without one, reports only stay on the device.
export const REPORT_KEY = '';
const ENDPOINT = 'https://api.web3forms.com/submit';
const TIMEOUT = 15_000;

let running = null;

async function post(report) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: abort.signal,
      body: JSON.stringify({
        access_key: REPORT_KEY,
        subject: `Speak-Easy mistake: ${report.lang} ${report.kind} ${report.id}`,
        from_name: 'Speak-Easy',
        message: report.note || 'No note was added.',
        language: report.lang,
        type: report.kind,
        item: report.id,
        shown: report.text,
        meaning: report.translation,
        context: report.context,
        date: report.date,
      }),
    });
    return response.ok && (await response.json()).success === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Oldest first. Stops at the first failure and tries again later.
async function run() {
  for (;;) {
    const report = store.getState().reports.find((r) => !r.sent);
    if (!report || !await post(report)) return;
    store.markSent(report.key);
  }
}

/** Sends whatever is waiting. Safe to call at any time. */
export function sendReports() {
  if (!REPORT_KEY || !navigator.onLine) return Promise.resolve();
  running ??= run().finally(() => { running = null; });
  return running;
}
