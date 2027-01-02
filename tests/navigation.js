const suite = require('./setup.js');

suite(async ({ ROOT, all, c, day, errs, far, five, fs, full, go, home, ids, main, nav, ok, path, rec, ruv }) => {
  const tabs = (p) =>
    p
      .locator('#tabs a:visible')
      .allInnerTexts()
      .then((a) => a.map((x) => x.trim()).join());
  const on = (p) =>
    p
      .locator('#tabs a[aria-current=page]')
      .innerText()
      .then((x) => x.trim())
      .catch(() => '-');
  const rich = (l, n = 60) => {
    const s = five(l, n);
    const c = ids(l);
    s.progress[l].weak = { ['sentence:' + c[3].id]: { days: 0, last: null } };
    s.progress[l].best = { chain: 12, match: 21 };
    s.streak = { lastDate: day(0), count: 3 };
    s.progress[l].log = { [day(-5)]: { right: 3, wrong: 1 } };
    if (l === 'ru') s.progress.ru.letters = all;
    s.reminder = { declined: true, time: null, words: true };
    s.installDismissed = true;
    return s;
  };
  const pages = ['home', 'practice', 'games', 'songs', 'progress'];
  const tour = (l, o = {}) =>
    home(
      'u' + l + (o.dark ? 'd' : '') + (o.w || ''),
      rich(l),
      async (p) => {
        for (const r of pages) {
          await nav(p, '#/' + r);
          if (!(await p.locator('#tabs').isVisible())) errs.push('no tabs ' + r);
          if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth))
            errs.push('OVER ' + l + r + (o.w || ''));
          const bad = await p.evaluate(() =>
            [...document.querySelectorAll('#tabs a span,.card-text')]
              .filter((e) => e.scrollWidth > e.clientWidth + 1)
              .map((e) => e.innerText),
          );
          if (bad.length) errs.push('CUT ' + l + bad);
          await p.screenshot({ path: `s-${l}${o.dark ? 'd' : ''}${o.w || ''}-${r}.png`, fullPage: !!o.full });
        }
      },
      { init: rec, init2: l === 'ru' ? ruv : undefined, ...o },
    );
  await Promise.all([
    tour('es'),
    tour('fr', { dark: true }),
    tour('ru', { w: 320, h: 568 }),
    tour('es', { w: 1100, h: 800 }),
  ]);
  await tour('fr', { full: true, w: 390, h: 800 });
  await Promise.all([
    home(
      'unav',
      rich('es'),
      async (p) => {
        ok((await tabs(p)) === 'Home,Practice,Games,Music,Progress', 'five tabs: ' + (await tabs(p)));
        ok((await on(p)) === 'Home', 'Home lit');
        for (const [t, h] of [
          ['Practice', 'Practice'],
          ['Games', 'Games'],
          ['Music', 'Music'],
          ['Progress', '60 words so far'],
        ]) {
          await p.locator('#tabs').getByRole('link', { name: t }).click();
          await p.waitForTimeout(80);
          ok((await p.locator('h1').innerText()) === h && (await on(p)) === t, t + ' tab opens');
        }
        for (const [r, t] of [
          ['stories', 'Practice'],
          ['talks', 'Practice'],
          ['topics', 'Practice'],
          ['expressions', 'Practice'],
        ]) {
          await nav(p, '#/' + r);
          if ((await on(p)) !== t) errs.push('tab ' + r);
        }
        for (const [r, back] of [
          ['game/match', 'games'],
          ['talk/es-t0', 'talks'],
          ['song/' + JSON.parse(fs.readFileSync(ROOT + '/packs/es/songs.json')).songs[0].id, 'songs'],
          ['learn', 'practice'],
          ['today', 'home'],
          ['weak', 'practice'],
          ['tricky', 'practice'],
          ['alphabet', 'practice'],
          ['verbs', 'practice'],
          ['goal', 'home'],
        ]) {
          await nav(p, '#/' + r);
          if ((await p.locator('#tabs').isVisible()) || (await p.locator('#settings-link').isVisible()))
            errs.push('tabs in ' + r);
          await p.locator('#close').click();
          await p.waitForTimeout(80);
          if ((await p.evaluate(() => location.hash)) !== '#/' + back)
            errs.push('close ' + r + ' ' + (await p.evaluate(() => location.hash)));
        }
        ok(true, 'tasks hide tabs and close to their list');
        await p
          .locator('#settings-link')
          .click()
          .catch(() => errs.push('settings'));
        await p.waitForTimeout(80);
        ok(
          (await on(p)) === '-' && (await p.locator('#settings-link').getAttribute('aria-current')) === 'page',
          'Settings reachable',
        );
      },
      { init: rec },
    ),
    home(
      'uweek',
      rich('es'),
      async (p) => {
        const a = await p
          .locator('.week li')
          .evaluateAll((l) => l.map((x) => (x.classList.contains('is-active') ? 1 : 0)).join(''));
        ok(a === '0100111', 'streak and log fill the week ' + a);
        ok(/3 days in a row/.test(await main(p)), 'streak named');
        ok(/Also for you/.test(await main(p)) && /Weak spots\s+1 to fix/.test(await main(p)), 'suggestions');
        ok(!/Beat your score|Sing along/.test(await main(p)), 'no doubles of the tabs');
      },
      { init: rec },
    ),
    home(
      'ufew',
      five('es', 4),
      async (p) => {
        await nav(p, '#/games');
        ok(
          /open at 10. You have 6 to go/.test(await main(p)) && (await on(p)) === 'Games',
          'games explain when they open',
        );
        await p.screenshot({ path: 's-few.png' });
      },
      { init: rec },
    ),
    home(
      'unew',
      null,
      async (p) => {
        ok(
          !(await p.locator('#tabs').isVisible()) && !(await p.locator('#nav').isVisible()),
          'no tabs on first launch',
        );
      },
      {},
    ),
    home(
      'uplace',
      (() => {
        const s = five('es', 0);
        s.progress.es.placementDone = false;
        return s;
      })(),
      async (p) => {
        ok(
          !(await p.locator('#tabs').isVisible()) &&
            (await p.locator('#settings-link').isVisible()) &&
            !(await p.locator('#close').isVisible()),
          'placement keeps only Settings',
        );
        await nav(p, '#/settings');
        ok(await p.locator('#close').isVisible(), 'and Settings can be closed');
      },
      {},
    ),
    home(
      'ubar',
      rich('es'),
      async (p) => {
        for (const r of ['stories', 'talks', 'expressions', 'settings', 'topics']) {
          await nav(p, '#/' + r);
          await p.evaluate(() => scrollTo(0, 1e6));
          await p.waitForTimeout(40);
          const hid = await p.evaluate(() => {
            const t = document.querySelector('#tabs').getBoundingClientRect().top;
            return [...document.querySelectorAll('main > *')].at(-1).getBoundingClientRect().bottom > t + 1;
          });
          if (hid) errs.push('covered ' + r);
          const small = await p
            .locator('#tabs a')
            .evaluateAll((l) => l.some((x) => x.offsetHeight < 48 || x.offsetWidth < 48));
          if (small) errs.push('small');
        }
        ok(true, 'bar covers nothing at the end');
      },
      { init: rec },
    ),
  ]);
});
