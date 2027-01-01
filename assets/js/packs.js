const requested = new Set();

async function fetchJson(url) {
  requested.add(url.href);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status}): ${url.href}`);
  return response.json();
}

function isCard(card) {
  return card && typeof card.id === 'string'
    && typeof card.word === 'string' && typeof card.translation === 'string';
}

async function loadPack(entry) {
  const packUrl = new URL(entry.path, document.baseURI);
  const meta = await fetchJson(packUrl);
  const decks = await Promise.all(
    meta.decks.map((path) => fetchJson(new URL(path, packUrl))),
  );
  const cards = decks
    .flatMap((deck) => deck.cards)
    .filter(isCard)
    .map((card, index) => ({ ...card, index }));
  if (cards.length === 0) throw new Error(`No cards in pack ${entry.id}`);

  return {
    id: entry.id,
    name: meta.name || entry.id,
    nativeName: meta.nativeName || meta.name || entry.id,
    variant: meta.variant || '',
    dir: meta.dir === 'rtl' ? 'rtl' : 'ltr',
    accent: meta.accent || '',
    bandSize: Number.isInteger(meta.bandSize) && meta.bandSize > 0 ? meta.bandSize : 50,
    cards,
    byId: new Map(cards.map((card) => [card.id, card])),
  };
}

/**
 * Loads every pack listed in the index. Throws if the index itself cannot be
 * loaded; individual pack failures are reported in `failed`.
 */
export async function loadPacks() {
  const index = await fetchJson(new URL('./packs/index.json', document.baseURI));
  const results = await Promise.allSettled(index.packs.map(loadPack));
  const packs = [];
  const failed = [];
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      packs.push(result.value);
    } else {
      console.warn(result.reason);
      failed.push(index.packs[i].id);
    }
  });
  return { packs, failed };
}

/** Re-requests pack files so a newly installed service worker can cache them. */
export function warmCache() {
  for (const url of requested) fetch(url).catch(() => {});
}
