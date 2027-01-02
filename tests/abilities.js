const suite = require('./setup.js');

suite(async ({ btn, day, five, full, go, home, main, nav, none, ok, one, path, play, rec, say, seed, st, walkAll }) => {
  await Promise.all(['es', 'fr', 'ru'].flatMap((l) => [walkAll(l, 0), walkAll(l, 1)]));
  await Promise.all([
    home(
      'dnew',
      seed('es', 60, () => ({ box: 1, due: day(3) })),
      async (p) => {
        await play(p, 'es-tickets', 4);
        const m = await main(p);
        ok(
          /Remember 8 more words in reviews/.test(m) && !/Now you can/.test(m),
          'finishing early says what is missing',
        );
      },
      { init: rec },
    ),
    home(
      'dhalf',
      five('es', 60),
      async (p) => {
        await nav(p, '#/talk/es-tickets');
        ok(/say at least 2 of 4 replies without opening the hints/.test(await main(p)), 'rule told up front');
        await p.screenshot({ path: 's-h1.png' });
        await play(p, 'es-tickets', 1);
        let m = await main(p);
        ok(
          /1 of 4 without help/.test(m) && /Say 1 more reply without hints/.test(m) && !/Now you can|Remember/.test(m),
          'one short does not count',
        );
        ok(!(await st(p)).progress.es.talks['es-tickets'], 'and is not saved');
        await p.screenshot({ path: 's-h2.png' });
        await nav(p, '#/talks');
        ok(/At the ticket window\s+To do/.test(await main(p)), 'still to do');
        await nav(p, '#/talk/es-tickets');
        await play(p, 'es-tickets', 2);
        m = await main(p);
        ok(/That counts as finished/.test(m) && /Now you can ask simple questions/.test(m), 'half counts');
        await p.screenshot({ path: 's-h3.png' });
        await btn(p, 'Have it again').click();
        await p.waitForTimeout(60);
        await play(p, 'es-tickets', 0, true);
        ok(!!(await st(p)).progress.es.talks['es-tickets'], 'a worse repeat keeps it finished');
      },
      { init: rec },
    ),
    home(
      'dodd',
      five('es', 60),
      async (p) => {
        await play(p, 'es-t1', 3);
        ok(/Say 1 more reply/.test(await main(p)), 'seven replies need four');
        await nav(p, '#/talks');
        await play(p, 'es-t1', 4);
        ok(/That counts as finished/.test(await main(p)), 'four of seven count');
      },
      { init: rec },
    ),
    home(
      'dnomic',
      full('es', 5),
      async (p) => {
        await nav(p, '#/talk/es-tickets');
        ok(!/without opening the hints/.test(await main(p)), 'no rule without speech checking');
        await btn(p, 'Start').click();
        for (let i = 0; i < 4; i++) {
          await p.locator('.options.replies button').first().click();
          await p.waitForTimeout(40);
        }
        ok(/Now you can ask simple questions/.test(await main(p)), 'tapping counts where speech cannot be checked');
      },
      { init: none },
    ),
    home(
      'dlock',
      five('es', 60),
      async (p) => {
        await nav(p, '#/talks');
        const m = await main(p);
        ok(/words to go/.test(m), 'locked ones say how many words');
        await p.screenshot({ path: 's-lock.png', fullPage: true });
        await nav(p, '#/talk/es-trip');
        ok((await p.evaluate(() => location.hash)) === '#/home', 'locked one cannot be opened');
      },
      { init: rec },
    ),
  ]);
});
