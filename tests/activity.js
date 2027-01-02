const suite = require('./setup.js');

suite(async ({ seed, far, day, home, nav, btn, st, main, ok, c }) => {
  // Twelve weeks of mixed days, as someone who has used the app for a while would have.
  const busy = () => {
    const s = seed('es', 120, far);
    s.streak = { lastDate: day(0), count: 4 };
    s.progress.es.log = { [day(-2)]: { right: 9, wrong: 1 } };
    s.activity = {};
    for (let i = 0; i < 80; i++) {
      if (i > 3 && (i * 7) % 5 < 2) continue;
      const done = (i * 13) % 45 + 1;
      s.activity[day(-i)] = { seconds: done * 14, words: i % 6, done };
    }
    return s;
  };
  const open = (p) => nav(p, '#/progress');

  await Promise.all([
    home('activity', busy(), async (p) => {
      await open(p);
      const cells = p.locator('.heat .day');
      const n = await cells.count();
      ok(n > 77 && n <= 84, 'twelve weeks of squares ' + n);
      ok((await p.locator('.heat .day[tabindex="0"]').count()) === 1, 'one tab stop');
      ok(/Active time/.test(await main(p)) && /Things done/.test(await main(p)), 'figures shown');
      const now = await p.locator('.heat-detail').innerText();
      await cells.nth(n - 1).focus();
      await p.keyboard.press('ArrowUp');
      const then = await p.locator('.heat-detail').innerText();
      ok(then !== now && /:/.test(then), 'arrows move a day: ' + then);
      await cells.nth(n - 8).click();
      ok((await cells.nth(n - 8).getAttribute('aria-pressed')) === 'true', 'tapping a square picks it');
      await p.screenshot({ path: 's-activity-full.png', fullPage: true });
    }),
    home('activity-dark', busy(), open, { dark: true }),
    home('activity-narrow', busy(), open, { w: 320, h: 568 }),
    home('activity-none', { ...seed('es', 0, far), streak: { lastDate: null, count: 0 } }, async (p) => {
      await open(p);
      ok(/today’s square fills in/.test(await main(p)), 'empty calendar invites a start');
    }),
    home('activity-counts', seed('es', 60, far), async (p) => {
      await p.clock.install();
      await nav(p, '#/learn');
      await p.mouse.click(5, 300);
      await p.clock.fastForward(30_000);
      await btn(p, 'Got it, next').click();
      await p.clock.fastForward(600_000); // away: not counted
      await p.mouse.click(5, 300);
      const today = (await st(p)).activity[day(0)];
      ok(today.words === 1 && today.done === 1, 'new word counted ' + JSON.stringify(today));
      ok(today.seconds >= 30 && today.seconds < 40, 'time counted without the gap ' + today.seconds);
    }),
  ]);
});
