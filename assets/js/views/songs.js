// Songs: traditional ones to sing here, and modern ones to look up elsewhere.
// Views take ctx: { pack, go, id }, where id is the song in the address.
import { canSpeak, speak, stopSpeaking } from '../speech.js';
import { isIOS } from '../platform.js';
import {
  canPlay, hasTune, playTune, stopTune,
} from '../tune.js';
import { englishButton } from './stories.js';
import {
  el, target, button, hero, heading, statement, actions, row, sizeClass,
} from './dom.js';

const outside = (query, text) => el('a', {
  href: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, target: '_blank', rel: 'noopener',
}, text);

export function songsView({ pack, go }) {
  return [
    statement('Songs', el('p', {}, 'Melody helps words stick. Sing along, even quietly.')),
    el('section', {},
      el('h2', {}, 'Sing here'),
      el('ul', { class: 'rows' }, pack.songs.map((song) => row([
        target(pack, 'span', song.title), el('span', { class: 'sub' }, song.titleTranslation),
      ], canPlay && hasTune(song) ? 'With tune' : 'Words', () => go(`song/${song.id}`))))),
    el('section', { class: 'stack' },
      el('h2', {}, 'Modern songs'),
      el('p', {}, 'Learn these words, then listen for them. The links open a YouTube search and need internet.'),
      pack.modernSongs.map((song) => el('div', { class: 'modern' },
        el('p', {}, target(pack, 'strong', song.title), `, ${song.artist}`),
        el('p', { class: 'muted' }, song.about),
        el('ul', { class: 'words' }, song.words.map((word) => el('li', {},
          target(pack, 'strong', word.text), ` ${word.meaning}`))),
        el('p', {}, outside(`${song.title} ${song.artist}`, 'Find it on YouTube'))))),
  ];
}

export function songView({ pack, go, id }) {
  const song = pack.songs.find((s) => s.id === id);
  if (!song) return null;
  const tuned = canPlay && hasTune(song);
  const lines = song.lines.map((line) => el('div', {},
    target(pack, 'p', line.text, { class: 'lead story-line original' }),
    el('p', { class: 'lead story-line english' }, line.translation)));
  const page = el('div', { class: 'stack facing' }, lines);
  const mark = (current) => lines.forEach((node, i) => node.classList.toggle('is-sung', i === current));

  let sounding = null; // 'tune' or 'voice'
  const tune = button('Play the tune', () => {
    if (sounding === 'tune') {
      stopTune();
      return;
    }
    stopSpeaking();
    playTune(song, {
      onLine: mark,
      onEnd: () => {
        sounding = null;
        tune.textContent = 'Play the tune';
        mark(-1);
      },
    });
    sounding = 'tune';
    tune.textContent = 'Stop';
  }, { class: 'listen' });
  const voice = button('Hear the words', () => {
    if (sounding === 'voice') {
      stopSpeaking();
      return;
    }
    stopTune();
    speak(pack, song.lines.map((line) => line.text), {
      onEnd: () => {
        sounding = null;
        voice.textContent = 'Hear the words';
      },
    });
    sounding = 'voice';
    voice.textContent = 'Stop';
  }, { class: 'listen' });

  return [
    hero(
      heading(target(pack, 'span', song.title), { class: sizeClass(song.title) }),
      el('p', {}, song.titleTranslation),
      el('div', { class: 'pair' }, tuned ? tune : null, canSpeak(pack) ? voice : null),
    ),
    page,
    tuned && isIOS ? el('p', { class: 'muted' }, 'No tune? Turn off silent mode.') : null,
    el('p', { class: 'muted' }, `${song.origin} The translation was written for Speak-Easy and has not been checked by a fluent speaker.`),
    el('p', {}, outside(song.title, 'Hear it sung on YouTube')),
    button('Back to songs', () => go('songs')),
    actions(englishButton(pack, page)),
  ];
}
