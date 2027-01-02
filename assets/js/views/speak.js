// Speaking practice: repeat a word or sentence, or say it from the English.
// It never changes the review schedule, because speech checks are only approximate.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { canSpeak, speak, stopSpeaking } from '../speech.js';
import {
  canRecognise, canRecord, finishTake, recognise, record, stopMic,
} from '../mic.js';
import { judgeSentence, judgeWord, speakSession } from '../spoken.js';
import {
  el, target, button, hero, heading, statement, display, actions, announce, playButtons, posLabel, micIcon,
} from './dom.js';

let session = null; // { langId, items, position, right, again }
let mode = canRecognise ? 'check' : 'record'; // falls back to recording when checking is blocked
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
      actions(button('Go to Home', () => go('home'), { class: 'primary' })),
    ];
  }
  if (!session || session.langId !== pack.id) {
    session = {
      langId: pack.id, items: speakSession(learned, cards), position: 0, right: 0, again: [],
    };
  }
  return session.position < session.items.length ? stepView(ctx) : summaryView(pack, go, render);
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

function stepView({ pack, render }) {
  const item = session.items[session.position];
  const { card, kind } = item;
  const sentence = kind === 'sentence';
  const text = sentence ? card.sentence : card.word;
  const recall = kind === 'recall';
  let outcome = null; // 'right', 'close' or 'wrong' from the latest take
  let take = 0; // ignores the result of a take that has been replaced

  const move = (right) => {
    if (right) session.right += 1;
    else session.again.push(item);
    session.position += 1;
    render();
  };

  const answer = el('div', { hidden: recall },
    recall ? target(pack, 'p', card.stressed || card.word, { class: 'answer' }) : null,
    recall && card.romanization ? el('p', { class: 'muted' }, card.romanization) : null,
    recall ? playButtons(pack, card.word) : null);
  const reveal = button('Show the answer', () => {
    answer.hidden = false;
    reveal.hidden = true;
  }, { class: 'quiet', hidden: !recall });
  const showAnswer = () => {
    if (!recall) return;
    answer.hidden = false;
    reveal.hidden = true;
  };

  const result = el('div', { class: 'said' });
  const label = el('p', { class: 'mic-label' });
  const mic = button(micIcon(), () => (live ? finishTake() : start()), { class: 'mic' });
  const bar = actions();
  let live = false;

  const idle = () => {
    live = false;
    mic.classList.remove('is-live');
    mic.setAttribute('aria-label', mode === 'check' ? 'Speak' : 'Record');
    label.textContent = mode === 'check' ? 'Tap and say it' : 'Tap to record yourself';
  };
  const onLive = () => {
    live = true;
    mic.classList.add('is-live');
    mic.setAttribute('aria-label', 'Stop');
    label.textContent = 'Listening. Tap when you are done.';
  };
  const setBar = () => {
    if (mode === 'record') {
      // Nobody else judges a recording, so the learner does.
      bar.replaceChildren(el('div', { class: 'halves' },
        button('Needs practice', () => move(false)),
        button('Sounded right', () => move(true), { class: 'primary' })));
    } else {
      bar.replaceChildren(button(outcome ? 'Next' : 'Skip', () => move(outcome === 'right'),
        { class: outcome ? 'primary' : '' }));
    }
  };

  const showCheck = ({ heard }) => {
    if (heard.length === 0) {
      result.replaceChildren(el('p', {}, 'Nothing was heard. Hold the phone closer and try again.'));
      announce('Nothing was heard. Try again.');
      return;
    }
    outcome = sentence ? judgeSentence(heard, card.sentence) : judgeWord(heard, card, pack);
    result.replaceChildren(
      el('h2', { class: outcome === 'right' ? 'is-correct' : 'is-wrong' }, VERDICTS[outcome]),
      el('p', {}, 'Heard: ', target(pack, 'span', heard[0].trim())),
    );
    announce(`${VERDICTS[outcome]}. Heard: ${heard[0]}`);
    if (outcome === 'right') showAnswer();
    setBar();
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
    result.replaceChildren(el('div', { class: 'pair' },
      button('Hear yourself', mine),
      canSpeak(pack) ? button('You, then the original', compare) : null));
    announce('Recorded');
  };

  const showBlocked = (reason) => {
    if (mode === 'check' && canRecord && reason !== 'not-allowed') {
      mode = 'record';
      outcome = null;
      result.replaceChildren(el('p', {}, 'Speech checking does not work in this browser. Record yourself and compare instead.'));
      switcher.hidden = true;
      explain();
    } else {
      mode = 'record';
      result.replaceChildren(el('p', {}, BLOCKED_TEXT[reason] || BLOCKED_TEXT['audio-capture']));
      showAnswer();
    }
    setBar();
  };

  const start = async () => {
    stopSpeaking();
    player?.pause();
    take += 1;
    const current = take;
    label.textContent = 'Starting the microphone.';
    const checking = mode === 'check';
    const said = checking ? await recognise(pack.speechLang, onLive) : await record(onLive);
    if (!said || current !== take || !mic.isConnected) return;
    if (said.blocked) showBlocked(said.blocked);
    else {
      store.recordActivity();
      store.save();
      if (checking) showCheck(said);
      else showRecording(said);
    }
    idle();
  };

  const note = el('p', { class: 'muted' });
  const explain = () => {
    note.textContent = mode === 'check'
      ? 'An approximate check. This app keeps no recording, but Apple or Google may process your voice to recognize the words.'
      : 'Your recording stays on this device and is gone when you move on.';
  };
  const switcher = button('', () => {
    mode = mode === 'check' ? 'record' : 'check';
    render();
  }, { class: 'quiet', hidden: !(canRecognise && canRecord) });
  switcher.textContent = mode === 'check' ? 'Record and compare instead' : 'Check what I say instead';

  idle();
  explain();
  setBar();
  const usable = mode === 'check' || canRecord;
  return [
    hero(
      heading(`Speaking, ${session.position + 1} of ${session.items.length}`),
      recall ? display(null, card.translation) : display(pack, sentence ? text : card.stressed || card.word),
      recall ? null : playButtons(pack, text, sentence ? 'sentence' : 'word'),
      el('p', {}, recall ? `${posLabel(card)}. Say it in ${pack.name}.`
        : (canSpeak(pack) ? 'Listen first, then say it.' : 'Say it aloud.')),
    ),
    recall ? null : el('p', { class: 'muted' }, sentence ? card.sentenceTranslation : card.translation),
    usable ? el('div', { class: 'mic-area' }, mic, label) : el('p', {}, BLOCKED_TEXT['audio-capture']),
    result,
    recall ? el('div', {}, answer, reveal) : null,
    usable ? el('div', {}, note, switcher) : null,
    bar,
  ];
}
