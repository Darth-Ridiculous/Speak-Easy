// Conversations: a scripted partner who understands several replies to each line.
// Views take ctx: { pack, go, render, id }, where id is the conversation in the address.
import * as store from '../store.js';
import * as srs from '../srs.js';
import { replyKey } from '../weak.js';
import { abilities, wordsToGo } from '../abilities.js';
import { speak, stopSpeaking } from '../speech.js';
import { canCheck, recognise } from '../mic.js';
import { matchReply } from '../talk.js';
import { words } from '../spoken.js';
import { micControl } from './speak.js';
import {
  el, target, button, hero, heading, statement, actions, row, display, announce, playButtons,
  pageTitle, soundsLike,
} from './dom.js';
import { reportButton } from './report.js';

let session = null; // { id, turn, before, unaided, said: [{ reply, turn }], feedback }
let refused = false; // this browser has turned speech checking down

export function leaveTalk(route, id) {
  if (route !== 'talk' || session?.id !== id) session = null;
}

// More is asked as the learner knows more words: first more replies, then fuller ones.
const LEVELS = [
  { words: 0, share: 0.5, full: false },
  { words: 75, share: 0.75, full: false },
  { words: 150, share: 0.75, full: true },
];
const levelFor = (pack) => LEVELS
  .findLast((l) => srs.learnedCourse(pack, store.langProgress(pack.id).cards).length >= l.words);

/** How many replies must be spoken without hints before a conversation counts. */
const unaidedNeeded = (talk) => Math.ceil(talk.turns.length * session.level.share);
/** In full means at least half as many words as the suggested reply. */
const isShort = (heard, reply) => words(heard).length < words(reply.text).length / 2;

const toGo = (pack, talk) => wordsToGo(pack, store.langProgress(pack.id), talk);
const isDone = (pack, talk) => Object.hasOwn(store.langProgress(pack.id).talks, talk.id);

/** The first open conversation not finished yet, or null. */
export const freshTalk = (pack) => pack.conversations
  .find((t) => toGo(pack, t) === 0 && !isDone(pack, t)) || null;

const wordsText = (n) => `${n} ${n === 1 ? 'word' : 'words'}`;

/** The value of the Conversations row. */
export function talksValue(pack) {
  const fresh = pack.conversations.filter((t) => toGo(pack, t) === 0 && !isDone(pack, t)).length;
  if (fresh > 0) return `${fresh} to try`;
  const waits = pack.conversations.map((t) => toGo(pack, t)).filter(Boolean);
  return waits.length ? `Next in ${wordsText(Math.min(...waits))}` : 'All done';
}

export function talksView({ pack, go }) {
  const label = (talk) => [
    target(pack, 'span', talk.title),
    el('span', { class: 'sub' }, talk.titleTranslation),
  ];
  return [
    pageTitle('Conversations', el('p', {}, `${canCheck(pack) ? `Listen, then answer aloud in your own words. ${levelFor(pack).full ? 'You know enough to use full phrases now.' : 'One key word is enough to be understood.'}` : 'Read each line, then say your reply aloud.'} Each one opens once you have learned its words.`)),
    el('ul', { class: 'rows' }, pack.conversations.map((talk) => (toGo(pack, talk) === 0
      ? row(label(talk), isDone(pack, talk) ? 'Done' : 'To do', () => go(`talk/${talk.id}`))
      : el('li', { class: 'row' }, el('span', { class: 'muted' }, label(talk)),
        el('span', { class: 'value' }, `${wordsText(toGo(pack, talk))} to go`))))),
  ];
}

export function talkView(ctx) {
  const { pack, id } = ctx;
  const talk = pack.conversations.find((t) => t.id === id);
  if (!talk || toGo(pack, talk) > 0) return null;
  session ??= {
    id, turn: -1, said: [], unaided: 0, weak: 0, level: levelFor(pack),
  };
  if (session.turn < 0) return introView(ctx, talk);
  return session.turn < talk.turns.length ? turnView(ctx, talk) : endView(ctx, talk);
}

function introView({ pack, render }, talk) {
  const speechBlocked = refused || !canCheck(pack);
  return [
    hero(
      heading(target(pack, 'span', talk.title), { class: 'display display-m' }),
      el('p', {}, talk.titleTranslation),
    ),
    el('p', {}, talk.setting),
    speechBlocked ? null : el('p', {}, `To finish it, say at least ${unaidedNeeded(talk)} of ${talk.turns.length} replies without opening the hints.${session.level.full ? ' Use full phrases, not single words.' : ''}`),
    el('p', { class: 'muted' }, speechBlocked
      ? `${pack.recognition ? 'This browser cannot check speech' : `Phones cannot check spoken ${pack.name} yet`}. Say each reply aloud, then tap what you said.`
      : 'This app keeps no recording, but Apple or Google may process your voice to recognize the words.'),
    el('p', { class: 'muted' }, 'Written for Speak-Easy. A fluent speaker has not checked it.'),
    actions(button('Start', () => { session.turn = 0; render(); }, { class: 'primary' })),
  ];
}

function turnView({ pack, render }, talk) {
  const isBlocked = () => refused || !canCheck(pack);
  const speechBlocked = isBlocked();
  const turn = talk.turns[session.turn];
  const previous = session.said.at(-1);
  // The partner reacts to the last reply, then goes on.
  const lines = [previous?.reply.answer && {
    text: previous.reply.answer, translation: previous.reply.answerTranslation,
  }, turn].filter(Boolean);
  const text = lines.map((line) => line.text).join(' ');
  let helped = false;
  let askedForMore = false;
  let take = 0;

  const english = el('p', { hidden: true }, lines.map((line) => line.translation).join(' '));
  const translate = button('Show English', () => {
    english.hidden = false;
    translate.hidden = true;
  }, { class: 'quiet' });

  const answer = (reply, heard) => {
    session.said.push({ reply, turn });
    if (!helped) session.unaided += 1;
    // Without speech checking every reply is tapped, which says nothing about what is hard.
    if (!isBlocked() && !reply.personal) {
      store.noteSaid(pack.id, replyKey(talk, turn, reply), !helped);
      if (helped) session.weak += 1;
    }
    session.feedback = heard
      ? { heard, fuller: words(heard).join() === words(reply.text).join() ? null : reply.text } : null;
    session.turn += 1;
    store.recordActivity();
    if (session.turn === talk.turns.length) {
      session.first = !isDone(pack, talk);
      // Where speech cannot be checked, reaching the end has to be enough.
      session.counts = isBlocked() || session.unaided >= unaidedNeeded(talk);
      if (session.counts) store.finishTalk(pack.id, talk.id);
    }
    store.save();
    render();
  };

  const replies = el('div', { class: 'stack', hidden: true },
    el('p', {}, speechBlocked ? 'Say one of these aloud, then tap it.' : 'Say one of these, or tap it.'),
    el('div', { class: 'options replies' }, turn.replies.map((reply) => button([
      target(pack, 'span', reply.text),
      pack.read(reply.text) ? el('span', { class: 'sub' }, `Sounds like: ${pack.read(reply.text)}`) : null,
      el('span', { class: 'sub' }, reply.translation),
    ], () => answer(reply)))));
  const help = button('Show possible replies', () => showReplies(), { class: 'quiet' });
  const showReplies = () => {
    helped = true;
    help.hidden = true;
    replies.hidden = false;
  };

  const result = el('div', { class: 'said' });
  const listen = async () => {
    stopSpeaking();
    take += 1;
    const current = take;
    mic.starting();
    const said = await recognise(pack.speechLang, mic.live);
    if (!said || current !== take || !mic.node.isConnected) return;
    mic.idle();
    if (said.blocked) {
      refused = true;
      mic.node.hidden = true;
      result.replaceChildren(el('p', {}, said.blocked === 'not-allowed'
        ? 'The microphone is not allowed here. Say your reply aloud, then tap it.'
        : 'Speech checking does not work in this browser. Say your reply aloud, then tap it.'));
      showReplies();
      return;
    }
    if (said.heard.length === 0) {
      result.replaceChildren(el('p', {}, 'Nothing was heard. Hold the phone closer and try again.'));
      announce('Nothing was heard. Try again.');
      return;
    }
    const reply = matchReply(said.heard, turn.replies);
    if (reply && session.level.full && !askedForMore && !helped && isShort(said.heard[0], reply)) {
      askedForMore = true;
      result.replaceChildren(el('p', {}, 'Understood: ', target(pack, 'span', said.heard[0].trim())),
        el('p', {}, 'Now say it as a full phrase.'));
      announce('Understood. Now say it as a full phrase.');
      return;
    }
    if (reply) {
      if (session.level.full && isShort(said.heard[0], reply)) helped = true;
      answer(reply, said.heard[0].trim());
      return;
    }
    const { again } = pack;
    result.replaceChildren(
      again ? target(pack, 'p', again.text, { class: 'lead' }) : null,
      again ? el('p', { class: 'muted' }, again.translation) : '',
      el('p', {}, 'Heard: ', target(pack, 'span', said.heard[0].trim())),
    );
    announce(`Not understood. Heard: ${said.heard[0]}`);
    if (again) speak(pack, again.text);
    showReplies();
  };
  const mic = micControl(listen, () => 'Tap and reply');
  mic.node.hidden = speechBlocked;
  if (speechBlocked) showReplies();

  if (store.getState().settings.autoplay) speak(pack, text);
  const { feedback } = session;
  return [
    hero(
      heading(`${talk.partner}, ${session.turn + 1} of ${talk.turns.length}`),
      display(pack, text),
      soundsLike(pack, text),
      english,
      playButtons(pack, text, 'line'),
      translate,
    ),
    feedback ? el('div', { class: 'muted' },
      el('p', {}, 'You said: ', target(pack, 'span', feedback.heard)),
      feedback.fuller ? el('p', {}, 'In full: ', target(pack, 'span', feedback.fuller)) : null) : null,
    el('p', { class: 'lead' }, turn.goal),
    mic.node,
    result,
    help,
    replies,
    reportButton(pack, () => ({
      kind: 'conversation',
      id: talk.id,
      text,
      translation: lines.map((line) => line.translation).join(' '),
      context: `Replies: ${turn.replies.map((r) => `${r.text} = ${r.translation}`).join(' / ')}`,
    })),
  ];
}

function endText(all, counts, missing) {
  if (all) return 'You held the whole conversation on your own.';
  if (counts) return 'That counts as finished. Have it again and use fewer hints.';
  return `Say ${missing} more ${missing === 1 ? 'reply' : 'replies'} without hints to finish this conversation.`;
}

/** What finishing this conversation means for the learner's abilities. */
function abilityNotes(pack, talk) {
  const linked = abilities(pack, store.langProgress(pack.id)).filter((a) => a.talk === talk.id);
  return linked.map((a) => {
    if (a.done) return session.first ? el('p', { class: 'answer' }, `Now you can ${a.text}.`) : null;
    return el('p', {}, `Remember ${a.need - a.known} more ${a.need - a.known === 1 ? 'word' : 'words'} in reviews to reach “You can ${a.text}”.`);
  });
}

function endView({ pack, go, render }, talk) {
  const { said, unaided, counts } = session;
  const missing = unaidedNeeded(talk) - unaided;
  const line = (who, item) => el('li', {},
    el('strong', {}, who, ': '), target(pack, 'span', item.text),
    el('span', { class: 'sub' }, item.translation));
  const last = said.at(-1).reply;
  if (store.getState().settings.autoplay && last.answer) speak(pack, last.answer);
  return [
    canCheck(pack) ? statement(`${unaided} of ${said.length} without help`, el('p', {}, endText(unaided === said.length, counts, missing)))
      : statement('Conversation finished', el('p', {}, 'Say it all again without looking at the sounds and see how much stays with you.')),
    counts || !session.first ? abilityNotes(pack, talk) : null,
    session.weak ? el('p', {}, `${session.weak} ${session.weak === 1 ? 'reply was' : 'replies were'} hard. ${session.weak === 1 ? 'It is' : 'They are'} saved in Weak spots and will come back in your daily sessions.`) : null,
    session.weak ? button('Practice weak spots', () => go('weak')) : null,
    el('ul', { class: 'script' }, said.flatMap(({ turn, reply }) => [
      line(talk.partner, turn),
      line('You', reply),
      reply.answer ? line(talk.partner, { text: reply.answer, translation: reply.answerTranslation }) : null,
    ])),
    reportButton(pack, () => ({
      kind: 'conversation',
      id: talk.id,
      text: talk.title,
      translation: talk.titleTranslation,
      context: said.map((s) => `${s.turn.text} > ${s.reply.text}`).join(' / '),
    })),
    button('Have it again', () => { session = null; render(); }, counts ? {} : { class: 'primary' }),
    actions(button('Go to Home', () => go('home'), counts ? { class: 'primary' } : {})),
  ];
}
