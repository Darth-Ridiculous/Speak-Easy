// Pronunciation through the device's own voices. Nothing is downloaded or sent by this app.
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
synth?.getVoices(); // starts loading the list; some browsers fill it later

const tag = (lang) => lang.toLowerCase().replace('_', '-');

function voiceFor(lang) {
  const voices = synth.getVoices();
  const base = tag(lang).split('-')[0];
  return voices.find((v) => tag(v.lang) === tag(lang))
    || voices.find((v) => tag(v.lang).split('-')[0] === base);
}

/** False once the voice list is known to have nothing for this language. */
export function canSpeak(pack) {
  return Boolean(synth) && (synth.getVoices().length === 0 || Boolean(voiceFor(pack.speechLang)));
}

export function speak(pack, text) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = pack.speechLang;
  utterance.voice = voiceFor(pack.speechLang) || null;
  utterance.rate = 0.9;
  synth.cancel();
  synth.speak(utterance);
}
