const suite = require('./setup.js');

suite(async ({ b, btn, c, five, home, ids, main, nav, none, ok, path, rec, said, say, st }) => {
  const start = async (p) => {
    await nav(p, '#/games');
    await btn(p, /^Chain/).click();
    await btn(p, 'Start').click();
  };
  const learn = async (p, l, ch) => {
    const b = btn(p, 'Hide it and say the chain');
    await b.waitFor();
    const w = await p.locator('.hero .display').innerText();
    ch.push(ids(l).find((c) => (c.stressed || c.word) === w).word);
    await b.click();
  };
  const speakIt = async (p, t) => {
    await p.evaluate((h) => {
      window.__rec = h;
    }, [].concat(t));
    await p.locator('.mic').click();
    await p.waitForTimeout(160);
  };
  const tap = async (p, w) =>
    p
      .locator('.tiles button')
      .filter({ hasText: new RegExp('^' + w.replace(/[?.]/g, '\\$&') + '$') })
      .click();
  const best = async (p, l) => (await st(p)).progress[l].best.chain;
  await Promise.all([
    home(
      'csay',
      five('es', 40),
      async (p) => {
        const ch = [];
        await start(p);
        for (let i = 0; i < 5; i++) {
          await learn(p, 'es', ch);
          if (i === 2) {
            await p.screenshot({ path: 's-csay1.png' });
            {
              const t = await main(p);
              ok(!ch.some((w) => t.includes(w)), 'chain is hidden while saying it');
            }
          }
          await speakIt(p, ch.join(' '));
        }
        await learn(p, 'es', ch);
        ok(/5 words, 3 misses left/.test(await main(p)), 'five said in order');
        await speakIt(p, [...ch].reverse().join(' '));
        ok(/Heard [0-5] of 6 in order/.test(await main(p)), 'wrong order not accepted');
        await p.screenshot({ path: 's-csay2.png' });
        await btn(p, 'It misheard me').click();
        for (const w of ch) await tap(p, w);
        await p.waitForTimeout(800);
        await learn(p, 'es', ch);
        ok(/6 words, 3 misses/.test(await main(p)), 'tapping settles a mishearing');
        await speakIt(p, []);
        ok(/does not count as a miss/.test(await main(p)) && /3 misses/.test(await main(p)), 'silence is free');
        for (let k = 0; k < 3; k++) {
          await speakIt(p, ch.slice(0, 3).join(' '));
          await btn(p, 'Count it as a miss').click();
          ok(/Word 4 was missing/.test(await main(p)), 'miss ' + (k + 1));
          if (k === 0) await p.screenshot({ path: 's-csay3.png' });
          await btn(p, /try again|See score/).click();
        }
        ok(/6 words/.test(await main(p)) && (await best(p, 'es')) === 6, 'score kept');
        const g = (await st(p)).progress.es;
        ok(
          Object.values(g.cards).every((c) => c.box === 5 && c.lapses === 0),
          'schedule untouched',
        );
      },
      { init: rec },
    ),
    home(
      'ctap',
      five('fr', 12),
      async (p) => {
        const ch = [];
        await start(p);
        for (let i = 0; i < 12; i++) {
          await learn(p, 'fr', ch);
          await btn(p, 'I said it').click();
          if (i === 5) await p.screenshot({ path: 's-ctap1.png' });
          for (const w of ch) await tap(p, w);
          await p.waitForTimeout(760);
        }
        ok(
          /12 words/.test(await main(p)) && ch.every((w, i) => w !== ch[i - 1]),
          'works without speech, past the end of the word list',
        );
      },
      { init2: none, w: 320, h: 640 },
    ),
    home(
      'cblock',
      five('ru', 30),
      async (p) => {
        const ch = [];
        await start(p);
        await learn(p, 'ru', ch);
        await p.evaluate(() => {
          window.__rec = { error: 'service-not-allowed' };
        });
        await p.locator('.mic').click();
        await p.waitForTimeout(150);
        ok(/cannot check speech right now/.test(await main(p)), 'blocked speech falls back');
        await btn(p, 'I said it').click();
        await tap(p, ch[0]);
        await p.waitForTimeout(760);
        ok(/1 word, 3 misses/.test(await main(p)), 'and the game goes on');
      },
      { init: rec, dark: 1 },
    ),
    home(
      'cleave',
      five('es', 30),
      async (p) => {
        const ch = [];
        await start(p);
        await learn(p, 'es', ch);
        await p.evaluate(() => {
          window.__rec = ['x'];
        });
        await p.locator('.mic').click();
        await p.waitForTimeout(30);
        await nav(p, '#/home');
        ok(await p.evaluate(() => window.__aborted === 1), 'leaving stops the microphone');
      },
      { init: rec },
    ),
  ]);
});
