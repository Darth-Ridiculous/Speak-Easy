// Receives Speak-Easy's reports of mistakes and of app failures: one row in this spreadsheet and one email each.
// Also counts how many phones use the app, one row a day on a "Usage" tab.
// This runs in Google Apps Script, not in the app. In a new Google Sheet, open
// Extensions > Apps Script, replace the code with this file, then Deploy > New deployment >
// Web app, with "Execute as: Me" and "Who has access: Anyone". The address it gives, ending
// in /exec, goes in REPORT_URL in assets/js/report.js. After changing this file, use
// Deploy > Manage deployments > edit > Version: New version, which keeps the same address.

// New names go at the end: a sheet that already has rows keeps its columns where they are.
var COLUMNS = ['key', 'date', 'lang', 'kind', 'id', 'text', 'translation', 'context', 'note', 'version'];
var LIMITS = [40, 10, 10, 20, 60, 300, 300, 1000, 500, 10];
var MOST_ROWS = 5000; // a stop, in case someone floods the address
// The address is public, so each day takes only so much. What is refused waits on the phone.
var REPORTS_A_DAY = 200;
var EMAILS_A_DAY = 20;
var COUNTS_A_DAY = 5000;
var USAGE = 'Usage';
var OLDEST_DAYS = 90; // a phone that was offline longer than this is not counted for that day

function doPost(e) {
  var report;
  try {
    report = JSON.parse(e.postData.contents);
  } catch (error) {
    return answer(false);
  }
  if (report && report.type === 'count') return answer(countDay(report));
  if (!report || typeof report.key !== 'string' || !report.key
      || typeof report.id !== 'string' || !report.id) return answer(false);

  var values = COLUMNS.map(function (name, i) {
    return typeof report[name] === 'string' ? report[name].slice(0, LIMITS[i]) : '';
  });

  var mail = false;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()
      .filter(function (s) { return s.getName() !== USAGE; })[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(COLUMNS);
    var rows = sheet.getLastRow() - 1;
    // The app sends again if it missed the answer, so a report already here is not added twice.
    if (rows > 0 && sheet.getRange(2, 1, rows, 1).createTextFinder(values[0]).matchEntireCell(true).findNext()) {
      return answer(true);
    }
    if (rows >= MOST_ROWS) return answer(false);
    if (!allow('reports', REPORTS_A_DAY)) return answer(false);
    sheet.appendRow(rowFor(sheet, values.map(plain)));
    mail = allow('emails', EMAILS_A_DAY);
  } finally {
    lock.releaseLock();
  }

  if (mail) email(values);
  return answer(true);
}

// A sheet made before the version was sent has no column for it. It is added after whatever the
// sheet already has, so a column the keeper added stays theirs, and found by its heading after.
function rowFor(sheet, values) {
  var headings = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var at = headings.indexOf('version');
  if (at < 0) {
    at = Math.max(headings.length, COLUMNS.length - 1);
    sheet.getRange(1, at + 1).setValue('version');
  }
  var row = values.slice(0, COLUMNS.length - 1);
  while (row.length < at) row.push('');
  row[at] = values[COLUMNS.length - 1];
  return row;
}

// Adds one phone to its day. The day is the phone's own, so one sent late still lands there.
// The message holds no name, address or lasting id; its key only stops a resend counting twice.
function countDay(message) {
  var date = message.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (typeof message.key !== 'string' || !message.key || message.key.length > 40) return false;
  var age = (Date.now() - new Date(date + 'T12:00:00Z').getTime()) / 86400000;
  if (!(age >= -2 && age <= OLDEST_DAYS)) return true; // accepted and left out, so it is not resent

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get(message.key)) return true;
    if (!allow('counts', COUNTS_A_DAY)) return false;
    var sheet = usageSheet();
    var last = sheet.getLastRow();
    var dates = sheet.getRange(1, 1, last, 1).getDisplayValues().map(function (r) { return r[0]; });
    var row = dates.indexOf(date) + 1;
    var counts = [0, 0];
    if (row) counts = sheet.getRange(row, 2, 1, 2).getValues()[0];
    else row = last + 1;
    sheet.getRange(row, 1, 1, 3).setValues([[date, Number(counts[0]) + 1,
      Number(counts[1]) + (message.first === true ? 1 : 0)]]);
    cache.put(message.key, '1', 21600);
  } finally {
    lock.releaseLock();
  }
  return true;
}

function usageSheet() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(USAGE);
  if (sheet) return sheet;
  sheet = book.insertSheet(USAGE, book.getSheets().length);
  sheet.getRange('A:A').setNumberFormat('@'); // dates stay as written
  sheet.getRange(1, 1, 1, 3).setValues([['date', 'phones that day', 'new phones']]);
  sheet.getRange('E1').setValue('Phones so far');
  sheet.getRange('E2').setFormula('=SUM(C2:C)');
  return sheet;
}

// True while today's number for this is below the limit, and adds one. Call it inside the lock.
function allow(name, limit) {
  var store = PropertiesService.getScriptProperties();
  var today = new Date().toISOString().slice(0, 10);
  var saved = (store.getProperty(name) || '').split(' '); // date and number
  var used = saved[0] === today ? Number(saved[1]) : 0;
  if (used >= limit) return false;
  store.setProperty(name, today + ' ' + (used + 1));
  return true;
}

// A cell that starts like a formula must stay text.
function plain(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

// The row is already saved, so a failed or used-up email allowance is not an error.
function email(values) {
  try {
    if (MailApp.getRemainingDailyQuota() < 1) return;
    var body = COLUMNS.map(function (name, i) { return name + ': ' + values[i]; }).join('\n');
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      (values[3] === 'crash' ? 'Speak-Easy problem: ' : 'Speak-Easy mistake: ') + values[2] + ' ' + values[3] + ' ' + values[4], body);
  } catch (error) {
    console.warn(error);
  }
}

function answer(success) {
  return ContentService.createTextOutput(JSON.stringify({ success: success }))
    .setMimeType(ContentService.MimeType.JSON);
}
