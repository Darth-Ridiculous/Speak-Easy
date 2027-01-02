// The languages on offer. All are listed at each opening, but only as a few facts: the words
// of a language are loaded when the learner opens it, so others cost next to nothing.
import { listPacks, loadPack } from './packs.js';

export let packs = []; // facts about each language, or the whole pack once it is loaded
export let failed = []; // ids of languages that could not even be listed
export let loadError = false; // true when there is no list at all

const coming = new Map(); // id: the promise of a language being loaded

export const isLoaded = (pack) => Boolean(pack?.cards);

/** Reads the list. Languages loaded earlier stay loaded. */
export async function listLanguages() {
  try {
    const result = await listPacks();
    packs = result.packs.map((facts) => packs.find((p) => p.id === facts.id && isLoaded(p)) || facts);
    failed = result.failed;
    loadError = false;
  } catch (error) {
    console.warn(error);
    loadError = true;
  }
}

/** Loads a language's words, once. Returns false if they cannot be had now; asking again tries again. */
export function openLanguage({ id, path }) {
  if (isLoaded(packs.find((p) => p.id === id))) return Promise.resolve(true);
  if (!coming.has(id)) {
    coming.set(id, loadPack({ id, path }).then((pack) => {
      packs = packs.map((p) => (p.id === id ? pack : p)); // the order decides the second colour
      return true;
    }, (error) => {
      console.warn(error);
      return false;
    }).finally(() => coming.delete(id)));
  }
  return coming.get(id);
}
