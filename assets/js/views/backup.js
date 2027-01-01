import * as store from '../store.js';
import { todayStr } from '../util.js';
import { el, button, announce } from './dom.js';

const installed = () => navigator.standalone === true
  || window.matchMedia('(display-mode: standalone)').matches;

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = el('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Saves a copy of all progress. Installed apps use the share sheet where it takes files. */
export async function exportProgress() {
  const text = store.exportData();
  const name = `speak-easy-${todayStr()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (installed() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error.name === 'AbortError') return false; // closed without saving
      download(text, name);
    }
  } else {
    download(text, name);
  }
  store.backupDone();
  announce('Progress exported');
  return true;
}

export function backupReminder(rerender) {
  if (!store.backupDue()) return null;
  return el('section', { class: 'callout stack' },
    el('p', {}, 'Your progress is only on this device. Export a copy so a lost phone does not lose it.'),
    el('div', { class: 'row' },
      button('Export progress', async () => { if (await exportProgress()) rerender(); }),
      button('Remind me in a week', () => { store.snoozeBackup(); rerender(); })));
}
