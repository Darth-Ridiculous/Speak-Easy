// The microphone: recognising speech through the browser's own service, and recording a
// take to play back. Takes live in memory only and are dropped after use.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export const canRecognise = Boolean(Recognition);
/** Whether what is said in this language can be checked. */
export const canCheck = (pack) => canRecognise && pack.recognition;
export const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

const MAX_MS = 12000;
const STOP_GRACE_MS = 2000;
// Errors after which trying again in this browser will not help.
const BLOCKED = ['not-allowed', 'service-not-allowed', 'language-not-supported', 'audio-capture', 'network'];

let active = null; // { stop, cancel } of the take in progress

export function stopMic() {
  active?.cancel();
  active = null;
}

/** Ends a take early and keeps what was said. */
export const finishTake = () => active?.stop();

/**
 * Listens for one answer. Resolves to { heard: [texts] } with the likeliest first (empty if
 * nothing was understood), { blocked: reason }, or null if cancelled. With `pauses` it keeps
 * listening through silence until it is stopped.
 */
export function recognise(lang, onLive, { pauses = false, maxMs = MAX_MS } = {}) {
  stopMic();
  return new Promise((resolve) => {
    const recogniser = new Recognition();
    let heard = [];
    let blocked = '';
    let limit;
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(limit);
      if (active === take) active = null;
      resolve(result);
    };
    const settle = () => finish(blocked ? { blocked } : { heard });
    const take = {
      stop: () => {
        recogniser.stop();
        // Some phones never report the end.
        clearTimeout(limit);
        limit = setTimeout(() => { recogniser.abort(); settle(); }, STOP_GRACE_MS);
      },
      cancel: () => { finish(null); recogniser.abort(); },
    };
    active = take;

    recogniser.lang = lang;
    recogniser.continuous = pauses;
    recogniser.interimResults = true;
    recogniser.maxAlternatives = 5;
    recogniser.onstart = () => {
      if (done) return;
      limit = setTimeout(take.stop, maxMs);
      onLive();
    };
    recogniser.onresult = ({ results }) => {
      const parts = [...results];
      heard = parts.length === 1
        ? [...parts[0]].map((a) => a.transcript)
        : [parts.map((p) => p[0].transcript).join(' ')];
    };
    recogniser.onerror = ({ error }) => { if (BLOCKED.includes(error)) blocked = error; };
    recogniser.onend = settle;
    try {
      recogniser.start();
    } catch {
      finish({ blocked: 'service-not-allowed' });
    }
  });
}

/** Records one take. Resolves to { blob }, { blocked: reason }, or null if cancelled. */
export async function record(onLive) {
  stopMic();
  let cancelled = false;
  const waiting = { stop: () => {}, cancel: () => { cancelled = true; } };
  active = waiting;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    if (active === waiting) active = null;
    if (cancelled) return null;
    return { blocked: error.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture' };
  }
  const release = () => stream.getTracks().forEach((track) => track.stop());
  if (cancelled) {
    release();
    return null;
  }
  return new Promise((resolve) => {
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    const end = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    const limit = setTimeout(end, MAX_MS);
    const take = { stop: end, cancel: () => { cancelled = true; end(); } };
    active = take;
    recorder.ondataavailable = ({ data }) => { if (data.size > 0) chunks.push(data); };
    recorder.onstop = () => {
      clearTimeout(limit);
      release();
      if (active === take) active = null;
      resolve(cancelled ? null : { blob: new Blob(chunks, { type: recorder.mimeType }) });
    };
    recorder.start();
    onLive();
  });
}
