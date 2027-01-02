// A language phones cannot speak or understand: Irish, with a microphone and no Irish voice.
const suite = require('./setup.js');

suite(async ({ ids, seed, day, home, nav, main, btn, ok, rec }) => {
  const noVoice = `speechSynthesis.getVoices = () => [{ name: 'English', lang: 'en-US' }]`;
  const learner = (n) => {
    const state = seed('ga', n, () => ({ box: 5, due: day(9) }), { letters: {}, typed: 'familiar' });
    state.installDismissed = true;
    return state;
  };
  const open = (name, n, steps, options = {}) =>
    home(name, learner(n), steps, { init: rec, init2: noVoice, w: 320, h: 568, ...options });
  const cards = ids('ga');

  await Promise.all([
    open('learn', 0, async (p) => {
      await nav(p, '#/learn');
      await p.screenshot({ path: 'learn.png', fullPage: true });
      const text = await main(p);
      ok(/jee-uh ditch/.test(text), 'a new word shows how it sounds');
      ok(!(await p.getByRole('button', { name: /^(Listen|Play)/ }).count()), 'no play button without a voice');
    }),
    open('link', 60, async (p) => {
      const href = await p.evaluate(async () => {
        const { listPacks, loadPack } = await import('./assets/js/packs.js');
        const { playButtons } = await import('./assets/js/views/dom.js');
        const pack = await loadPack((await listPacks()).packs.find((k) => k.id === 'ga'));
        return [playButtons(pack, 'arán')?.href, playButtons(pack, 'go maith')];
      });
      ok(href[0] === 'https://www.teanglann.ie/en/fuaim/ar%C3%A1n', 'one word links to a recording');
      ok(href[1] === null, 'a phrase does not');
    }),
    open('speak', 60, async (p) => {
      await nav(p, '#/speak');
      await p.screenshot({ path: 'speak.png', fullPage: true });
      const start = p.getByRole('button', { name: /^(Start|Repeat|Words|Say)/ }).first();
      if (await start.count()) await start.click();
      await p.waitForTimeout(100);
      await p.screenshot({ path: 'speak-2.png', fullPage: true });
      ok(!(await p.getByRole('button', { name: /Check what I say/ }).isVisible().catch(() => false)), 'checking is not offered');
    }),
    open('talk', 60, async (p) => {
      await nav(p, '#/talk/ga-t1');
      await p.screenshot({ path: 'talk.png', fullPage: true });
      ok(/Phones cannot check spoken Irish yet/.test(await main(p)), 'says why replies are tapped');
      await btn(p, 'Start').click();
      await p.waitForTimeout(100);
      await p.screenshot({ path: 'talk-2.png', fullPage: true });
      const colors = await p.locator('.hero').evaluate((h) => [getComputedStyle(h).color, getComputedStyle(h.querySelector('.muted')).color]);
      ok(colors[0] === colors[1], 'the sounds are readable on the colour');
      ok(/Sounds like/.test(await main(p)), 'lines and replies show their sounds');
      ok(!(await p.locator('.mic').isVisible().catch(() => false)), 'no microphone button');
    }),
    open('pages', cards.length, async (p) => {
      for (const route of ['home', 'practice', 'games', 'songs', 'expressions', 'alphabet', 'story/ga-s1', 'song/ga-m2', 'progress']) {
        await nav(p, `#/${route}`);
        await p.waitForTimeout(80);
        await p.screenshot({ path: `${route.replace('/', '-')}.png`, fullPage: true });
      }
      ok(true, 'pages open');
    }),
    open('verbs', 130, async (p) => {
      await nav(p, '#/verbs');
      await p.waitForTimeout(100);
      await p.screenshot({ path: 'verbs.png', fullPage: true });
      const right = await p.evaluate(async () => {
        const { listPacks, loadPack } = await import('./assets/js/packs.js');
        const { checkVerb } = await import('./assets/js/quiz.js');
        const pack = await loadPack((await listPacks()).packs.find((k) => k.id === 'ga'));
        const card = pack.cards.find((c) => c.word === 'tá');
        const form = (text, person) => checkVerb.length && checkVerb(text, pack, card, person).correct;
        return [form('tá mé', 0), form('táim', 0), form('tá muid', 3), form('táimid', 3), form('tá siad', 0)];
      }).catch((e) => [String(e)]);
      ok(right.join() === 'true,true,true,true,false', `both everyday and book forms are right ${right}`);
    }),
  ]);
});
