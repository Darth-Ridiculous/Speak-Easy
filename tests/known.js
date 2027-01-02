// "I already know this": skips teaching a word, but never one of the first 50.
const suite = require('./setup.js');

suite(async ({ btn, day, five, home, ids, main, nav, ok, prog, rec, run }) => {
  const KNOWN = 'I already know this';
  const E = ids('es');
  const later = (entry) => entry.box === 5 && entry.lapses === 0 && entry.due >= day(7) && entry.due <= day(28);
  const word = (p) => p.locator('.hero .display').innerText();

  await Promise.all([
    home('basics', five('es', 49), async (p) => {
      await nav(p, '#/learn');
      ok((await word(p)) === E[49].word, 'word 50 is showing');
      ok((await btn(p, KNOWN).count()) === 0, 'not offered on word 50');
      await btn(p, 'Got it, next').click();
      ok((await word(p)) === E[50].word, 'word 51 is showing');
      ok(await btn(p, KNOWN).isVisible(), 'offered on word 51');
      await p.screenshot({ path: 's-known.png' });
    }),
    home('learn', five('es', 50), async (p) => {
      await nav(p, '#/learn');
      const before = await p.locator('h1').innerText();
      await btn(p, KNOWN).dblclick();
      ok((await word(p)) === E[51].word, 'moves on to the next word, and only one even on a double tap');
      ok((await p.locator('h1').innerText()) === before, 'does not use up a new word for today');
      const g = await prog(p, 'es');
      ok(later(g.cards[E[50].id]), 'checked in 1 to 4 weeks ' + JSON.stringify(g.cards[E[50].id]));
      ok(!Object.hasOwn(g.cards, E[51].id), 'the next word is not added by the same tap');
      ok((await p.locator('.undo').innerText()).startsWith(`${E[50].word} comes back in 1 to 4 weeks.`), 'says what happened');
      await btn(p, 'Undo').click();
      ok((await word(p)) === E[50].word, 'undo brings the word back');
      ok(!Object.hasOwn((await prog(p, 'es')).cards, E[50].id), 'as a word not learned yet');
      ok((await btn(p, 'Undo').count()) === 0, 'undo is offered once');
      await p.waitForTimeout(500);
      await btn(p, KNOWN).click();
      await btn(p, 'Got it, next').click();
      ok((await btn(p, 'Undo').count()) === 0, 'undo goes when the learner moves on');
      ok(Object.hasOwn((await prog(p, 'es')).cards, E[50].id), 'and the word stays known');
    }, { w: 320, h: 568 }),
    home('topic', five('es', 0), async (p) => {
      // A topic picked by hand can show a later word to a beginner; the rule follows the word.
      const shown = await p.evaluate(async () => {
        const { newWordStep } = await import('./assets/js/views/lesson.js');
        const { listPacks, loadPack } = await import('./assets/js/packs.js');
        const out = [];
        for (const pack of await Promise.all((await listPacks()).packs.map(loadPack))) {
          const offered = pack.cards.map((card) => newWordStep(pack, card, { title: '', onAdded() {}, onKnown() {} })
            .some((n) => n?.textContent.includes('I already know this')));
          out.push([pack.id, offered.indexOf(true), offered.filter(Boolean).length === pack.cards.length - 50]);
        }
        return out;
      });
      ok(shown.length === 4 && shown.every(([, first, rest]) => first === 50 && rest), 'every language: from word 51 on ' + JSON.stringify(shown));
    }),
    home('session', five('es', 60), async (p) => {
      const total = async () => (await p.locator('h1').innerText()).match(/of (\d+)/)[1];
      await btn(p, /Start today/).click();
      while (!/new word/.test(await p.locator('h1').innerText())) {
        await btn(p, /can’t listen now/).click();
        await p.waitForTimeout(80);
      }
      const before = await total();
      ok((await word(p)) === E[60].word, 'session reaches its first new word');
      await btn(p, KNOWN).click();
      ok((await word(p)) === E[65].word, 'another new word takes its place');
      ok((await total()) === before, 'the session keeps its length');
      await btn(p, 'Undo').click();
      ok((await word(p)) === E[60].word && (await total()) === before, 'undo puts the session back');
      await p.waitForTimeout(500);
      await btn(p, KNOWN).click();
      const log = await run(p, 'es');
      ok(log.filter((x) => x === 'learn').length === 5, 'still five new words ' + log.join(' '));
      const g = await prog(p, 'es');
      ok(later(g.cards[E[60].id]), 'the known word was not asked again in the session');
      ok(g.newToday.count === 5, 'five counted as new');
      ok(!/^Today,/.test(await p.locator('h1').innerText()), 'the session ends');
    }, { init: rec }),
    home('answered', five('es', E.length - 2), async (p) => {
      await btn(p, /Start today/).click();
      for (let i = 0; i < 5 && !/new word/.test(await p.locator('h1').innerText()); i += 1) {
        await btn(p, /can’t listen now/).click();
        await p.waitForTimeout(80);
      }
      await btn(p, 'Got it, next').click();
      await btn(p, KNOWN).click();
      ok((await p.locator('.options button').count()) > 0 && (await btn(p, 'Undo').count()) === 1, 'undo is offered above a question');
      await p.locator('.options button').first().click();
      ok((await btn(p, 'Undo').count()) === 0, 'undo goes once the question is answered');
    }, { init: rec }),
    home('last', five('es', E.length - 1), async (p) => {
      await btn(p, /Start today/).click();
      for (let i = 0; i < 5 && !/new word/.test(await p.locator('h1').innerText()); i += 1) {
        await btn(p, /can’t listen now/).click();
        await p.waitForTimeout(80);
      }
      await btn(p, KNOWN).click();
      const g = await prog(p, 'es');
      ok(later(g.cards[E.at(-1).id]), 'the last word of the course can be known too');
      ok(!/new word/.test(await p.locator('h1').innerText()), 'with nothing left to take its place, it is dropped');
      await btn(p, 'Undo').click();
      ok((await word(p)) === E.at(-1).word, 'undo works there too');
    }, { init: rec }),
  ]);
});
