// Sends mistake reports. The app has no server, so a script in the keeper's Google account
// receives them (scripts/report-inbox.gs). A report waits on the device until it has.
import * as store from './store.js';

// The script's web app address, ending in /exec. It is public by design and holds no
// email address. Without it, reports only stay on the device.
export const REPORT_URL = 'https://script.google.com/macros/s/AKfycbz8y6uV5onqayimgvFcP2vluy6N6VQq4jbyQjvygYbQRT0BCluL5jW0mC9aLQgLdpb6/exec';
const TIMEOUT = 15_000;

let running = null;

/** Posts to the script. True once it has answered that it kept it. */
export async function deliver(body) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    // Sent as plain text: Apps Script cannot answer the extra request a JSON type causes.
    const response = await fetch(REPORT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      signal: abort.signal,
      body: JSON.stringify(body),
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
    if (!report) return;
    const { sent, ...body } = report;
    if (!await deliver(body)) return;
    store.markSent(report.key);
  }
}

/** Sends whatever is waiting. Safe to call at any time. */
export function sendReports() {
  if (!REPORT_URL || !navigator.onLine) return Promise.resolve();
  running ??= run().finally(() => { running = null; });
  return running;
}
