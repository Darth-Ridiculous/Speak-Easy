// Screens that stay empty until more words are learned always lead somewhere useful.
const suite = require('./setup.js');

suite(async ({ btn, day, five, home, main, nav, ok, prog }) => {
  const spent = () => {
    const s = five('es', 0);
    s.progress.es.newToday = { date: day(0), count: 5 };
    return s;
  };
  const off = () => {
    const s = five('es', 0);
    s.settings.quotas.es = 0;
    return s;
  };
  // Most words have a sentence that can be built, so this cuts every sentence down to one word.
  const short = () => {
    const real = window.fetch;
    window.fetch = async (...args) => {
      const res = await real(...args);
      if (!/\/packs\/es\//.test(res.url)) return res;
      const text = (await res.text()).replace(/"sentence": *"[^"]*"/g, '"sentence": "Hola."');
      return new Response(text, { headers: { 'content-type': 'application/json' } });
    };
  };
  const lead = (name, route, title) => home(name, five('es', 0), async (p) => {
    await nav(p, route);
    ok((await main(p)).includes(title), `${name}: empty`);
    ok((await btn(p, 'Go to Home').count()) === 0, `${name}: one way forward`);
    await p.screenshot({ path: `s-empty-${name}.png` });
    await btn(p, 'Learn a new word').click();
    await btn(p, 'Got it, next').click();
    ok(Object.keys((await prog(p, 'es')).cards).length === 1, `${name}: leads to a word that can be learned`);
  });
  const homeward = (name, state, route) => home(name, state, async (p) => {
    await nav(p, route);
    ok((await btn(p, 'Learn a new word').count()) === 0, `${name}: no promise of a new word`);
    await btn(p, 'Go to Home').click();
    ok(await p.evaluate(() => location.hash === '#/home'), `${name}: leads home`);
  });
  const edge = (name, dark) => home(name, five('es', 20), async (p) => {
    await nav(p, '#/settings/es');
    await btn(p, /^(Reset|Erase|Delete|Start)/).last().click();
    const width = await p.locator('dialog').evaluate((d) => getComputedStyle(d).borderTopWidth);
    ok(width === '1px', `${name}: the dialog has an edge`);
    await p.screenshot({ path: `s-${name}-open.png` });
    await btn(p, 'Cancel').click();
  }, { dark });

  await Promise.all([
    lead('verbs', '#/verbs', 'No verbs yet'),
    lead('speaking', '#/speak', 'Nothing to say yet'),
    homeward('verbs-spent', spent(), '#/verbs'),
    homeward('speaking-off', off(), '#/speak'),
    edge('dialog-light', false),
    edge('dialog-dark', true),
    home('builder', five('es', 20), async (p) => {
      await nav(p, '#/game/builder');
      await btn(p, 'Start').click();
      ok(/No sentences yet/.test(await main(p)), 'builder: empty');
      await p.screenshot({ path: 's-empty-builder.png' });
      await btn(p, 'Go to Games').click();
      ok(await p.evaluate(() => location.hash === '#/games'), 'builder: leads to the games');
    }, { init2: short }),
  ]);
});
