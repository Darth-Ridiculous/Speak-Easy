const suite = require('./setup.js');

suite(async ({ IP, ROOT, all, btn, day, errs, five, fs, home, main, nav, ok, path, play, ruv, seed }) => {
  const J = (l) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${l}/songs.json`));
  const spy = () => {
    const o = AudioContext.prototype.createGain;
    let first = true;
    AudioContext.prototype.createGain = function () {
      const g = o.call(this);
      if (first) {
        first = false;
        const a = this.createAnalyser();
        a.fftSize = 2048;
        window.__a = a;
        g.connect(a);
      }
      return g;
    };
    window.__loud = () => {
      const d = new Float32Array(2048);
      window.__a.getFloatTimeDomainData(d);
      return Math.max(...d.map(Math.abs));
    };
  };
  const walkSongs = (l) =>
    home(
      'm' + l,
      (() => {
        const s = seed(l, 30, () => ({ box: 5, due: day(9) }));
        return s;
      })(),
      async (p) => {
        const d = J(l);
        ok((await p.locator('#tabs').getByRole('link', { name: 'Music' }).count()) === 1, l + ' Music tab');
        await nav(p, '#/songs');
        for (const d of await p.locator('summary').all()) await d.click();
        const m = await main(p);
        ok(
          d.songs.every((s) => m.includes(s.title)) &&
            d.modern.every((s) => m.includes(s.artist) && s.words.every((w) => m.includes(w.meaning))),
          l + ' all listed',
        );
        ok(
          (await p.locator('a[href^="https://www.youtube.com/results?search_query="]').count()) === d.modern.length,
          l + ' links',
        );
        await p.screenshot({ path: `s-${l}list.png`, fullPage: true });
        for (const s of d.songs) {
          await nav(p, '#/song/' + s.id);
          const t = await main(p);
          if (!s.lines.every((x) => t.includes(x.text))) errs.push('lines ' + s.id);
          if (((await btn(p, 'Play the tune').count()) === 1) !== !!s.bpm) errs.push('tune button ' + s.id);
          const en = btn(p, 'Hold for English');
          await en.dispatchEvent('pointerdown', { button: 0, pointerId: 1 }).catch(() => {});
        }
        const s = d.songs[0];
        await nav(p, '#/song/' + s.id);
        await btn(p, 'Play the tune').click();
        await p.waitForTimeout(450);
        let loud = 0;
        for (let i = 0; i < 6; i++) {
          loud = Math.max(loud, await p.evaluate(() => __loud()));
          await p.waitForTimeout(40);
        }
        ok(loud > 0.05 && loud < 1, l + ' sound is produced ' + loud.toFixed(2));
        ok((await p.locator('.is-sung').count()) === 1, l + ' line marked');
        await p.screenshot({ path: `s-${l}play.png`, fullPage: true });
        await btn(p, 'Hear the words').click();
        await p.waitForTimeout(80);
        ok(
          (await btn(p, 'Play the tune').count()) === 1 && (await p.locator('.is-sung').count()) === 0,
          l + ' voice replaces tune',
        );
        await btn(p, 'Play the tune').click();
        await p.waitForTimeout(200);
        await nav(p, '#/home');
        await p.waitForTimeout(150);
        ok((await p.evaluate(() => __loud())) === 0, l + ' leaving stops it');
        if (l === 'ru') {
          await nav(p, '#/song/ru-m1');
          await btn(p, 'Play the tune').click();
          await p.waitForTimeout(8300);
          ok(
            (await btn(p, 'Play the tune').count()) === 1 && (await p.locator('.is-sung').count()) === 0,
            'tune ends by itself',
          );
        }
      },
      { init2: l === 'ru' ? ruv : undefined, init: spy, w: l === 'ru' ? 320 : 375, ua: l === 'es' ? IP : undefined },
    );
  await Promise.all(['es', 'fr', 'ru'].map(walkSongs));
  await home('mbad', five('es', 30), async (p) => {
    await nav(p, '#/song/nope');
    ok((await p.evaluate(() => location.hash)) === '#/home', 'unknown song goes home');
  });
});
