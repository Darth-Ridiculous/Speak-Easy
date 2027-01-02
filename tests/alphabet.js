const suite = require('./setup.js');

suite(async ({ E, H, O, ROOT, c, errs, far, fs, full, home, main, ok, press, seed, sp, vis }) => {
  await Promise.all([
    sp('1hold', seed('es', 100, far), '#/story/es-s1', async (p) => {
      ok(O(await vis(p)), 'starts in Spanish');
      const h = await H(p);
      const r = await p.locator('.turn').boundingBox();
      await p.mouse.move(r.x + 50, r.y + 20);
      await p.mouse.down();
      ok(E(await vis(p)), 'hold shows English');
      ok((await H(p)) === h, 'page does not move');
      await p.mouse.move(r.x + 50, r.y - 200);
      ok(E(await vis(p)), 'finger drift keeps English');
      await p.mouse.up();
      ok(O(await vis(p)), 'release returns');
      await p.locator('.turn').focus();
      await p.keyboard.down('Enter');
      ok(E(await vis(p)), 'keyboard hold');
      await p.keyboard.up('Enter');
      ok(O(await vis(p)), 'keyboard release');
      await p.evaluate(() => document.querySelector('.turn').click());
      ok(E(await vis(p)), 'screen reader activation');
      await p.evaluate(() => document.querySelector('.turn').click());
      await p.mouse.down();
      await p.mouse.move(r.x + 50, r.y + 20);
      await p.mouse.up();
      await p.mouse.down();
    }),
    sp('2press', press(), '#/story/es-s1', async (p) => {
      const t = p.locator('.turn');
      await t.click();
      ok(E(await vis(p)), 'press switches');
      ok((await t.innerText()) === 'Show Spanish', 'label names the language');
      await t.click();
      ok(O(await vis(p)), 'press reverts');
    }),
    sp('3setting', seed('es', 100, far), '#/settings', async (p) => {
      await p.getByLabel('Reading a story in English').selectOption('press');
      ok(/"english":"press"/.test(await p.evaluate(() => localStorage.getItem('speakeasy.v1'))), 'setting saved');
      await p.getByLabel('Reading a story in English').scrollIntoViewIfNeeded();
    }),
    sp('4frhome', seed('fr', 150, far), '#/home', async (p) => {
      const t = await p.locator('main').innerText();
      ok(/5 new words/.test(t) && /minutes today/.test(t), 'French words not blocked by alphabet');
    }),
    sp('5esalpha', seed('es', 5, far), '#/alphabet'),
    sp('6fralpha', seed('fr', 5, far), '#/alphabet'),
    sp('7letter', seed('es', 5, far), '#/alphabet', (p) => c(p, /learn 4/i)),
  ]);
  const A = (l) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${l}/alphabet.json`)).letters;
  const walk = (l, w) =>
    sp(
      '8' + l,
      seed(l, 5, far),
      '#/alphabet',
      async (p) => {
        let n = 0;
        const ls = A(l);
        const disp = (x) => ([...x.upper].length > 1 ? x.lower : x.upper + ' ' + x.lower);
        for (let k = 0; k < Math.ceil(ls.length / 4); k++) {
          await c(p, /learn \d new/i);
          for (let i = 0; i < Math.min(4, ls.length - 4 * k); i++) {
            const bad = await p.evaluate(() =>
              [...document.querySelectorAll('main *')].some((e) => e.getBoundingClientRect().right > innerWidth + 1),
            );
            if (bad) errs.push('WIDE ' + l + k + i);
            await c(p, /^next$/i);
          }
          while (await p.locator('.options').count()) {
            const big = p.locator('p.letter');
            let x;
            if (await big.count()) {
              const t = await big.innerText();
              x = ls.find((y) => disp(y) === t);
            } else {
              const t = await p.locator('p.display').innerText();
              x = ls.find((y) => y.sound === t);
            }
            const want = (await big.count()) ? x.sound : disp(x);
            const opts = await p.locator('.options button').allInnerTexts();
            const i = opts.indexOf(want);
            if (i < 0 || new Set(opts).size < 4) errs.push('OPTS ' + want + opts);
            await p.locator('.options button').nth(i).click();
            if ((await p.locator('h2.is-correct').count()) !== 1) errs.push('WRONG ' + want);
            n++;
            await p.locator('.verdict .primary').click();
          }
          await c(p, /back to the alphabet/i);
        }
        ok(n === ls.length * 2, l + ' full alphabet walked, ' + n + ' questions');
      },
      { w },
    );
  await Promise.all([walk('es', 320), walk('fr', 320)]);
});
