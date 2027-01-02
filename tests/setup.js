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
  if (!fs.existsSync(f)) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ids = (id) => {
  const m = JSON.parse(fs.readFileSync(`${ROOT}/packs/${id}/pack.json`));
  return m.decks.flatMap((d) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${id}/${d}`)).cards);
};
const seed = (id, n, f, o = {}) => ({
  settings: { primary: id, active: id, quotas: {}, typed: o.typed ? { [id]: o.typed } : {} },
  progress: {
    [id]: {
      cards: Object.fromEntries(
        ids(id)
          .slice(0, n)
          .map((c, i) => [c.id, { learnedOn: day(-5), lapses: 0, ...f(i) }]),
      ),
      letters: o.letters || {},
      placementDone: true,
      goal: 'any',
    },
  },
  streak: { lastDate: day(-1), count: 3 },
});
module.exports = async (body) => {
  await new Promise((r) => srv.listen(0, r));
  const U = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const shot = async (name, state, steps, o = {}) => {
    const ctx = await b.newContext({
      viewport: { width: o.w || 375, height: o.h || 740 },
      serviceWorkers: 'block',
      colorScheme: o.dark ? 'dark' : 'light',
      ...(o.ua ? { userAgent: o.ua } : {}),
    });
    if (!o.deny) await ctx.grantPermissions(['microphone'], { origin: U.slice(0, -1) });
    if (o.init) {
      await ctx.addInitScript(o.init);
      await ctx.addInitScript(tone);
    }
    if (o.deny) await ctx.addInitScript(denied);
    if (o.init2) await ctx.addInitScript(o.init2);
    const p = await ctx.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
    p.on('console', (m) => m.type() === 'error' && errs.push(name + ' ' + m.text()));
    // The quote of the day would otherwise open every test.
    if (state && !o.quote) state.quotes = { ...state.quotes, shown: day(0) };
    if (state) await ctx.addInitScript((s) => localStorage.setItem('speakeasy.v1', s), JSON.stringify(state));
    try {
      await p.goto(U + (o.route || ''));
      await p.locator('main h1').waitFor({ timeout: 20_000 }); // many pages open at once
      await p.waitForTimeout(150);
      const sk = p.getByRole('button', { name: /skip/i });
      if (!o.pop && (await sk.count()) && state) {
        await sk.click();
        await p.waitForFunction(() => location.hash === '#/home');
      }
      await p.evaluate(() => {
        window.__said && (window.__said.length = 0);
      });
      await steps?.(p);
      await p.waitForTimeout(350);
    } catch (e) {
      errs.push(name + ' ' + e.message.split('\n')[0]);
    }
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push('OVERFLOW ' + name);
    if (/\[object|undefined|NaN/.test(await p.evaluate(() => document.body.innerText))) errs.push('GARBAGE ' + name);
    await p.screenshot({ path: `s-${name}.png` });
    await ctx.close();
  };
  const c = (p, re) => p.locator('main').getByRole('button', { name: re }).first().click();
  const L = JSON.parse(fs.readFileSync(ROOT + '/packs/ru/alphabet.json')).letters;
  const ok = (c, m) => {
    if (!c) errs.push('FAIL ' + m);
    else console.log('ok', m);
  };
  const mock = () => {
    const said = (window.__said = []);
    const V = (name, lang) => ({ name, lang, default: false });
    let cur = [];
    const S = {
      getVoices: () => [
        V('Eddy (Spanish (Mexico))', 'es-MX'),
        V('Mónica', 'es-ES'),
        V('Paulina', 'es-MX'),
        V('Flo (French (France))', 'fr-FR'),
        V('Thomas', 'fr-FR'),
      ],
      cancel() {
        cur = [];
      },
      speak(u) {
        said.push({ t: u.text, v: u.voice && u.voice.name, r: u.rate });
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: S, configurable: true });
    window.SpeechSynthesisUtterance = function (t) {
      this.text = t;
    };
  };
  const sp = async (name, state, route, steps, o = {}) =>
    shot(
      name,
      state,
      async (p) => {
        if (route) await p.goto(p.url().split('#')[0] + route);
        await p.waitForTimeout(250);
        await steps?.(p);
      },
      o,
    );
  const oldNew = b.newContext.bind(b);
  b.newContext = async (o) => {
    const c = await oldNew(o);
    // A test must never send a real mistake report.
    await c.route('https://script.google.com/**', (route) => route.fulfill({
      contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"success":true}',
    }));
    // Other tests have already said no to the user count, so it neither asks nor sends. count.js removes this.
    await c.addInitScript(() => {
      if (!localStorage.getItem('speakeasy.count.v1')) localStorage.setItem('speakeasy.count.v1', '{"agreed":false}');
    });
    await c.addInitScript(mock);
    return c;
  };
  const far = () => ({ box: 5, due: day(9) });
  const said = (p) => p.evaluate(() => window.__said.filter((x) => x.t));
  const all = Object.fromEntries(L.map((l) => [l.id, { box: 5, due: day(9), learnedOn: day(-1), lapses: 0 }]));

  const vis = (p) =>
    p.evaluate(() =>
      [...document.querySelectorAll('.facing p')]
        .filter((e) => getComputedStyle(e).visibility === 'visible')
        .map((e) => (e.classList.contains('english') ? 'E' : 'O'))
        .join(''),
    );
  const H = (p) => p.evaluate(() => document.documentElement.scrollHeight);
  const every8 = (s) => (x) => x.length === 8 && [...x].every((c) => c === s);
  const E = every8('E'),
    O = every8('O');
  const press = () => {
    const s = seed('es', 100, far);
    s.settings.english = 'press';
    return s;
  };

  // fake speech service: window.__rec = what it hears, or {error}
  const rec = () => {
    window.SpeechRecognition = window.webkitSpeechRecognition = function () {
      this.start = () =>
        setTimeout(() => {
          if (window.__rec?.error) {
            this.onerror({ error: window.__rec.error });
            return this.onend();
          }
          this.onstart();
          window.__lang = this.lang;
          setTimeout(() => {
            const r = window.__rec || [];
            if (r.length) this.onresult({ results: [r.map((t) => ({ transcript: t }))] });
            this.onend();
          }, 60);
        }, 20);
      this.stop = () => {};
      this.abort = () => {
        window.__aborted = 1;
      };
    };
  };
  const none = () => {
    window.webkitSpeechRecognition = window.SpeechRecognition = undefined;
  };
  const tone = () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (window.__deny) throw new DOMException('x', 'NotAllowedError');
          const c = new AudioContext(),
            o = c.createOscillator(),
            d = c.createMediaStreamDestination();
          o.connect(d);
          o.start();
          window.__stream = d.stream;
          return d.stream;
        },
      },
    });
  };
  const denied = () => {
    window.__deny = 1;
  };
  const go = (name, state, init, steps, o = {}) =>
    shot(
      name,
      state,
      async (p) => {
        await p.evaluate(() => {
          location.hash = '#/speak';
        });
        await p.waitForTimeout(150);
        await steps(p);
      },
      { ...o, init },
    );
  const one = (l, i, box) => {
    const s = seed(l, 0, far);
    s.progress[l].cards = { [ids(l)[i].id]: { box, due: day(9), learnedOn: day(-3), lapses: 0 } };
    return s;
  };
  const main = (p) => p.locator('main').innerText();
  const say = async (p, h) => {
    await p.evaluate((h) => {
      window.__rec = h;
    }, h);
    await p.locator('.mic').click();
    await p.waitForTimeout(160);
  };
  const fi = (l, w) => ids(l).findIndex((c) => c.word === w);

  const IP =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    AN =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
  const st = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('speakeasy.v1')));
  const home = (name, state, steps, o = {}) =>
    shot(
      name,
      state,
      async (p) => {
        await steps(p);
      },
      o,
    );
  const btn = (p, n) => p.getByRole('button', { name: n });
  const withX = (s, x) => Object.assign(s, x);
  const standalone = () => {
    Object.defineProperty(navigator, 'standalone', { value: true });
  };
  const five = (l, n = 6) => seed(l, n, far);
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

  const C = (l) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${l}/conversations.json`));
  const nav = (p, h) =>
    p
      .evaluate((h) => {
        location.hash = h;
      }, h)
      .then(() => p.waitForTimeout(150));
  const hear = async (p, h) => {
    await p.evaluate((h) => {
      window.__rec = h;
    }, h);
    await p.locator('.mic').click();
    await p.waitForTimeout(170);
  };
  const ruv = () => {
    const g = speechSynthesis.getVoices;
    speechSynthesis.getVoices = () => [...g(), { name: 'Milena', lang: 'ru-RU' }];
  };
  const walk = (l) =>
    home(
      't' + l,
      five(l, 60),
      async (p) => {
        const t = C(l).conversations[0];
        await nav(p, '#/talks');
        ok(/New/.test(await main(p)), l + ' conversation open');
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

  const prog = async (p, l) => (await st(p)).progress[l];
  const mixed = (l, n, due) => {
    const s = seed(l, n, (i) => ({ box: i < due ? 2 : 5, due: day(i < due ? 0 : 9) }));
    return s;
  };
  // answers whatever step is showing; wrongOn(step) makes a review wrong
  const run = async (p, l, wrongOn = () => false) => {
    const log = [];
    await p.waitForFunction(() => /^Today, /.test(document.querySelector('h1').innerText));
    for (let i = 0; i < 90; i++) {
      const h = await p.locator('h1').innerText();
      if (!/^Today, /.test(h)) break;
      const C = ids(l);
      if (/new word/.test(h)) {
        log.push('learn');
        await btn(p, 'Got it, next').click();
        await p.waitForTimeout(500); // a second tap in the same place is ignored for this long
      } else if (/expression/.test(h)) {
        log.push('expression');
        await p.screenshot({ path: 's-x0.png' });
        await btn(p, /^(Next|Finish)$/).click();
      } else if (await p.locator('.mic').count()) {
        const w = await p.locator('.display').innerText();
        const c = C.find((c) => c.word === w || c.stressed === w || c.sentence === w || c.translation === w);
        log.push('speak');
        await p.evaluate(
          (h) => {
            window.__rec = [h];
          },
          c.sentence === w ? w : c.word,
        );
        await p.locator('.mic').click();
        await p.locator('.said h2').waitFor();
        await btn(p, /^Next$/).click();
      } else if (
        /What does it mean\?|What did you hear/.test(await p.locator('.hero').innerText()) &&
        (await btn(p, /can’t listen now/).count())
      ) {
        const s = (await said(p)).at(-1).t;
        const c = C.find((c) => c.sentence === s);
        log.push('listen');
        if (await p.locator('.options').count()) {
          const o = await p.locator('.options button').allInnerTexts();
          await p.locator('.options button').nth(o.indexOf(c.sentenceTranslation)).click();
        } else {
          await p.getByLabel('Write what you hear').fill(s);
          await btn(p, 'Check answer').click();
        }
        await btn(p, /^(Next|Finish)$/).click();
      } else {
        const w = await p.locator('.hero .display').innerText();
        const c = C.find((c) => c.word === w);
        log.push(/once more/.test(h) ? 'again' : 'review');
        const o = await p.locator('.options button').allInnerTexts();
        const good = o.indexOf(c.translation);
        const bad = wrongOn(log.length) && !/once more/.test(h);
        await p
          .locator('.options button')
          .nth(bad ? (good + 1) % 4 : good)
          .click();
        await btn(p, /^Next$/).click();
      }
      await p.waitForTimeout(40);
    }
    return log;
  };
  const clip = () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (t) => {
          localStorage.setItem('__clip', t);
        },
        readText: async () => {
          if (!window.__clip) throw new Error('no');
          return window.__clip;
        },
      },
    });
  };
  const goals = { travel: ['travel', 'food'], work: ['work', 'time'] };
  const gone = (n, l = 'es') => {
    const s = seed(l, n, (i) => ({ box: (i % 5) + 1, due: day(-25 + (i % 9)) }));
    s.streak = { lastDate: day(-30), count: 12 };
    return s;
  };
  const begin = async (p, l, g, pace, lvl) => {
    await p.getByRole('button', { name: l }).first().click();
    await p.waitForTimeout(80);
    await btn(p, g).click();
    await p.waitForTimeout(40);
    await btn(p, pace).click();
    await p.waitForTimeout(40);
    await btn(p, lvl).click();
    await p.waitForTimeout(120);
  };

  const full = (l, box) => seed(l, ids(l).length, () => ({ box, due: day(9) }));
  const talksOf = (l) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${l}/conversations.json`)).conversations;
  const ab = (l) => JSON.parse(fs.readFileSync(`${ROOT}/packs/${l}/abilities.json`)).abilities;
  const play = async (p, id, spoken, here) => {
    const t = talksOf(id.slice(0, 2)).find((t) => t.id === id);
    if (!here) await nav(p, '#/talk/' + id);
    await btn(p, 'Start').click();
    for (const [i, turn] of t.turns.entries()) {
      if (i < spoken) await hear(p, [turn.replies[0].text]);
      else {
        await btn(p, 'Show possible replies').click();
        await p.locator('.options.replies button').first().click();
        await p.waitForTimeout(40);
      }
    }
  };
  const walkAll = (l, part) =>
    home(
      'c' + l + part,
      (() => {
        const s = full(l, 5);
        if (l === 'ru')
          s.progress.ru.letters = Object.fromEntries(
            JSON.parse(fs.readFileSync(ROOT + '/packs/ru/alphabet.json')).letters.map((x) => [
              x.id,
              { box: 5, due: day(9) },
            ]),
          );
        return s;
      })(),
      async (p) => {
        let n = 0;
        for (const t of talksOf(l).filter((_, i) => i % 2 === part)) {
          await nav(p, '#/talk/' + t.id);
          await btn(p, 'Start').click();
          for (const [i, turn] of t.turns.entries()) {
            const m = await main(p);
            if (!m.includes(turn.text) || !m.includes(turn.goal)) errs.push(t.id + i);
            if (i < Math.ceil(t.turns.length * 0.75)) {
              await hear(p, [turn.replies[i % turn.replies.length].text]);
              continue;
            }
            await btn(p, 'Show possible replies').click();
            if (i === 3 && t.id.endsWith('tickets')) await p.screenshot({ path: 's-t' + l + '.png', fullPage: true });
            await p
              .locator('.options.replies button')
              .nth(i % turn.replies.length)
              .click();
            await p.waitForTimeout(25);
          }
          const m = await main(p);
          for (const a of ab(l).filter((a) => a.talk === t.id))
            if (!m.includes(`Now you can ${a.text}.`)) errs.push('no gain ' + a.id);
          if (t.id.endsWith('tickets')) await p.screenshot({ path: 's-e' + l + '.png', fullPage: true });
          n++;
        }
        ok(n > 4, `${l} ${n} conversations finished`);
        const s = await st(p);
        ok(Object.keys(s.progress[l].talks).length === n, 'all saved');
        await nav(p, '#/talks');
        await p.screenshot({ path: `s-l${l}${part}.png`, fullPage: true });
      },
      { init: rec, init2: l === 'ru' ? ruv : undefined, w: l === 'ru' ? 320 : 375 },
    );

  try {
    await body({
      AN,
      C,
      E,
      H,
      IP,
      L,
      O,
      ROOT,
      T,
      U,
      ab,
      all,
      b,
      begin,
      btn,
      c,
      clip,
      day,
      denied,
      errs,
      every8,
      far,
      fi,
      five,
      fs,
      full,
      go,
      goals,
      gone,
      hear,
      home,
      ids,
      listen,
      main,
      mixed,
      mock,
      nav,
      none,
      ok,
      oldNew,
      one,
      path,
      play,
      press,
      prog,
      rec,
      run,
      ruv,
      said,
      say,
      seed,
      shot,
      sp,
      st,
      standalone,
      talksOf,
      tone,
      vis,
      walk,
      walkAll,
      withX,
    });
  } catch (e) {
    errs.push(e.stack);
  }
  for (const e of errs) console.error('FAIL', e.replace(/^FAIL /, ''));
  if (errs.length) process.exitCode = 1;
  await b.close();
  srv.close();
};
