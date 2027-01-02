// Saved progress: two windows at once, and a save that was damaged.
const suite = require('./setup.js');

suite(async ({ btn, five, home, main, nav, ok, st }) => {
  const learned = async (p) => Object.keys((await st(p)).progress.es.cards).length;
  const spare = (p) => p.evaluate(() => localStorage.getItem('speakeasy.v1.spare'));
  // The seed is written again at every load, so a damaged save is set through this instead.
  const reopen = async (p, save) => {
    await p.context().addInitScript((text) => {
      if (sessionStorage.getItem('reopened')) return;
      sessionStorage.setItem('reopened', '1');
      if (text === null) localStorage.removeItem('speakeasy.v1');
      else localStorage.setItem('speakeasy.v1', text);
    }, save);
    await p.reload();
    await p.locator('main h1').waitFor();
  };

  await Promise.all([
    home('windows', five('es', 60), async (p) => {
      const q = await p.context().newPage();
      await q.goto(p.url().split('#')[0]);
      await q.locator('main h1').waitFor();
      await nav(q, '#/settings');
      await nav(p, '#/learn');
      await btn(p, 'Got it, next').click();
      await p.waitForTimeout(600); // a double tap is ignored
      await btn(p, 'Got it, next').click();
      ok(await learned(p) === 62, 'two words added in the first window');
      await q.getByLabel('Say words automatically').click();
      const s = await st(q);
      ok(await learned(q) === 62 && s.settings.autoplay === false, 'a setting in the second window keeps them');
      await p.waitForTimeout(600);
      await nav(p, '#/learn');
      await btn(p, 'Got it, next').click();
      const t = await st(p);
      ok(await learned(p) === 63 && t.settings.autoplay === false, 'and the first window keeps the setting');
    }),
    home('merge', five('es', 10), async (p) => {
      // Both change before either notices the other, which a busy phone can cause.
      const out = await p.evaluate(async () => {
        const s = await import('/assets/js/store.js');
        const KEY = 'speakeasy.v1';
        s.save();
        const other = JSON.parse(localStorage.getItem(KEY));
        const held = s.getState().progress.es.cards['es-0001']; // as a question on screen does
        const word = (id) => ({ id, word: id, translation: id, sentence: '', sentenceTranslation: '' });
        other.progress.es.cards['es-0002'].box = 2;
        delete other.progress.es.cards['es-0003'];
        other.progress.es.own.push(word('own-b'));
        localStorage.setItem(KEY, JSON.stringify(other));
        held.box = 6;
        s.getState().progress.es.own = [word('own-a')];
        s.save();
        const now = JSON.parse(localStorage.getItem(KEY)).progress.es;
        return [now.cards['es-0001'].box, now.cards['es-0002'].box, 'es-0003' in now.cards, now.own.map((w) => w.id).join()];
      });
      ok(out.join(' ') === '6 2 false own-a,own-b', `changes from both are kept: ${out}`);
      const replaced = await p.evaluate(async () => {
        const s = await import('/assets/js/store.js');
        s.importData(JSON.stringify({ settings: { primary: 'es', active: 'es' }, progress: {} }));
        return Object.keys(JSON.parse(localStorage.getItem('speakeasy.v1')).progress).length;
      });
      ok(replaced === 0, 'an imported file still replaces everything');
    }),
    home('damaged', five('es', 60), async (p) => {
      const good = await spare(p);
      ok(Object.keys(JSON.parse(good).progress.es.cards).length === 60, 'a spare is kept');
      await reopen(p, good.slice(0, -20));
      ok(/came back from a spare copy/.test(await p.locator('#notice').innerText()), 'says what happened');
      ok(await learned(p) === 60 && !/What do you want to speak/.test(await main(p)), 'progress is back');
    }),
    home('missing', five('es', 60), async (p) => {
      await reopen(p, null);
      ok(await learned(p) === 60, 'a missing save comes back too');
    }),
    home('full', five('es', 60), async (p) => {
      const kept = await p.evaluate(async () => {
        const s = await import('/assets/js/store.js');
        const real = Storage.prototype.setItem;
        Storage.prototype.setItem = function setItem(key, value) {
          if (localStorage.getItem('speakeasy.v1.spare')) throw new DOMException('full', 'QuotaExceededError');
          real.call(this, key, value);
        };
        return s.save();
      });
      ok(kept && await spare(p) === null, 'the spare makes room when storage is full');
    }),
  ]);
});
