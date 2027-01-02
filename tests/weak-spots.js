const suite = require('./setup.js');

suite(
  async ({
    btn,
    day,
    five,
    full,
    hear,
    home,
    ids,
    main,
    nav,
    none,
    ok,
    one,
    path,
    play,
    rec,
    said,
    say,
    st,
    talksOf,
    withX,
  }) => {
    const W = (n, weak, x = {}) => {
      const s = five('es', n);
      s.progress.es.weak = weak;
      return withX(s, x);
    };
    const wk = async (p) => (await st(p)).progress.es.weak || {};
    const tell = async (p, t) => hear(p, [t]);
    const card = (i) => ids('es')[i];
    await Promise.all([
      home(
        'wlv2',
        five('es', 80),
        async (p) => {
          await nav(p, '#/talk/es-tickets');
          ok(/at least 3 of 4/.test(await main(p)) && !/full phrases/.test(await main(p)), '75 words: three quarters');
          await play(p, 'es-tickets', 2);
          ok(/Say 1 more reply/.test(await main(p)), 'half no longer enough');
        },
        { init: rec },
      ),
      home(
        'wlv3',
        five('es', 160),
        async (p) => {
          await nav(p, '#/talks');
          ok(/use full phrases now/.test(await main(p)) && !/\$\{/.test(await main(p)), '150 words: list says so');
          await nav(p, '#/talk/es-tickets');
          ok(/Use full phrases, not single words/.test(await main(p)), 'rule told');
          await btn(p, 'Start').click();
          await tell(p, 'cinco');
          ok(
            /Understood: cinco/.test(await main(p)) &&
              /full phrase/.test(await main(p)) &&
              /1 of 4/.test(await main(p)),
            'one word is asked to grow',
          );
          await p.screenshot({ path: 's-w1.png' });
          await tell(p, 'quiero cinco');
          ok(/2 of 4/.test(await main(p)), 'fuller one goes on');
          await tell(p, 'ocho');
          await tell(p, 'ocho');
          ok(/3 of 4/.test(await main(p)), 'asked only once');
          const w = await wk(p);
          ok(Object.keys(w).join() === 'reply:es-tickets:1:0', 'short one is a weak spot ' + Object.keys(w));
        },
        { init: rec },
      ),
      home(
        'wtalk',
        five('es', 60),
        async (p) => {
          await play(p, 'es-t0', 1);
          const m = await main(p);
          ok(/2 replies were hard. They are saved in Weak spots/.test(m), 'hinted replies saved, name left out');
          await p.screenshot({ path: 's-w2.png', fullPage: true });
          ok(
            Object.keys(await wk(p)).every((k) => /^reply:es-t0:[23]:0$/.test(k)),
            'right ones',
          );
          await btn(p, 'Practice weak spots').click();
          await p.waitForTimeout(100);
          ok(/2 weak spots/.test(await main(p)), 'list opens');
          await p.screenshot({ path: 's-w3.png' });
          await btn(p, 'Practice these').click();
          await p.waitForTimeout(60);
          ok(/Weak spots, 2 left/.test(await main(p)), 'drill starts');
          await tell(p, 'zzz');
          ok(/Not quite/.test(await main(p)), 'wrong');
          await btn(p, 'Next').click();
          await p.waitForTimeout(50);
          ok(/Weak spots, 2 left/.test(await main(p)), 'missed one comes round again');
          for (let i = 0; i < 2; i++) {
            const e = await p.locator('.hero .display').innerText();
            const t = talksOf('es')
              .find((t) => t.id === 'es-t0')
              .turns.flatMap((t) => t.replies)
              .find((r) => r.translation === e);
            await tell(p, t.text);
            await btn(p, 'Next').click();
            await p.waitForTimeout(50);
          }
          ok(
            /2 of 2 said correctly/.test(await main(p)) &&
              /They come back tomorrow/.test(await main(p)) &&
              /Right once/.test(await main(p)),
            'done for today',
          );
          await p.screenshot({ path: 's-w4.png' });
          ok(
            Object.values(await wk(p)).every((w) => w.days === 1),
            'one day counted',
          );
          await nav(p, '#/practice');
          ok(/Weak spots\s+Back tomorrow/.test(await main(p)), 'row waits');
        },
        { init: rec },
      ),
      home(
        'wclear',
        W(60, { ['word:' + card(0).id]: { days: 1, last: day(-1) } }),
        async (p) => {
          await nav(p, '#/practice');
          ok(/Weak spots\s+1 to fix/.test(await main(p)), 'row counts');
          await nav(p, '#/weak');
          await btn(p, 'Practice these').click();
          await p.waitForTimeout(50);
          await btn(p, 'Show the answer').click();
          await tell(p, card(0).word);
          await btn(p, 'Next').click();
          await p.waitForTimeout(50);
          ok(Object.values(await wk(p))[0]?.days === 1, 'reading the answer first does not clear it');
          await btn(p, 'Keep going').click();
          await p.waitForTimeout(50);
          await tell(p, card(0).word);
          await btn(p, 'Next').click();
          await p.waitForTimeout(50);
          ok(Object.keys(await wk(p)).length === 0 && /Your list is empty/.test(await main(p)), 'second day clears it');
        },
        { init: rec },
      ),
      home(
        'wspeak',
        five('es', 1),
        async (p) => {
          await nav(p, '#/speak');
          await btn(p, 'Skip').click();
          await p.waitForTimeout(50);
          ok(Object.keys(await wk(p)).length === 0, 'skipping is not a miss');
          await btn(p, /Say these again/).click();
          await p.waitForTimeout(50);
          await tell(p, 'zzz');
          await btn(p, 'Next').click();
          await p.waitForTimeout(50);
          ok(Object.keys(await wk(p)).length === 1, 'a wrong take is saved');
        },
        { init: rec },
      ),
      home(
        'wtoday',
        W(60, Object.fromEntries([3, 4, 5, 6].map((i) => ['sentence:' + card(i).id, { days: 0, last: null }]))),
        async (p) => {
          ok(
            /6 to say/.test(await main(p)),
            'three weak spots join the daily session: ' + ((await main(p)).match(/\d+ to say/) || [''])[0],
          );
        },
        { init: rec },
      ),
      home('wedited', W(60, { 'reply:es-t0:1:0': { days: 1, last: day(-1) } }), async (p) => {
        const weak = async (change) => {
          await p.context().route('**/packs/es/conversations.json', (route) => {
            const data = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../packs/es/conversations.json')));
            change(data.conversations.find((t) => t.id === 'es-t0').turns);
            return route.fulfill({ json: data });
          });
          await p.reload();
          await p.locator('main h1').waitFor();
          await nav(p, '#/weak');
          return main(p);
        };
        let reply;
        const plain = await weak((turns) => { reply = turns[1].replies[0].translation; });
        ok(plain.includes(reply), 'a weak spot saved before replies had ids: ' + reply);
        const edited = await weak((turns) => {
          turns[1].replies.unshift({ id: 'new', text: 'Otra.', translation: 'Something new.', keys: ['otra'] });
          turns.unshift({ text: 'Hola.', translation: 'Hi.', goal: 'Greet.', replies: [{ id: 'hi', text: 'Hola.', translation: 'Hi.', keys: ['hola'] }] });
        });
        ok(edited.includes(reply) && !/Something new/.test(edited), 'stays with its reply when others are added before it');
        const old = await weak((turns) => turns.forEach((t) => t.replies.forEach((r) => { delete r.id; })));
        ok(old.includes(reply), 'and with word files saved before replies had ids');
      }),
      home(
        'wbad',
        W(60, {
          'word:nope': { days: 0, last: null },
          'reply:es-t0:9:9': { days: 0, last: null },
          junk: 5,
          ['sentence:' + card(3).id]: { days: 99, last: 'x' },
        }),
        async (p) => {
          await nav(p, '#/weak');
          ok(/1 weak spot/.test(await main(p)), 'unknown entries ignored');
          const d = await p.evaluate(async () => {
            const s = await import('./assets/js/store.js');
            return s.importData(s.exportData());
          });
          ok(d && Object.keys(await wk(p)).length >= 1, 'survives export and import');
        },
        { init: rec },
      ),
      home(
        'wnomic',
        full('es', 5),
        async (p) => {
          await nav(p, '#/talk/es-tickets');
          await btn(p, 'Start').click();
          for (let i = 0; i < 4; i++) {
            await p.locator('.options.replies button').first().click();
            await p.waitForTimeout(40);
          }
          ok(Object.keys(await wk(p)).length === 0, 'tapping without a mic saves nothing');
        },
        { init: none },
      ),
    ]);
  },
);
