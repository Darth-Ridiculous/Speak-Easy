// Setting up a daily reminder through the phone's calendar.
import * as store from '../store.js';
import { giveFile } from '../platform.js';
import { WORD_DAYS, reminderCalendar, reminderWords } from '../reminder.js';
import { el, button, statement, actions } from './dom.js';

const DEFAULT_TIME = '09:00';

export function reminderView({ pack, go, render }) {
  const { reminder } = store.getState();
  const time = el('input', { type: 'time', value: reminder.time || DEFAULT_TIME, required: true });
  const words = el('input', { type: 'checkbox' });
  words.checked = reminder.words;
  const status = el('p', { role: 'status' });

  const add = async () => {
    if (!time.value) {
      status.textContent = 'Choose a time first.';
      time.focus();
      return;
    }
    const text = reminderCalendar({
      time: time.value,
      cards: words.checked ? reminderWords(pack, store.langProgress(pack.id).cards) : [],
      language: pack.name,
      link: new URL('./', document.baseURI).href.split('#')[0],
    });
    if (!await giveFile(text, 'speak-easy-reminder.ics', 'text/calendar')) return;
    store.setReminder(time.value, words.checked);
    render();
  };

  return [
    statement('Daily reminder', el('p', {}, 'Your phone’s calendar reminds you, so it works even when the app is closed.')),
    el('label', {}, 'Time', time),
    el('div', {},
      el('label', { class: 'check' }, words, 'Show a word of the day'),
      el('p', { class: 'muted' }, `Each alert shows a ${pack.name} word and its meaning for the next ${WORD_DAYS} days. After that it is a plain reminder until you add more.`)),
    reminder.time
      ? el('section', { class: 'section stack' },
        el('h2', {}, 'Finish in your calendar'),
        el('ol', { class: 'steps' },
          el('li', {}, 'Open speak-easy-reminder.ics. If you saved it, it is in Files or Downloads.'),
          el('li', {}, 'Add all the events.'),
          el('li', {}, 'Check that the event has an alert at its start time.')),
        el('p', { class: 'muted' }, 'To change or stop the reminder, first delete the repeating event in your calendar.'))
      : null,
    status,
    actions(
      button(reminder.time ? 'Make a new calendar file' : 'Add to calendar', add, { class: reminder.time ? '' : 'primary' }),
      reminder.time ? button('Go to Home', () => go('home'), { class: 'primary' }) : null,
    ),
  ];
}
