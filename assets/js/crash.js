// What a report about the app failing holds, and which failures are worth offering one for.
// Nothing here is sent by itself: views/crash.js asks, and the learner decides.
import * as store from './store.js';

const FRAMES = 8;
const ID = /^[a-z0-9-]{1,40}$/;

const base = () => new URL('./', document.baseURI).href;

// Rejections that are expected now and then and do not mean the app is broken: a request that
// was stopped or had no connection, a refused microphone or autoplay, a phone that lacks something.
const EXPECTED = ['AbortError', 'NotAllowedError', 'NotSupportedError', 'NotReadableError', 'NetworkError', 'TimeoutError'];
const NO_CONNECTION = /failed to fetch|networkerror when attempting|^load failed$/i;

// The lines of a stack that name a place in some file. The message above them may hold addresses too.
const placed = (stack) => String(stack || '').split('\n')
  .filter((line) => line.includes('://') && /:\d+\)?\s*$/.test(line));

/** The places in the app's own code that a stack names, without the site's address. */
function frames(stack) {
  return placed(stack).filter((line) => line.includes(base()))
    .map((line) => /^([\w./-]+\.js)(?:\?[^:]*)?(:\d+(?::\d+)?)/.exec(line.slice(line.indexOf(base()) + base().length)))
    .filter(Boolean)
    .map(([, file, place]) => file + place)
    .slice(0, FRAMES);
}

/**
 * True if an uncaught error came from the app's own code. Errors of browser extensions and of
 * other sites (“Script error.”) have no place in it, and expected ones are left alone.
 */
export function isAppFailure(error, filename = '') {
  if (error && (EXPECTED.includes(error.name) || NO_CONNECTION.test(error.message))) return false;
  // The innermost place decides, so an extension calling into the app is not the app's failure.
  const [innermost] = placed(error?.stack);
  return innermost ? innermost.includes(base()) : filename.startsWith(base());
}

/** Everything the learner has typed, which must never leave inside an error message. */
function typedByLearner() {
  const { progress, reports } = store.getState();
  return [
    ...Object.values(progress).flatMap((p) => [
      ...p.own.flatMap((w) => [w.word, w.translation, w.sentence, w.sentenceTranslation]),
      ...Object.values(p.cards).map((c) => c.hook),
    ]),
    ...reports.map((r) => r.note),
  ].filter((text) => text && text.length > 2).sort((a, b) => b.length - a.length);
}

/**
 * The message without anything that could be data: text the browser quotes from what it could
 * not read, addresses, and anything the learner typed. Quoted names from the code stay.
 */
function cleanMessage(error) {
  let text = String((error && typeof error === 'object' ? error.message : error) || 'Unknown error');
  text = text.replaceAll(base(), '').replace(/[a-z][a-z-]*:\/\/\S+/gi, '…')
    .replace(/"[\s\S]*"|`[\s\S]*`/g, '…') // first mark to last: what is quoted may hold marks itself
    .replace(/'([^']*)'/g, (quoted, inside) => (/^[A-Za-z_$][\w$]{0,30}$/.test(inside) ? quoted : '…'));
  for (const typed of typedByLearner()) text = text.replaceAll(typed, '…');
  return error?.name ? `${error.name}: ${text}` : text;
}

/** The screen's address, such as story/es-s0. Anything that is not a plain name or id is left out. */
function screen() {
  const [name = '', id = ''] = location.hash.replace(/^#\//, '').split('/');
  if (!/^[a-z]{0,20}$/.test(name)) return 'unknown';
  // An id of a learner's own word says nothing about the failure.
  return ID.test(id) && !id.startsWith('own-') ? `${name}/${id}` : name || 'home';
}

/**
 * The report, in the fields mistake reports already use: the screen as its id, the message as
 * its text and the stack as its context. The store adds the date and the app version.
 */
export function crashReport(error, filename = '', line = 0) {
  let places = frames(error?.stack);
  if (!places.length && filename.startsWith(base())) places = frames(`${filename}:${line}`);
  return {
    kind: 'crash',
    id: screen(),
    lang: store.getState().settings.active || '',
    text: cleanMessage(error),
    context: places.join('\n'),
  };
}
