const suite = require('./setup.js');

suite(async ({ U, all, b, c, day, far, home, main, ok, said, seed, sp, st }) => {
  const tr = () => seed('es', 60, (i) => (i < 3 ? { box: 1, lapses: 5, due: day(9) } : { box: 5, due: day(9) }));
  const fl = tr();
  fl.flags = { 'es-0001': day(0), 'es-0005': day(0) };
  await Promise.all([
    sp('ahook', tr(), '#/tricky', async (p) => {
      const top = () =>
        p
          .locator('.entries li')
          .nth(1)
          .evaluate((e) => e.getBoundingClientRect().top + scrollY);
      const x = await top();
      await p.locator('.edit-show').first().click();
      ok((await top()) === x, 'editing moves nothing');
      await p.locator('.edit input').first().fill('zzz');
      await p.keyboard.press('Escape');
      ok(/Add a memory/.test(await p.locator('.edit-show').first().innerText()), 'escape cancels');
      await p.locator('.edit-show').first().click();
      await p.locator('.edit input').first().fill('oh la');
      await p.locator('.edit-show').nth(1).click();
      ok(/oh la/.test(await p.evaluate(() => localStorage.getItem('speakeasy.v1'))), 'leaving saves');
    }),
    sp('dreset', tr(), '#/settings/es', async (p) => {
      await c(p, /reset/i);
      ok((await p.evaluate(() => document.activeElement.textContent)) === 'Cancel', 'cancel focused');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(100);
      ok(
        (await p.locator('dialog').count()) === 0 &&
          /es-0001/.test(await p.evaluate(() => localStorage.getItem('speakeasy.v1'))),
        'escape keeps progress',
      );
      ok(/Reset/.test(await p.evaluate(() => document.activeElement.textContent)), 'focus returns');
      await c(p, /reset/i);
    }),
    sp('ereset2', tr(), '#/settings/es', async (p) => {
      await c(p, /reset/i);
      await p.locator('dialog .danger').click();
      await p.waitForTimeout(150);
      ok(
        !/es-0001/.test(await p.evaluate(() => localStorage.getItem('speakeasy.v1'))) && /#\/settings$/.test(p.url()),
        'reset works and returns',
      );
    }),
    sp('fflags', fl, '#/settings/reports', async (p) => {
      ok(/2 reports/.test(await p.locator('main').innerText()), 'earlier flags are listed');
    }),
    sp('gsettings', fl, '#/settings', async (p) => {
      await c(p, /^french/i);
      await p.waitForTimeout(100);
      await c(p, /back to settings/i);
      await p.waitForTimeout(100);
      ok(/Main language/.test(await p.locator('main').innerText()), 'back to settings works');
    }),
    sp('hdark', tr(), '#/settings/es', (p) => c(p, /reset/i), { dark: 1 }),
  ]);
  await Promise.all([
    sp('1list', seed('es', 250, far), '#/stories', async (p) => {
      const t = await p.locator('main').innerText();
      ok(/At 300 words/.test(t) && /Me gusta leer/.test(t), 'locked and open stories');
      await p.locator('button.row').nth(2).click();
      await p.waitForTimeout(200);
      ok(/Letta Machoga/.test(await p.locator('main').innerText()), 'credit shown');
      await p.goBack();
    }),
    sp('2story', seed('es', 300, far), '#/story/es-s3', async (p) => {
      await p.locator('button.tap', { hasText: 'pueblo' }).click();
      ok(/pueblo the town/.test(await p.locator('.meaning').innerText()), 'tap meaning');
      const s = await said(p);
      ok(s.at(-1).t === 'pueblo' && s.at(-1).v === 'Paulina', 'natural Mexican voice: ' + s.at(-1).v);
    }),
    sp('3english', seed('fr', 700, far), '#/story/fr-s6', async (p) => {
      await p.getByRole('button', { name: 'Listen to the story' }).click();
      ok((await said(p)).length === 9 && (await said(p))[0].v === 'Thomas', 'whole story spoken');
      ok((await p.getByRole('button', { name: 'Stop', exact: true }).count()) === 1, 'stop shown');
      await p.getByRole('button', { name: 'Stop', exact: true }).click();
      ok((await p.getByRole('button', { name: 'Listen to the story' }).count()) === 1, 'stop works');
    }),
    sp('4done', seed('es', 200, far), '#/story/es-s2', async (p) => {
      await c(p, /finish story/i);
      await p.waitForTimeout(150);
      const st = await p.evaluate(() => localStorage.getItem('speakeasy.v1'));
      ok(/es-s2/.test(st), 'finished is saved');
      const q = await (await b.newContext()).newPage();
      await q.addInitScript((x) => localStorage.setItem('speakeasy.v1', x), st);
      await q.goto(U + '#/stories');
      await q.waitForTimeout(400);
      const k = q.getByRole('button', { name: /skip/i });
      if (await k.count()) await k.click();
      await q.goto(U + '#/stories');
      await q.waitForTimeout(200);
      ok(/I like reading\s+Read/.test(await q.locator('main').innerText()), 'still marked read after reopening');
    }),
    sp('5locked', seed('es', 50, far), '#/story/es-s3', async (p) =>
      ok(/home/.test(p.url()), 'locked story redirects'),
    ),
    sp('6learn', seed('es', 50, far), '#/learn', async (p) => {
      const s = await said(p);
      ok(s.length === 1, 'new word spoken once ' + JSON.stringify(s));
      await p.getByRole('button', { name: 'Listen to word slowly' }).click();
      ok((await said(p)).at(-1).r < 0.6, 'slow');
    }),
    sp(
      '7off',
      (() => {
        const s = seed('es', 50, far);
        s.settings.autoplay = false;
        return s;
      })(),
      '#/learn',
      async (p) => ok((await said(p)).length === 0, 'autoplay off respected'),
    ),
    sp('8settings', seed('es', 50, far), '#/settings/ru', async (p) => {
      ok(/no Russian voice/.test(await p.locator('main').innerText()), 'missing voice explained');
    }),
    sp('9ru', seed('ru', 200, far, { letters: all }), '#/story/ru-s3', null, { w: 320, h: 568 }),
    sp('ahome', seed('es', 200, far), '#/home'),
    sp(
      'bdark',
      seed('es', 400, far),
      '#/story/es-s4',
      async (p) => {
        await p.locator('button.tap', { hasText: 'cera' }).first().click();
      },
      { dark: 1 },
    ),
    sp(
      'cquiz',
      seed('es', 5, () => ({ box: 1, due: day(0) })),
      null,
      async (p) => {
        await p.locator('.options button').first().click();
        ok((await said(p)).length >= 1, 'answer spoken');
      },
      { pop: 1 },
    ),
  ]);
});
