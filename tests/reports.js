// "Report a mistake": on every kind of content, sent at once, or kept until it can be.
const suite = require('./setup.js');

suite(async ({ ROOT, btn, day, five, fs, home, main, nav, ok }) => {
  const REPORT = /^Report a mistake/;
  const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('speakeasy.v1')).reports || []);
  // What the script would receive. `down` makes it refuse, as when it is unreachable.
  const inbox = async (p) => {
    const box = { got: [], down: false };
    await p.context().route('https://script.google.com/**', (route) => {
      if (!box.down) box.got.push(route.request().postDataJSON());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ success: !box.down }),
      });
    });
    return box;
  };
  const report = async (p, note = '') => {
    await btn(p, REPORT).first().click();
    await p.locator('dialog textarea').fill(note);
    await p.locator('dialog button.primary').click();
    await p.waitForTimeout(250);
  };
  // Enough words for every story and conversation to be open.
  const all = () => five('es', 400);

  await Promise.all([
    home('word', five('es', 60), async (p) => {
      const box = await inbox(p);
      await nav(p, '#/learn');
      await btn(p, REPORT).click();
      ok(await p.locator('dialog textarea').evaluate((n) => n === document.activeElement), 'ready to type');
      await p.screenshot({ path: 's-dialog.png' });
      await p.locator('dialog').getByRole('button', { name: 'Cancel' }).click();
      ok((await stored(p)).length === 0 && box.got.length === 0, 'cancel sends nothing');
      await report(p, 'should be <b>other</b>');
      const [sent] = box.got;
      ok(box.got.length === 1 && sent.kind === 'word' && sent.lang === 'es' && sent.id.startsWith('es-')
        && sent.text && sent.note === 'should be <b>other</b>' && sent.sent === undefined, 'word report sent ' + JSON.stringify(sent));
      ok(sent.version === /SHELL_VERSION = '(v\d+)'/.exec(fs.readFileSync(`${ROOT}/sw.js`, 'utf8'))[1], 'with the app version ' + sent.version);
      ok((await stored(p))[0].sent === true && /Report sent/.test(await main(p)), 'and says so');
      await p.screenshot({ path: 's-word.png' });
      await nav(p, '#/settings/reports');
      ok(/1 report\b/.test(await main(p)) && /Sent/.test(await main(p)), 'listed as sent');
    }),
    home('content', all(), async (p) => {
      const box = await inbox(p);
      const places = [
        ['story', '#/story/es-s0'], ['expression', '#/expression/es-x01'],
        ['song', '#/song/es-m1'], ['song', '#/songs'],
      ];
      for (const [kind, route] of places) {
        await nav(p, route);
        const before = box.got.length;
        await report(p);
        const got = box.got.at(-1);
        ok(box.got.length === before + 1 && got.kind === kind && got.text, `${kind} report from ${route} ${JSON.stringify(got)}`);
        await p.screenshot({ path: `s-${kind}.png`, fullPage: true });
      }
      await nav(p, '#/talk/es-t0');
      await btn(p, 'Start').click();
      await report(p, 'wrong reply');
      ok(box.got.at(-1).kind === 'conversation' && /Replies:/.test(box.got.at(-1).context), 'conversation report');
      await p.screenshot({ path: 's-conversation.png', fullPage: true });
    }),
    home('later', five('es', 60), async (p) => {
      const box = await inbox(p);
      box.down = true;
      await nav(p, '#/learn');
      await report(p, 'kept');
      ok((await stored(p))[0].sent === false && /sent later/.test(await main(p)), 'kept when it cannot be sent');
      await nav(p, '#/settings/reports');
      ok(/Waiting to send/.test(await main(p)), 'listed as waiting');
      await p.screenshot({ path: 's-reports.png', fullPage: true });
      box.down = false;
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await p.waitForTimeout(300);
      ok(box.got.length === 1 && box.got[0].note === 'kept' && (await stored(p))[0].sent === true, 'sent when back online');
    }),
    home('flags-elsewhere', { ...five('es', 60), flags: { 'fr-0001': day(0) } }, async (p) => {
      const asked = [];
      p.on('request', (r) => asked.push(r.url()));
      await nav(p, '#/settings');
      ok(/Your reports\s*1/.test(await main(p)), 'a card marked in a language not loaded is counted');
      ok(!asked.some((url) => url.includes('/packs/fr/')), 'without loading that language');
      await nav(p, '#/settings/reports');
      await btn(p, 'Send report').waitFor();
      ok(/1 report/.test(await main(p)), 'and listed once its words are loaded');
    }),
    home('flags', { ...five('es', 60), flags: { 'es-0001': day(0) } }, async (p) => {
      const box = await inbox(p);
      await nav(p, '#/settings/reports');
      await btn(p, 'Send report').click();
      await p.locator('dialog button.primary').click();
      await p.waitForTimeout(300);
      const text = await main(p);
      ok(box.got.length === 1 && box.got[0].id === 'es-0001' && /1 report\b/.test(text), 'an earlier flag can be sent, once');
    }),
  ]);
});
