const suite = require('./setup.js');

suite(async ({ all, b, c, day, errs, five, home, ids, nav, ok, path, rec, ruv }) => {
  const rich = (l, n = 60) => {
    const s = five(l, n);
    s.progress[l].weak = { ['sentence:' + ids(l)[3].id]: { days: 0, last: null } };
    s.reminder = { declined: true, time: null, words: true };
    s.installDismissed = true;
    if (l === 'ru') s.progress.ru.letters = all;
    s.streak = { lastDate: day(0), count: 3 };
    return s;
  };
  const sn = async (p, n, f) => {
    await p.waitForTimeout(80);
    await p.screenshot({ path: 's-' + n + '.png', fullPage: !!f });
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push('OVER ' + n);
  };
  const T2 = (l, o) =>
    home(
      'lk' + l + (o.dark ? 'd' : ''),
      rich(l),
      async (p) => {
        const t = l + (o.dark ? 'd' : '');
        await sn(p, t + '-home', 1);
        for (const r of ['learn', 'talks', 'stories', 'own', 'progress', 'settings', 'practice']) {
          await nav(p, '#/' + r);
          await sn(p, t + '-' + r);
          const hit = await p.evaluate(() => {
            const h = document.querySelector('.hero');
            const n = h.nextElementSibling;
            if (!n || n.matches('.bands')) return 0;
            const b = h.getBoundingClientRect().bottom + 28;
            const t = document.createTreeWalker(n, 4);
            const r = document.createRange();
            r.selectNodeContents(t.nextNode() || n);
            return r.getBoundingClientRect().top < b - 1;
          });
          if (hit) errs.push('tail over text ' + l + r);
        }
        await nav(p, '#/settings');
        await p.evaluate(() => scrollTo(0, 1e6));
        const im = p.locator('.maker img');
        ok(await im.evaluate((e) => e.complete && e.naturalWidth === 384), t + ' monogram loads');
        await sn(p, t + '-mark');
      },
      { init: rec, init2: l === 'ru' ? ruv : undefined, ...o },
    );
  await Promise.all([
    T2('es', {}),
    T2('fr', { dark: true }),
    T2('ru', { w: 320, h: 568 }),
    home(
      'lkfirst',
      null,
      async (p) => {
        ok(await p.locator('.hero img').isVisible(), 'monogram on first launch');
        await sn(p, 'first');
      },
      {},
    ),
    home(
      'lkfirsts',
      null,
      async (p) => {
        await sn(p, 'firsts');
      },
      { w: 320, h: 568 },
    ),
    home(
      'lkfit',
      five('es', 0),
      async (p) => {
        const r = await p.evaluate(async () => {
          const d = await import('./assets/js/views/dom.js');
          const out = [];
          const q = document.createElement('p');
          q.className = 'display display-xl';
          q.textContent = 'жщ';
          document.body.append(q);
          const fam = getComputedStyle(q);
          await document.fonts.load(fam.fontWeight + ' 100px ' + fam.fontFamily, 'жщшю');
          await document.fonts.ready;
          q.remove();
          for (const l of ['es', 'fr', 'ru']) {
            const m = await (await fetch(`packs/${l}/pack.json`)).json();
            for (const k of m.decks)
              for (const c of (await (await fetch(`packs/${l}/${k}`)).json()).cards) {
                const t = c.stressed || c.word;
                if (!d.sizeClass(t).includes('xl')) continue;
                const e = document.createElement('p');
                e.className = d.sizeClass(t);
                e.style.cssText = 'position:absolute;overflow-wrap:normal';
                e.textContent = t;
                for (const w of [280, 335]) {
                  e.style.width = w + 'px';
                  e.style.fontSize = (w === 280 ? 118.4 : 138.75) + 'px';
                  document.body.append(e);
                  if (e.scrollWidth > w + 1) out.push(t + w);
                }
                e.remove();
              }
          }
          return out;
        });
        ok(r.length === 0, 'every short word fits ' + r.slice(0, 20));
      },
      {},
    ),
  ]);
});
