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
const WORD_FILES = fs.readdirSync(path.join(ROOT, 'packs'), { recursive: true }).filter((f) => f.endsWith('.json')).length;
const failures = [];
const ok = (pass, text) => (pass ? console.log('ok', text) : failures.push(text));

/** A server of its own per test: changed holds new file contents, stall says what never answers. */
async function site() {
  const s = { changed: {}, stall: () => false };
  const server = http.createServer((request, response) => {
    let file = request.url.split('?')[0].slice(1);
    if (file === '') file = 'index.html';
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
    const open = async () => {
      const page = await context.newPage();
      page.goto(s.url).catch(() => {});
      await page.locator('main h1').waitFor({ timeout: 6000 });
      const text = await page.locator('main').innerText();
      return { page, text };
    };
    // Opens the app and waits until everything is on the device.
    const firstVisit = async () => {
      const { page } = await open();
      await until(page, async (count) => {
        const cache = await caches.open('speakeasy-packs-v1');
        return navigator.serviceWorker.controller && (await cache.keys()).length >= count;
      }, WORD_FILES);
      await page.close();
    };
    try {
      await body({ s, context, open, firstVisit });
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
      s.stall = (file) => file === 'packs/ga/songs.json';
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
      // A list that names files which never arrive is not used.
      s.changed['packs/index.json'] = json('packs/index.json', (i) => i.packs.push({ id: 'xx', path: 'packs/xx/pack.json' }));
      s.changed['packs/xx/pack.json'] = json('packs/es/pack.json', (p) => { p.id = 'xx'; p.nativeName = 'NEWLANG'; });
      s.stall = (file) => file === 'packs/xx/deck-01.json';
      await (await open()).page.waitForTimeout(800);
      const { page, text } = await open();
      ok(START.test(text) && !/NEWLANG|did not load/.test(text), 'a half-downloaded language does not get in the way');
      await page.close();
      s.stall = () => false;
      for (const file of fs.readdirSync(path.join(ROOT, 'packs/es'))) {
        if (file !== 'pack.json') s.changed[`packs/xx/${file}`] = source(`packs/es/${file}`);
      }
      const back = await open();
      await arrived(back.page, 'packs/index.json', 'packs/xx/pack.json');
      ok(/NEWLANG/.test((await open()).text), 'it appears once it is complete');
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
  await browser.close();
  if (failures.length) {
    console.log(failures.map((f) => `FAIL ${f}`).join('\n'));
    process.exit(1);
  }
  process.exit(0);
})();
