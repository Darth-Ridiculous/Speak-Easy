import * as store from '../store.js';
import { canSpeak, speak } from '../speech.js';
import { exportProgress } from './backup.js';
import {
  el, target, button, statement, announce,
} from './dom.js';

/** Cards the learner marked as wrong, ready to paste into a message. */
function flaggedSection(packs, rerender) {
  const flagged = packs.flatMap((pack) => pack.cards
    .filter((card) => store.isFlagged(card.id))
    .map((card) => ({ pack, card })));
  const status = el('p', { role: 'status' });
  const text = flagged
    .map(({ card }) => `${card.id}: ${card.word} = ${card.translation} | ${card.sentence}`).join('\n');
  return el('section', { class: 'section stack' },
    el('h2', {}, 'Flagged cards'),
    flagged.length === 0
      ? el('p', { class: 'muted' }, 'Nothing flagged. If a card looks wrong, flag it after answering and it is listed here.')
      : [
        el('ul', { class: 'words' }, flagged.map(({ pack, card }) => el('li', {},
          target(pack, 'strong', card.word), el('span', {}, card.translation)))),
        button('Copy list', async () => {
          try {
            await navigator.clipboard.writeText(text);
            status.textContent = 'Copied.';
          } catch {
            status.textContent = 'Copying is blocked in this browser. Select the list and copy it by hand.';
          }
        }),
        button('Clear flags', () => {
          if (!window.confirm(`Clear all ${flagged.length} flags?`)) return;
          store.clearFlags();
          rerender();
        }),
        status,
      ]);
}

function languageSettings(pack, rerender) {
  const quota = el('input', {
    type: 'number', min: '0', max: '20', step: '1', inputmode: 'numeric',
  });
  quota.value = String(store.quotaFor(pack.id));
  quota.addEventListener('change', () => {
    if (quota.value.trim() !== '' && Number.isFinite(Number(quota.value))) {
      store.setQuota(pack.id, Number(quota.value));
      announce('Saved');
    }
    quota.value = String(store.quotaFor(pack.id));
  });

  const typed = el('select', {},
    el('option', { value: 'off' }, 'Off'),
    el('option', { value: 'familiar' }, 'For familiar words'),
    el('option', { value: 'always' }, 'Always'));
  typed.value = store.typedModeFor(pack);
  typed.addEventListener('change', () => {
    store.setTypedMode(pack.id, typed.value);
    announce('Saved');
  });

  return el('fieldset', { class: 'section' },
    el('legend', {}, pack.name),
    el('label', {}, 'New words per day (0 to 20)', quota),
    el('label', {}, 'Typed answers', typed),
    pack.alphabet
      ? el('p', { class: 'muted' }, `Typing needs a ${pack.name} keyboard. Add one in your phone’s keyboard settings first.`)
      : null,
    button(`Reset ${pack.name} progress`, () => {
      if (!window.confirm(`Reset all ${pack.name} progress? This cannot be undone.`)) return;
      store.resetLanguage(pack.id);
      announce(`${pack.name} progress reset`);
      rerender();
    }));
}

function soundSection(packs) {
  const auto = el('input', { type: 'checkbox' });
  auto.checked = store.getState().settings.autoplay;
  auto.addEventListener('change', () => {
    store.setAutoplay(auto.checked);
    announce('Saved');
  });
  return el('section', { class: 'section stack' },
    el('h2', {}, 'Sound'),
    el('label', { class: 'check' }, auto, 'Say words automatically'),
    packs.map((pack) => (canSpeak(pack)
      ? button(`Test ${pack.name}`, () => speak(pack, pack.cards[0].word))
      : el('p', {}, `This device has no ${pack.name} voice. Add one in its text-to-speech or spoken content settings.`))),
    el('p', { class: 'muted' }, 'Hear nothing? Turn the volume up and check that an iPhone is not in silent mode.'));
}

export function settingsView(packs, rerender) {
  const { settings } = store.getState();

  const primary = el('select', {},
    packs.map((pack) => el('option', { value: pack.id }, pack.name)));
  primary.value = settings.primary;
  primary.addEventListener('change', () => {
    store.getState().settings.primary = primary.value;
    store.save();
    rerender();
  });

  const status = el('p', { role: 'status' });
  const file = el('input', { type: 'file', accept: '.json,application/json', class: 'file-input' });
  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    if (window.confirm('Replace the progress on this device with the file?')) {
      let imported = false;
      try {
        imported = store.importData(await chosen.text());
      } catch {
        imported = false;
      }
      if (imported) {
        announce('Progress imported');
        rerender();
        return;
      }
      status.textContent = 'That file could not be read as Speak-Easy progress. Nothing changed. Choose a file you exported from this app.';
    }
    file.value = '';
  });

  return [
    statement('Settings'),
    el('label', {}, 'Primary language', primary),
    ...packs.map((pack) => languageSettings(pack, rerender)),
    soundSection(packs),
    flaggedSection(packs, rerender),
    el('section', { class: 'section stack' },
      el('h2', {}, 'Your data'),
      el('p', { class: 'muted' }, 'Progress is stored only on this device. Export it now and then to keep a backup.'),
      button('Export progress', exportProgress),
      el('label', {}, 'Import progress from a file', file),
      status),
  ];
}
