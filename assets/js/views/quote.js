// The quote of the day: the first screen of the day, and always open from Home.
import * as store from '../store.js';
import { QUOTE_KINDS, quoteOfDay } from '../quotes.js';
import {
  el, button, hero, heading, display, actions, playButtons, announce,
} from './dom.js';
import { reportButton } from './report.js';

/** Null if the pack has no quotes. */
export function quoteView({ pack, go }, { label, onNext }) {
  const quote = quoteOfDay(pack, store.getState().quotes.off);
  if (!quote) return null;

  // English takes the place of the quote, so it is never below the edge of the screen.
  let english = false;
  const toggle = button('Show in English', () => {
    english = !english;
    text.textContent = english ? quote.translation : quote.text;
    text.lang = english ? 'en' : pack.id;
    text.dir = english ? 'ltr' : pack.dir;
    if (reading) reading.hidden = english;
    toggle.textContent = english ? `Show in ${pack.name}` : 'Show in English';
    announce(text.textContent);
  });
  // The button does the same for keyboards and screen readers.
  const text = display(pack, quote.text, { onclick: () => toggle.click() });
  const reading = quote.romanization ? el('p', { class: 'reading' }, quote.romanization) : null;
  const credit = [quote.by, quote.source].filter(Boolean).join(', ');
  return [
    hero(
      heading('Quote of the day'),
      text,
      reading,
      playButtons(pack, quote.text, 'quote'),
    ),
    toggle,
    el('div', {},
      el('p', {}, credit || QUOTE_KINDS[quote.kind].one),
      credit ? el('p', { class: 'muted' }, QUOTE_KINDS[quote.kind].one) : null,
      quote.from ? el('p', { class: 'muted' }, `First written in ${quote.from}. This translation was made for Speak-Easy.`) : null),
    reportButton(pack, () => ({
      kind: 'quote', id: quote.id, text: quote.text, translation: quote.translation, context: credit,
    })),
    button('Choose your quotes', () => go('settings/quotes'), { class: 'quiet' }),
    actions(button(label, onNext, { class: 'primary' })),
  ];
}
