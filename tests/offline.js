// Opening with a bad connection, and how a new version arrives. Uses the service worker,
// which the other suites switch off, and a server that can stall.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {
  html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', svg: 'image/svg+xml',
};
const LANGUAGES = ['es', 'fr', 'ru', 'ga'];
// What an opening needs before a language is chosen: the list, and each language's name and colour.
const LISTS = ['packs/index.json', ...LANGUAGES.map((id) => `packs/${id}/pack.json`)];
const filesOf = (id) => fs.readdirSync(path.join(ROOT, 'packs', id)).map((f) => `packs/${id}/${f}`);
/** The word files among these requests, without the lists. */
const words = (asked, id = '') => asked.filter((f) => f.startsWith(`packs/${id}`) && !/\/(index|pack)\.json$/.test(f));
const failures = [];
const ok = (pass, text) => (pass ? console.log('ok', text) : failures.push(text));

/** A server of its own per test: changed holds new file contents, stall says what
 * never answers, asked lists what was requested. */
async function site() {
  const s = { changed: {}, stall: () => false, asked: [] };
  const server = http.createServer((request, response) => {
    let file = request.url.split('?')[0].slice(1);
    if (file === '') file = 'index.html';
    s.asked.push(file);
    if (s.stall(file)) return;
    const full = path.join(ROOT, file);
    if (!(file in s.changed) && !fs.existsSync(full)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream' });
    response.end(s.changed[file] ?? fs.readFileSync(full));
  });
  await new Promise((done) => { server.listen(0, done); });
  s.url = `http://localhost:${server.address().port}/`;
  s.drop = () => server.closeAllConnections();
  s.close = () => { server.closeAllConnections(); server.close(); };
  return s;
}

/** Playwright's waitForFunction does not wait for a promise's answer, so this asks again itself. */
async function until(page, check, arg) {
  for (let i = 0; i < 100; i += 1) {
    if (await page.evaluate(check, arg)) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`Never happened: ${check}`);
}

const source = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file, change) => {
  const data = JSON.parse(source(file));
  change(data);
  return JSON.stringify(data);
};

(async () => {
  const browser = await chromium.launch();
  const test = async (name, body) => {
    const s = await site();
    const context = await browser.newContext();
    // A test must never be counted as a user.
    await context.addInitScript(() => localStorage.setItem('speakeasy.count.v1', '{"off":true}'));
    const open = async (patience = 6000) => {
      const page = await context.newPage();
      page.goto(s.url).catch(() => {});
      await page.locator('main h1').waitFor({ timeout: patience });
      const text = await page.locator('main').innerText();
      return { page, text };
    };
    // Opens the app and waits until everything it needs is on the device.
    const firstVisit = async (files = LISTS) => {
      const { page } = await open(20_000); // downloads everything, which a busy computer does slowly
      await onDevice(page, files);
      await page.close();
    };
    // Starts as someone with progress, before the first visit.
    const learner = (active, progress) => context.addInitScript((state) => {
      if (!localStorage.getItem('speakeasy.v1')) localStorage.setItem('speakeasy.v1', state);
    }, JSON.stringify({ settings: { primary: active, active }, progress, quotes: { daily: false } }));
    try {
      await body({
        s, context, open, firstVisit, learner,
      });
    } catch (error) {
      failures.push(`${name}: ${error.message.split('\n')[0]}`);
    }
    await context.close();
    s.close();
  };
  // Until the device holds this text in this word file.
  const arrived = (page, file, text) => until(page, async ([file, text]) => {
    const saved = await (await caches.open('speakeasy-packs-v1')).match(file);
    return saved && (await saved.text()).includes(text);
  }, [file, text]);
  /** Until the service worker runs and all these files are saved. */
  const onDevice = (page, files) => until(page, async (files) => {
    const cache = await caches.open('speakeasy-packs-v1');
    const found = await Promise.all(files.map((file) => cache.match(file)));
    return navigator.serviceWorker.controller && found.every(Boolean);
  }, files);
  const main = (page) => page.locator('main').innerText();
  const pick = (page, name) => page.locator('.switcher').getByRole('button', { name }).click();
  const homeIn = (page, native) => page.waitForFunction((name) => document.querySelector('.switcher [aria-pressed=true]')?.innerText === name
    && /Start today’s session/.test(document.querySelector('main').innerText), native, { timeout: 6000 });
  const begun = (cards = {}, more = {}) => ({ placementDone: true, goal: 'any', cards, ...more });
  const START = /What do you want to speak/;

  await Promise.all([
    test('stall', async ({ s, open, firstVisit }) => {
      await firstVisit();
      s.stall = () => true;
      const { text } = await open();
      ok(START.test(text) && /Gaeilge/.test(text), 'opens from the device when the connection stalls');
    }),
    test('offline', async ({ context, open, firstVisit }) => {
      await firstVisit();
      await context.setOffline(true);
      ok(START.test((await open()).text), 'opens without internet');
    }),
    test('first visit', async ({ s, context }) => {
      s.stall = (file) => file === 'packs/ga/pack.json';
      const page = await context.newPage();
      await page.clock.install();
      await page.goto(s.url);
      await page.waitForTimeout(500);
      await page.clock.runFor(31_000);
      await page.locator('main h1').waitFor({ timeout: 6000 });
      ok(START.test(await page.locator('main').innerText()), 'a first visit that stalls stops waiting');
    }),
    test('words', async ({ s, open, firstVisit }) => {
      await firstVisit();
      s.changed['packs/es/pack.json'] = json('packs/es/pack.json', (p) => { p.nativeName = 'CORRECTED'; });
      const first = await open();
      await arrived(first.page, 'packs/es/pack.json', 'CORRECTED');
      ok(!/CORRECTED/.test(first.text) && /CORRECTED/.test((await open()).text), 'corrected words show at the next opening');
    }),
    test('new language', async ({ s, open, firstVisit }) => {
      await firstVisit();
      // A list that names languages which never arrive is not used.
      s.changed['packs/index.json'] = json('packs/index.json', (i) => i.packs.push({ id: 'xx', path: 'packs/xx/pack.json' }));
      s.changed['packs/xx/pack.json'] = json('packs/es/pack.json', (p) => { p.id = 'xx'; p.nativeName = 'NEWLANG'; });
      s.stall = (file) => file === 'packs/xx/pack.json';
      await (await open()).page.waitForTimeout(800);
      const { page, text } = await open();
      ok(START.test(text) && !/NEWLANG|did not load/.test(text), 'a half-downloaded language does not get in the way');
      await page.close();
      s.stall = () => false;
      s.drop(); // or the browser keeps waiting for the stalled answer
      const back = await open();
      await arrived(back.page, 'packs/index.json', 'packs/xx/pack.json');
      ok(/NEWLANG/.test((await open()).text), 'it appears once its name has arrived');
      ok(words(s.asked).length === 0, `no words are fetched before a language is chosen ${words(s.asked)}`);
    }),
    test('version', async ({ s, open, firstVisit }) => {
      await firstVisit();
      s.changed['assets/js/views/app.js'] = source('assets/js/views/app.js').replace('What do you want to speak?', 'NEW VERSION');
      s.changed['index.html'] = source('index.html').replace('<title>Speak-Easy', '<title>New');
      const before = await open();
      ok(START.test(before.text) && await before.page.title() === 'Speak-Easy', 'the page and its scripts stay one version');
      await before.page.close();
      s.changed['sw.js'] = source('sw.js').replace(/SHELL_VERSION = 'v\d+'/, "SHELL_VERSION = 'v9999'");
      const during = await open();
      await until(during.page, async () => (await caches.keys()).filter((k) => k.includes('shell')).join() === 'speakeasy-shell-v9999');
      const after = await open();
      ok(/NEW VERSION/.test(after.text) && await after.page.title() === 'New', 'a new version shows at the second opening');
    }),
  ]);
  // Languages are loaded when they are opened.
  await Promise.all([
    test('one language', async ({
      s, context, open, firstVisit, learner,
    }) => {
      await learner('es', { es: begun() });
      await firstVisit([...LISTS, ...filesOf('es')]);
      const others = () => words(s.asked).filter((f) => !f.startsWith('packs/es/'));
      ok(others().length === 0, `a first opening fetches only the language in use ${others()}`);
      s.asked = [];
      const { page } = await open();
      await page.waitForTimeout(1000); // what is refreshed in the background counts too
      ok(words(s.asked, 'es').length > 0 && others().length === 0, `a later opening refreshes only that language ${others()}`);
      const names = await page.locator('.switcher button').allInnerTexts();
      ok(names.length === LANGUAGES.length, `every language can still be chosen: ${names}`);

      await pick(page, 'French');
      await page.getByRole('heading', { name: /Why French/ }).waitFor({ timeout: 6000 });
      await onDevice(page, filesOf('fr'));
      ok(words(s.asked, 'ru').length + words(s.asked, 'ga').length === 0, 'switching loads only the language picked');
      await page.close();
      await context.setOffline(true);
      const offline = await open();
      ok(/French/.test(offline.text) && !/did not load/.test(offline.text), 'a language opened once works without internet');
      await pick(offline.page, 'Spanish');
      await homeIn(offline.page, 'Español');
      ok(true, 'and so does the one before it');
    }),
    test('never opened', async ({
      s, context, open, firstVisit, learner,
    }) => {
      await learner('es', { es: begun() });
      await firstVisit([...LISTS, ...filesOf('es')]);
      await context.setOffline(true);
      const { page } = await open();
      await pick(page, 'Russian');
      await page.getByRole('heading', { name: 'Words did not load' }).waitFor({ timeout: 6000 });
      ok(/Russian could not be downloaded.*internet the first time/s.test(await main(page)), 'a new language without internet says what it needs');
      await page.getByRole('button', { name: 'Retry' }).click();
      await page.waitForTimeout(600);
      ok(await page.getByRole('button', { name: 'Retry' }).isEnabled(), 'retrying without internet ends in Retry again');
      await pick(page, 'Spanish');
      await homeIn(page, 'Español');
      ok(true, 'the saved language can be chosen again');
      await pick(page, 'Russian');
      await page.getByRole('button', { name: 'Retry' }).waitFor({ timeout: 6000 });
      await context.setOffline(false);
      await page.getByRole('button', { name: 'Retry' }).click();
      await page.getByRole('heading', { name: /Why Russian/ }).waitFor({ timeout: 6000 });
      ok(true, 'retrying with internet opens it');
      await page.close();

      // A connection that stalls: the learner can leave, and otherwise it ends in Retry.
      s.stall = (file) => words([file], 'ga').length > 0;
      const stalled = await context.newPage();
      await stalled.clock.install();
      await stalled.goto(s.url);
      await stalled.locator('main h1').waitFor({ timeout: 6000 });
      await pick(stalled, 'Irish');
      await stalled.clock.runFor(1000);
      ok(/Loading your words/.test(await main(stalled)), 'a slow language says it is loading');
      await pick(stalled, 'Spanish');
      await stalled.waitForTimeout(300);
      await stalled.clock.runFor(1000);
      ok(/Start today’s session/.test(await main(stalled)), 'another language can be chosen meanwhile');
      await pick(stalled, 'Irish');
      await stalled.waitForTimeout(300);
      await stalled.clock.runFor(31_000);
      await stalled.getByRole('heading', { name: 'Words did not load' }).waitFor({ timeout: 6000 });
      ok(true, 'a stalled language ends in Retry');
    }),
    test('two languages', async ({
      s, open, firstVisit, learner,
    }) => {
      const entry = { box: 3, due: '2020-01-01', learnedOn: '2019-12-01', lapses: 1, hook: 'my hook' };
      const own = [{
        id: 'own-abc', word: 'le truc', translation: 'the thing', sentence: 'Le truc est là.', sentenceTranslation: 'The thing is there.',
      }];
      const french = begun({ 'fr-0001': entry, 'fr-9999': entry, 'own-abc': entry }, {
        own, weak: { 'word:fr-0001': { days: 1, last: '2020-01-01' }, 'reply:gone:0:1': { days: 0, last: null } },
        stories: { 'fr-story': '2020-01-01' }, talks: { x: '2020-01-01' }, log: { '2020-01-01': { right: 1, wrong: 0 } },
      });
      await learner('es', { es: begun(), fr: french });
      await firstVisit([...LISTS, ...filesOf('es')]);
      const { page } = await open();
      const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('speakeasy.v1')).progress);
      const before = await saved();
      // Learn something, and visit the pages that save or show more than one language.
      await page.evaluate(() => { location.hash = '#/learn'; });
      await page.getByRole('button', { name: 'Got it, next' }).click();
      for (const route of ['progress', 'settings', 'settings/reports', 'home']) {
        await page.evaluate((r) => { location.hash = `#/${r}`; }, route);
        await page.waitForTimeout(150);
      }
      const after = await saved();
      ok(Object.keys(after.es.cards).length === Object.keys(before.es.cards).length + 1
        && Object.entries(french).every(([key, value]) => JSON.stringify(after.fr[key]) === JSON.stringify(value)),
      'progress in a language that is not loaded stays as it was');
      ok(words(s.asked, 'fr').length === 0, 'and its words were never fetched');
      await pick(page, 'French');
      await homeIn(page, 'Français');
      await page.evaluate(() => { location.hash = '#/progress'; });
      await page.getByText('2 words so far').waitFor({ timeout: 6000 }); // fr-9999 is no card, so it is kept but not counted
      ok(true, 'it is all there when the language is opened');
    }),
    test('update', async ({
      s, context, open, firstVisit, learner,
    }) => {
      // Someone from before: every language is on the device.
      await learner('es', { es: begun() });
      await firstVisit([...LISTS, ...filesOf('es')]);
      let { page } = await open();
      await page.evaluate(async (files) => (await caches.open('speakeasy-packs-v1')).addAll(files), [...filesOf('fr'), ...filesOf('ru'), ...filesOf('ga')]);
      await page.close();
      // French gains a deck while only Spanish is in use.
      s.changed['packs/fr/pack.json'] = json('packs/fr/pack.json', (p) => { p.decks.push('deck-99.json'); });
      s.changed['packs/fr/deck-99.json'] = JSON.stringify({ cards: [] });
      s.asked = [];
      ({ page } = await open());
      await page.waitForTimeout(1000);
      ok(s.asked.includes('packs/fr/pack.json') && words(s.asked, 'fr').length === 0, 'new words of a language not in use wait');
      await context.setOffline(true);
      await pick(page, 'French');
      await page.getByRole('heading', { name: /Why French/ }).waitFor({ timeout: 6000 });
      ok(true, 'what was saved before still opens without internet');
      await context.setOffline(false);
      await page.reload();
      await onDevice(page, ['packs/fr/deck-99.json']);
      await arrived(page, 'packs/fr/pack.json', 'deck-99.json');
      ok(true, 'the new words arrive once the language is in use');
    }),
  ]);
  await browser.close();
  if (failures.length) {
    console.log(failures.map((f) => `FAIL ${f}`).join('\n'));
    process.exit(1);
  }
  process.exit(0);
})();
