// Speaking practice: repeat a word or sentence, or say it from the English.
// It never changes the review schedule, because speech checks are only approximate.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { canSpeak, speak, stopSpeaking } from '../speech.js';
import {
  canCheck, canRecognise, canRecord, finishTake, recognise, record, stopMic,
} from '../mic.js';
import { sentenceKey, wordKey } from '../weak.js';
import { bestVerdict, judgeSentence, judgeWord, speakSession } from '../spoken.js';
import {
  el, target, button, hero, heading, statement, display, actions, announce, playButtons, posLabel, micIcon, soundsLike,
  bringUp,
} from './dom.js';
import { learnAction } from './lesson.js';
import { reportWord } from './report.js';

let session = null; // { langId, items, position, right, again }
let chosen = canRecognise ? 'check' : 'record'; // falls back to recording when checking is blocked
let player = null; // the learner's own take, while it plays

function dropPlayer() {
  if (!player) return;
  player.onended = null;
  player.pause();
  URL.revokeObjectURL(player.src);
  player = null;
}

/** Called whenever the screen changes. */
export function leaveSpeaking(route) {
  stopMic();
  dropPlayer();
  if (route !== 'speak') session = null;
}

const BLOCKED_TEXT = {
  'not-allowed': 'The microphone is not allowed here. Turn it on for this app or browser in your phone’s settings. You can still say the word aloud and compare.',
  'audio-capture': 'No microphone was found. You can still say the word aloud and compare.',
};

const VERDICTS = { right: 'Sounds right', close: 'Close', wrong: 'Not quite' };

export function speakView(ctx) {
  const { pack, go, render } = ctx;
  const { cards } = store.langProgress(pack.id);
  const learned = srs.learnedCards(pack, cards);
  if (learned.length === 0) {
    return [
      statement('Nothing to say yet', el('p', {}, 'Learn a few words and you can practice saying them here.')),
      learnAction(ctx),
    ];
  }
  if (!session || session.langId !== pack.id) {
    session = {
      langId: pack.id, items: speakSession(learned, cards), position: 0, right: 0, again: [],
    };
  }
  if (session.position >= session.items.length) return summaryView(pack, go, render);
  const item = session.items[session.position];
  return speakStep(ctx, item, {
    title: `Speaking, ${session.position + 1} of ${session.items.length}`,
    onMove: (right) => {
      if (right) session.right += 1;
      else session.again.push(item);
      session.position += 1;
      render();
    },
  });
}

function summaryView(pack, go, render) {
  const { again, right, items } = session;
  const restart = (next) => () => {
    session = next ? { ...session, items: next, position: 0, right: 0, again: [] } : null;
    render();
  };
  return [
    statement(`${right} of ${items.length} sounded right`,
      el('p', {}, again.length ? 'Say the others again while you still remember them.' : 'All of them. Well said.')),
    again.length
      ? el('ul', { class: 'words' }, again.map(({ card }) => el('li', {},
        target(pack, 'strong', card.word), el('span', {}, card.translation))))
      : null,
    again.length ? button('Say these again', restart(again)) : button('Practice more', restart(null)),
    actions(button('Go to Home', () => go('home'), { class: 'primary' })),
  ];
}

/** The round microphone button and its caption. onTap starts a take; idleText names it. */
export function micControl(onTap, idleText, idleLabel = () => 'Speak') {
  let live = false;
  const label = el('p', { class: 'mic-label' });
  const mic = button(micIcon(), () => (live ? finishTake() : onTap()), { class: 'mic' });
  const set = (on, name, text) => {
    live = on;
    mic.classList.toggle('is-live', on);
    mic.setAttribute('aria-label', name);
    label.textContent = text;
  };
  const control = {
    node: el('div', { class: 'mic-area' }, mic, label),
    idle: () => set(false, idleLabel(), idleText()),
    live: () => set(true, 'Stop', 'Listening. Tap when you are done.'),
    starting: () => { label.textContent = 'Starting the microphone.'; },
  };
  control.idle();
  return control;
}

/**
 * One thing to say. Kinds: 'word' and 'sentence' are repeated; 'recall' and 'translate' are
 * said from the English. In a test the first take that is heard counts. Calls onMove(right, tried)
 * and keeps what was missed as a weak spot.
 */
export function speakStep({ pack, render }, { card, kind }, { title, onMove, test = false }) {
  const sentence = kind === 'sentence' || kind === 'translate';
  const text = sentence ? card.sentence : card.word;
  const recall = kind === 'recall' || kind === 'translate';
  let judging = !test; // a test asks for a recording before the learner judges it
  let outcome = null; // 'right', 'close' or 'wrong' from the latest take
  let peeked = false; // repeating an answer just read is not the same as knowing it
  let mode = canCheck(pack) ? chosen : 'record';
  const move = (right, tried = true) => {
    // Hearing it first is easier, so only saying it from the English clears a weak spot.
    if (tried && (!right || (recall && !peeked))) {
      store.noteSaid(pack.id, sentence ? sentenceKey(card) : wordKey(card), right);
      store.save();
    }
    onMove(right, tried);
  };
  let take = 0; // ignores the result of a take that has been replaced

  const answer = el('div', { hidden: recall },
    recall ? target(pack, 'p', sentence ? text : card.stressed || card.word, { class: 'answer' }) : null,
    recall && !sentence && card.romanization ? el('p', { class: 'muted' }, card.romanization) : null,
    recall && sentence ? soundsLike(pack, text) : null,
    recall ? playButtons(pack, text, sentence ? 'sentence' : 'word') : null);
  const reveal = button('Show the answer', () => {
    peeked = true;
    answer.hidden = false;
    reveal.hidden = true;
  }, { class: 'quiet', hidden: !recall || test });
  const showAnswer = () => {
    if (!recall) return;
    answer.hidden = false;
    reveal.hidden = true;
  };

  const result = el('div', { class: 'said' });
  const mic = micControl(() => start(), () => (mode === 'check' ? 'Tap and say it' : 'Tap to record yourself'),
    () => (mode === 'check' ? 'Speak' : 'Record'));
  const bar = actions();
  const setBar = () => {
    if (mode === 'record' && judging) {
      // Nobody else judges a recording, so the learner does.
      bar.replaceChildren(el('div', { class: 'halves' },
        button('Needs practice', () => move(false)),
        button('Sounded right', () => move(true), { class: 'primary' })));
    } else {
      bar.replaceChildren(button(outcome ? 'Next' : (test ? 'I don’t know' : 'Skip'), () => move(outcome === 'right', Boolean(outcome) || test),
        { class: outcome ? 'primary' : '' }));
    }
  };

  const showCheck = ({ heard }) => {
    if (heard.length === 0) {
      result.replaceChildren(el('p', {}, 'Nothing was heard. Hold the phone closer and try again.'));
      bringUp(result);
      announce('Nothing was heard. Try again.');
      return;
    }
    if (kind === 'translate') outcome = bestVerdict(pack, card, (wanted) => judgeSentence(heard, wanted));
    else outcome = sentence ? judgeSentence(heard, card.sentence) : judgeWord(heard, card, pack);
    result.replaceChildren(
      el('h2', { class: outcome === 'right' ? 'is-correct' : 'is-wrong' }, VERDICTS[outcome]),
      el('p', {}, 'Heard: ', target(pack, 'span', heard[0].trim())),
    );
    announce(`${VERDICTS[outcome]}. Heard: ${heard[0]}`);
    if (outcome === 'right' || test) showAnswer();
    if (test) {
      mic.node.hidden = true;
      about.hidden = true;
      if (outcome !== 'right') {
        result.append(
          el('p', { class: 'muted' }, 'A sentence can often be said in more than one way.'),
          button('Mine is right too', () => move(true), { class: 'quiet' }),
        );
      }
    }
    setBar();
    bringUp(result, answer.hidden || !recall ? result : answer);
  };

  const showRecording = ({ blob }) => {
    dropPlayer();
    player = new Audio(URL.createObjectURL(blob));
    const mine = () => {
      stopSpeaking();
      player.onended = null;
      player.currentTime = 0;
      player.play().catch(() => {});
    };
    const compare = () => {
      mine();
      player.onended = () => speak(pack, text);
    };
    showAnswer();
    judging = true;
    setBar();
    result.replaceChildren(el('div', { class: 'pair' },
      button('Hear yourself', mine),
      canSpeak(pack) ? button('You, then the original', compare) : null));
    bringUp(result);
    announce('Recorded');
  };

  const showBlocked = (reason) => {
    if (mode === 'check' && canRecord && reason !== 'not-allowed') {
      mode = 'record';
      chosen = mode;
      outcome = null;
      result.replaceChildren(el('p', {}, 'Speech checking does not work in this browser. Record yourself and compare instead.'));
      switcher.hidden = true;
      explain();
    } else {
      mode = 'record';
      chosen = mode;
      result.replaceChildren(el('p', {}, BLOCKED_TEXT[reason] || BLOCKED_TEXT['audio-capture']));
      showAnswer();
      judging = true;
    }
    setBar();
  };

  const start = async () => {
    stopSpeaking();
    player?.pause();
    take += 1;
    const current = take;
    mic.starting();
    const checking = mode === 'check';
    const said = checking ? await recognise(pack.speechLang, mic.live) : await record(mic.live);
    if (!said || current !== take || !mic.node.isConnected) return;
    if (said.blocked) showBlocked(said.blocked);
    else {
      store.recordActivity();
      store.save();
      if (checking) showCheck(said);
      else showRecording(said);
    }
    mic.idle();
  };

  const note = el('p', { class: 'muted' });
  const explain = () => {
    note.textContent = mode === 'check'
      ? 'An approximate check. This app keeps no recording, but Apple or Google may process your voice to recognize the words.'
      : 'Your recording stays on this device and is gone when you move on.';
  };
  const switcher = button('', () => {
    chosen = mode === 'check' ? 'record' : 'check';
    render();
  }, { class: 'quiet', hidden: !(canCheck(pack) && canRecord) });
  switcher.textContent = mode === 'check' ? 'Record and compare instead' : 'Check what I say instead';

  explain();
  setBar();
  const usable = mode === 'check' || canRecord;
  const about = el('div', {}, note, switcher);
  return [
    hero(
      heading(title),
      recall ? display(null, sentence ? card.sentenceTranslation : card.translation) : display(pack, sentence ? text : card.stressed || card.word),
      recall || sentence || !card.romanization ? null : el('p', { class: 'reading' }, card.romanization),
      recall ? null : playButtons(pack, text, sentence ? 'sentence' : 'word'),
      el('p', {}, recall ? `${sentence ? '' : `${posLabel(card)}. `}Say it in ${pack.name}.`
        : (canSpeak(pack) ? 'Listen first, then say it.' : 'Say it aloud.')),
    ),
    recall || !sentence ? null : soundsLike(pack, text),
    recall ? null : el('p', { class: 'muted' }, sentence ? card.sentenceTranslation : card.translation),
    usable ? mic.node : el('p', {}, BLOCKED_TEXT['audio-capture']),
    result,
    recall ? el('div', {}, answer, reveal) : null,
    usable ? about : null,
    reportWord(pack, card),
    bar,
  ];
}
