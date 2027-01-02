// Pronunciation through the device's own voices. Nothing is downloaded or sent by this app.
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
synth?.getVoices(); // starts loading the list; some browsers fill it later

const RATE = 0.9;
const SLOW_RATE = 0.55;
// Apple lists these robotic or novelty voices next to the natural ones, often first.
const ROBOTIC = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const NATURAL = /premium|enhanced|natural|google/i;

const tag = (lang) => lang.toLowerCase().replace('_', '-');

function voiceFor(lang) {
  const wanted = tag(lang);
  const score = (v) => (tag(v.lang) === wanted ? 4 : 0)
    + (ROBOTIC.test(v.name) ? -8 : 0)
    + (NATURAL.test(v.name) ? 2 : 0)
    + (v.default ? 1 : 0);
  return synth.getVoices()
    .filter((v) => tag(v.lang).split('-')[0] === wanted.split('-')[0])
    .sort((a, b) => score(b) - score(a))[0];
}

/** False once the voice list is known to have nothing for this language. */
export function canSpeak(pack) {
  if (!synth) return false;
  // Until the list arrives, expect a voice, except for a language phones rarely have.
  return Boolean(voiceFor(pack.speechLang)) || (synth.getVoices().length === 0 && !pack.audioLink);
}

let run = 0; // identifies the latest request, so replaced ones stop reporting

/** Says one text, or a list in order. onEnd fires when it finishes, fails or is replaced. */
export function speak(pack, text, { slow = false, onEnd } = {}) {
  stopSpeaking();
  run += 1;
  const current = run;
  pendingEnd = onEnd;
  const texts = [text].flat();
  texts.forEach((part, i) => {
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.lang = pack.speechLang;
    utterance.voice = voiceFor(pack.speechLang) || null;
    utterance.rate = slow ? SLOW_RATE : RATE;
    const finish = () => { if (current === run) finished(); };
    utterance.onerror = finish;
    if (i === texts.length - 1) utterance.onend = finish;
    synth.speak(utterance);
  });
}

let pendingEnd;
function finished() {
  const callback = pendingEnd;
  pendingEnd = undefined;
  callback?.();
}

export function stopSpeaking() {
  if (!synth) return;
  run += 1;
  synth.cancel();
  finished();
}

// iPhones allow speech only after a tap has started it once.
if (synth) {
  window.addEventListener('click', () => synth.speak(new SpeechSynthesisUtterance('')), { once: true, capture: true });
}
