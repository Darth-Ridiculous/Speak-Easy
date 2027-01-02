// Keeping progress safe: installing the app, exporting and importing, and the notes on Home.
import * as store from '../store.js';
import { countUnasked, setCounting } from '../count.js';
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
/** Phones are asked once there is something to lose, and not again after a no. */
const shouldAskInstall = () => isPhone && !installed() && !store.installDismissed() && store.wordCount() > 0;

const WHY_IT_MATTERS = isIOS
  ? 'iPhones can erase what a website has saved after about a week without a visit. Home Screen apps are spared.'
  : 'Browsers can erase what a website has saved when space runs low. Installed apps are much safer.';

/** The offer to install, with the reason, or null. */
export function installNote({ go, render }) {
  if (!shouldAskInstall()) return null;
  return el('section', { class: 'note stack' },
    el('p', {}, el('strong', {}, 'Keep the words you just learned. '), `They are only saved in this browser. ${WHY_IT_MATTERS}`),
    el('div', { class: 'pair' },
      button('Add to Home Screen', () => go('install')),
      button('Not now', () => { store.dismissInstall(); render(); })));
}

/** In the new app: takes over progress copied in the browser. */
export function bringControl(onDone) {
  if (!isIOS) return null;
  const status = el('p', { role: 'status' });
  return el('div', {}, button('Bring my progress', async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // Refused or not supported; the message below says what to do.
    }
    if (text && store.importData(text)) {
      announce('Progress brought over');
      onDone();
      return;
    }
    status.textContent = 'No copied progress was found. Go back to the browser, tap Copy my progress, then tap Paste when asked here.';
  }), status);
}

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
    isIOS && started ? el('li', {}, 'In the new app, tap Bring my progress, then Paste.') : null);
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

  const copied = el('p', { role: 'status' });
  return [
    statement('Keep it on your Home Screen', el('p', {}, 'Speak-Easy is a website, so it is not in the App Store or Google Play. Adding it to your Home Screen makes it work like any other app.')),
    el('section', { class: 'stack' },
      el('h2', {}, 'Why it is worth it'),
      el('ul', { class: 'steps' },
        el('li', {}, `Your words are kept. ${WHY_IT_MATTERS}`),
        el('li', {}, 'It works offline and opens with one tap.'),
        el('li', {}, 'It is free, needs no account, and you can remove it like any app.'))),
    isIOS && started
      ? el('div', { class: 'stack' },
        el('h2', {}, 'First, copy your progress'),
        el('p', {}, 'The new app starts empty. Copy your words here, then bring them over when you open it.'),
        button('Copy my progress', async () => {
          try {
            await navigator.clipboard.writeText(store.exportData());
            copied.textContent = 'Copied. Do not copy anything else until you have opened the new app.';
          } catch {
            copied.textContent = 'Copying is blocked in this browser. Export a file instead.';
          }
        }, { class: 'primary' }),
        copied,
        button('Export progress as a file instead', exportProgress, { class: 'quiet' }))
      : null,
    el('h2', {}, isIOS && started ? 'Then add the app' : 'How to add it'),
    body,
    actions(button(skipLabel, onSkip)),
  ];
}

/** At most one note on Home: the most urgent thing about keeping progress or coming back. */
export function homeNote({ pack, go, render }) {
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
  const install = installNote({ go, render });
  if (install) return install;
  if (countUnasked()) {
    const answer = (yes) => {
      setCounting(yes);
      announce(yes ? 'Thank you, you are counted' : 'Saved');
      render();
    };
    return el('section', { class: 'note stack' },
      el('p', {}, el('strong', {}, 'Can we count you? '), 'It shows how many people are learning. On days you open the app, it sends the date and whether this phone is new. No name, words or progress.'),
      el('div', { class: 'pair' },
        button('Count me in', () => answer(true)),
        button('No thanks', () => answer(false))));
  }
  if (!store.langProgress(pack.id).goal) {
    return el('section', { class: 'note stack' },
      el('p', {}, `Why are you learning ${pack.name}? Your answer decides which new words come first.`),
      el('div', { class: 'pair' },
        button('Choose a goal', () => go('goal')),
        button('No thanks', () => { store.setGoal(pack.id, 'any'); render(); })));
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
