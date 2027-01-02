const suite = require('./setup.js');

suite(
  async ({
    C,
    L,
    ROOT,
    b,
    btn,
    c,
    day,
    errs,
    far,
    five,
    fs,
    go,
    hear,
    home,
    ids,
    listen,
    main,
    mixed,
    nav,
    ok,
    one,
    path,
    prog,
    rec,
    run,
    ruv,
    said,
    say,
    seed,
    withX,
  }) => {
    await Promise.all([
      home(
        'ahome',
        mixed('es', 40, 8),
        async (p) => {
          const t = await main(p);
          ok(
            /\d minutes today/.test(t) && /8 reviews, 5 new words, 3 to hear, 3 to say and 1 expression/.test(t),
            'Home sums up the session',
          );
          ok((await p.locator('.rows .row, .rows button').count()) <= 5, 'Home has few rows');
          await p.screenshot({ path: 's-a0.png' });
          await btn(p, /Start today/).click();
          const log = await run(p, 'es', (n) => n === 1);
          const n = (k) => log.filter((x) => x === k).length;
          ok(
            n('review') === 13 &&
              n('learn') === 5 &&
              n('listen') === 3 &&
              n('speak') === 3 &&
              n('again') === 1 &&
              n('expression') === 1,
            'session runs every step ' + log.join(' '),
          );
          const m = await main(p);
          ok(/15 of 16 right/.test(m), 'summary counts first tries: ' + m.slice(25, 60));
          const g = await prog(p, 'es');
          ok(
            Object.keys(g.cards).length === 45 &&
              g.today.listened &&
              g.today.spoke &&
              g.today.expression &&
              Object.keys(g.expressions).length === 1,
            'words added, parts marked',
          );
          const z = ids('es');
          ok(g.cards[z[40].id].box === 2, 'new word asked once and scheduled');
          ok(g.cards[z[0].id].lapses === 1, 'miss recorded');
          await btn(p, 'Go to Home').click();
          await p.waitForTimeout(100);
          {
            const e = await main(p);
            ok(
              /Done for today/.test(e) && /Read the story|Start the conversation|Play a game/.test(e),
              'then suggests one next thing: ' + e.slice(40, 190).replace(/\n+/g, ' | '),
            );
          }
        },
        { init: rec, init2: undefined },
      ),
      home(
        'bresume',
        mixed('es', 20, 6),
        async (p) => {
          await btn(p, /Start today/).click();
          // The home screen stays up for a moment after the tap.
          await p.locator('h1', { hasText: /^Today,/ }).waitFor();
          const w = await p.locator('.hero .display').innerText();
          const c = ids('es').find((c) => c.word === w);
          await p
            .locator('.options button')
            .filter({ hasText: new RegExp('^' + c.translation.replace(/[?]/g, '\\?') + '$') })
            .click();
          await btn(p, 'Next').click();
          await nav(p, '#/home');
          const t = await main(p);
          ok(/Continue today/.test(t) && /5 reviews/.test(t), 'leaving keeps progress');
        },
        { init: rec },
      ),
      home(
        'cskip',
        five('es', 20),
        async (p) => {
          await btn(p, /Start today/).click();
          await btn(p, /can’t listen now/).click();
          await p.waitForTimeout(80);
          ok(/new word/.test(await p.locator('h1').innerText()), 'listening can be dropped');
          await nav(p, '#/home');
          ok(!/to hear/.test(await main(p)), 'and is not offered again today');
        },
        { init: rec },
      ),
      home(
        'dpile',
        mixed('fr', 200, 90),
        async (p) => {
          ok(/20 reviews/.test(await main(p)), 'a big pile comes in portions of 20');
        },
        { init: rec },
      ),
      home(
        'enew',
        seed('es', 0, far),
        async (p) => {
          const t = await main(p);
          ok(/5 new words and 3 to say/.test(t), 'first day');
          await btn(p, /Start today/).click();
          const log = await run(p, 'es');
          ok(
            log.join(' ') === 'learn learn learn learn learn review review review review review speak speak speak',
            'first day session',
          );
        },
        { init: rec, w: 320, h: 640 },
      ),
      home('fru', seed('ru', 0, far), async (p) => {
        ok(/Read the alphabet first/.test(await main(p)), 'Russian letters still first');
      }),
      home(
        'gpract',
        five('fr', 60),
        async (p) => {
          await p.locator('#tabs').getByRole('link', { name: 'Practice' }).click();
          await p.waitForTimeout(100);
          const t = await main(p);
          ok(/Listen and read/.test(t) && /Conversations/.test(t) && /Alphabet/.test(t), 'Practice page');
        },
        { h: 1000 },
      ),
    ]);
    const clash = (a, b) => 0;
    await Promise.all([
      home('hmatch', five('es', 60), async (p) => {
        await p.locator('#tabs').getByRole('link', { name: 'Games' }).click();
        await p.waitForTimeout(80);
        await p.screenshot({ path: 's-h0.png' });
        await btn(p, /^Match/).click();
        await btn(p, 'Start').click();
        const C = ids('es');
        const tiles = (side) =>
          p.$$eval(
            '.match > div',
            (d, s) =>
              d
                .map((x, i) => (i % 2 === s && x.firstChild && !x.firstChild.disabled ? [i, x.innerText] : null))
                .filter(Boolean),
            side,
          );
        const pair = async () => {
          const w = await tiles(0),
            m = await tiles(1);
          for (const [i, t] of w) {
            const hits = m.filter(([, x]) => C.some((c) => c.word === t && c.translation === x));
            if (hits.length !== 1) {
              errs.push('ambiguous ' + t);
            }
            await p.locator('.match > div').nth(i).locator('button').click();
            await p.locator('.match > div').nth(hits[0][0]).locator('button').click();
            return;
          }
        };
        for (let k = 0; k < 14; k++) await pair();
        ok(/14 pairs/.test(await main(p)), '14 pairs, board refills');
        const w = await tiles(0),
          m = await tiles(1);
        const wrong = m.find(([, x]) => !C.some((c) => c.word === w[0][1] && c.translation === x));
        const sec = async () => +(await p.locator('h1').innerText()).match(/\d+/)[0];
        const s0 = await sec();
        await p.locator('.match > div').nth(w[0][0]).locator('button').click();
        await p.locator('.match > div').nth(wrong[0]).locator('button').click();
        const s1 = await sec();
        ok(s0 - s1 >= 2 && s0 - s1 <= 4, 'wrong pair costs time');
        await p.screenshot({ path: 's-h1.png' });
      }),
      home('ibuild', five('es', 60), async (p) => {
        await nav(p, '#/game/builder');
        await btn(p, 'Start').click();
        const C = ids('es');
        const norm = (s) =>
          s
            .toLowerCase()
            .replace(/[^\p{L}\p{N} ]/gu, '')
            .replace(/ +/g, ' ')
            .trim();
        const solve = async () => {
          const en = await p.locator('.hero .display').innerText();
          const first = norm(await p.locator('.line span.tile').first().innerText());
          const bank = await p.$$eval('.tiles:not(.line) button', (b) => b.map((x) => x.textContent));
          const bag = norm([first, ...bank].join(' '))
            .split(' ')
            .sort()
            .join();
          const c = C.find((c) => c.sentenceTranslation === en && norm(c.sentence).split(' ').sort().join() === bag);
          return norm(c.sentence).split(' ').slice(1);
        };
        const place = async (o) => {
          for (const w of o) {
            const b = await p.$$eval('.tiles:not(.line) button', (b) => b.map((x) => x.textContent.toLowerCase()));
            const i = b.findIndex((x) => x.replace(/[^\p{L}\p{N} ]/gu, '') === w);
            if (i < 0) errs.push('no tile ' + w);
            await p.locator('.tiles:not(.line) button').nth(i).click();
          }
        };
        let o = await solve();
        await place(o);
        await p.screenshot({ path: 's-i1.png' });
        await btn(p, 'Check order').click();
        ok(/Correct, 3 points/.test(await main(p)), 'first try scores a point a word');
        await btn(p, 'Next').click();
        o = await solve();
        await place([...o].reverse());
        await btn(p, 'Check order').click();
        ok((await p.locator('.tile.is-wrong').count()) > 0, 'misplaced words marked');
        await p.screenshot({ path: 's-i2.png' });
        for (let k = 0; k < o.length; k++) await p.locator('.line button').first().click();
        await place(o);
        await btn(p, 'Check order').click();
        ok(/Correct, 2 points/.test(await main(p)), 'second try scores half');
        await btn(p, 'Next').click();
        for (let k = 0; k < 3; k++) {
          o = await solve();
          await place([...o].reverse());
          await btn(p, 'Check order').click();
          for (let q = 0; q < o.length; q++) {
            await p.locator('.line button').first().click();
            await p.locator('.tiles:not(.line) button').first().click();
          }
          await btn(p, 'Check order').click();
          ok(/Not quite/.test(await main(p)), 'fail ' + (k + 1));
          await btn(p, /Next|See score/).click();
        }
        ok(/5 points/.test(await main(p)) && (await prog(p, 'es')).best.builder === 5, 'builder score kept');
      }),
      home('jears', withX(five('fr', 120), {}), async (p) => {
        await nav(p, '#/game/ears');
        await btn(p, 'Start').click();
        const C = ids('fr');
        const one = async (bad) => {
          const w = (await said(p)).at(-1).t;
          const c = C.find((c) => c.word === w);
          const o = await p.locator('.options button').allInnerTexts();
          if (new Set(o).size !== 4) errs.push('ears opts ' + o);
          const g = o.indexOf(c.translation);
          await p
            .locator('.options button')
            .nth(bad ? (g + 1) % 4 : g)
            .click();
          if (bad) {
            await p.screenshot({ path: 's-j1.png' });
            await btn(p, /Next|See score/).click();
          } else await p.waitForTimeout(800);
        };
        for (let k = 0; k < 7; k++) await one(false);
        ok(/7 words, 3 misses left/.test(await main(p)), 'ears counts and moves on');
        for (let k = 0; k < 3; k++) await one(true);
        ok(/7 words/.test(await main(p)) && /score to beat/.test(await main(p)), 'ears ends after three');
        await btn(p, 'Play again').click();
        await one(false);
        for (let k = 0; k < 3; k++) await one(true);
        ok(/Your best is 7/.test(await main(p)) && (await prog(p, 'fr')).best.ears === 7, 'lower score keeps the best');
        const g = await prog(p, 'fr');
        ok(
          Object.values(g.cards).every((c) => c.box === 5 && c.lapses === 0),
          'games leave the schedule alone',
        );
      }),
      home(
        'kend',
        (() => {
          const s = five('ru', 30);
          s.progress.ru.best = { match: 1 };
          return s;
        })(),
        async (p) => {
          await p.evaluate(() => {
            const r = performance.now.bind(performance);
            window.__k = 1;
            performance.now = () => r() * window.__k;
          });
          await nav(p, '#/game/match');
          await btn(p, 'Start').click();
          const t0 = Date.now();
          await p.evaluate(() => {
            window.__k = 6;
          });
          await p.getByText('Play again').waitFor({ timeout: 30000 });
          const s = (Date.now() - t0) / 1000;
          ok(s > 8 && s < 20, 'match ends by itself');
          ok(/Your best is 1/.test(await main(p)), 'best shown');
        },
        { dark: 1 },
      ),
      home('lfew', five('es', 6), async (p) => {
        await nav(p, '#/games');
        ok(/open at 10\. You have 4 to go/.test(await main(p)), 'games wait for ten words');
        await nav(p, '#/game/match');
        ok((await p.evaluate(() => location.hash)) === '#/home', 'and cannot be opened');
      }),
      home('mmute', five('ru', 30), async (p) => {
        await nav(p, '#/games');
        ok(/No Russian voice/.test(await main(p)), 'ears needs a voice');
      }),
    ]);
    const X = (l) => JSON.parse(fs.readFileSync(ROOT + '/packs/' + l + '/expressions.json')).expressions;
    await Promise.all(
      ['es', 'fr', 'ru'].map((l, k) =>
        home(
          'x' + l,
          five(l, 30),
          async (p) => {
            await p.locator('#tabs').getByRole('link', { name: 'Practice' }).click();
            await p.waitForTimeout(80);
            await btn(p, /^Expressions/).click();
            await p.waitForTimeout(80);
            ok((await btn(p, 'Quiz me').count()) === 0, l + ' no quiz before any are seen');
            await p.screenshot({ path: 's-xl' + l + '.png' });
            await nav(p, '#/expression/' + X(l)[0].id);
            for (const x of X(l)) {
              const t = await main(p);
              if (!t.includes(x.text) || !t.includes(x.meaning) || !t.includes(x.example) || !t.includes(x.where))
                errs.push('missing ' + x.id);
              if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push('wide ' + x.id);
              if (/x(01|14|17|20)/.test(x.id)) await p.screenshot({ path: 's-x' + x.id + '.png', fullPage: true });
              await p.locator('main button.primary').click();
              await p.waitForTimeout(40);
            }
            ok(Object.keys((await prog(p, l)).expressions).length === 20, l + ' 20 seen');
            await btn(p, 'Quiz me').click();
            await p.locator('.options').waitFor();
            for (let i = 0; i < 10; i++) {
              const w = await p.locator('.hero .display').innerText();
              const x = X(l).find((x) => x.text === w);
              const o = await p.locator('.options button').allInnerTexts();
              if (new Set(o).size !== 4) errs.push('opts');
              await p
                .locator('.options button')
                .nth(i === 0 ? (o.indexOf(x.meaning) + 1) % 4 : o.indexOf(x.meaning))
                .click();
              if (i === 0) await p.screenshot({ path: 's-xq' + l + '.png' });
              await btn(p, /^(Next|See result)$/).click();
              await p.waitForTimeout(30);
            }
            ok(/9 of 10 right/.test(await main(p)), l + ' quiz scores');
          },
          { w: k === 1 ? 320 : 375, h: 700, dark: k === 2, ...(l === 'ru' ? ruv : {}) },
        ),
      ),
    );
  },
);
