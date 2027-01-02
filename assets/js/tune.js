// Song tunes, played by the browser from written notes. No recordings, so it works offline.
const STEPS = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};
const NOTE = /^([A-G])([#b]?)(\d)(?::(\d*\.?\d+))?$/;
const VOLUME = 0.25;

/** 'C4 F#4:.5' as [{ frequency, beats }]. Without a length a note lasts one beat. Throws on a bad note. */
export function parseNotes(text) {
  return text.split(' ').map((note) => {
    const match = NOTE.exec(note);
    if (!match) throw new Error(`Not a note: ${note}`);
    const [, letter, accidental, octave, beats] = match;
    const shift = { '#': 1, b: -1 }[accidental] || 0;
    const semitones = STEPS[letter] + shift + 12 * (Number(octave) - 4) - 9; // from A4
    return { frequency: 440 * 2 ** (semitones / 12), beats: beats ? Number(beats) : 1 };
  });
}

const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
export const canPlay = Boolean(Context);
export const hasTune = (song) => song.lines.every((line) => line.notes);

let context = null;
let playing = null; // { output, timers, onEnd }

export function stopTune() {
  if (!playing) return;
  const { output, timers, onEnd } = playing;
  playing = null;
  timers.forEach(clearTimeout);
  output.disconnect();
  onEnd();
}

/** Plays a song. onLine gets the number of each line as it begins; onEnd fires once, also when stopped. */
export function playTune(song, { onLine, onEnd }) {
  stopTune();
  context ??= new Context();
  context.resume();
  const output = context.createGain();
  output.gain.value = VOLUME;
  output.connect(context.destination);
  const beat = 60 / song.bpm;
  const start = context.currentTime + 0.1;
  const timers = [];
  let at = 0;
  song.lines.forEach((line, i) => {
    timers.push(setTimeout(() => onLine(i), (at + 0.1) * 1000));
    for (const { frequency, beats } of parseNotes(line.notes)) {
      const length = beats * beat;
      const tone = context.createOscillator();
      const shape = context.createGain();
      tone.type = 'triangle';
      tone.frequency.value = frequency;
      // A soft start and a fade keep repeated notes apart without clicks.
      shape.gain.setValueAtTime(0, start + at);
      shape.gain.linearRampToValueAtTime(1, start + at + 0.02);
      shape.gain.linearRampToValueAtTime(0, start + at + length * 0.95);
      tone.connect(shape).connect(output);
      tone.start(start + at);
      tone.stop(start + at + length);
      at += length;
    }
  });
  timers.push(setTimeout(stopTune, (at + 0.3) * 1000));
  playing = { output, timers, onEnd };
}
