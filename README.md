# Speak-Easy

An offline, installable vocabulary trainer. Text only, no accounts, no build step.

- A pop-quiz question each time the app opens
- A daily new word with an example sentence
- Spaced-repetition reviews (Leitner boxes), including fill-the-gap sentences
- Verb form drills
- Alphabet lessons: letters, accents and letter pairs, with their names and sounds
- Speaking practice: the browser's speech service says what it heard, or learners record themselves and compare
- Three short questions at the start: the goal, the time available and the level decide which words come first
- An easy first session after a week or more away, with the backlog spread over the next days
- Progress shown as things you can do, such as ordering food
- A daily session that mixes reviews, new words, listening and speaking
- Four games with a best score to beat: Chain (spoken), Match, Builder and Sharp ears
- A quote of the day from proverbs, older authors, Stoics and Zen teachers
- Everyday expressions and sayings, with where they are used and who you can say them to
- Skill test: say or write English sentences in the language
- Your words: learners add their own, with an optional sentence, and every exercise uses them
- Weak spots: what a learner could not say comes back daily until they say it correctly on two different days
- Listening test, and conversations with a scripted partner who understands several replies
- A calendar of daily activity on Progress, with active time, new words and encouragement, all kept on the device
- Daily reminder through the phone's calendar, with an optional word of the day
- Topics, tricky words with your own memory hooks, and progress figures
- Short stories that open as the word count grows, with a meaning for every word
- Traditional songs with lyrics, translations and tunes played by the browser, and links to modern songs with words to listen for
- Pronunciation through the device's own voices, at normal and slow speed
- A placement quiz so known words are skipped, and “I already know this” on new words after the basics
- One language per session; progress is stored on the device
- An anonymous user count, only for those who say yes when asked: on each day the app is opened it sends the date and whether this phone is new, to the same script as the reports. It holds no name, id or progress, waits when offline, and the answer can be changed in Settings
- Report a mistake in a word, story, conversation, expression or song, with an optional correction. The report holds the item, the note and the app version, no name or account, and waits on the device until it can be sent
- If the app fails, it says so and offers “Report this problem”. Nothing is sent unless the learner taps it. The report holds the error message, the places in the app's code, the screen, the language, the date and the app version, and none of the learner's words or progress. A screen that could not be shown is replaced by a page with a way Home; a failure that leaves the screen standing shows a small notice that can be dismissed
- Reports go to a Google Apps Script (`scripts/report-inbox.gs`) once its address is set as `REPORT_URL` in `assets/js/report.js`. The script takes a limited number a day, and the page's security policy in `index.html` allows no other outside address. After the script changes, deploy it again as a new version (the steps are at the top of the file)

## Running it

Serve the folder over HTTP(S) and open `index.html`. It is hosted with GitHub Pages. `.github/workflows/publish.yml` tests every push and publishes `main` only if everything passes, which needs the repository's Pages source set to **GitHub Actions**.

The app opens from the copy saved on the device and fetches newer words meanwhile, so corrected words show at the next opening. Only the language being learned is loaded. Of the others an opening reads just `pack.json`, for the name and colour; their words are downloaded the first time a learner opens them, which needs internet, and work offline from then on. New words for a language that is saved but not in use wait until it is opened. Progress lives in the browser under the site's address: moving the site to another address would leave it behind.

## Adding a language

The engine is language-agnostic. A language is a folder under `packs/`:

```
packs/
  index.json          list of packs
  <id>/pack.json      name, text direction, accent colour, band size, deck list; read for every language at each opening, so keep it small
  <id>/deck-NN.json   cards, in teaching order
```

`pack.json`

```json
{
  "id": "es", "name": "Spanish", "nativeName": "Español", "variant": "Latin American",
  "dir": "ltr", "hasGender": true, "script": null,
  "accent": "#A3271F", "bandSize": 50, "decks": ["deck-01.json"]
}
```

A card

```json
{
  "id": "es-0001", "word": "la casa", "translation": "the house",
  "pos": "noun", "gender": "f",
  "sentence": "La casa es grande.", "sentenceTranslation": "The house is big.",
  "trap": null
}
```

- Card order across the listed decks is the teaching order; the placement quiz works in bands of `bandSize` cards.
- Every card `id` begins with the language's id and a dash, and never changes: progress is saved under it.
- Nouns carry their article inside `word`. `gender` is `m`, `f`, `n` or `pl` (plural only), and `null` for other parts of speech.
- `trap` is an optional short warning (a false friend, a gender that differs from a related language).
- `avoid` is an optional list of card ids that must never appear as wrong answers for this card (near-synonyms). Declaring it on one card of a pair is enough.
- `stressed` and `romanization` are optional reading aids shown with the word.

Optional files, named in `pack.json`:

| Key | File | Holds |
|---|---|---|
| `cloze` | `cloze.json` | `{"<card id>": "form in the sentence"}`, or `null` for no gap. A card may carry `cloze` itself instead. |
| `verbs` | `verbs.json` | `persons`, `verbs` (`{"<card id>": [forms]}`, `null` for unused forms) and optional `labels` such as `"future"`. Where the person is part of the form, write whole forms, give `persons` in English with `personsLang: "en"`, and list other right answers in `also`, lined up with the persons. |
| `readings` | `readings.json` | `words`: how each word sounds to an English speaker, for languages phones rarely speak. Shown with words, sentences, expressions and conversations; the check fails if any word is missing. |
| `topics` | `topics.json` | `topics`: `id`, `name`, `cards` |
| `script` | `alphabet.json` | `name`, `groups` and `letters` for the alphabet lessons. `"familiar": true` marks a script learners can already read, so words are not held back. `avoid` lists letters that share a sound. |
| `stories` | `stories.json` | `stories` (`id`, `after` = words learned before it opens, `title`, `titleTranslation`, `lines`, `words` = meanings, optional `source`) and `words`, meanings shared by all of them. Words missing from both are looked up in the cards; the check fails if any word has no meaning. |
| `conversations` | `conversations.json` | `again` (what a partner says when they do not understand) and `conversations` (`id`, optional `after`, `title`, `titleTranslation`, `partner`, `setting`, `turns`). Each turn has a line, a `goal` in English and `replies`. A reply is chosen when any of its `keys` is heard; the first match wins, so put "no" before "yes". Every reply has an `id`, unique in its conversation, because learners' weak spots are saved under it: keep it when a reply is moved or corrected, give a new reply one that was never used, and when a reply is removed add its id to the conversation's `retired` list. `node scripts/check-labels.mjs` compares them with earlier versions. A reply with `personal` (a name, say) is never saved as a weak spot. With `after` it opens at that many words; without it, once the words of every ability that names it are learned. |
| `expressions` | `expressions.json` | `expressions`: `id`, `kind` (`everyday` or `culture`), `text`, `meaning`, `who` (`anyone` or `friends`), `where`, `use`, `example`, `exampleTranslation`. Optional: `literal`, `textbook`, `romanization`, and `avoid`, the ids of expressions too close in meaning to share a quiz question. |
| `quotes` | `quotes.json` | `quotes`, the quote of the day, in the order they are shown: `id`, `kind` (`proverb`, `author`, `stoic` or `zen`), `text`, `translation`. All but proverbs need `by` and `source`. `from` names the original language of a quote translated for the app. Optional: `romanization`. Only encouraging quotes, traced to a source and out of copyright. |
| `abilities` | `abilities.json` | `abilities`: `id`, `text` (completes "You can"), `cards`, `talk` (the conversation that proves it), and optional `topic`, which ties it to a goal in `assets/js/goals.js`. Reached when four in five of its cards are well remembered and the conversation is finished, which takes at least half its replies (three quarters from 75 words, and full phrases from 150) spoken without hints wherever speech can be checked. |
| `songs` | `songs.json` | `songs`, public domain only (`id`, `title`, `titleTranslation`, `origin`, `lines` with `text` and `translation`; for a tune also `bpm` and `notes` on every line, such as `C4 F#4:.5`, where the number after the colon is beats) and `modern` (`title`, `artist`, `about`, `words`), which never includes lyrics. |

`speechLang` picks the voice (`es-MX`). Set `hasArticles` to `false` for a language without articles. Set `recognition` to `false` where phones cannot understand the language: learners then record themselves and compare. `audioLink` (with `{word}` in it) and `audioName` point to recordings of single words, offered when the phone has no voice.

To add a language, create its folder and add one line to `packs/index.json`.

## Story credits

Stories with a `source` come from the [African Storybook](https://www.africanstorybook.org) through [global-asp](https://github.com/global-asp/global-asp) and [asp-source](https://github.com/global-asp/asp-source), under a [CC BY licence](https://creativecommons.org/licenses/by/4.0/). Each names its author, translator and changes. The others were written for this app.

## Checking changes

`node scripts/validate-packs.mjs` checks every pack.

`node tests/run.mjs` runs the browser tests, and `node tests/run.mjs language:es` walks one language through the whole app. They need Playwright: `cd tests && npm install && npx playwright install chromium`. Screenshots land in `tests/output`.

`node scripts/review-sheet.mjs es es-review.html` makes a page for a fluent speaker to check a language.

`.claude/skills` holds instructions that Claude Code follows for adding a language (`add-language`) and checking one (`check-language`).

After changing any file the service worker precaches, raise `SHELL_VERSION` in `sw.js` and `APP_VERSION` in `assets/js/version.js` to the same number. `node scripts/check-version.mjs` fails if that was forgotten or the two differ.

GitHub runs all of these on each push.

## License and monogram

The app's code is under the [GNU General Public License v3.0](LICENSE).

The monogram in `assets/monogram.webp` is not. It is the personal mark of SH, this repository's owner, all rights reserved, and no license to use it is given. If you share a modified version or reuse the code in another project, remove the monogram or replace it with your own. For any other use, ask the owner first.
