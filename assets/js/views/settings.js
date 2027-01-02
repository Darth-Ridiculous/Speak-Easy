import * as store from '../store.js';
import { canSpeak, speak } from '../speech.js';
import { exportProgress } from './backup.js';
import {
  el, target, button, statement, announce, actions, row, confirmAction,
} from './dom.js';

/** Settings is a short index; each language and the flagged cards have their own page. */
export function settingsView(ctx) {
  const pack = ctx.packs.find((p) => p.id === ctx.id);
  if (pack) return languageView(pack, ctx);
  if (ctx.id === 'flags') return flagsView(ctx);
  return indexView(ctx);
}

const flaggedCards = (packs) => packs.flatMap((pack) => pack.cards
  .filter((card) => store.isFlagged(card.id))
  .map((card) => ({ pack, card })));

const back = (go) => actions(button('Back to Settings', () => go('settings')));

/** Cards the learner marked as wrong, ready to paste into a message. */
function flagsView({ packs, go, render }) {
  const flagged = flaggedCards(packs);
  if (flagged.length === 0) {
    return [
      statement('No flagged cards', el('p', {}, 'If a card looks wrong, flag it after answering and it is listed here.')),
      back(go),
    ];
  }
  const count = `${flagged.length} flagged ${flagged.length === 1 ? 'card' : 'cards'}`;
  const status = el('p', { role: 'status' });
  const text = flagged
    .map(({ card }) => `${card.id}: ${card.word} = ${card.translation} | ${card.sentence}`).join('\n');
  return [
    statement(count, el('p', {}, 'Copy the list and send it to whoever corrects the cards.')),
    button('Copy list', async () => {
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Copied.';
      } catch {
        status.textContent = 'Copying is blocked in this browser. Select the list and copy it by hand.';
      }
    }, { class: 'primary' }),
    status,
    el('ul', { class: 'words' }, flagged.map(({ pack, card }) => el('li', {},
      target(pack, 'strong', card.word), el('span', {}, card.translation)))),
    button('Clear flags', async () => {
      if (!await confirmAction({
        title: `Clear ${count}?`,
        text: 'The list is emptied. The cards and your progress stay as they are.',
        action: 'Clear flags',
      })) return;
      store.clearFlags();
      announce('Flags cleared');
      render();
    }, { class: 'danger-text' }),
    back(go),
  ];
}

function languageView(pack, { go }) {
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

  const { cards } = store.langProgress(pack.id);
  const learned = Object.keys(cards).length;
  return [
    statement(pack.name),
    el('label', {}, 'New words per day (0 to 20)', quota),
    el('label', {}, 'Typed answers', typed),
    pack.newScript
      ? el('p', { class: 'muted' }, `Typing needs a ${pack.name} keyboard. Add one in your phone’s keyboard settings first.`)
      : null,
    canSpeak(pack)
      ? button('Test the voice', () => speak(pack, pack.cards[0].word))
      : el('p', {}, `This device has no ${pack.name} voice. Add one in its text-to-speech or spoken content settings.`),
    button(`Reset ${pack.name} progress`, async () => {
      if (!await confirmAction({
        title: `Reset ${pack.name} progress?`,
        text: `This removes ${learned} learned ${learned === 1 ? 'word' : 'words'}, with reviews, memory hooks and finished stories. It cannot be undone.`,
        action: 'Reset progress',
      })) return;
      store.resetLanguage(pack.id);
      announce(`${pack.name} progress reset`);
      go('settings');
    }, { class: 'danger-text' }),
    back(go),
  ];
}

function indexView({ packs, go, render }) {
  const { settings } = store.getState();

  const primary = el('select', {},
    packs.map((pack) => el('option', { value: pack.id }, pack.name)));
  primary.value = settings.primary;
  primary.addEventListener('change', () => {
    store.getState().settings.primary = primary.value;
    store.save();
    render();
  });

  const auto = el('input', { type: 'checkbox' });
  auto.checked = settings.autoplay;
  auto.addEventListener('change', () => {
    store.setAutoplay(auto.checked);
    announce('Saved');
  });

  const english = el('select', {},
    el('option', { value: 'hold' }, 'Hold the button'),
    el('option', { value: 'press' }, 'Press to switch'));
  english.value = settings.english;
  english.addEventListener('change', () => {
    store.setEnglishMode(english.value);
    announce('Saved');
  });

  const status = el('p', { role: 'status' });
  const file = el('input', { type: 'file', accept: '.json,application/json', class: 'file-input' });
  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    status.textContent = '';
    if (await confirmAction({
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
        render();
        return;
      }
      status.textContent = 'That file could not be read as Speak-Easy progress. Nothing changed. Choose a file you exported from this app.';
    }
    file.value = '';
  });

  const quotaText = (pack) => {
    const quota = store.quotaFor(pack.id);
    return quota === 0 ? 'No new words' : `${quota} new a day`;
  };
  return [
    statement('Settings'),
    el('ul', { class: 'rows' },
      packs.map((pack) => row(pack.name, quotaText(pack), () => go(`settings/${pack.id}`))),
      row('Flagged cards', String(flaggedCards(packs).length), () => go('settings/flags'))),
    el('label', {}, 'Main language', primary),
    el('label', {}, 'Reading a story in English', english),
    el('div', {},
      el('label', { class: 'check' }, auto, 'Say words automatically'),
      el('p', { class: 'muted' }, 'Hear nothing? Turn the volume up and check that an iPhone is not in silent mode.')),
    el('section', { class: 'section stack' },
      el('h2', {}, 'Your data'),
      el('p', { class: 'muted' }, 'Progress is stored only on this device. Export it now and then to keep a backup.'),
      button('Export progress', exportProgress),
      el('label', {}, 'Import progress from a file', file),
      status),
  ];
}
