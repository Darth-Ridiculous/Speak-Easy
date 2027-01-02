// Serves the repo itself, drives every new screen with seeded progress.
const { chromium } = require('playwright');
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const ROOT = path.resolve(__dirname, '..');
const T = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split(/[?#]/)[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const U = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch();
  const errs = [];
  const open = async (state, extra = {}) => {
    const ctx = await b.newContext({
      viewport: { width: 375, height: 740 },
      serviceWorkers: 'block',
      acceptDownloads: true,
      ...extra,
    });
    // A test must never send a real mistake report.
    await ctx.route('https://script.google.com/**', (route) => route.fulfill({
      contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"success":true}',
    }));
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
    p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    // The quote of the day would otherwise open every test.
    if (state) state.quotes ??= { shown: day(0) };
    if (state)
      await ctx.addInitScript((s) => {
        if (!localStorage.getItem('speakeasy.v1')) localStorage.setItem('speakeasy.v1', s);
      }, JSON.stringify(state));
    return p;
  };
  const txt = async (p) => {
    await p.waitForTimeout(120);
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) ok(false, 'overflow on ' + p.url());
    return (await p.locator('.app').innerText()).replace(/\n+/g, ' | ');
  };
  const click = (p, re) => p.locator('main').getByRole('button', { name: re }).first().click();
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('speakeasy.v1')));
  const pack = (id) => {
    const m = JSON.parse(fs.readFileSync(`${ROOT}/packs/${id}/pack.json`));
    return {
      ...m,
      cards: m.decks.flatMap((d) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${id}/${d}`)).cards),
      cz: m.cloze ? JSON.parse(fs.readFileSync(`${ROOT}/packs/${id}/${m.cloze}`)) : null,
      vb: JSON.parse(fs.readFileSync(`${ROOT}/packs/${id}/verbs.json`)),
    };
  };
  const es = pack('es'),
    fr = pack('fr'),
    ru = pack('ru');
  const ent = (box, due, lapses = 0) => ({ box, due, learnedOn: day(-40), lapses });
  const seed = (id, n, f, more = {}) => ({
    settings: { primary: id, active: id, quotas: {}, typed: {}, ...(more.settings || {}) },
    progress: {
      [id]: {
        cards: Object.fromEntries(
          pack(id)
            .cards.slice(0, n)
            .map((c, i) => [c.id, f(i, c)]),
        ),
        placementDone: true,
        goal: 'any',
        start: 400,
        newToday: { date: null, count: 0 },
      },
    },
    streak: { lastDate: day(-1), count: 3 },
    ...(more.top || {}),
  });
  // old-format state with start index, French deck order
  let p = await open(seed('fr', 200, () => ent(5, day(9))));
  await p.goto(U);
  await p.waitForTimeout(300);
  await click(p, /skip/i);
  await p.goto(U + '#/practice');
  await p.waitForTimeout(120);
  await click(p, /^new words/i);
  let t = await txt(p);
  ok(/lundi/.test(t), 'old French progress kept; next new word comes from the calendar deck: ' + t.slice(28, 110));
  await p.goto(U + '#/home');
  await p.waitForTimeout(150);
  t = await txt(p);
  ok(/3 days in a row/.test(t) && /200 words/.test(t), 'old save migrates (streak, count)');
  await p.goto(U + '#/practice');
  await p.waitForTimeout(120);
  await click(p, /^topic/i);
  t = await txt(p);
  console.log('  topics:', t.slice(28, 300));
  await p.screenshot({ path: 'n-topics.png', fullPage: true });
  await click(p, /^travel/i);
  await p.goto(U + '#/practice');
  await p.waitForTimeout(120);
  await click(p, /^new words/i);
  t = await txt(p);
  const tr = JSON.parse(fs.readFileSync(ROOT + '/packs/fr/topics.json')).topics.find((x) => x.id === 'travel');
  const firstNew = tr.cards
    .map((i) => fr.cards.find((c) => c.id === i))
    .find((c) => !fr.cards.slice(0, 200).includes(c));
  ok(t.includes(firstNew.word), 'topic words come first: ' + firstNew.word);
  // cloze typed and verbs, Spanish
  p = await open(seed('es', 80, (i) => ent(4, day(0))));
  await p.goto(U);
  await p.waitForTimeout(300);
  await click(p, /skip/i);
  await p.goto(U + '#/review');
  await p.waitForTimeout(120);
  let seen = {},
    right = 0;
  for (let i = 0; i < 80; i++) {
    t = await txt(p);
    const cloze = /Missing word/.test(t);
    const id = await p.evaluate(() => document.querySelector('main .muted')?.innerText);
    seen[cloze ? 'cloze' : 'typed'] = (seen[cloze ? 'cloze' : 'typed'] || 0) + 1;
    let c;
    if (cloze) {
      const s = await p.locator('.hero').innerText();
      c = es.cards.find(
        (c) => es.cz[c.id] && t.includes(c.sentenceTranslation) && t.includes('Missing word: ' + c.translation),
      );
      await p.locator('main input').fill(i % 2 ? es.cz[c.id] : es.cz[c.id].toUpperCase());
    } else {
      const w = await p.locator('.hero .display').innerText();
      c = es.cards.find((c) => c.translation === w);
      await p.locator('main input').fill(c.word);
    }
    await click(p, /check answer/i);
    if (await p.locator('h2.is-correct').count()) right++;
    else ok(false, 'rejected ' + c.word + ' / ' + es.cz[c.id] + ': ' + (await txt(p)).slice(0, 250));
    if (i === 0) await p.screenshot({ path: 'n-cloze.png' });
    await p.locator('main button.primary').last().click();
  }
  ok(right === 80, '80 typed/gap answers accepted ' + JSON.stringify(seen));
  let s = await state(p);
  ok(Object.values(s.progress.es.log)[0].right === 80, 'review log counts 80');
  await p.goto(U + '#/progress');
  t = await txt(p);
  ok(/100% of 80/.test(t), 'progress: ' + t.slice(28, 330));
  await p.screenshot({ path: 'n-progress.png', fullPage: true });
  await p.goto(U + '#/practice');
  await p.waitForTimeout(120);
  await click(p, /^verb forms/i);
  for (let i = 0; i < 10; i++) {
    const w = await p.locator('[data-verb]').innerText(),
      per = await p.locator('[data-person]').innerText();
    const c = es.cards.find((c) => c.word === w);
    const f = es.vb.verbs[c.id][es.vb.persons.indexOf(per)];
    if (i === 1) await p.screenshot({ path: 'n-verbs.png' });
    await p
      .locator('main .options button')
      .filter({ hasText: new RegExp('^' + f + '$') })
      .click();
    ok((await p.locator('h2.is-correct').count()) === 1, `verb ${w} + ${per} = ${f}`);
    if (i === 1) await p.screenshot({ path: 'n-verbs2.png', fullPage: true });
    await p.locator('main button.primary').last().click();
  }
  t = await txt(p);
  ok(/10 of 10 right/.test(t), 'verb session ends');
  // typed verbs always
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('speakeasy.v1'));
    s.settings.typed.es = 'always';
    localStorage.setItem('speakeasy.v1', JSON.stringify(s));
  });
  await p.goto(U + '?x#/home');
  await p.waitForTimeout(300);
  if (await p.getByRole('button', { name: /skip/i }).count()) await click(p, /skip/i);
  await p.evaluate(() => {
    location.hash = '#/practice';
  });
  await p.waitForTimeout(120);
  await click(p, /^verb forms/i);
  {
    const w = await p.locator('[data-verb]').innerText(),
      per = await p.locator('[data-person]').innerText();
    const c = es.cards.find((c) => c.word === w);
    const f = es.vb.verbs[c.id][es.vb.persons.indexOf(per)];
    await p.locator('main input').fill(per.split(' / ')[0] + ' ' + f);
    await click(p, /check answer/i);
    ok((await p.locator('h2.is-correct').count()) === 1, 'typed verb with pronoun accepted');
  }
  // tricky, hooks, flags, backup
  p = await open(
    seed('es', 30, (i) => ent(i < 2 ? 1 : 5, day(i < 2 ? 0 : 9), i < 2 ? 5 : 0), {
      top: { backup: { since: day(-31), last: null, snoozed: null }, flags: {} },
    }),
  );
  await p.goto(U);
  await p.waitForTimeout(300);
  await click(p, /skip/i);
  t = await txt(p);
  ok(/only in this browser/.test(t), 'backup reminder after 31 days');
  await p.screenshot({ path: 'n-home.png', fullPage: true });
  const [dl] = await Promise.all([p.waitForEvent('download'), click(p, /export progress/i)]);
  const ex = JSON.parse(fs.readFileSync(await dl.path()));
  ok(ex.progress.es && dl.suggestedFilename().endsWith('.json'), 'export downloads ' + dl.suggestedFilename());
  t = await txt(p);
  ok(!/only on this device/.test(t), 'reminder gone after export');
  await p.goto(U + '#/practice');
  await p.waitForTimeout(120);
  await click(p, /tricky words/i);
  await click(p, /memory hook for hola/i);
  await p.locator('.edit input').first().fill('hola = oh la');
  await p.keyboard.press('Enter');
  await p.screenshot({ path: 'n-tricky.png', fullPage: true });
  await click(p, /practice these/i);
  await p
    .locator('main .options button')
    .filter({ hasText: /^hello$/ })
    .click();
  t = await txt(p);
  ok(/Your hook: hola = oh la/.test(t), 'hook shown in feedback');
  await click(p, /report a mistake/i);
  await p.locator('dialog textarea').fill('should be hi');
  await p.locator('dialog button.primary').click();
  await p.waitForTimeout(250);
  await p.goto(U + '#/settings/reports');
  await p.waitForTimeout(150);
  t = await txt(p);
  ok(/1 report/.test(t) && /hola/.test(t) && /should be hi/.test(t), 'report listed in settings');
  await p.goto(U + '#/settings');
  await p.waitForTimeout(150);
  await p.screenshot({ path: 'n-settings.png', fullPage: true });
  // import round trip
  const f = path.resolve('import.json');
  ex.streak.count = 77;
  fs.writeFileSync(f, JSON.stringify(ex));
  await p.locator('input[type=file]').setInputFiles(f);
  await p.locator('dialog .danger').click();
  await p.waitForTimeout(300);
  ok((await state(p)).streak.count === 77, 'import restores progress');
  fs.writeFileSync(f, 'nope');
  await p.locator('input[type=file]').setInputFiles(f);
  await p.locator('dialog .danger').click();
  t = await txt(p);
  ok(/could not be read/.test(t) && (await state(p)).streak.count === 77, 'bad import refused, nothing changed');
  // Russian
  p = await open(null);
  await p.goto(U);
  await click(p, /russian/i);
  await click(p, /just curious/i);
  await click(p, /10 minutes/i);
  await click(p, /from the beginning/i);
  await p.goto(U + '#/home');
  await p.waitForTimeout(150);
  t = await txt(p);
  ok(/Read the alphabet first/.test(t), 'Russian home offers the alphabet');
  await p.screenshot({ path: 'n-ruhome.png', fullPage: true });
  await click(p, /learn letters/i);
  await p.screenshot({ path: 'n-alpha.png', fullPage: true });
  const L = JSON.parse(fs.readFileSync(ROOT + '/packs/ru/alphabet.json')).letters;
  await click(p, /learn 4 new/i);
  await p.screenshot({ path: 'n-letter.png', fullPage: true });
  for (let i = 0; i < 4; i++) await click(p, /^next$/i);
  for (let i = 0; i < 8; i++) {
    const snd = await p.locator('p.letter').count();
    let l;
    if (snd) {
      const u = await p.locator('p.letter').innerText();
      l = L.find((l) => u.startsWith(l.upper));
      await p.locator('main .options button').filter({ hasText: l.sound }).click();
    } else {
      const u = await p.locator('p.display').innerText();
      l = L.find((l) => l.sound === u);
      await p.locator('main .options button').filter({ hasText: l.upper }).click();
    }
    ok((await p.locator('h2.is-correct').count()) === 1, 'letter ' + l.upper + (snd ? ' sound' : ' pick'));
    await p.locator('main button.primary').last().click();
  }
  s = await state(p);
  ok(
    Object.keys(s.progress.ru.letters).length === 4 && Object.values(s.progress.ru.letters).every((e) => e.box === 2),
    '4 letters scheduled',
  );
  await p.goto(U + '#/learn');
  t = await txt(p);
  console.log('  ru learn:', t.slice(28, 200));
  await p.screenshot({ path: 'n-rulearn.png', fullPage: true });
  p = await open(seed('ru', 60, () => ent(4, day(0))));
  await p.goto(U);
  await p.waitForTimeout(300);
  t = await txt(p);
  ok(
    /Missing word/.test(t) && (await p.locator('.options button').count()) === 4,
    'Russian gap question is multiple choice',
  );
  await p.screenshot({ path: 'n-rucloze.png', fullPage: true });
  // engine sweep over all packs
  const r = await p.evaluate(async () => {
    const { listPacks, loadPack } = await import('./assets/js/packs.js');
    const q = await import('./assets/js/quiz.js');
    const { packs: listed, failed } = await listPacks();
    const packs = await Promise.all(listed.map(loadPack));
    const o = { failed, bad: [] };
    for (const k of packs)
      for (const c of k.cards) {
        for (const ty of ['mc-meaning', 'mc-word', 'mc-cloze']) {
          if (ty === 'mc-cloze' && !c.cloze) continue;
          const x = q.makeQuestion(k, c, ty);
          if (x.options.length !== 4) o.bad.push(c.id + ty);
        }
        if (!q.checkTyped(c.word, c, k).correct) o.bad.push(c.id + 'typed');
        if (c.cloze) {
          if (!q.checkCloze(c.cloze, c, k).correct) o.bad.push(c.id + 'cloze');
          if (q.splitCloze(c).join(c.cloze) !== c.sentence) o.bad.push(c.id + 'split');
        }
        const f = q.verbForms(k, c);
        if (f)
          f.forEach((x, i) => {
            if (x && !q.checkVerb(x, k, c, i).correct) o.bad.push(c.id + i);
          });
      }
    return o;
  });
  ok(!r.bad.length && !r.failed.length, 'engine sweep over every card ' + JSON.stringify(r).slice(0, 300));
  // offline
  const ctx = await b.newContext();
  p = await ctx.newPage();
  await p.goto(U);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForTimeout(2500);
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForTimeout(600);
  ok(/Russian/.test(await p.locator('main').innerText()), 'offline reload has all three languages');
  for (const e of errs) console.error('FAIL', e);
  if (errs.length || fails) process.exitCode = 1;
  await b.close();
  srv.close();
})().catch((e) => {
  console.log('CRASH', e.stack.split('\n').slice(0, 6).join('\n'));
  process.exit(1);
});
