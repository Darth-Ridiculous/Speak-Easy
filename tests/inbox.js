// The report script's daily limits. It runs in Google Apps Script, so Google's parts are stand-ins.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '../scripts/report-inbox.gs'), 'utf8');
let failed = 0;
const ok = (good, what) => {
  if (!good) failed += 1;
  console.log(good ? 'ok' : 'FAIL', what);
};

function inbox() {
  const rows = [];
  const usage = [];
  const props = {};
  const cache = {};
  const box = { rows, usage, mails: 0, today: '2027-01-02' };
  const range = (list, row, col) => ({
    createTextFinder: (key) => ({ matchEntireCell: () => ({ findNext: () => list.slice(1).find((r) => r[0] === key) || null }) }),
    getDisplayValues: () => list.map((r) => [r[0]]),
    getValues: () => [list[row - 1].slice(1, 3)],
    setValues: ([values]) => { list[row - 1] = values; },
    setNumberFormat() {}, setValue() {}, setFormula() {},
  });
  const sheet = (name, list) => ({
    getName: () => name, getLastRow: () => list.length, appendRow: (r) => list.push(r), getRange: (r, c) => range(list, r, c),
  });
  const book = {
    getSheets: () => [sheet('Sheet1', rows)],
    getSheetByName: () => (usage.length ? sheet('Usage', usage) : null),
    insertSheet: () => sheet('Usage', usage),
  };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [`${box.today}T12:00:00Z`])); }
    static now() { return new Clock().getTime(); }
  }
  const context = vm.createContext({
    console,
    Date: Clock,
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: () => { box.mails += 1; } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'keeper' }) },
    ContentService: { MimeType: {}, createTextOutput: (text) => ({ setMimeType: () => JSON.parse(text).success }) },
  });
  vm.runInContext(code, context);
  box.send = (body) => context.doPost({ postData: { contents: JSON.stringify(body) } });
  return box;
}

const box = inbox();
const report = (n) => ({ key: `k${n}`, id: 'es-0001', text: '=1+1', note: 'wrong' });
let taken = 0;
for (let i = 0; i < 250; i += 1) if (box.send(report(i))) taken += 1;
ok(taken === 200 && box.rows.length === 201, `a flood stops at 200 reports a day, got ${taken}`);
ok(box.mails === 20, `and at 20 emails, got ${box.mails}`);
ok(box.rows[1][5] === "'=1+1", 'a formula stays text');
ok(box.send(report(3)) === true && box.rows.length === 201, 'one sent again is accepted, not added twice');
ok(box.send({ type: 'count', key: 'c', date: '2027-01-02', first: true }) === true, 'a full inbox does not stop the count');
box.today = '2027-01-03';
ok(box.send(report(249)) === true && box.mails === 21, 'the next day takes what was refused');

let counted = 0;
for (let i = 0; i < 5001; i += 1) if (box.send({ type: 'count', key: `d${i}`, date: '2027-01-03', first: false })) counted += 1;
ok(counted === 5000, `counts stop at 5000 a day, got ${counted}`);
ok(box.usage.find((r) => r[0] === '2027-01-03')[1] === 5000, 'and the sheet agrees');
process.exit(failed ? 1 : 0);
