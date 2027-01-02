const suite = require('./setup.js');

suite(
  async ({ AN, IP, all, b, btn, c, day, five, home, ids, main, none, ok, path, rec, sp, st, standalone, withX }) => {
    const nav = (p, h) =>
      p
        .evaluate((h) => {
          location.hash = h;
        }, h)
        .then(() => p.waitForTimeout(150));
    const T = async (p, wrong) => {
      let w = 0,
        sp = 0;
      for (let i = 0; i < 10; i++) {
        const en = await p.locator('p.display').innerText();
        const card = ids('es').find((c) => c.sentenceTranslation === en);
        if (await p.locator('.mic').count()) {
          sp++;
          await p.evaluate(
            (h) => {
              window.__rec = [h];
            },
            i === 0 && wrong ? 'nada' : card.sentence,
          );
          await p.locator('.mic').click();
          await p.locator('.said h2').waitFor();
          if (i === 0 && wrong) {
            const t = await main(p);
            ok(
              /Not quite/.test(t) && t.includes(card.sentence) && !(await p.locator('.mic').isVisible()),
              'wrong take is final and shows the answer',
            );
          }
        } else {
          w++;
          await p
            .getByLabel(/Write it in/)
            .fill(i === 1 && wrong ? 'xx' : card.sentence.replace(/[¿¡.,?!]/g, '').toLowerCase());
          await p.getByRole('button', { name: 'Check answer' }).click();
          if (i === 1 && wrong) {
            await btn(p, 'Mine is right too').click();
            continue;
          }
        }
        await btn(p, 'Next').click();
      }
      return [sp, w];
    };
    await Promise.all([
      home(
        '1iosfirst',
        null,
        async (p) => {
          ok(/What do you want to speak/.test(await main(p)), 'iPhone user starts without an install wall');
        },
        { ua: IP },
      ),
      home(
        '1note',
        five('es'),
        async (p) => {
          const t = await main(p);
          ok(
            /Keep the words you just learned/.test(t) && /about a week without a visit/.test(t),
            'install offer gives the reason',
          );
          await p.screenshot({ path: 's-1note.png' });
          await btn(p, 'Add to Home Screen').click();
          await p.waitForTimeout(150);
          ok(
            /not in the App Store/.test(await main(p)) && /Why it is worth it/.test(await main(p)),
            'install page explains',
          );
          await p.screenshot({ path: 's-1inst.png', fullPage: true });
          await nav(p, '#/home');
          await btn(p, 'Not now').click();
          await p.reload();
          await p.waitForTimeout(300);
          ok(!/Keep the words/.test(await main(p)), 'a no is respected');
        },
        { ua: IP, h: 800 },
      ),
      home(
        '2android',
        five('es'),
        async (p) => {
          await nav(p, '#/install');
          ok(
            /browser’s menu/.test(await main(p)) && !/Copy my progress/.test(await main(p)),
            'Android steps, nothing to copy',
          );
          await p.evaluate(() => {
            const e = new Event('beforeinstallprompt', { cancelable: true });
            e.prompt = async () => {
              window.__p = 1;
            };
            e.userChoice = Promise.resolve({ outcome: 'accepted' });
            window.dispatchEvent(e);
          });
          await btn(p, 'Install Speak-Easy').click();
          await p.getByText(/^Installed/).waitFor();
          ok(await p.evaluate(() => window.__p === 1), 'Android install button opens the dialog');
        },
        { ua: AN },
      ),
      home('3desktop', null, async (p) => {
        ok(/What do you want to speak/.test(await main(p)), 'desktop not interrupted');
        ok(!/exported file/.test(await main(p)), 'no import before install');
      }),
      home(
        '4installed',
        null,
        async (p) => {
          ok(/I have an exported file/.test(await main(p)), 'installed app offers import');
          await p.screenshot({ path: 's-4a.png' });
          const d = JSON.stringify(five('fr', 30));
          await p
            .locator('input[type=file]')
            .setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(d) });
          await p.waitForTimeout(250);
          ok(
            Object.keys((await st(p)).progress.fr.cards).length === 30 && !/What do you want/.test(await main(p)),
            'import restores progress',
          );
        },
        { ua: IP, init2: standalone },
      ),
      home(
        '5risk',
        withX(five('es'), { backup: { since: day(-3) } }),
        async (p) => {
          const t = await main(p);
          ok(/only in this browser/.test(t), 'browser user warned after days');
          await btn(p, 'Add to Home Screen').click();
          await p.waitForTimeout(150);
          ok(
            /starts empty/.test(await main(p)) && (await btn(p, /Export progress/).count()) === 1,
            'told to export before installing',
          );
        },
        { ua: IP },
      ),
      home(
        '6norisk',
        withX(five('es'), { backup: { since: day(-3) }, reminder: { declined: true } }),
        async (p) => {
          ok(!/only in this browser|only on this device/.test(await main(p)), 'installed app not warned early');
        },
        { ua: IP, init2: standalone },
      ),
      home(
        '7ask',
        five('fr'),
        async (p) => {
          ok(/daily reminder/.test(await main(p)), 'asked about reminders');
          await btn(p, 'Choose a time').click();
          await p.locator('input[type=time]').fill('07:45');
          const [d] = await Promise.all([p.waitForEvent('download'), btn(p, 'Add to calendar').click()]);
          await d.saveAs('r.ics');
          await p.getByText('Finish in your calendar').waitFor();
          ok((await st(p)).reminder.time === '07:45', 'time saved');
          ok(d.suggestedFilename() === 'speak-easy-reminder.ics', 'calendar file');
        },
        { h: 900 },
      ),
      home('8decline', five('fr'), async (p) => {
        await btn(p, 'No thanks').click();
        ok((await st(p)).reminder.declined === true, 'decline saved');
        ok(!/daily reminder\?/.test(await main(p)), 'decline is remembered');
        await p.evaluate(() => {
          location.hash = '#/settings';
        });
        await p.waitForTimeout(150);
        ok(/Daily reminder/.test(await main(p)), 'still in Settings');
      }),
      home(
        '9test',
        five('es', 30),
        async (p) => {
          await p.evaluate(() => {
            location.hash = '#/practice';
          });
          await p.waitForTimeout(120);
          await btn(p, /Skill test/).click();
          await p.locator('p.display').waitFor();
          const [a, b] = await T(p, true);
          ok(a === 5 && b === 5, 'five spoken, five written');
          const t = await main(p);
          ok(/9 of 10 right/.test(t) && /Speaking: 4 of 5. Writing: 5 of 5/.test(t), 'scores by skill');
          const s = await st(p);
          ok(s.progress.es.tests[0].spoken === 4, 'result saved');
          ok(
            Object.values(s.progress.es.cards).every((c) => c.box === 5),
            'review schedule untouched',
          );
        },
        { init: rec },
      ),
      home(
        'ano',
        five('es', 3),
        async (p) => {
          await p.evaluate(() => {
            location.hash = '#/practice';
          });
          await p.waitForTimeout(120);
          ok(!/Skill test/.test(await main(p)), 'no test before five words');
        },
        { init: rec },
      ),
      home(
        'bwrite',
        five('es', 30),
        async (p) => {
          await p.evaluate(() => {
            location.hash = '#/practice';
          });
          await p.waitForTimeout(120);
          await btn(p, /Skill test/).click();
          await btn(p, 'I don’t know').click();
          await p.waitForTimeout(100);
        },
        { init: rec },
      ),
      home(
        'crec',
        five('ru', 30),
        async (p) => {
          await p.evaluate(() => {
            location.hash = '#/practice';
          });
          await p.waitForTimeout(120);
          await btn(p, /Skill test/).click();
          ok((await btn(p, 'Sounded right').count()) === 0, 'must record before judging');
          await p.locator('.mic').click();
          await p.waitForTimeout(500);
          await btn(p, 'Stop').click();
          await btn(p, 'Sounded right').waitFor();
          ok(true, 'then judges own recording');
          await btn(p, 'Sounded right').click();
          ok(/2 of 10/.test(await main(p)) && (await p.locator('.mic').count()) === 1, 'Russian is all spoken');
        },
        { init: none, w: 320, h: 640 },
      ),
    ]);
  },
);
