const suite = require('./setup.js');

suite(async ({ C, btn, c, errs, five, hear, home, ids, main, nav, none, ok, path, rec, ruv, said, st, withX }) => {
  const walk = (l, k = 1) =>
    home(
      't' + k + l,
      five(l, 60),
      async (p) => {
        const t = C(l).conversations[k];
        await nav(p, '#/talks');
        ok(/To do/.test(await main(p)), l + ' conversation open');
        await p.getByRole('button', { name: new RegExp(t.title) }).click();
        await p.waitForTimeout(100);
        await btn(p, 'Start').click();
        let i = 0;
        for (const turn of t.turns) {
          const m = await main(p);
          if (!m.includes(turn.text) || !m.includes(turn.goal)) errs.push(l + ' turn ' + i);
          const r = turn.replies[i % turn.replies.length];
          if (i === 1) {
            await p.screenshot({ path: `s-u${l}.png` });
            await hear(p, ['zzz']);
            const m2 = await main(p);
            ok(
              m2.includes(C(l).again.text) && m2.includes(turn.replies[0].translation),
              l + ' misunderstanding asks again and shows replies',
            );
          }
          await hear(p, [r.text]);
          if (i < t.turns.length - 1 && r.answer && !(await main(p)).includes(r.answer))
            errs.push(l + ' no answer ' + r.text);
          i++;
        }
        const m = await main(p);
        ok(m.includes(`${t.turns.length - 1} of ${t.turns.length} without help`), l + ' finished, help counted');
        const s = await st(p);
        ok(!!s.progress[l].talks[t.id], l + ' saved');
        await p.locator('h1').waitFor();
      },
      { init: rec, init2: l === 'ru' ? ruv : undefined, h: l === 'ru' ? 568 : 740, w: l === 'ru' ? 320 : 375 },
    );
  const listen = (l, x = {}) =>
    home(
      'l' + l,
      withX(five(l, 30), x),
      async (p) => {
        await p.evaluate(() => {
          location.hash = '#/practice';
        });
        await p.waitForTimeout(120);
        await btn(p, /Listening test/).click();
        let pick = 0,
          type = 0;
        for (let i = 0; i < 10; i++) {
          await p.waitForTimeout(60);
          const s = (await said(p)).at(-1).t;
          const c = ids(l).find((c) => c.sentence === s);
          if (!c) {
            errs.push('said ' + s);
            break;
          }
          if ((await main(p)).includes(s)) errs.push('text shown before answer');
          if (await p.locator('.options').count()) {
            pick++;
            const o = await p.locator('.options button').allInnerTexts();
            if (new Set(o).size !== 4) errs.push('opts ' + o);
            await p
              .locator('.options button')
              .nth(i === 0 ? o.findIndex((x) => x !== c.sentenceTranslation) : o.indexOf(c.sentenceTranslation))
              .click();
          } else {
            type++;
            await p.getByLabel('Write what you hear').fill(c.sentence.toLowerCase().replace(/[¿¡.,?!]/g, ''));
            if (i === 1) await p.screenshot({ path: `s-k${l}.png` });
            await btn(p, 'Check answer').click();
          }
          const good = (await p.locator('h2.is-correct').count()) === 1;
          if (good !== (i !== 0)) errs.push('verdict ' + i + s);
          if (i === 0) await p.screenshot({ path: `s-j${l}.png` });
          await btn(p, /^(Next|See result)$/).click();
        }
        const mm = await main(p);
        ok(
          /9 of 10 understood/.test(mm) && !/\[object/.test(mm),
          l + ` listening scored, ${pick} picked ${type} typed`,
        );
        const z = await st(p);
        ok(
          z.progress[l].listening[0].right === 9 && Object.values(z.progress[l].cards).every((c) => c.box === 5),
          l + ' result saved, schedule untouched',
        );
      },
      { init2: l === 'ru' ? ruv : undefined },
    );
  await Promise.all([walk('es'), walk('fr'), walk('ru'), walk('es', 0), walk('fr', 0), walk('ru', 0)]);
  await Promise.all([
    listen('es'),
    listen('fr'),
    listen('ru'),
    home('mute', five('ru', 30), async (p) => {
      await p.evaluate(() => {
        location.hash = '#/practice';
      });
      await p.waitForTimeout(120);
      await btn(p, /Listening test/).click();
      await p.waitForTimeout(200);
      ok(/No voice for this language/.test(await main(p)), 'missing voice explained');
    }),
    home('locked', five('es', 19), async (p) => {
      await p.evaluate(() => {
        location.hash = '#/practice';
      });
      await p.waitForTimeout(120);
      ok(/Next in 1 word(?!s)/.test(await main(p)), 'locked until 20 words');
      await nav(p, '#/talk/es-t1');
      ok((await p.evaluate(() => location.hash)) === '#/home', 'locked conversation cannot be opened');
    }),
    home(
      'blocked',
      five('fr', 60),
      async (p) => {
        await nav(p, '#/talk/fr-t1');
        await btn(p, 'Start').click();
        await hear(p, { error: 'service-not-allowed' });
        ok(
          /Say your reply aloud, then tap it/.test(await main(p)) && !(await p.locator('.mic').isVisible()),
          'blocked speech falls back to tapping',
        );
        await p.locator('.options button').first().click();
        await p.waitForTimeout(100);
        ok(/2 of 7/.test(await main(p)) && !(await p.locator('.mic').isVisible()), 'tapping moves on');
      },
      { init: rec },
    ),
    home(
      'silent',
      withX(five('es', 60), { settings: { ...five('es').settings, autoplay: false } }),
      async (p) => {
        await nav(p, '#/talk/es-t1');
        await btn(p, 'Start').click();
        await p.waitForTimeout(100);
        ok((await said(p)).length === 0, 'respects automatic speech being off');
        await btn(p, 'Show English').click();
        ok(/How many of you/.test(await main(p)), 'English on request');
      },
      { init: none, dark: 1 },
    ),
  ]);
});
