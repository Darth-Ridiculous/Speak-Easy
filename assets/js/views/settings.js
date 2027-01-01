import * as store from '../store.js';
import { todayStr } from '../util.js';
import {
  el, button, heading, announce,
} from './dom.js';

function download() {
  const url = URL.createObjectURL(new Blob([store.exportData()], { type: 'application/json' }));
  const link = el('a', { href: url, download: `speak-easy-${todayStr()}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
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
  typed.value = store.typedModeFor(pack.id);
  typed.addEventListener('change', () => {
    store.setTypedMode(pack.id, typed.value);
    announce('Saved');
  });

  return el('fieldset', { class: 'panel' },
    el('legend', {}, pack.name),
    el('label', {}, 'New words per day (0 to 20)', quota),
    el('label', {}, 'Typed answers', typed),
    button(`Reset ${pack.name} progress`, () => {
      if (!window.confirm(`Reset all ${pack.name} progress? This cannot be undone.`)) return;
      store.resetLanguage(pack.id);
      announce(`${pack.name} progress reset`);
      rerender();
    }));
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
    heading('Settings'),
    el('label', {}, 'Primary language', primary),
    ...packs.map((pack) => languageSettings(pack, rerender)),
    el('section', { class: 'panel stack' },
      el('h2', {}, 'Your data'),
      el('p', { class: 'muted' }, 'Progress is stored only on this device. Export it now and then to keep a backup.'),
      button('Export progress', download),
      el('label', {}, 'Import progress from a file', file),
      status),
  ];
}
