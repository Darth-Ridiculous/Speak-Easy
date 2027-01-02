import * as store from '../store.js';
import { counting, setCounting } from '../count.js';
import { goalOf } from '../goals.js';
import { isLoaded } from '../languages.js';
import { canSpeak, speak } from '../speech.js';
import { canOfferInstall, exportProgress, importControl } from './backup.js';
import {
  el, target, button, statement, announce, actions, row, confirmAction,
  monogram,
} from './dom.js';
import { reportMistake, wordReport } from './report.js';
import { QUOTE_KINDS } from '../quotes.js';

/** Settings is a short index; each language and the mistake reports have their own page. */
export function settingsView(ctx) {
  const pack = ctx.packs.find((p) => p.id === ctx.id);
  if (pack) return languageView(pack, ctx);
  if (ctx.id === 'reports') return reportsView(ctx);
  if (ctx.id === 'quotes') return quotesView(ctx);
  return indexView(ctx);
}

const flaggedCards = (packs) => packs.filter(isLoaded).flatMap((pack) => pack.cards
  .filter((card) => store.isFlagged(card.id))
  .map((card) => ({ pack, card })));

const back = (go) => actions(button('Back to Settings', () => go('settings')));

/** Ids of cards begin with their language, so flags can be told apart before its words are loaded. */
const flagsIn = (pack) => Object.keys(store.getState().flags).filter((id) => id.startsWith(`${pack.id}-`)).length;

const reportCount = (packs) => store.getState().reports.length + flaggedCards(packs).length
  + packs.filter((pack) => !isLoaded(pack)).reduce((sum, pack) => sum + flagsIn(pack), 0);

/** The languages whose words a page of Settings shows. */
export function settingsNeeds(packs, id) {
  if (id === 'reports') return packs.filter(flagsIn);
  if (id === 'quotes') return packs.filter((pack) => pack.id === store.getState().settings.active);
  return packs.filter((pack) => pack.id === id);
}

/** What the learner has reported, and cards flagged before reports could be sent. */
function reportsView({ packs, go, render }) {
  const { reports } = store.getState();
  const flagged = flaggedCards(packs);
  const total = reportCount(packs);
  if (total === 0) {
    return [
      statement('No reports', el('p', {}, 'If something looks wrong, tap “Report a mistake” beside it.')),
      back(go),
    ];
  }
  const waiting = reports.filter((r) => !r.sent).length;
  const count = `${total} ${total === 1 ? 'report' : 'reports'}`;
  const sendFlag = (pack, card) => {
    const node = button('Send report', async () => {
      if (!await reportMistake(pack, () => wordReport(card), node)) return;
      store.removeFlag(card.id);
      render();
    }, { class: 'quiet' });
    return node;
  };
  return [
    statement(count, el('p', {}, waiting ? `${waiting} not sent yet. Open the app with internet to send.` : reports.some((r) => r.kind === 'crash') ? 'Thank you for helping to improve Speak-Easy.' : 'Thank you for helping to correct the words.')),
    el('ul', { class: 'words entries' },
      [...reports].reverse().map((r) => el('li', {},
        r.kind === 'crash' ? el('strong', {}, 'A problem with the app') : el('strong', { lang: r.lang }, r.text),
        r.note ? el('span', {}, r.note) : null,
        el('span', { class: 'muted' }, r.sent ? 'Sent' : 'Waiting to send'))),
      flagged.map(({ pack, card }) => el('li', {},
        target(pack, 'strong', card.word), el('span', {}, card.translation), sendFlag(pack, card)))),
    button('Clear list', async () => {
      if (!await confirmAction({
        title: `Clear ${count}?`,
        text: waiting ? 'Reports not sent yet will never be sent. Your progress stays as it is.'
          : 'The list on this device is emptied. Your progress stays as it is.',
        action: 'Clear list',
      })) return;
      store.clearReports();
      announce('List cleared');
      render();
    }, { class: 'danger-text' }),
    back(go),
  ];
}

function quotesView({ packs, go }) {
  const { quotes } = store.getState();
  const daily = el('input', { type: 'checkbox' });
  daily.checked = quotes.daily;
  daily.addEventListener('change', () => {
    store.setDailyQuote(daily.checked);
    announce('Saved');
  });
  const boxes = Object.entries(QUOTE_KINDS).map(([kind, { many }]) => {
    const box = el('input', { type: 'checkbox' });
    box.addEventListener('change', () => {
      store.setQuoteKind(kind, box.checked);
      refresh();
      announce('Saved');
    });
    return { kind, many, box };
  });
  // The last kind stays on, so there is always a quote to show.
  const refresh = () => boxes.forEach(({ kind, box }) => {
    const { off } = store.getState().quotes;
    box.checked = !off.includes(kind);
    box.disabled = box.checked && off.length === boxes.length - 1;
  });
  refresh();
  return [
    statement('Quote of the day', el('p', {}, 'It is always on Home too.')),
    el('label', { class: 'check' }, daily, 'Show it when I first open the app each day'),
    el('fieldset', { class: 'section' },
      el('legend', {}, 'Quotes from'),
      boxes.map(({ many, box }) => el('label', { class: 'check' }, box, many)),
      el('p', { class: 'muted' }, 'Keep at least one.'),
      packs.filter((pack) => pack.quotes?.length).map((pack) => {
        const missing = Object.entries(QUOTE_KINDS).filter(([kind]) => !pack.quotes.some((q) => q.kind === kind));
        return missing.length ? el('p', { class: 'muted' }, `${pack.name} does not have these yet: ${missing.map(([, { many }]) => many).join(', ')}.`) : null;
      })),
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
    store.langProgress(pack.id).placementDone ? el('ul', { class: 'rows' },
      row('My goal', goalOf(store.langProgress(pack.id))?.label || 'Not set', () => {
        store.getState().settings.active = pack.id;
        store.save();
        go('goal');
      })) : null,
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
        text: `This removes ${learned} learned ${learned === 1 ? 'word' : 'words'}, with your own words, reviews, memory hooks and finished stories. It cannot be undone.`,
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

  const count = el('input', { type: 'checkbox' });
  count.checked = counting();
  count.addEventListener('change', () => {
    setCounting(count.checked);
    announce('Saved');
  });

  const quotaText = (pack) => {
    const quota = store.quotaFor(pack.id);
    return quota === 0 ? 'No new words' : `${quota} new a day`;
  };
  return [
    statement('Settings'),
    el('ul', { class: 'rows' },
      packs.map((pack) => row(pack.name, quotaText(pack), () => go(`settings/${pack.id}`))),
      row('Daily reminder', store.getState().reminder.time || 'Off', () => go('reminder')),
      row('Quote of the day', store.getState().quotes.daily ? 'Each day' : 'On Home only', () => go('settings/quotes')),
      canOfferInstall() ? row('Add to Home Screen', '', () => go('install')) : null,
      row('Your reports', String(reportCount(packs)), () => go('settings/reports'))),
    el('label', {}, 'Main language', primary),
    el('label', {}, 'Reading a story in English', english),
    el('div', {},
      el('label', { class: 'check' }, auto, 'Say words automatically'),
      el('p', { class: 'muted' }, 'Hear nothing? Turn the volume up and check that an iPhone is not in silent mode.')),
    el('section', { class: 'section stack' },
      el('h2', {}, 'Your data'),
      el('p', { class: 'muted' }, 'Progress is stored only on this device. Export it now and then to keep a backup.'),
      button('Export progress', exportProgress),
      importControl('Import progress from a file', render),
      el('div', {},
        el('label', { class: 'check' }, count, 'Include me in the user count'),
        el('p', { class: 'muted' }, 'On each day you open the app, it sends the date and whether this phone is new. No name, words or progress.'))),
    el('div', { class: 'maker' }, el('p', {}, 'Speak easy. Meet the world.'), el('p', {}, 'Made by SH'), monogram()),
  ];
}
