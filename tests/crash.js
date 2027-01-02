// When the app fails: a way out, and a report that is made only when the learner asks for one.
const suite = require('./setup.js');

suite(async ({ ROOT, btn, five, fs, home, main, nav, ok }) => {
  const VERSION = /SHELL_VERSION = '(v\d+)'/.exec(fs.readFileSync(`${ROOT}/sw.js`, 'utf8'))[1];
  const REPORT = 'Report this problem';
  const raw = (p) => p.evaluate(() => localStorage.getItem('speakeasy.v1'));
  const inbox = async (p) => {
    const box = { got: [], down: false };
    await p.context().route('https://script.google.com/**', (route) => {
      if (!box.down) box.got.push(route.request().postDataJSON());
      return route.fulfill({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ success: !box.down }),
      });
    });
    return box;
  };
  // A story with no lines cannot be shown: a real failure inside the app's own code.
  const breakStory = async (p) => {
    await p.context().route('**/packs/es/stories.json', (route) => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ stories: [{ id: 'es-s0', after: 0, title: 'x', titleTranslation: 'x' }], words: {} }),
    }));
    await p.reload();
    await p.locator('main h1').waitFor();
  };
  // Uncaught errors are the point of these tests, so they are not counted against them.
  const expected = (p) => { p.removeAllListeners('pageerror'); };
  const learner = () => {
    const state = five('es', 60);
    state.progress.es.own = [{
      id: 'own-abc', word: 'mi secreto', translation: 'my secret', sentence: '', sentenceTranslation: '',
    }];
    state.progress.es.cards['own-abc'] = { box: 5, due: '2099-01-01', learnedOn: '2020-01-01', lapses: 0, hook: 'private hook' };
    return state;
  };
  const without = (text) => { const state = JSON.parse(text); delete state.reports; return JSON.stringify(state); };
  // A failure while a screen stands: a dialog that cannot open.
  const breakDialog = (p) => p.evaluate(() => {
    HTMLDialogElement.prototype.showModal = () => { throw new Error('no dialog for "mi secreto" or mi secreto'); };
  });

  await Promise.all([
    home('crash-screen', learner(), async (p) => {
      const box = await inbox(p);
      await breakStory(p);
      const before = await raw(p);
      await nav(p, '#/story/es-s0');
      ok(/Something went wrong/.test(await main(p)), 'a screen that throws says so');
      ok(await btn(p, REPORT).isVisible() && await btn(p, 'Go to Home').isVisible(), 'with both buttons');
      ok(box.got.length === 0 && await raw(p) === before, 'and nothing is sent or written until asked');
      await p.screenshot({ path: 's-crash.png' });
      await btn(p, REPORT).click();
      await btn(p, 'Report sent').waitFor();
      const [sent] = box.got;
      ok(box.got.length === 1 && sent.kind === 'crash' && sent.version === VERSION && sent.id === 'story/es-s0' && sent.lang === 'es',
        'crash report sent ' + JSON.stringify(sent));
      ok(/^assets\/js\/views\/stories\.js:\d+:\d+/.test(sent.context) && !/localhost|http/.test(sent.context + sent.text)
        && sent.context.split('\n').length <= 8, 'with a short stack of app files only');
      ok(Object.keys(sent).sort().join() === 'context,date,id,key,kind,lang,note,text,translation,version'
        && !sent.note && !sent.translation && !/secreto|secret|private hook|es-0001/.test(JSON.stringify(sent)),
      'and none of the progress or own words');
      ok(without(await raw(p)) === without(before), 'saved progress is byte for byte the same');
      await btn(p, 'Go to Home').click();
      await p.getByRole('button', { name: /Start today’s session/ }).waitFor();
      ok(true, 'Home works afterwards');
      await nav(p, '#/settings/reports');
      ok(/A problem with the app/.test(await main(p)), 'listed in words, not as the error');
    }),
    home('crash-offline', five('es', 60), async (p) => {
      const box = await inbox(p);
      box.down = true;
      await breakStory(p);
      await nav(p, '#/story/es-s0');
      await btn(p, REPORT).click();
      await btn(p, 'Report saved. It will be sent later').waitFor();
      ok(JSON.parse(await raw(p)).reports[0].sent === false, 'kept while it cannot be sent');
      box.down = false;
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await p.waitForTimeout(300);
      ok(box.got.length === 1 && box.got[0].kind === 'crash' && JSON.parse(await raw(p)).reports[0].sent, 'and sent later');
    }),
    home('crash-noise', five('es', 60), async (p) => {
      const box = await inbox(p);
      expected(p);
      await p.evaluate(() => {
        const app = (error) => Object.assign(error, { stack: `${error}\n    at x (${location.origin}/assets/js/util.js:1:1)` });
        window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
        const theirs = new Error('theirs');
        theirs.stack = 'Error: theirs\n    at chrome-extension://abc/content.js:1:1';
        Promise.reject(theirs);
        Promise.reject(app(new DOMException('stopped', 'AbortError')));
        Promise.reject(app(new DOMException('no microphone', 'NotAllowedError')));
        Promise.reject(app(new TypeError('Failed to fetch')));
        Promise.reject('just a string');
        fetch('packs/none.json', { signal: AbortSignal.abort() });
      });
      await p.waitForTimeout(300);
      ok(!/Something went wrong/.test(await p.locator('body').innerText()) && box.got.length === 0, 'noise shows nothing');
    }),
    home('crash-notice', learner(), async (p) => {
      const box = await inbox(p);
      expected(p);
      await nav(p, '#/learn');
      const screen = await main(p);
      const before = await raw(p);
      await breakDialog(p);
      await btn(p, /^Report a mistake/).click();
      const notice = p.locator('#crash-notice');
      await notice.waitFor();
      ok(await main(p) === screen, 'a failure that leaves the screen keeps the learner on it');
      const top = await notice.evaluate((n) => n.getBoundingClientRect().top);
      ok(top >= 0 && top < 100, 'and the notice is in sight ' + top);
      ok(box.got.length === 0 && await raw(p) === before, 'nothing sent or written until asked');
      await p.screenshot({ path: 's-notice-shown.png' });
      await btn(p, /^Report a mistake/).click();
      await p.waitForTimeout(150);
      ok(await notice.count() === 1, 'one notice at a time');
      await notice.getByRole('button', { name: REPORT }).click();
      await notice.getByRole('button', { name: 'Report sent' }).waitFor();
      const [sent] = box.got;
      ok(sent.kind === 'crash' && sent.id === 'learn' && !/secreto/.test(JSON.stringify(sent)), 'own words are cut from the message ' + sent.text);
      ok(without(await raw(p)) === without(before), 'progress unchanged');
      await notice.getByRole('button', { name: 'Not now' }).click();
      await btn(p, /^Report a mistake/).click();
      await p.waitForTimeout(150);
      ok(await notice.count() === 0, 'not offered again once dealt with');
    }),
    home('crash-twice', five('es', 60), async (p) => {
      const box = await inbox(p);
      expected(p);
      await breakStory(p);
      await nav(p, '#/story/es-s0');
      const shown = await p.locator('main').innerHTML();
      await p.evaluate(() => {
        setTimeout(() => {
          const error = new Error('again');
          error.stack = `Error: again\n    at x (${location.origin}/assets/js/util.js:1:1)`;
          throw error;
        });
        Promise.reject(Object.assign(new Error('and again'), { stack: `at ${location.origin}/assets/js/util.js:2:2` }));
      });
      await p.waitForTimeout(300);
      ok(await p.locator('main').innerHTML() === shown && await p.locator('#crash-notice').count() === 0 && box.got.length === 0,
        'a second failure changes nothing');
    }),
    home('crash-plain', five('es', 60), async (p) => {
      expected(p);
      await breakStory(p);
      // Even the failure screen cannot be built.
      await p.evaluate(() => { Element.prototype.replaceChildren = () => { throw new Error('broken page'); }; });
      await p.evaluate(() => { location.hash = '#/story/es-s0'; });
      await p.waitForTimeout(300);
      ok((await main(p)).trim() === 'Something went wrong. Close Speak-Easy and open it again.', 'plain text is the last resort');
      await p.evaluate(() => { document.getElementById('view').prepend(document.createElement('h1')); });
    }),
  ]);
});
