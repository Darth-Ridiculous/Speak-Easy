const suite = require('./setup.js');

suite(
  async ({
    C,
    IP,
    T,
    U,
    b,
    begin,
    btn,
    c,
    clip,
    day,
    five,
    goals,
    gone,
    home,
    ids,
    main,
    nav,
    ok,
    one,
    path,
    rec,
    run,
    say,
    seed,
    st,
    standalone,
    withX,
  }) => {
    await Promise.all([
      home(
        'pnew',
        null,
        async (p) => {
          ok(/What do you want to speak/.test(await main(p)), 'starts with the language');
          await p.getByRole('button', { name: /Spanish/ }).click();
          await p.getByRole('heading', { name: /Why Spanish/ }).waitFor(); // its words load first
          ok(/Why Spanish/.test(await main(p)), 'asks why');
          await p.screenshot({ path: 's-pq1.png', fullPage: true });
          await btn(p, /^Travel/).click();
          await p.waitForTimeout(60);
          await p.screenshot({ path: 's-pq2.png' });
          await p.reload();
          await p.locator('main h1').waitFor();
          ok(/How much time/.test(await main(p)), 'reload keeps the answers');
          await btn(p, 'Back').click();
          ok(/Why Spanish/.test(await main(p)), 'back works');
          await btn(p, /^Travel/).click();
          await btn(p, /15 minutes/).click();
          await p.waitForTimeout(60);
          await p.screenshot({ path: 's-pq3.png' });
          await btn(p, /from the beginning/).click();
          await p.waitForTimeout(120);
          const t = await main(p);
          ok(
            /Your plan/.test(t) &&
              /50 basic words/.test(t) &&
              /About 5 days/.test(t) &&
              /travel and getting around, then food and drink/.test(t) &&
              /10 new words a day/.test(t) &&
              /opens at 20 words/.test(t),
            'plan: ' + t.replace(/\n+/g, ' | ').slice(20, 380),
          );
          await p.screenshot({ path: 's-pplan.png' });
          await btn(p, /Start today/).click();
          const log = await run(p, 'es');
          ok(log.filter((x) => x === 'learn').length === 10, 'pace sets the number of new words');
          const e = await main(p);
          ok(/Keep the words you just learned/.test(e), 'install offered after the first session');
          await p.screenshot({ path: 's-pend.png', fullPage: true });
          await btn(p, 'Add to Home Screen').click();
          await p.waitForTimeout(120);
          await btn(p, 'Copy my progress').click();
          await p.waitForTimeout(80);
          await p.screenshot({ path: 's-pinst.png', fullPage: true });
          const data = await p.evaluate(() => localStorage.getItem('__clip'));
          const c2 = await b.newContext({
            viewport: { width: 375, height: 740 },
            userAgent: IP,
            serviceWorkers: 'block',
          });
          await c2.addInitScript(standalone);
          await c2.addInitScript(clip);
          const q = await c2.newPage();
          await q.goto(U);
          await q.locator('main h1').waitFor();
          await btn(q, 'Bring my progress').click();
          await q.waitForTimeout(80);
          ok(/No copied progress was found/.test(await main(q)), 'empty clipboard explained');
          await q.screenshot({ path: 's-pbring.png' });
          await q.evaluate((d) => {
            window.__clip = d;
          }, data);
          await btn(q, 'Bring my progress').click();
          await q.waitForTimeout(200);
          const z = await st(q);
          ok(
            Object.keys(z.progress.es.cards).length === 10 &&
              z.progress.es.goal === 'travel' &&
              z.settings.quotas.es === 10,
            'progress, goal and pace move to the new app',
          );
          ok(!/Keep the words/.test(await main(q)), 'installed app is not asked to install');
          await c2.close();
        },
        { ua: IP, init: rec, init2: clip, h: 800 },
      ),
      home(
        'pskip',
        null,
        async (p) => {
          await begin(p, /French/, /^Work/, /10 minutes/, /Find my level/);
          for (let i = 0; i < 4; i++) {
            const w = await p.locator('.hero .display').innerText();
            const c = ids('fr').find((c) => c.word === w);
            if (i < 3) {
              const o = await p.locator('.options button').allInnerTexts();
              await p.locator('.options button').nth(o.indexOf(c.translation)).click();
            } else {
              for (let k = 0; k < 3; k++) await btn(p, 'I don’t know').click();
            }
            await p.waitForTimeout(60);
          }
          const t = await main(p);
          ok(
            /You know about 50 words, so the basics are done/.test(t) && !/basic words that/.test(t),
            'level check skips the basics: ' + t.replace(/\n+/g, ' | ').slice(20, 260),
          );
          await p.screenshot({ path: 's-pskip.png' });
          const r = await p.evaluate(async () => {
            const { listPacks, loadPack } = await import('./assets/js/packs.js');
            const s = await import('./assets/js/srs.js');
            const k = await loadPack((await listPacks()).packs.find((x) => x.id === 'fr'));
            const P = JSON.parse(localStorage.getItem('speakeasy.v1')).progress.fr;
            const w = k.topics.find((t) => t.id === 'work').cards;
            return s.newCards(k, P, 5).map((c) => [c.word, w.includes(c.id)]);
          });
          ok(
            r.every((x) => x[1]),
            'next words are the goal’s: ' + r.map((x) => x[0]),
          );
        },
        { init: rec },
      ),
      home(
        'pru',
        null,
        async (p) => {
          await begin(p, /Russian/, /Enjoy shows/, /About 5 min/, /from the beginning/);
          const t = await main(p);
          ok(/alphabet, four letters/.test(t) && /3 new words a day/.test(t), 'Russian plan starts with letters');
          await btn(p, 'Start with the alphabet').click();
          await p.waitForTimeout(100);
          ok(/Learn 4 new/.test(await main(p)), 'and goes there');
          await nav(p, '#/home');
          await p.getByRole('button', { name: 'French' }).click();
          await p.getByRole('heading', { name: /Why French/ }).waitFor(); // its words load first
          ok(/Why French/.test(await main(p)), 'a second language asks too');
        },
        { w: 320, h: 568, dark: 1 },
      ),
      home('porder', five('es', 0), async (p) => {
        const r = await p.evaluate(async () => {
          const { listPacks, loadPack } = await import('./assets/js/packs.js');
          const s = await import('./assets/js/srs.js');
          const g = await import('./assets/js/goals.js');
          const packs = await Promise.all((await listPacks()).packs.map(loadPack));
          const bad = [];
          for (const k of packs)
            for (const goal of g.GOALS) {
              const P = { cards: {}, goal: goal.id, topic: null };
              const a = s.newCards(k, P, 9999);
              if (a.length !== k.cards.length || new Set(a).size !== a.length) bad.push(k.id + goal.id + 'size');
              if (a.slice(0, 50).some((c, i) => c !== k.cards[i])) bad.push('core');
              const T = g
                .goalTopics(k, P)
                .flatMap((t) => t.cards)
                .filter((id) => !k.cards.slice(0, 50).some((c) => c.id === id));
              const n = new Set(T).size;
              if (new Set([...a.slice(50, 50 + n).map((c) => c.id), ...T]).size !== n)
                bad.push(k.id + goal.id + 'topics');
              if (goal.id !== 'any' && !n) bad.push('empty ' + k.id + goal.id);
              const q = s.newCards(k, { ...P, topic: k.topics[2].id }, 1)[0];
              if (q.id !== k.topics[2].cards[0]) bad.push('topic first');
            }
          return bad;
        });
        ok(!r.length, 'every goal orders every language correctly ' + r);
      }),
      home(
        'pold',
        (() => {
          const s = five('fr', 60);
          delete s.progress.fr.goal;
          s.reminder = { declined: true };
          return s;
        })(),
        async (p) => {
          ok(/Why are you learning French/.test(await main(p)), 'existing learner asked once');
          await btn(p, 'Choose a goal').click();
          await p.waitForTimeout(100);
          await btn(p, /^Live there/).click();
          await p.waitForTimeout(100);
          ok(/Your plan/.test(await main(p)) && /home and objects/.test(await main(p)), 'goal set later');
          await nav(p, '#/home');
          ok(!/Why are you learning/.test(await main(p)), 'not asked again');
          await nav(p, '#/settings/fr');
          ok(/My goal\s+Live there/.test(await main(p)), 'goal in Settings');
        },
      ),
    ]);
    await Promise.all([
      home(
        'qback',
        gone(60),
        async (p) => {
          ok((await p.evaluate(() => location.hash)) === '#/home', 'no pop quiz after a month');
          const t = await main(p);
          ok(/Welcome back/.test(t) && /10 words you knew well/.test(t), 'welcomed');
          await p.screenshot({ path: 's-qb.png' });
          await btn(p, /easy session/).click();
          await p.waitForTimeout(80);
          ok(/Welcome back, 1 of 10/.test(await main(p)), 'ten only');
          for (let i = 0; i < 12; i++) {
            const h = await p.locator('h1').innerText();
            if (!/^Welcome back, /.test(h)) break;
            const C = ids('es');
            const txt = await main(p);
            if (await p.locator('main input').count()) {
              const w = await p.locator('.hero .display').innerText();
              const c =
                C.find((c) => c.translation === w) ||
                C.find((c) => c.sentenceTranslation && txt.includes(c.sentenceTranslation));
              await p.locator('main input').fill(c.word);
              await btn(p, 'Check answer').click();
            } else {
              const w = await p.locator('.hero .display').innerText();
              const o = await p.locator('.options button').allInnerTexts();
              const c = C.find((c) => c.word === w || c.translation === w);
              const g = Math.max(o.indexOf(c.translation), o.indexOf(c.word));
              await p.locator('.options button').nth(g).click();
            }
            await btn(p, /^Next$/).click();
            await p.waitForTimeout(40);
          }
          const e = await main(p);
          ok(
            /Good to have you back. The other 50 reviews are spread over the next 4 days/.test(e),
            'backlog spread: ' + e.slice(24, 190).replace(/\n+/g, ' | '),
          );
          await p.screenshot({ path: 's-qe.png' });
          const g = (await st(p)).progress.es;
          const n = {};
          for (const c of Object.values(g.cards)) n[c.due] = (n[c.due] || 0) + 1;
          ok(
            !Object.keys(g.cards).some((k) => g.cards[k].due <= day(0)) && Object.keys(g.cards).length === 60,
            'nothing overdue, no new words ' + JSON.stringify(n),
          );
          await btn(p, 'Go to Home').click();
          await p.waitForTimeout(100);
          ok(/Done for today/.test(await main(p)), 'then done');
        },
        { init: rec },
      ),
      home('qleave', gone(60), async (p) => {
        await btn(p, /easy session/).click();
        await p.waitForTimeout(60);
        const w = await p.locator('main input').count();
        if (w) {
          await p.locator('main input').fill('zz');
          await btn(p, 'Check answer').click();
        } else await p.locator('.options button').first().click();
        await nav(p, '#/home');
        await p.reload();
        await p.locator('main h1').waitFor();
        await p.waitForTimeout(150);
        ok(/Welcome back/.test(await main(p)), 'still easy after answering one and reloading');
      }),
      home(
        'qsix',
        (() => {
          const s = gone(60);
          s.streak.lastDate = day(-6);
          return s;
        })(),
        async (p) =>
          ok(!/Welcome back/.test(await main(p)) && /20 reviews/.test(await main(p)), 'six days away is a normal day'),
      ),
      home(
        'qnodue',
        (() => {
          const s = five('es', 60);
          s.streak.lastDate = day(-10);
          return s;
        })(),
        async (p) => ok(/5 new words/.test(await main(p)), 'away with nothing due: normal session'),
      ),
      home('rable', withX(five('es', 60), {}), async (p) => {
        const t0 = await main(p);
        ok(/First goal/.test(t0) && !/You can /.test(t0), 'words alone prove nothing');
        await nav(p, '#/progress');
        let t = await main(p);
        ok(
          !/^You can$/m.test(t) && /say hello, please and thank you\s+Words remembered\s+Talk/.test(t),
          'ability waits for its conversation',
        );
        await p.screenshot({ path: 's-rp.png', fullPage: true });
        await p.getByRole('button', { name: /say how many you want/ }).click();
        await p.waitForTimeout(100);
        ok(/es-tickets/.test(p.url()), 'row opens the conversation');
      }),
      home(
        'rgain',
        (() => {
          const s = seed('es', 40, (i) => ({ box: i >= 29 && i < 39 ? 2 : 5, due: day(i >= 29 && i < 39 ? 0 : 9) }));
          s.settings.quotas = { es: 0 };
          s.progress.es.talks = { 'es-tickets': day(-1) };
          return s;
        })(),
        async (p) => {
          await btn(p, /Start today/).click();
          await run(p, 'es');
          ok(/Now you can say how many you want/i.test(await main(p)), 'ability announced when words catch up');
        },
        { init: rec },
      ),
      home('searly', five('ru', 25), async (p) => {
        const t = await main(p);
        ok(/Who are you\?\s+Story/.test(t), 'first story at 25 words');
        await nav(p, '#/story/ru-s0');
        ok(/Кто ты/.test(await main(p)), 'opens');
        await p.screenshot({ path: 's-ss.png' });
      }),
    ]);
  },
);
