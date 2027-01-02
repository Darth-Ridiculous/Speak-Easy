// Walks one language through the whole app as a learner would: node tests/run.mjs language:es
const suite = require('./setup.js');

const id = process.argv[2];

suite(async ({ ids, seed, day, home, nav, main, btn, hear, ok, errs, fs, ROOT, rec }) => {
  const folder = `${ROOT}/packs/${id}/`;
  const meta = JSON.parse(fs.readFileSync(`${folder}pack.json`));
  const load = (key) => (meta[key] ? JSON.parse(fs.readFileSync(folder + meta[key])) : null);
  const cards = ids(id);
  const alphabet = load('script');
  const talks = load('conversations')?.conversations || [];
  const stories = load('stories')?.stories || [];
  const songs = load('songs')?.songs || [];
  const expressions = load('expressions')?.expressions || [];
  for (const key of ['script', 'verbs', 'topics', 'stories', 'conversations', 'expressions', 'abilities', 'songs']) {
    if (!meta[key]) console.log(`note: no ${key} yet`);
  }

  const voice = `(() => { const { getVoices } = speechSynthesis;
    speechSynthesis.getVoices = () => [...getVoices(), { name: 'Test voice', lang: '${meta.speechLang || id}' }]; })()`;
  const learner = (n, entry = () => ({ box: 5, due: day(9) })) => {
    const letters = Object.fromEntries(
      (alphabet?.letters || []).map((l) => [l.id, { box: 5, due: day(9), learnedOn: day(-1), lapses: 0 }]),
    );
    const state = seed(id, n, entry, { letters, typed: 'familiar' });
    state.installDismissed = true;
    return state;
  };
  const open = (name, state, steps, options = {}) => home(name, state, steps, { init: rec, init2: voice, ...options });
  const small = { w: 320, h: 568 };

  /** Nothing may be cut off, and no value may be missing. */
  const check = async (p, where) => {
    await p.waitForTimeout(60);
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push(`too wide: ${where}`);
    if (/\[object|undefined|NaN/.test(await main(p))) errs.push(`broken text: ${where}`);
  };
  const tour = async (p) => {
    for (const route of [
      'home',
      'practice',
      'games',
      'songs',
      'progress',
      'stories',
      'talks',
      'own',
      'learn',
      'speak',
      'settings',
      `settings/${id}`,
    ]) {
      await nav(p, `#/${route}`);
      if ((await p.evaluate(() => location.hash)) !== `#/${route}`) errs.push(`${route} does not open`);
      await check(p, route);
      await p.screenshot({ path: `${route.replace('/', '-')}.png`, fullPage: true });
    }
  };
  const conversations = (half) => async (p) => {
    let done = 0;
    for (const talk of talks.filter((_, i) => i % 2 === half)) {
      await nav(p, `#/talk/${talk.id}`);
      await btn(p, 'Start').click();
      for (const turn of talk.turns) {
        if (!(await main(p)).includes(turn.text)) errs.push(`${talk.id} does not show "${turn.text}"`);
        await check(p, talk.id);
        if (meta.recognition === false) {
          await p.getByRole('button').filter({ hasText: turn.replies.at(-1).text }).last().click();
          await p.waitForTimeout(50);
          if (await btn(p, 'Continue').count()) await btn(p, 'Continue').click();
        } else await hear(p, [turn.replies.at(-1).text]);
      }
      await p.getByText(/without help|Conversation finished/).waitFor();
      done += 1;
    }
    ok(true, `${done} conversations finished`);
  };

  await Promise.all([
    open('screens', learner(Math.min(60, cards.length)), tour, small),
    open(
      'dark',
      learner(Math.min(60, cards.length)),
      async (p) => {
        await nav(p, '#/practice');
        await check(p, 'dark practice');
      },
      { dark: true },
    ),
    open(
      'beginner',
      null,
      async (p) => {
        await p.getByRole('button', { name: new RegExp(meta.nativeName) }).click();
        await p.waitForTimeout(100);
        await check(p, 'first questions');
        ok(/\S/.test(await main(p)), 'a beginner can start');
      },
      small,
    ),
    open(
      'words',
      learner(0),
      async (p) => {
        // Every word and sentence, at the narrowest width, in the styles the app uses.
        const bad = await p.evaluate(
          async ([all, lang]) => {
            const { sizeClass } = await import('./assets/js/views/dom.js');
            const text = all.map((c) => c.stressed || c.word);
            const probe = document.body.appendChild(document.createElement('p'));
            probe.lang = lang;
            probe.style.cssText = 'position:absolute;width:280px;overflow-wrap:normal';
            const missing = new Set();
            for (const cls of ['display display-xl', 'lead']) {
              probe.className = cls;
              const style = getComputedStyle(probe);
              const family = style.fontFamily.split(',')[0];
              for (const letter of new Set(
                all
                  .map((c) => c.word + c.sentence)
                  .join('')
                  .replace(/\s/g, ''),
              )) {
                const faces = await document.fonts.load(`${style.fontWeight} 20px ${family}`, letter);
                if (!faces.length) missing.add(letter);
              }
            }
            await document.fonts.ready;
            const wide = text.filter((word) => {
              probe.className = sizeClass(word);
              probe.textContent = word;
              return probe.scrollWidth > 281;
            });
            probe.remove();
            return { wide, missing: [...missing].join('') };
          },
          [cards, id],
        );
        ok(!bad.wide.length, `${cards.length} words fit a small phone ${bad.wide.slice(0, 20).join(', ')}`);
        ok(!bad.missing, `the app's fonts have every letter ${bad.missing}`);
      },
      small,
    ),
    open('questions', learner(0), async (p) => {
      const bad = await p.evaluate(async (lang) => {
        const { listPacks, loadPack } = await import('./assets/js/packs.js');
        const q = await import('./assets/js/quiz.js');
        const s = await import('./assets/js/spoken.js');
        const entry = (await listPacks()).packs.find((k) => k.id === lang);
        const pack = entry && await loadPack(entry).catch(() => null);
        if (!pack) return ['the pack does not load'];
        const out = [];
        for (const c of pack.cards) {
          for (const type of ['mc-meaning', 'mc-word', ...(c.cloze ? ['mc-cloze'] : [])]) {
            if (q.makeQuestion(pack, c, type).options.length !== 4) out.push(`${c.id} ${type} has too few options`);
          }
          if (!q.checkTyped(c.word, c, pack).correct) out.push(`${c.id} typed`);
          if (c.cloze && !q.checkCloze(c.cloze, c, pack).correct) out.push(`${c.id} gap`);
          if (s.judgeWord([c.word], c, pack) !== 'right') out.push(`${c.id} spoken word`);
          if (s.judgeSentence([c.sentence], c.sentence) !== 'right') out.push(`${c.id} spoken sentence`);
          if (s.words(c.sentence).length < 2) out.push(`${c.id} sentence is not split into words`);
        }
        return out;
      }, id);
      ok(!bad.length, `every card can be asked, typed and spoken ${bad.slice(0, 10).join('; ')}`);
    }),
    open(
      'reading',
      learner(cards.length),
      async (p) => {
        for (const s of stories) {
          await nav(p, `#/story/${s.id}`);
          if (!(await main(p)).includes(s.title)) errs.push(`story ${s.id} does not open`);
          await check(p, s.id);
        }
        for (const s of songs) {
          await nav(p, `#/song/${s.id}`);
          if (!(await main(p)).includes(s.title)) errs.push(`song ${s.id} does not open`);
          await check(p, s.id);
        }
        await nav(p, '#/expressions');
        await check(p, 'expressions');
        ok(true, `${stories.length} stories, ${songs.length} songs and ${expressions.length} expressions open`);
        if (alphabet) {
          await nav(p, '#/alphabet');
          await check(p, 'alphabet');
          await p.screenshot({ path: 'alphabet.png', fullPage: true });
        }
      },
      small,
    ),
    open('talks-a', learner(cards.length), conversations(0)),
    open('talks-b', learner(cards.length), conversations(1), small),
  ]);
});
