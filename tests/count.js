// The anonymous user count: once a day, kept while offline, off when asked, and what the script keeps.
const fs = require('fs');
const vm = require('vm');
const suite = require('./setup.js');

// Runs scripts/report-inbox.gs against a pretend spreadsheet.
function inboxScript(root) {
  const sheets = [];
  const sheet = (name) => {
    const rows = [];
    const range = (r, c, h = 1, w = 1) => {
      const a1 = typeof r === 'string';
      const read = () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? ''));
      return {
        getValues: read,
        getDisplayValues: () => read().map((row) => row.map(String)),
        setValues: (v) => { if (!a1) v.forEach((row, i) => { rows[r - 1 + i] = [...row]; }); },
        setValue: () => {},
        setFormula: () => {},
        setNumberFormat: () => {},
        createTextFinder: () => ({ matchEntireCell: () => ({ findNext: () => null }) }),
      };
    };
    return { rows, getName: () => name, getLastRow: () => rows.length, getLastColumn: () => Math.max(0, ...rows.map((row) => row.length)), getRange: range, appendRow: (v) => rows.push(v) };
  };
  sheets.push(sheet('Sheet1'));
  const book = {
    getSheets: () => sheets,
    getSheetByName: (n) => sheets.find((s) => s.getName() === n) || null,
    insertSheet: (n, i) => { const s = sheet(n); sheets.splice(i, 0, s); return s; },
  };
  const cache = new Map();
  const props = {};
  const context = vm.createContext({
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    MailApp: { getRemainingDailyQuota: () => 0 },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ setMimeType: () => JSON.parse(text) }) },
  });
  vm.runInContext(fs.readFileSync(`${root}/scripts/report-inbox.gs`, 'utf8'), context);
  return { sheets, post: (body) => context.doPost({ postData: { contents: JSON.stringify(body) } }).success };
}

suite(async ({ ROOT, btn, day, five, home, main, nav, ok }) => {
  const script = inboxScript(ROOT);
  const a = { type: 'count', key: 'a', date: day(0), first: true };
  ok(script.post(a) && script.post(a) && script.post({ ...a, key: 'b', first: false }), 'counts accepted');
  ok(script.post({ ...a, key: 'c', date: day(-3) }), 'a late day accepted');
  ok(script.post({ ...a, key: 'd', date: day(-400) }) && !script.post({ ...a, key: 'e', date: '=1+1' }), 'old left out, junk refused');
  const usage = script.sheets[1].rows.slice(1);
  ok(JSON.stringify(usage) === JSON.stringify([[day(0), 2, 1], [day(-3), 1, 1]]), `one row a day, resend not counted ${JSON.stringify(usage)}`);
  ok(script.post({ key: 'r', id: 'es-0001', note: 'x' }) && script.sheets[0].rows.length === 2, 'reports still land on the first tab');

  const counted = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('speakeasy.count.v1')));
  const fire = async (p) => {
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForTimeout(300);
  };

  await home('count', five('es', 60), async (p) => {
    const box = { got: [], down: true };
    await p.context().route('https://script.google.com/**', (route) => {
      if (!box.down) box.got.push(route.request().postDataJSON());
      return route.fulfill({
        contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ success: !box.down }),
      });
    });
    await p.evaluate(() => localStorage.removeItem('speakeasy.count.v1'));
    await fire(p);
    ok(await counted(p) === null && /Can we count you\?/.test(await main(p)), 'asks first, and keeps nothing until answered');
    await p.screenshot({ path: 's-ask.png' });
    await btn(p, 'Count me in').click();
    await p.waitForTimeout(300);
    ok(!/Can we count you\?/.test(await main(p)), 'asked once');
    await fire(p);
    await fire(p);
    let state = await counted(p);
    ok(state.waiting.length === 1 && state.waiting[0].first === true && state.waiting[0].date === day(0), 'one kept while it cannot be sent');

    box.down = false;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForTimeout(300);
    await fire(p);
    state = await counted(p);
    ok(box.got.length === 1 && state.waiting.length === 0, 'sent once');
    ok(JSON.stringify(Object.keys(box.got[0]).sort()) === '["date","first","key","type"]', `nothing else sent ${JSON.stringify(box.got[0])}`);

    await p.evaluate((d) => {
      const s = JSON.parse(localStorage.getItem('speakeasy.count.v1'));
      localStorage.setItem('speakeasy.count.v1', JSON.stringify({ ...s, last: d }));
    }, day(-1));
    await fire(p);
    ok(box.got.length === 2 && box.got[1].first === false, 'the next day is not a new phone');

    await nav(p, '#/settings');
    const toggle = p.getByLabel('Include me in the user count');
    ok(await toggle.isChecked() && /No name, words or progress/.test(await main(p)), 'on after a yes, and says what is sent');
    await p.screenshot({ path: 's-settings.png', fullPage: true });
    await toggle.uncheck();
    await p.evaluate((d) => {
      const s = JSON.parse(localStorage.getItem('speakeasy.count.v1'));
      localStorage.setItem('speakeasy.count.v1', JSON.stringify({ ...s, last: d }));
    }, day(-1));
    await fire(p);
    ok(box.got.length === 2, 'nothing sent when off');
    await nav(p, '#/home');
    ok(!/Can we count you\?/.test(await main(p)), 'turning it off is an answer too');
  });

  await home('no', five('es', 60), async (p) => {
    let sent = 0;
    await p.context().route('https://script.google.com/**', (route) => { sent += 1; return route.abort(); });
    // A phone left waiting by the first version, which did not ask.
    await p.evaluate((d) => localStorage.setItem('speakeasy.count.v1', JSON.stringify(
      { off: false, counted: true, last: d, waiting: [{ key: 'k', date: d, first: true }] })), day(-1));
    await p.reload();
    await p.locator('main h1').waitFor();
    await nav(p, '#/home'); // a fresh launch may open on the quote of the day
    await p.waitForTimeout(300);
    ok(sent === 0 && /Can we count you\?/.test(await main(p)), 'a waiting day is held until a yes');
    await btn(p, 'No thanks').click();
    await fire(p);
    const state = await counted(p);
    ok(sent === 0 && state.agreed === false && state.waiting.length === 0, `a no sends and keeps nothing ${JSON.stringify(state)}`);
  });
});
