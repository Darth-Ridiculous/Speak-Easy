const suite = require('./setup.js');

suite(async ({ denied, fi, go, home, main, none, ok, one, rec, said, say }) => {
  // fake speech service: window.__rec = what it hears, or {error}
  await Promise.all([
    go('1word', one('fr', fi('fr', 'la maison'), 1), rec, async (p) => {
      await say(p, ['La maison']);
      const t = await main(p);
      ok(/Sounds right/.test(t) && /Heard: La maison/.test(t), 'heard and right');
      ok((await p.evaluate(() => window.__lang)) === 'fr-FR', 'listens in French');
    }),
    go('2wrong', one('fr', fi('fr', 'la maison'), 1), rec, async (p) => {
      await say(p, ['le maïs']);
      ok(/Not quite|Close/.test(await main(p)), 'wrong word not accepted');
      await say(p, ['maison']);
      ok(/Sounds right/.test(await main(p)), 'second try without article');
      await say(p, []);
      ok(/Nothing was heard/.test(await main(p)), 'silence handled');
    }),
    go('3recall', one('es', fi('es', 'cinco'), 4), rec, async (p) => {
      ok(!/cinco/.test(await main(p)), 'answer hidden');
      await say(p, ['5']);
      const t = await main(p);
      ok(/Sounds right/.test(t) && /cinco/.test(t), 'digits accepted, answer shown');
    }),
    go('4sentence', one('es', fi('es', 'la casa'), 2), rec, async (p) => {
      await say(p, ['algo diferente']);
      ok(/Not quite/.test(await main(p)), 'sentence wrong');
      await p.getByRole('button', { name: 'Next' }).click();
      ok(/0 of 1/.test(await main(p)), 'summary');
      await p.getByRole('button', { name: /Say these again/ }).click();
      ok(/1 of 1/.test(await main(p)), 'again works');
    }),
    go('5blocked', one('ru', 0, 1), rec, async (p) => {
      await say(p, { error: 'service-not-allowed' });
      ok(
        /Record yourself and compare/.test(await main(p)) &&
          (await p.getByRole('button', { name: 'Sounded right' }).count()) === 1,
        'blocked check falls back',
      );
      await p.locator('.mic').click();
      await p.waitForTimeout(500);
      ok((await p.getByRole('button', { name: 'Stop' }).count()) === 1, 'recording');
    }),
    go('6record', one('es', 0, 1), none, async (p) => {
      await p.locator('.mic').click();
      await p.waitForTimeout(700);
      await p.getByRole('button', { name: 'Stop' }).click();
      await p.getByRole('button', { name: 'You, then the original' }).waitFor();
      const n = (await said(p)).length;
      await p.getByRole('button', { name: 'You, then the original' }).click();
      await p.waitForTimeout(1600);
      ok((await said(p)).length === n + 1, 'plays you, then the original');
      ok(
        await p.evaluate(() => window.__stream.getTracks().every((t) => t.readyState === 'ended')),
        'microphone released',
      );
    }),
    go(
      '7denied',
      one('es', 0, 3),
      none,
      async (p) => {
        await p.locator('.mic').click();
        await p.waitForTimeout(200);
        ok(/not allowed here/.test(await main(p)) && /hola/.test(await main(p)), 'denied microphone explained');
      },
      { deny: 1, dark: 1 },
    ),
    go(
      '8leave',
      one('es', 0, 1),
      rec,
      async (p) => {
        await p.evaluate(() => {
          window.__rec = ['hola'];
          document.querySelector('.mic').click();
          location.hash = '#/home';
        });
        await p.waitForTimeout(200);
        ok(await p.evaluate(() => window.__aborted === 1), 'leaving stops the microphone');
      },
      { w: 320, h: 568 },
    ),
  ]);
});
