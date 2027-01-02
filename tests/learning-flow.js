// New words wait while reviews pile up, results stay in view on short screens, and a double tap skips nothing.
const suite = require('./setup.js');

suite(async ({ btn, day, five, home, ids, main, mixed, nav, ok, prog, rec, run, seed }) => {
  const E = ids('es');
  const word = (p) => p.locator('.hero .display').innerText();
  const sizes = [[320, 568], [375, 553], [375, 667], [390, 664]];
  const settled = async (p) => {
    let last = -1;
    for (let i = 0; i < 30; i += 1) {
      const y = await p.evaluate(() => scrollY);
      if (y === last) return;
      last = y;
      await p.waitForTimeout(80);
    }
  };
  // Fully on screen, and not behind the bar at the bottom.
  const seen = (p, selector) => p.evaluate((s) => {
    const nodes = [...document.querySelectorAll(s)];
    const bar = document.querySelector('#view .actions').getBoundingClientRect();
    return nodes.length > 0 && bar.bottom <= innerHeight + 1 && nodes.every((n) => {
      const r = n.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= bar.top + 1;
    });
  }, selector);

  await Promise.all([
    home('pile', mixed('es', 60, 20), async (p) => {
      const t = await main(p);
      ok(/20 reviews/.test(t) && !/new word/.test(t.split('New words')[0]), '20 waiting: no new words today');
      ok(/today makes it stick\. New words are back soon/.test(t), 'and Home says why, kindly');
      await p.screenshot({ path: 's-paused-home.png' });
      await nav(p, '#/practice');
      ok(/After some reviews/.test(await main(p)), 'Practice says so too');
      await nav(p, '#/learn');
      ok(/Make them stick/.test(await main(p)) && (await btn(p, 'Got it, next').count()) === 0, 'New words explains the pause');
      await p.screenshot({ path: 's-paused-learn.png' });
      await btn(p, 'Start today’s session').click();
      const log = await run(p, 'es');
      ok(!log.includes('learn') && log.filter((x) => x === 'review').length === 20, 'the session is reviews only');
      await btn(p, 'Go to Home').click();
      await p.waitForTimeout(100);
      ok(/Done for today/.test(await main(p)), 'finishing it finishes the day');
      await nav(p, '#/learn');
      ok(await btn(p, 'Got it, next').isVisible(), 'a keen learner can still add words once the pile is gone');
      ok((await prog(p, 'es')).today.paused === true, 'the choice for the day is kept');
    }, { init: rec }),
    home('nineteen', mixed('es', 60, 19), async (p) => {
      ok(/19 reviews, 5 new words/.test(await main(p)), '19 waiting: new words as usual');
    }, { init: rec }),
    home('sameday', (() => {
      const s = mixed('es', 60, 19);
      s.settings.quotas.es = 10;
      return s;
    })(), async (p) => {
      await nav(p, '#/learn');
      for (let i = 0; i < 3; i += 1) {
        await btn(p, 'Got it, next').click();
        await p.waitForTimeout(520);
      }
      ok(/7 left today/.test(await main(p)), 'words met today do not pause the next ones');
    }),
    home('russian', seed('ru', 0, () => ({})), async (p) => {
      ok(!/makes it stick/.test(await main(p)), 'no pause message while letters come first');
    }),
    home('double', five('es', 0), async (p) => {
      await nav(p, '#/learn');
      await btn(p, 'Got it, next').dblclick();
      ok((await word(p)) === E[1].word, 'a double tap moves on one word');
      ok(Object.keys((await prog(p, 'es')).cards).length === 1, 'and adds one word');
      await p.waitForTimeout(520);
      await btn(p, 'Got it, next').click();
      ok((await word(p)) === E[2].word, 'the next tap works');
    }),
    home('double-last', (() => {
      const s = five('es', 0);
      s.settings.quotas.es = 1;
      return s;
    })(), async (p) => {
      await btn(p, /Start today/).click();
      await btn(p, 'Got it, next').dblclick();
      ok((await p.locator('.options button:disabled').count()) === 0, 'nor does it answer the question that follows');
    }, { w: 390, h: 664, init: rec }),
    home('double-answer', mixed('es', 30, 8), async (p) => {
      await nav(p, '#/review');
      const press = (selector) => p.evaluate((q) => document.querySelector(q).click(), selector);
      await press('.options button');
      await press('.verdict .primary');
      ok(await p.locator('.verdict').isVisible(), 'a double tap on an answer does not skip the result');
      await p.waitForTimeout(520);
      await press('.verdict .primary');
      ok((await p.locator('.verdict').count()) === 0, 'a later tap moves on');
    }),
  ]);
  await Promise.all([
    ...sizes.map(([w, h]) => home(`short-${w}x${h}`, mixed('es', 30, 8), async (p) => {
      await nav(p, '#/review');
      let shown = 0;
      for (let i = 0; i < 6; i += 1) {
        await p.locator('.options button').nth(i % 4).click();
        await p.locator('.verdict').waitFor();
        await settled(p);
        if (await seen(p, '.verdict h2, .verdict .answer')) shown += 1;
        if (i === 0) await p.screenshot({ path: `s-result-${w}x${h}.png` });
        await p.waitForTimeout(300);
        await btn(p, 'Next').click();
        if (await p.evaluate(() => scrollY)) shown = -9;
      }
      ok(shown === 6, `${w}x${h}: result, answer and Next in view every time, and the next question starts at the top`);
      await nav(p, '#/listen');
      await p.locator('.options button, input').first().waitFor();
      if (await p.locator('.options').count()) await p.locator('.options button').first().click();
      else await btn(p, 'I don’t know').click();
      await settled(p);
      ok(await seen(p, 'h2.is-correct, h2.is-wrong'), `${w}x${h}: listening too`);
      await nav(p, '#/speak');
      await p.evaluate(() => { window.__rec = ['zzz']; });
      await p.locator('.mic').click();
      await p.locator('.said h2').waitFor();
      await settled(p);
      ok(await seen(p, '.said h2'), `${w}x${h}: and speaking`);
    }, { w, h, init: rec })),
  ]);
});
