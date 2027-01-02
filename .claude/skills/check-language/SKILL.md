---
name: check-language
description: Check a Speak-Easy language before publishing it - data, every screen in a browser, screenshots, and a review sheet for a fluent speaker. Use after adding or changing anything in packs/, or when a fluent speaker sends corrections.
---

# Check a language

Replace `xx` with the language id.

## 1. The data

```
node scripts/validate-packs.mjs
node scripts/check-labels.mjs
```

The second checks that conversation replies kept their ids, after a correction too. The first finds missing fields, duplicates, card ids that do not begin with the language's id, unknown ids, gaps that do not fit, and words in stories without a meaning. It cannot tell whether the language is right.

## 2. The app

The browser tests need Playwright once: `cd tests && npm install && npx playwright install chromium`. Skip this where Playwright is already installed.

```
node tests/run.mjs language:xx
```

It starts as a beginner, opens every screen at the narrowest width, asks, types and says every card, opens every story and song, and speaks its way through every conversation. Then run everything, because a new language can change the others (`offline` checks that it costs them only its `pack.json`; add its id to `LANGUAGES` in `tests/offline.js`):

```
node tests/run.mjs
```

Fix what fails. Never remove or loosen a check to make it pass.

## 3. Look at it

Open the screenshots in `tests/output/language-xx/`: `home`, `learn`, `practice`, `talks`, `stories`, `alphabet`. Look for cut-off words, a letter in a different typeface, and colours that are hard to read.

## 4. Read it again as a critic

Read every sentence, reply and expression once more, looking only for mistakes: agreement, gender, case, spelling, accents, and anything no one would say aloud. List what you are unsure of. This is not a review by a fluent speaker, so do not call it one.

## 5. The review sheet

```
node scripts/review-sheet.mjs xx xx-review.html
```

One page with everything the language says, and a box beside each line for what is wrong. A fluent speaker opens it on any device and sends back their notes with "Copy my notes". Do not commit it.

When notes come back, each begins with the id of a card, line or expression. Fix it, look for the same mistake elsewhere, and run steps 1 and 2 again.
