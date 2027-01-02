// A daily reminder as a calendar file. Without a server the app cannot send notifications
// at a set time, but every phone's calendar can.
export const WORD_DAYS = 60;

const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const escape = (text) => text.replace(/([\\;,])/g, '\\$1').replaceAll('\n', '\\n');

/** Calendar lines hold at most 75 bytes; longer ones continue after a space. */
function fold(line) {
  const size = (text) => new TextEncoder().encode(text).length;
  const lines = [''];
  for (const char of line) {
    if (size(lines.at(-1) + char) > 73) lines.push(' ');
    lines[lines.length - 1] += char;
  }
  return lines.join('\r\n');
}

/** The next words to come, then known ones again if the course is nearly done. */
export function reminderWords(pack, entries) {
  const known = (card) => Object.hasOwn(entries, card.id);
  return [...pack.cards.filter((c) => !known(c)), ...pack.cards.filter(known)].slice(0, WORD_DAYS);
}

/**
 * One repeating event, so deleting it once stops everything. cards, if any, replace the
 * text of the first days. Times carry no zone: 9:00 stays 9:00 when travelling.
 */
export function reminderCalendar({
  time, cards = [], language, link, now = new Date(),
}) {
  const [hours, minutes] = time.split(':').map(Number);
  const first = new Date(now);
  first.setHours(hours, minutes, 0, 0);
  if (first <= now) first.setDate(first.getDate() + 1);
  const sequence = Math.floor(now.getTime() / 60000);

  const event = (start, title, text, extra) => [
    'BEGIN:VEVENT',
    'UID:daily-reminder@speak-easy',
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `SEQUENCE:${sequence}`,
    `DTSTART:${stamp(start)}`,
    'DURATION:PT5M',
    extra,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(`${text}\n${link}`)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(title)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
  ];
  const days = cards.flatMap((card, i) => {
    const start = new Date(first);
    start.setDate(start.getDate() + i);
    return event(start, `${card.word}: ${card.translation}`, `${card.sentence}\n${card.sentenceTranslation}`,
      `RECURRENCE-ID:${stamp(start)}`);
  });
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Speak-Easy//EN', 'CALSCALE:GREGORIAN',
    ...event(first, `Practice ${language}`, 'A few minutes a day is enough.', 'RRULE:FREQ=DAILY'),
    ...days,
    'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
