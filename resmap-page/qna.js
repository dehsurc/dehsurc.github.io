/* Q&A (section 6). Visitors post a question under a nickname or as
   Anonymous, with an optional e-mail that is never shown. Questions are kept
   in a Google Sheet behind an Apps Script web app (tools/qna/Code.gs) and
   appear here once an author ticks "approved" and, usually, writes an answer.

   Until ENDPOINT is set the section and its top-bar link stay hidden. With
   ?draft in the address it shows anyway, with sample rows, for layout checks.

   The person who posts sees their own question at once, marked pending; that
   copy lives in this browser only (localStorage) and drops out as soon as the
   approved question comes back from the sheet. */
(function () {
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbydplxBHPRFvYg5hdX7-12Q9CwS4okEKZY1263sJFWs12k0vy3hyp5z30hOc7edC22H/exec';   // Apps Script web app (tools/qna/README.md)

  var draft = /[?&]draft(?:[=&]|$)/.test(location.search);
  var sec = document.getElementById('qna');
  if (!sec || (!ENDPOINT && !draft)) return;

  sec.hidden = false;
  var navLink = document.querySelector('.topbar a[href="#qna"]');
  if (navLink && navLink.parentNode.hidden) navLink.parentNode.hidden = false;
  // drive.js measured the route without this section; let it measure again.
  window.dispatchEvent(new Event('resize'));

  var SAMPLE = [
    { id: 's1', name: 'sample_user', date: '2026-11-28', q: 'Sample question (draft view only).',
      a: { name: 'Kyungmin Kim', date: '2026-11-29', text: 'Sample answer.' } },
    { id: 's2', name: '', date: '2026-12-01', q: 'Sample question without an answer yet.' }
  ];

  var form = document.getElementById('qna-form');
  var list = document.getElementById('qna-list');
  var count = document.getElementById('qna-count');
  var status = document.getElementById('qna-status');
  var send = form.querySelector('button[type="submit"]');
  var tabs = sec.querySelectorAll('.qna-tabs button');
  var KEY = 'resmap-qna-mine';
  var items = [], filter = 'all', loaded = false;

  function readMine() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
  }
  function writeMine(v) {
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private window: pending copy just isn't kept */ }
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmt(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
    return m ? MONTHS[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : (d || '');
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function meta(name, date, author) {
    var m = el('div', 'qna-meta');
    m.appendChild(el('b', null, name || 'Anonymous'));
    if (author) m.appendChild(el('span', 'qna-tag', 'Author'));
    m.appendChild(document.createTextNode(' · ' + date));
    return m;
  }

  function render() {
    var ids = {};
    items.forEach(function (d) { ids[d.id] = 1; });
    var mine = readMine().filter(function (d) { return !ids[d.id]; });
    if (loaded) writeMine(mine);

    var rows = mine.concat(items).filter(function (d) {
      return filter === 'all' || (filter === 'answered') === !!(d.a && d.a.text);
    });
    list.textContent = '';
    rows.forEach(function (d) {
      var li = el('li', 'qna-item' + (d.pending ? ' pending' : ''));
      li.appendChild(meta(d.name, d.pending ? 'just now' : fmt(d.date)));
      li.appendChild(el('p', 'qna-q', d.q));
      if (d.a && d.a.text) {
        var a = el('div', 'qna-a');
        a.appendChild(meta(d.a.name, fmt(d.a.date), true));
        a.appendChild(el('p', null, d.a.text));
        li.appendChild(a);
      } else {
        li.appendChild(el('span', 'qna-open', !d.pending ? 'Awaiting an answer'
          : d.mail ? 'Pending review · we will e-mail you when it is answered'
          : 'Pending review · only you can see this'));
      }
      list.appendChild(li);
    });
    if (!rows.length && loaded) {
      list.appendChild(el('li', 'qna-empty', filter === 'all' ? 'No questions yet. Be the first to ask.' : 'Nothing here yet.'));
    }
    var k = items.filter(function (d) { return d.a && d.a.text; }).length;
    count.textContent = items.length + (items.length === 1 ? ' question' : ' questions') + ' · ' + k + ' answered';
  }

  function load() {
    if (!ENDPOINT) { items = SAMPLE; loaded = true; render(); return; }
    fetch(ENDPOINT, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { items = d.items || []; loaded = true; render(); })
      .catch(function () { count.textContent = 'Questions could not be loaded.'; render(); });
  }

  Array.prototype.forEach.call(tabs, function (b) {
    b.addEventListener('click', function () {
      filter = b.getAttribute('data-f');
      Array.prototype.forEach.call(tabs, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      render();
    });
  });

  function say(text, err) {
    status.textContent = text;
    status.className = 'qna-status' + (err ? ' err' : '');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = form.q.value.trim();
    if (!q) return;
    var body = { nick: form.nick.value.trim(), email: form.email.value.trim(), q: q, website: form.website.value };
    var done = function (id) {
      var mine = readMine();
      mine.unshift({ id: id, name: body.nick, q: q, pending: true, mail: !!body.email });
      writeMine(mine);
      form.q.value = '';
      say('Thanks, your question was sent.');
      render();
    };
    if (!ENDPOINT) { done('local-' + Date.now()); return; }
    send.disabled = true;
    say('Sending…');
    // text/plain keeps this a simple request, so the browser sends no CORS preflight
    // (Apps Script cannot answer one).
    fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r.ok) done(r.id);
        else say(r.error || 'Could not send. Please try again.', true);
      })
      .catch(function () { say('Could not send. Please try again.', true); })
      .then(function () { send.disabled = false; });
  });

  load();
})();
