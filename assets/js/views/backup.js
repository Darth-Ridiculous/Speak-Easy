// Keeping progress safe: installing the app, exporting and importing, and the notes on Home.
import * as store from '../store.js';
import { todayStr } from '../util.js';
import {
  atRisk, canPrompt, giveFile, inOtherApp, installed, isIOS, isPhone, onPromptReady, promptInstall,
} from '../platform.js';
import {
  el, button, announce, statement, actions, confirmAction,
} from './dom.js';

/** Saves a copy of all progress. */
export async function exportProgress() {
  if (!await giveFile(store.exportData(), `speak-easy-${todayStr()}.json`, 'application/json')) return false;
  store.backupDone();
  announce('Progress exported');
  return true;
}

/** A file picker that replaces all progress; compact shows it as a single button. */
export function importControl(label, onDone, { compact = false } = {}) {
  const status = el('p', { role: 'status' });
  const file = el('input', { type: 'file', accept: '.json,application/json', class: 'file-input' });
  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    status.textContent = '';
    // With nothing saved yet there is nothing to lose.
    if (store.wordCount() === 0 || await confirmAction({
      title: `Replace your progress with “${chosen.name}”?`,
      text: 'Everything saved on this device is replaced by the file. It cannot be undone.',
      action: 'Replace progress',
    })) {
      let imported = false;
      try {
        imported = store.importData(await chosen.text());
      } catch {
        imported = false;
      }
      if (imported) {
        announce('Progress imported');
        onDone();
        return;
      }
      status.textContent = 'That file could not be read as Speak-Easy progress. Nothing changed. Choose a file you exported from this app.';
    }
    file.value = '';
  });
  if (!compact) return el('div', {}, el('label', {}, label, file), status);
  file.hidden = true;
  return el('div', {}, button(label, () => file.click(), { class: 'quiet' }), file, status);
}

export const canOfferInstall = () => !installed() && (isPhone || canPrompt());
/** Phones are asked before the first lesson, because progress may not move to the installed app. */
export const shouldAskInstall = () => isPhone && !installed() && !store.installDismissed();

const IOS_STEPS = [
  'Tap the Share button. If you do not see it, tap the three dots first.',
  'Choose Add to Home Screen, then Add.',
  'Open Speak-Easy from its new icon.',
];
const ANDROID_STEPS = [
  'Open your browser’s menu.',
  'Choose Install app or Add to Home screen.',
  'Open Speak-Easy from its new icon.',
];

/** How to install. onSkip leaves without installing. */
export function installView({ skipLabel, onSkip }) {
  const started = store.wordCount() > 0;
  const body = el('div', { class: 'stack' });
  const steps = () => el('ol', { class: 'steps' },
    inOtherApp ? el('li', {}, `Open this page in ${isIOS ? 'Safari' : 'Chrome'}. It cannot be added from inside another app.`) : null,
    (isIOS ? IOS_STEPS : ANDROID_STEPS).map((step) => el('li', {}, step)),
    isIOS && started ? el('li', {}, 'In the new app, tap “I have an exported file” and choose it.') : null);
  const fill = () => {
    if (!canPrompt()) {
      body.replaceChildren(steps());
      return;
    }
    const install = button('Install Speak-Easy', async () => {
      install.disabled = true;
      const accepted = await promptInstall();
      if (accepted) body.replaceChildren(el('p', { role: 'status' }, 'Installed. Open Speak-Easy from its new icon.'));
      else fill();
    }, { class: 'primary' });
    body.replaceChildren(install);
  };
  fill();
  onPromptReady(() => { if (body.isConnected) fill(); });

  return [
    statement('Keep it on your Home Screen', el('p', {}, started
      ? 'Browsers can clear saved progress. The installed app keeps it, and works offline.'
      : 'Do this first. Browsers can clear saved progress, and the installed app keeps it. It works offline too.')),
    isIOS && started
      ? el('div', { class: 'stack' },
        el('p', {}, 'The new app starts empty, so export your progress before you begin.'),
        button('Export progress', exportProgress))
      : null,
    body,
    actions(button(skipLabel, onSkip)),
  ];
}

/** At most one note on Home: the most urgent thing about keeping progress or coming back. */
export function homeNote({ go, render }) {
  const risky = atRisk();
  if (store.backupDue(risky)) {
    const later = button('Remind me in a week', () => { store.snoozeBackup(); render(); });
    const save = button('Export progress', async () => { if (await exportProgress()) render(); });
    return el('section', { class: 'note stack' },
      el('p', {}, risky
        ? 'Your progress is only in this browser, which can clear it if you stay away for a week or so.'
        : 'Your progress is only on this device. Export a copy so a lost phone does not lose it.'),
      el('div', { class: 'pair' },
        risky && canOfferInstall() ? button('Add to Home Screen', () => go('install')) : null, save, later));
  }
  if (store.reminderDue()) {
    return el('section', { class: 'note stack' },
      el('p', {}, 'Want a daily reminder? You pick the time, and it can show a word of the day on your lock screen.'),
      el('div', { class: 'pair' },
        button('Choose a time', () => go('reminder')),
        button('No thanks', () => { store.declineReminder(); render(); })));
  }
  return null;
}
