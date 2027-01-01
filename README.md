# Speak-Easy

An offline, installable vocabulary trainer. Text only, no accounts, no build step.

- A pop-quiz question each time the app opens
- A daily new word with an example sentence
- Spaced-repetition reviews (Leitner boxes)
- A placement quiz so known words are skipped
- One language per session; progress is stored on the device

## Running it

Serve the folder over HTTP(S) and open `index.html`. It is hosted with GitHub Pages from the `main` branch.

## Adding a language

The engine is language-agnostic. A language is a folder under `packs/`:

```
packs/
  index.json          list of packs
  <id>/pack.json      name, text direction, accent colour, band size, deck list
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
- Nouns carry their article inside `word`.
- `trap` is an optional short warning (a false friend, a gender that differs from a related language).
- `avoid` is an optional list of card ids that must never appear as wrong answers for this card (near-synonyms). Declaring it on one card of a pair is enough.
- `script` is reserved for alphabet lessons in languages that need them.

To add a language, create its folder and add one line to `packs/index.json`.
