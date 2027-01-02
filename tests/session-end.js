// A session ends on what was gained, offers a few more words when there is room, and says what opens next.
const suite = require('./setup.js');

suite(async ({ btn, day, five, home, ids, main, mixed, nav, ok, prog, rec, run, seed, withX }) => {
  const start = async (p, wrongOn) => {
    await btn(p, /Start today/).click();
    return run(p, 'es', wrongOn);
  };
  const title = (p) => p.locator('h1').innerText();
  // Every word due tomorrow, n of them, with today's session done.
  const tomorrow = (n) => {
    const s = seed('es', n, () => ({ box: 2, due: day(1) }));
    s.progress.es.newToday = { date: day(0), count: 5 };
    return s;
  };

  await Promise.all([
    home('first', seed('es', 0, () => ({})), async (p) => {
      await start(p);
      const t = await main(p);
      ok((await title(p)) === '5 new words', 'the first day ends on the words gained');
      ok(/4 days in a row and 5 words so far/.test(t) && /You got 5 of 5 right/.test(t), 'then the days and the score');
      ok(/Games open after 5 more words/.test(t), 'and what opens next');
      await p.screenshot({ path: 's-end-first.png', fullPage: true });
      await btn(p, 'Learn 3 more words').click();
      const log = await run(p, 'es');
      ok(log.join(' ') === 'learn learn learn review review review', 'three more words make a short session ' + log.join(' '));
      ok((await title(p)) === '3 new words' && Object.keys((await prog(p, 'es')).cards).length === 8, 'which ends the same way');
      await btn(p, 'Go to Home').click();
      await p.waitForTimeout(100);
      const h = await main(p);
      ok(/Done for today/.test(h) && /Games open after 2 more words/.test(h) && (await btn(p, 'Learn 3 more words').count()) === 1, 'Home offers them too');
      await p.screenshot({ path: 's-end-home.png' });
      await btn(p, 'Learn 3 more words').click();
      await p.waitForTimeout(100);
      ok(/new word/.test(await title(p)), 'and starts them');
    }, { init: rec }),
    home('misses', mixed('es', 40, 8), async (p) => {
      await start(p, () => true);
      const t = await main(p);
      ok((await title(p)) === '5 new words' && !/of \d+ right/.test(t), 'a low score is not shown');
      ok(/These come back soon/.test(t) && !/hard ones/.test(t), 'missed words are put kindly');
      ok((await btn(p, /more words?$/).count()) === 0, 'and no extra words are pressed on a hard day');
      await p.screenshot({ path: 's-end-misses.png', fullPage: true });
    }, { init: rec }),
    home('no-new', mixed('es', 60, 20), async (p) => {
      await start(p);
      ok((await title(p)) === 'Well done', 'a day without new words ends well too');
      ok((await btn(p, /more words?$/).count()) === 0, 'and offers no extra words on a day for reviews');
    }, { init: rec }),
    home('room', tomorrow(17), async (p) => {
      await nav(p, '#/learn');
      await btn(p, 'Learn 3 more words').click();
      ok(/3 left today/.test(await main(p)), 'New words offers more when tomorrow has room');
    }),
    home('full', tomorrow(18), async (p) => {
      await nav(p, '#/learn');
      ok(/No new words now/.test(await main(p)) && (await btn(p, /more words?$/).count()) === 0, 'not when tomorrow is full');
    }),
    home('off', withX(tomorrow(5), {}), async (p) => {
      await nav(p, '#/settings/es');
      await p.getByLabel(/New words per day/).fill('0');
      await p.getByLabel(/New words per day/).blur();
      await nav(p, '#/learn');
      ok(/turned off/.test(await main(p)) && (await btn(p, /more words?$/).count()) === 0, 'nor when new words are off');
    }),
    home('last', (() => {
      const s = five('es', ids('es').length - 2);
      s.progress.es.newToday = { date: day(0), count: 5 };
      return s;
    })(), async (p) => {
      await nav(p, '#/learn');
      ok((await btn(p, 'Learn 2 more words').count()) === 1, 'the number fits the words left');
    }),
  ]);
});
