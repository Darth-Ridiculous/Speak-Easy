// Receives Speak-Easy's mistake reports: one row in this spreadsheet and one email each.
// This runs in Google Apps Script, not in the app. In a new Google Sheet, open
// Extensions > Apps Script, replace the code with this file, then Deploy > New deployment >
// Web app, with "Execute as: Me" and "Who has access: Anyone". The address it gives, ending
// in /exec, goes in REPORT_URL in assets/js/report.js.

var COLUMNS = ['key', 'date', 'lang', 'kind', 'id', 'text', 'translation', 'context', 'note'];
var LIMITS = [40, 10, 10, 20, 60, 300, 300, 1000, 500];
var MOST_ROWS = 5000; // a stop, in case someone floods the address

function doPost(e) {
  var report;
  try {
    report = JSON.parse(e.postData.contents);
  } catch (error) {
    return answer(false);
  }
  if (!report || typeof report.key !== 'string' || !report.key
      || typeof report.id !== 'string' || !report.id) return answer(false);

  var values = COLUMNS.map(function (name, i) {
    return typeof report[name] === 'string' ? report[name].slice(0, LIMITS[i]) : '';
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(COLUMNS);
    var rows = sheet.getLastRow() - 1;
    // The app sends again if it missed the answer, so a report already here is not added twice.
    if (rows > 0 && sheet.getRange(2, 1, rows, 1).createTextFinder(values[0]).matchEntireCell(true).findNext()) {
      return answer(true);
    }
    if (rows >= MOST_ROWS) return answer(false);
    sheet.appendRow(values.map(plain));
  } finally {
    lock.releaseLock();
  }

  email(values);
  return answer(true);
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
      'Speak-Easy mistake: ' + values[2] + ' ' + values[3] + ' ' + values[4], body);
  } catch (error) {
    console.warn(error);
  }
}

function answer(success) {
  return ContentService.createTextOutput(JSON.stringify({ success: success }))
    .setMimeType(ContentService.MimeType.JSON);
}
