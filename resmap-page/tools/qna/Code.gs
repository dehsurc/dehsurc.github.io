/**
 * Backend for the Q&A section of the ReSMap project page (qna.js).
 * A Google Sheet holds the questions; this script, bound to it and deployed
 * as a web app, serves the approved ones and takes new ones.
 *
 * Sheet "questions", one row per question:
 *   A id | B created | C nickname | D email | E question | F approved |
 *   G answer | H answered_by | I answered_at | J notified
 * To publish a question tick F (a checkbox). To answer, write in G; H falls
 * back to ANSWERER when empty. The page shows only approved rows, and never
 * shows column D.
 *
 * Setup: tools/qna/README.md. Bound to the sheet, or standalone with SHEET_ID set.
 */

var SHEET_ID = '';   // EDIT for a standalone script: the sheet's id. Empty = the sheet this script is bound to.
var SHEET = 'questions';
var ANSWERER = 'Kyungmin Kim';
var PAGE = 'https://dehsurc.github.io/resmap-page/#qna';
var TZ = 'Asia/Seoul';
var HEAD = ['id', 'created', 'nickname', 'email', 'question', 'approved',
            'answer', 'answered_by', 'answered_at', 'notified'];

function book() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }
function questions() {
  var ss = book(), sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
/** The 15-minute answer-mail trigger; made on the first question, or run this once from the editor. */
function setup() {
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sendAnswerMails'; })) {
    ScriptApp.newTrigger('sendAnswerMails').timeBased().everyMinutes(15).create();
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function day(v) { return v ? Utilities.formatDate(new Date(v), TZ, 'yyyy-MM-dd') : ''; }
// A cell that starts with = + - @ would be read as a formula.
function cell(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

/** GET: the approved questions, newest first. */
function doGet() {
  var sh = questions();
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues() : [];
  var items = rows.filter(function (r) { return r[0] && r[5] === true; }).map(function (r) {
    var it = { id: String(r[0]), name: String(r[2]), date: day(r[1]), q: String(r[4]) };
    if (String(r[6]).trim()) it.a = { name: String(r[7]).trim() || ANSWERER, date: day(r[8] || r[1]), text: String(r[6]) };
    return it;
  });
  items.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return json({ items: items });
}

/** POST (text/plain JSON body): a new question, unpublished until approved. */
function doPost(e) {
  var b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Bad request.' }); }
  if (b.website) return json({ ok: true, id: 'x' + Date.now() });          // honeypot: a bot filled the hidden field
  var q = String(b.q || '').trim(), nick = String(b.nick || '').trim(), mail = String(b.email || '').trim();
  if (!q || q.length > 1000) return json({ ok: false, error: 'Please keep the question under 1000 characters.' });
  if (nick.length > 24) nick = nick.slice(0, 24);
  if (mail && (mail.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))) {
    return json({ ok: false, error: 'That e-mail address does not look right.' });
  }

  // At most 20 questions per 10 minutes across the whole page.
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get('posts') || 0);
  if (n >= 20) return json({ ok: false, error: 'Too many questions right now. Please try again later.' });
  cache.put('posts', String(n + 1), 600);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = questions();
    var id = Utilities.getUuid().slice(0, 8);
    sh.appendRow([id, new Date(), cell(nick), cell(mail), cell(q), false, '', '', '', '']);
    sh.getRange(sh.getLastRow(), 6).insertCheckboxes();
  } finally {
    lock.releaseLock();
  }

  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[ReSMap Q&A] New question',
    (nick || 'Anonymous') + ' asked:\n\n' + q + '\n\nApprove or answer it in the sheet:\n' +
    book().getUrl());
  setup();
  return json({ ok: true, id: id });
}

/** Every 15 min (trigger from setup): tell askers who left an e-mail that their question is answered. */
function sendAnswerMails() {
  var sh = questions();
  if (sh.getLastRow() < 2) return;
  var rng = sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length), rows = rng.getValues();
  rows.forEach(function (r, i) {
    if (!String(r[6]).trim()) return;
    if (!r[8]) sh.getRange(i + 2, 9).setValue(new Date());                  // answered_at
    if (r[5] !== true || !r[3] || r[9]) return;
    MailApp.sendEmail(String(r[3]), 'Your question on ReSMap was answered',
      'Your question:\n' + r[4] + '\n\nAnswer (' + (String(r[7]).trim() || ANSWERER) + '):\n' + r[6] +
      '\n\n' + PAGE);
    sh.getRange(i + 2, 10).setValue(new Date());                           // notified
  });
}
