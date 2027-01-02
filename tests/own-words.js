const suite = require('./setup.js');

suite(async ({ ROOT, b, btn, c, day, far, five, fs, home, ids, main, nav, ok, one, path, rec, ruv, said, st }) => {
  const OO = (p) => st(p).then((s) => s.progress);
  const xF = (p, l) => p.getByLabel(l, { exact: true });
  const xH1 = (p) => p.evaluate(() => location.hash);
  const xwithOwn = (l, n, own, box = 1) => {
    const s = five(l, n);
    s.progress[l].own = own.map((w, i) => ({ id: 'own-a' + i, sentence: '', sentenceTranslation: '', ...w }));
    s.progress[l].own.forEach((w) => {
      s.progress[l].cards[w.id] = { box, due: day(0), learnedOn: day(0), lapses: 0 };
    });
    return s;
  };
  const xAB = {
    word: 'el abrelatas',
    translation: 'can opener',
    sentence: '¿Dónde está el abrelatas?',
    sentenceTranslation: 'Where is the can opener?',
  };
  await Promise.all([
    home(
      'oadd',
      five('es', 12),
      async (p) => {
        await nav(p, '#/practice');
        ok(/Your words\s+Add the first/.test(await main(p)), 'tile');
        await btn(p, /^Your words/).click();
        await p.waitForTimeout(80);
        await p.screenshot({ path: 's-o1.png' });
        await btn(p, 'Add a word').click();
        await p.waitForTimeout(80);
        await btn(p, 'Save word').click();
        let m = await main(p);
        ok(
          /Write the word in Spanish/.test(m) &&
            /Write what it means/.test(m) &&
            (await xF(p, 'Word in Spanish').evaluate((e) => e === document.activeElement)),
          'empty form explains',
        );
        await p.screenshot({ path: 's-o2.png' });
        await xF(p, 'Word in Spanish').fill('  el   abrelatas ');
        ok(!/Write the word/.test(await main(p)), 'error clears');
        ok(
          (await p.locator('main a').getAttribute('href')) === 'https://en.wiktionary.org/wiki/abrelatas#Spanish',
          'lookup without article',
        );
        await btn(p, 'Listen to the word').click();
        ok((await said(p)).at(-1).t === 'el abrelatas', 'can be heard');
        await xF(p, 'What it means in English').fill('can opener');
        await p.locator('summary').click();
        await xF(p, 'Sentence in Spanish').fill(xAB.sentence);
        await btn(p, 'Save word').click();
        ok(/Write what the sentence means/.test(await main(p)), 'half a sentence refused');
        await xF(p, 'The sentence in English').fill(xAB.sentenceTranslation);
        await p.screenshot({ path: 's-o3.png', fullPage: true });
        await p.keyboard.press('Enter');
        await p.waitForTimeout(100);
        ok((await xH1(p)) === '#/own' && /el abrelatas\s+can opener/.test(await main(p)), 'saved and listed');
        const pr = (await OO(p)).es;
        ok(
          pr.own.length === 1 &&
            pr.own[0].word === 'el abrelatas' &&
            pr.cards[pr.own[0].id].box === 1 &&
            pr.newToday.count === 0,
          'due today, daily new words untouched',
        );
        await p.screenshot({ path: 's-o4.png' });
        await nav(p, '#/review');
        ok(/el abrelatas/.test(await main(p)) && /What does it mean/.test(await main(p)), 'asked in review');
        await btn(p, 'can opener').click();
        ok(/Correct/.test(await main(p)) && !/Report a mistake/.test(await main(p)), 'answer accepted');
        await nav(p, '#/own');
        await btn(p, /abrelatas/).click();
        await p.waitForTimeout(80);
        ok((await xF(p, 'What it means in English').inputValue()) === 'can opener', 'edit is filled in');
        await xF(p, 'What it means in English').fill('tin opener');
        await btn(p, 'Save changes').click();
        await p.waitForTimeout(80);
        ok(/tin opener/.test(await main(p)) && (await OO(p)).es.cards[pr.own[0].id].box === 2, 'edited, progress kept');
        await btn(p, /abrelatas/).click();
        await btn(p, 'Delete this word').click();
        await btn(p, 'Cancel').click();
        ok((await OO(p)).es.own.length === 1, 'cancel keeps it');
        await btn(p, 'Delete this word').click();
        await p.screenshot({ path: 's-o5.png' });
        await btn(p, 'Delete word').click();
        await p.waitForTimeout(100);
        const q = (await OO(p)).es;
        ok(q.own.length === 0 && !Object.keys(q.cards).some((k) => k.startsWith('own-')), 'deleted with its history');
      },
      { init: rec },
    ),
    home(
      'odup',
      xwithOwn('es', 12, [xAB]),
      async (p) => {
        const c = ids('es');
        await nav(p, '#/ownword');
        await xF(p, 'Word in Spanish').fill(c[3].word.toUpperCase());
        ok(/You already know this from the course/.test(await main(p)), 'known course word noticed');
        const later = c.find((x, i) => i > 200 && x.pos === 'noun');
        await xF(p, 'Word in Spanish').fill(later.word.split(' ').slice(1).join(' '));
        const m = await main(p);
        ok(
          /The course teaches this word/.test(m) && m.includes(later.translation),
          'course noun noticed without article',
        );
        await p.screenshot({ path: 's-o6.png' });
        await btn(p, 'Use the course word').click();
        await p.waitForTimeout(80);
        ok((await OO(p)).es.cards[later.id]?.box === 1, 'course word taken instead');
        await nav(p, '#/ownword');
        await xF(p, 'Word in Spanish').fill('abrelatas');
        await xF(p, 'What it means in English').fill('x');
        await btn(p, 'Save word').click();
        ok(
          /You have already added this word/.test(await main(p)) && (await OO(p)).es.own.length === 1,
          'own double refused',
        );
      },
      { init: rec },
    ),
    home(
      'ocloze',
      xwithOwn('es', 12, [xAB], 4),
      async (p) => {
        await nav(p, '#/review');
        const m = await main(p);
        ok(/Missing word: can opener/.test(m) && !/abrelatas/.test(m.split('Missing')[0]), 'sentence with a gap');
        await p.locator('input').fill('abrelatas');
        await btn(p, 'Check answer').click();
        ok(/Correct/.test(await main(p)), 'gap answered');
      },
      { init: rec },
    ),
    home(
      'otype',
      xwithOwn('es', 12, [xAB], 5),
      async (p) => {
        await nav(p, '#/review');
        ok(/one of your words/.test(await main(p)), 'labelled');
        await p.locator('input').fill('abrelatas');
        await btn(p, 'Check answer').click();
        ok(/Remember the article: el abrelatas/.test(await main(p)), 'article reminded, not failed');
      },
      { init: rec },
    ),
    home(
      'ounlock',
      xwithOwn(
        'es',
        20,
        Array.from({ length: 30 }, (_, i) => ({
          word: 'palabra' + String.fromCharCode(97 + (i % 26)) + i,
          translation: 'w' + i,
        })),
      ),
      async (p) => {
        const first = JSON.parse(fs.readFileSync(ROOT + '/packs/es/stories.json')).stories.find(
          (s) => s.after > 20 && s.after <= 50,
        );
        await nav(p, '#/stories');
        ok(new RegExp(`At ${first.after} words`).test(await main(p)), 'own words do not unlock stories');
        await nav(p, '#/progress');
        ok(/50 words so far/.test(await main(p)), 'but count as words known');
        await nav(p, '#/today').catch(() => {});
        ok(/Today, 1 of/.test(await main(p)), 'session runs');
      },
      { init: rec },
    ),
    home(
      'oru',
      xwithOwn('ru', 12, [
        {
          word: 'открывалка',
          translation: 'bottle opener',
          sentence: 'Где открывалка?',
          sentenceTranslation: 'Where is the bottle opener?',
        },
      ]),
      async (p) => {
        await nav(p, '#/ownword');
        ok(/need a Russian keyboard/.test(await main(p)) && !/article/.test(await main(p)), 'Russian notes');
        await nav(p, '#/speak');
        ok(/Speaking, 1 of/.test(await main(p)), 'speaking runs');
        await nav(p, '#/own');
        await p.screenshot({ path: 's-o7.png' });
      },
      { init: rec, init2: ruv, w: 320, h: 568 },
    ),
    home(
      'obad',
      (() => {
        const s = xwithOwn('fr', 12, [{ word: "l'ouvre-boîte", translation: '<b>can</b> opener' }]);
        s.progress.fr.own.push(
          5,
          { id: '__proto__', word: 'a', translation: 'b' },
          { id: 'own-z', word: '', translation: 'b' },
          { id: 'own-a0', word: 'dup', translation: 'dup' },
          { id: 'own-y', word: '(', translation: 'x', sentence: '( [', sentenceTranslation: 'y' },
        );
        return s;
      })(),
      async (p) => {
        await nav(p, '#/own');
        const m = await main(p);
        ok(/<b>can<\/b> opener/.test(m) && !/dup/.test(m), 'bad entries dropped, text stays text');
        const r = await p.evaluate(async () => {
          const s = await import('./assets/js/store.js');
          const t = s.exportData();
          return [s.importData(t), s.getState().progress.fr.own.length];
        });
        ok(r[0] && r[1] === 2, 'survives export and import ' + r);
        await nav(p, '#/ownword/own-nope');
        ok((await xH1(p)) === '#/home', 'unknown word goes home');
      },
      { init: rec },
    ),
    home(
      'ogames',
      xwithOwn(
        'es',
        4,
        Array.from({ length: 8 }, (_, i) => ({
          word: ['taza', 'clavo', 'grifo', 'enchufe', 'tijera', 'escoba', 'balde', 'almohada'][i],
          translation: ['mug', 'nail', 'faucet', 'socket', 'scissors', 'broom', 'bucket', 'pillow'][i],
        })),
        5,
      ),
      async (p) => {
        await nav(p, '#/game/match');
        await btn(p, 'Start').click();
        await p.waitForTimeout(80);
        ok(/taza|clavo|grifo|enchufe|tijera|escoba|balde|almohada/.test(await main(p)), 'games use them');
      },
      { init: rec },
    ),
  ]);
});
