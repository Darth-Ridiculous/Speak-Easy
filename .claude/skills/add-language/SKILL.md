---
name: add-language
description: Write a new language for Speak-Easy, or extend one that exists with more words, stories, conversations, expressions or songs. Use when asked to add, start, expand or deepen a language in packs/.
---

# Add a language

A language is a folder in `packs/`. The app reads every language's `pack.json` at each opening but loads the other files only for the language in use, so put nothing large in `pack.json`. The file formats are in `README.md` under "Adding a language"; read that first, then look at `packs/ru/`, the smallest complete language, before writing anything.

## 1. Settle these before writing

- **Which variety.** Spanish here is Latin American. Words, voice (`speechLang`), expressions and verb persons all follow from it. Ask if it was not said.
- **Whether the app can show it.** See "What the app cannot do yet". Say so before starting, not after.
- **Whether phones speak and understand it.** Look it up for iPhone and Android. If there may be no voice, write `readings.json` and find a site with native recordings for `audioLink`. If speech cannot be checked, set `recognition: false`. `packs/ga/` does all three.
- **Colour.** White text on `accent` needs a contrast of 4.5:1 or more, and it must be easy to tell from the other languages.

## 2. Size of a first version

| Part | At least |
|---|---|
| Words | 200, in decks of 100 |
| Alphabet | Every letter. Add `"familiar": true` if English speakers can already read it, and then teach what sounds different |
| Topics | `travel`, `food`, `people`, `feelings`, `home`, `work`, `time`. These ids are used by `assets/js/goals.js` |
| Conversations and abilities | 11 or more of each |
| Expressions | 20, half of them `culture` |
| Stories | 5 |
| Songs | 2 to sing, 3 modern |

Write in this order, because each part uses the one before: words, verbs, topics, alphabet, abilities with conversations, stories, expressions, songs, readings. Run `node scripts/validate-packs.mjs` after each part.

## 3. Words

- The first `bandSize` words (50) are the basics nobody may skip: greetings, please and thank you, yes and no, I and you, to be, to have, to want, where, how much, numbers.
- Order by usefulness. Never teach a long run of one kind, and keep words that are easily confused apart.
- Every sentence is short, natural, and uses mostly words already taught.
- Every card `id` begins with the language's id and a dash, such as `xx-0001`.
- Every word and every translation is unique in the pack. Tell similar ones apart in the translation: "to know (a fact)".
- List near-synonyms in `avoid`, or a right answer will be marked wrong.
- Use `trap` for false friends, unexpected genders, and words that are rude in some countries. Leave it `null` otherwise.
- In a language where the start of a word changes (Irish), give the changed form in `cloze`, in the stories' `words` and in `readings`.
- The gap in `cloze` is the form in the sentence, which often differs from `word`.

## 4. Everyday speech

Teach what people say, not what a textbook says. In `expressions`, give the `textbook` version when it differs, say plainly `who` it suits, and say `where` it is used. Nothing that needs a warning for children.

## 5. Conversations

- Each proves an ability, so its replies use that ability's words.
- `keys` decide which reply was heard and the first match wins, so put "no" before "yes" and the specific before the general. Each suggested reply must be recognized as itself; the checker tests this.
- Give each reply an `id`, unique in its conversation, such as `"0:1"`. Learners' weak spots are saved under it. Keep it when a reply is moved or corrected, never use one again, and when a reply is removed add its id to the conversation's `retired` list. `node scripts/check-labels.mjs` checks this.
- Mark names and other personal answers `personal`.
- Do not assume the learner's gender. Where the language forces it, give both forms as replies.

## 6. Stories and songs

- Stories: write new ones, or use the African Storybook, which is CC BY. Give the author, translator, link, license and changes in `source`. Never use a story whose license you have not read.
- Songs to sing must be in the public domain, words and tune. Name the `origin`.
- Modern songs list words to listen for. Never lyrics, not even one line.
- A tune written from memory may be wrong. Say so when you report.

## 7. What the app cannot do yet

| Language | What is missing |
|---|---|
| Any | Fonts cover Latin (not every accented letter) and Cyrillic. `check-language` names any missing letter. Add a subset of the same typefaces to `assets/fonts`, `assets/styles.css` and the `SHELL` list in `sw.js` |
| Any | Words that sound alike: add rules to `SOUNDS` in `assets/js/games.js`. Pronouns people drop: add them to `OPTIONAL` in `assets/js/spoken.js` |
| Arabic, Hebrew, Persian | `dir` is `rtl`, but the layout has never been tested that way |
| Chinese, Japanese, Thai | No spaces between words, and `words()` in `spoken.js` and `splitLine()` in `stories.js` split on them. Speaking, stories and the sentence game do not work until that changes |
| Chinese, Vietnamese, Thai | Tones are marked with accents, which `words()` removes, so a wrong tone counts as right |

## 8. Finish

1. Add one line to `packs/index.json`.
2. Follow the `check-language` skill.
3. Raise `SHELL_VERSION` in `sw.js` if anything outside `packs/` changed.
4. Report honestly: nobody fluent has read it until someone has. Give the review sheet for that, and list the parts you are least sure of.
