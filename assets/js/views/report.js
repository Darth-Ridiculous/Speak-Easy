// "Report a mistake": two taps, with room to say what is wrong.
import * as store from '../store.js';
import { sendReports } from '../report.js';
import { el, button, announce } from './dom.js';

/** Resolves to the note (which may be empty), or null if the learner backed out. */
function askNote(what) {
  return new Promise((resolve) => {
    const note = el('textarea', { rows: '3', maxlength: String(store.NOTE_LENGTH), enterkeyhint: 'enter' });
    const close = () => dialog.close();
    const dialog = el('dialog', {
      class: 'report',
      'aria-labelledby': 'dialog-title',
      onclose: () => {
        window.removeEventListener('hashchange', close);
        dialog.remove();
        resolve(dialog.returnValue === 'send' ? note.value.trim() : null);
      },
    }, el('div', { class: 'dialog-body' },
      el('h2', { id: 'dialog-title' }, 'Report a mistake'),
      el('label', {}, 'Correction or reason (optional)', note),
      el('p', { class: 'muted' }, `Sends ${what} and your note to the people who look after Speak-Easy. No name or account.`),
      el('div', { class: 'dialog-actions' },
        button('Cancel', close),
        button('Send', () => dialog.close('send'), { class: 'primary' }))));
    document.body.append(dialog);
    window.addEventListener('hashchange', close);
    dialog.showModal();
    note.focus();
  });
}

/**
 * Asks for a note and sends the report. item() is read when tapped and returns
 * { kind, id, text, translation, context }. Resolves to false if the learner backed out.
 */
export async function reportMistake(pack, item, node) {
  const details = item();
  const note = await askNote(`this ${details.kind}`);
  if (note === null) return false;
  const key = store.addReport({ ...details, lang: pack.id, note });
  node.textContent = 'Sending report';
  await sendReports();
  const sent = store.getState().reports.some((r) => r.key === key && r.sent);
  node.textContent = sent ? 'Report sent. Report another' : 'Report saved. It will be sent later';
  announce(sent ? 'Report sent. Thank you.' : 'Report saved on this device. It will be sent later.');
  return true;
}

export function reportButton(pack, item, label = 'Report a mistake') {
  const node = button(label, () => reportMistake(pack, item, node), { class: 'quiet report-link' });
  return node;
}

/** Null for the learner's own words, which they can edit themselves. */
export function reportWord(pack, card) {
  if (card.own) return null;
  return reportButton(pack, () => wordReport(card));
}

export const wordReport = (card) => ({
  kind: 'word', id: card.id, text: card.word, translation: card.translation, context: card.sentence || '',
});
