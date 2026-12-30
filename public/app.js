// ====== SITE CONFIGURATION — edit these for your website ======
// Links shown after a successful result ("keep browsing" tiles).
const EXPLORE_LINKS = [
  { icon: '🏫', label: 'Latest Admissions', url: 'https://educationinkarachi.net/admissions-update/' },
  { icon: '🔎', label: 'Find Admission Programs', url: 'https://educationinkarachi.net/program-finder/' },
  { icon: '📝', label: 'MDCAT / ECAT Practice Tests', url: 'https://educationinkarachi.net/practice-tests/' },
  { icon: '📄', label: 'Build Your Free CV', url: 'https://educationinkarachi.net/free-cv-builder/' },
];

// Upcoming results (edit freely — shown in the "Upcoming Results" section)
const UPCOMING_RESULTS = [
  { board: 'FBISE', exam: 'Inter (HSSC) 2nd Annual 2026' },
  { board: 'Punjab Boards', exam: 'Inter (HSSC) 2nd Annual 2026' },
  { board: 'KP Boards', exam: 'Inter (HSSC) Annual-II 2026' },
  { board: 'All Boards', exam: 'Matric (SSC) Annual 2027' },
];

// Your WordPress site — the "Result News & Announcements" section shows the
// latest posts of this category automatically (via the WP REST API).
const WP_SITE = 'https://educationinkarachi.net';
const WP_CATEGORY = 'latest-results';
// ====== end configuration ======

let BOARDS = [];
let captchaSessionId = null;

const $ = (id) => document.getElementById(id);

// ---------- init ----------
async function init() {
  // The result service (and its board list) lives on the same app. On a cold start
  // or a brief hiccup this can fail — don't let that blank the whole page: catch it,
  // keep the static sections working, and offer a Retry.
  try {
    const res = await fetch('/api/boards');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    BOARDS = await res.json();
    if (!Array.isArray(BOARDS)) throw new Error('bad board list');
  } catch (e) {
    BOARDS = [];
  }

  const sel = $('board');
  if (BOARDS.length) {
    $('boardNote').hidden = true;
    $('lookupCard').hidden = false;
    sel.innerHTML = '';
    const provinces = [...new Set(BOARDS.map((b) => b.province))];
    for (const prov of provinces) {
      const og = document.createElement('optgroup');
      og.label = prov;
      for (const b of BOARDS.filter((x) => x.province === prov)) {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.textContent = b.name + (b.supported ? ' ✓' : '');
        og.appendChild(opt);
      }
      sel.appendChild(og);
    }
    sel.onchange = onBoardChange; // assign (not add) so a Retry can't stack listeners

    // default to the board with the most recently announced result
    const newest = BOARDS.filter((b) => b.supported && b.exams.length)
      .sort((a, z) => announcedRank(z.exams[0]) - announcedRank(a.exams[0]))[0];
    if (newest) sel.value = newest.id;

    onBoardChange();
    renderLatestResults();
  } else {
    showBoardsError();
  }

  renderUpcoming();
  renderNews();
}

// Boards couldn't load — keep the page usable and let the student try again.
function showBoardsError() {
  $('lookupCard').hidden = true;
  const note = $('boardNote');
  note.hidden = false;
  note.innerHTML = '';
  note.append(document.createTextNode('⚠️ Result service is waking up or briefly unavailable. Please wait a moment and try again.'));
  note.appendChild(document.createElement('br'));
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'primary';
  btn.style.marginTop = '10px';
  btn.textContent = 'Retry';
  btn.addEventListener('click', () => { btn.disabled = true; btn.textContent = 'Retrying…'; init(); });
  note.appendChild(btn);
}

// ---------- latest / upcoming / news sections ----------
// Some boards print the announcement date next to each result link; where they
// do not, the exam year in the label is the best available ordering signal.
function latestYear(label) {
  const years = (label.match(/(19|20)\d{2}/g) || ['0']).map(Number);
  return Math.max(...years);
}

// Boards that publish an announcement date are ranked by it; the rest fall back
// to the exam year, so a dated 2026 result still outranks an undated 2026 one.
function announcedRank(exam) {
  if (!exam) return 0;
  const day = exam.announced || exam.uploaded;
  if (day) return new Date(day + 'T00:00:00Z').getTime();
  return Date.UTC(latestYear(exam.label), 0, 1) - 1;
}

function formatDate(iso) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-PK', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

function renderLatestResults() {
  const grid = $('latestGrid');
  const items = BOARDS.filter((b) => b.supported && b.exams.length)
    .map((b) => ({ board: b, exam: b.exams[0] }))
    .sort((a, z) => announcedRank(z.exam) - announcedRank(a.exam));
  if (!items.length) return;
  for (const { board: b, exam } of items) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'mini-card';
    card.setAttribute('aria-label', `Check ${b.name} — ${exam.label}`);
    const body = document.createElement('div');
    body.className = 'mc-body';
    body.innerHTML = '<div class="mc-board"></div><div class="mc-exam"></div>';
    body.firstElementChild.textContent = b.name;
    body.lastElementChild.textContent = exam.label;
    // show the board's own announcement date when it publishes one
    if (exam.announced || exam.uploaded) {
      const d = document.createElement('div');
      d.className = 'mc-date';
      d.textContent = exam.announced ? 'Announced ' + formatDate(exam.announced) : 'Uploaded ' + formatDate(exam.uploaded);
      body.appendChild(d);
    }
    const go = document.createElement('span');
    go.className = 'mc-go';
    go.textContent = '→';
    card.append(body, go);
    card.addEventListener('click', () => {
      $('board').value = b.id;
      onBoardChange();
      if (!$('examField').hidden) $('exam').value = exam.id;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      $('rollNo').focus({ preventScroll: true });
    });
    grid.appendChild(card);
  }
  $('latestSection').hidden = false;
}

function renderUpcoming() {
  const grid = $('upcomingGrid');
  for (const u of UPCOMING_RESULTS) {
    const card = document.createElement('div');
    card.className = 'mini-card';
    card.style.cursor = 'default';
    const body = document.createElement('div');
    body.className = 'mc-body';
    body.innerHTML = '<div class="mc-board"></div><div class="mc-exam"></div><div class="mc-date"></div>';
    body.children[0].textContent = u.board;
    body.children[1].textContent = u.exam;
    body.children[2].textContent = 'Coming soon';
    card.append(body);
    grid.appendChild(card);
  }
}

// Latest posts from the WordPress "results" category (live dates & announcements)
async function renderNews() {
  if (!WP_SITE || !WP_CATEGORY) return;
  try {
    const base = WP_SITE.replace(/\/$/, '') + '/wp-json/wp/v2';
    const catRes = await fetch(`${base}/categories?slug=${encodeURIComponent(WP_CATEGORY)}&_fields=id`);
    const cats = await catRes.json();
    if (!cats.length) return;
    const postsRes = await fetch(`${base}/posts?categories=${cats[0].id}&per_page=6&_fields=id,title,link,date`);
    const posts = await postsRes.json();
    if (!Array.isArray(posts) || !posts.length) return;

    const grid = $('newsGrid');
    for (const p of posts) {
      const a = document.createElement('a');
      a.className = 'mini-card';
      a.href = p.link;
      a.target = '_top';
      a.rel = 'noopener';
      const body = document.createElement('div');
      body.className = 'mc-body';
      body.innerHTML = '<div class="mc-board"></div><div class="mc-date"></div>';
      body.children[0].innerHTML = p.title.rendered; // WP returns sanitized title HTML
      body.children[1].textContent = new Date(p.date).toLocaleDateString('en-PK', { day: 'numeric', month: 'long', year: 'numeric' });
      // fresh posts (under 14 days old) get a NEW badge
      if (Date.now() - new Date(p.date).getTime() < 14 * 24 * 60 * 60 * 1000) {
        const badge = document.createElement('span');
        badge.className = 'badge-new';
        badge.textContent = 'NEW';
        body.children[0].appendChild(badge);
      }
      const go = document.createElement('span');
      go.className = 'mc-go';
      go.textContent = '→';
      a.append(body, go);
      grid.appendChild(a);
    }
    $('newsSection').hidden = false;
  } catch {
    // site unreachable or REST API disabled — section simply stays hidden
  }
}

function currentBoard() {
  return BOARDS.find((b) => b.id === $('board').value);
}

function onBoardChange() {
  const b = currentBoard();
  if (!b) return;

  // exam dropdown
  const examField = $('examField');
  const examSel = $('exam');
  examSel.innerHTML = '';
  if (b.exams && b.exams.length) {
    if (b.autoSearch) {
      const opt = document.createElement('option');
      opt.value = 'auto';
      opt.textContent = 'All groups and exams';
      examSel.appendChild(opt);
    }
    for (const e of b.exams) {
      const opt = document.createElement('option');
      opt.value = e.id;
      // the announcement date tells students which result they are opening
      opt.textContent = e.announced ? `${e.label} — announced ${formatDate(e.announced)}` : e.label;
      examSel.appendChild(opt);
    }
    examField.hidden = false;
  } else {
    examField.hidden = true;
  }

  // supported vs link-only
  $('lookupCard').hidden = !b.supported;
  $('unsupportedCard').hidden = b.supported;
  if (!b.supported) {
    $('unsupportedMsg').textContent =
      (b.blocked ? "This board's website does not let us search for you, but it opens normally in your own browser." : b.note || 'Direct lookup is not available for this board yet.') +
      ' Use the button below to open the official result page.' + (b.sms ? ` By SMS: ${b.sms}.` : '');
    $('officialLink').href = b.resultUrl || b.website;
  }

  $('boardNote').hidden = true;
  if (b.supported && b.offline) {
    $('boardNote').textContent = 'This board has switched off its online results for now. It opens them again when a result is announced.';
    $('boardNote').hidden = false;
  } else if (b.supported && b.down) {
    $('boardNote').textContent = "This board's website is not answering right now, so a search may fail." + (b.sms ? ` By SMS: ${b.sms}.` : '');
    $('boardNote').hidden = false;
  } else if (b.supported && b.needsCaptcha) {
    $('boardNote').textContent = b.note || 'This board shows a captcha — type the code from the image below.';
    $('boardNote').hidden = false;
  } else if (b.supported && b.exams.length === 0) {
    $('boardNote').textContent = 'This board only takes a roll number and shows the latest announced result.';
    $('boardNote').hidden = false;
  }

  // captcha box for captcha-protected boards
  $('captchaBox').hidden = !(b.supported && b.needsCaptcha);
  $('captchaInput').value = '';
  captchaSessionId = null;
  if (b.supported && b.needsCaptcha) loadCaptcha();

  $('singleResult').innerHTML = '';
}

async function loadCaptcha() {
  const b = currentBoard();
  if (!b || !b.needsCaptcha) return;
  const img = $('captchaImg');
  img.alt = 'Loading captcha…';
  img.removeAttribute('src');
  captchaSessionId = null;
  $('captchaInput').value = '';
  try {
    const res = await fetch('/api/captcha?board=' + encodeURIComponent(b.id));
    const data = await res.json();
    if (!res.ok || !data.image) throw new Error(data.message || 'HTTP ' + res.status);
    captchaSessionId = data.sessionId;
    img.src = data.image;
    img.alt = 'Captcha';
  } catch (e) {
    img.alt = 'Captcha failed to load — click ⟳';
  }
}

$('captchaRefresh').addEventListener('click', loadCaptcha);

// ---------- lookup ----------
async function lookupOne(rollNo) {
  const b = currentBoard();
  const params = new URLSearchParams({ board: b.id, rollNo });
  if (!$('examField').hidden) params.set('exam', $('exam').value);
  if (b.needsCaptcha) {
    params.set('captcha', $('captchaInput').value.trim());
    if (captchaSessionId) params.set('sessionId', captchaSessionId);
  }
  const res = await fetch('/api/result?' + params.toString());
  const data = await res.json().catch(() => ({ status: 'error', message: 'Invalid response from server' }));
  if (!res.ok && data.status !== 'unsupported') {
    return { status: 'error', rollNo, message: data.message || 'HTTP ' + res.status };
  }
  return { rollNo, ...data };
}

// ---------- single ----------
$('checkBtn').addEventListener('click', async () => {
  const rollNo = $('rollNo').value.trim();
  if (!rollNo) return $('rollNo').focus();
  const btn = $('checkBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Checking…';
  $('singleResult').innerHTML = '';
  try {
    const r = await lookupOne(rollNo);
    $('singleResult').appendChild(renderResult(r));
    // the same number can belong to another exam, so every match is shown
    if (r.more && r.more.length) {
      const p = document.createElement('p');
      p.className = 'note';
      p.textContent = `This roll number appears in ${r.more.length + 1} results. Pick the one that names your exam.`;
      $('singleResult').prepend(p);
      for (const m of r.more) $('singleResult').appendChild(renderResult(m, true));
      const next = $('singleResult').querySelector('.explore');
      if (next) $('singleResult').appendChild(next);
    }
    $('singleResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (r.status === 'badcaptcha') loadCaptcha();
  } catch (e) {
    $('singleResult').appendChild(renderResult({ status: 'error', rollNo, message: e.message }));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check Result';
  }
});
$('rollNo').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('checkBtn').click(); });

// Pass, fail or held, read from the board's own wording
function verdict(r) {
  const f = r.fields || {};
  const st = r.student || {};
  const text = [f.Result, f.STATUS, st.status].filter(Boolean).join(' ');
  if (/withheld|without marks/i.test(text) || (r.mentionOnly)) return { cls: 'held', text: 'RESULT HELD' };
  if (/not promoted/i.test(text)) return { cls: 'fail', text: 'NOT PROMOTED' };
  if (/\bfail/i.test(text)) return { cls: 'fail', text: 'FAIL' };
  if (/\bpass/i.test(text)) return { cls: 'pass', text: 'PASS' };
  return null;
}

// The three things a student looks for first: name, verdict and marks
function renderSummary(r) {
  const st = r.student || {};
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const box = el('div', 'summary');
  const who = el('div', 'who');
  who.appendChild(el('div', 'who-roll', `Roll No ${r.rollNo}`));
  who.appendChild(el('div', 'who-name', st.name || (r.fields && r.fields.Gazette) || 'Result found'));
  if (st.fatherName) who.appendChild(el('div', 'who-sub', `Father: ${st.fatherName}`));
  box.appendChild(who);

  const score = el('div', 'score');
  const got = parseInt(st.obtainedMarks, 10);
  const total = parseInt(st.totalMarks, 10);
  if (got) {
    const m = el('div', 'marks', String(got));
    if (total >= got) m.appendChild(el('span', 'of', ` / ${total}`));
    score.appendChild(m);
    if (total >= got) score.appendChild(el('div', 'pct', `${((got / total) * 100).toFixed(1)}%${st.grade ? ` · Grade ${st.grade}` : ''}`));
    else score.appendChild(el('div', 'pct', 'marks'));
  }
  const v = verdict(r);
  if (v) score.appendChild(el('div', `verdict ${v.cls}`, v.text));
  box.appendChild(score);
  return box;
}

function renderResult(r, extra) {
  const wrap = document.createElement('div');
  wrap.className = 'result-card';

  const head = document.createElement('div');
  head.className = 'result-head ' + (r.status === 'found' ? 'found' : r.status === 'notfound' ? 'notfound' : 'error');
  head.textContent =
    r.status === 'found' ? `✔ Result found — Roll No ${r.rollNo}` :
    r.status === 'notfound' ? `Roll No ${r.rollNo} — no record found` :
    r.status === 'badcaptcha' ? `Captcha problem: ${r.message || 'please retry with the new image'}` :
    `Roll No ${r.rollNo} — could not check right now`;
  wrap.appendChild(r.status === 'found' ? renderSummary(r) : head);

  // "Not found" is usually the right answer for the wrong exam session, so
  // explain what this board is actually serving and link to its own page.
  if (r.status !== 'found') {
    const b = currentBoard();
    const body = document.createElement('div');
    body.className = 'result-body';

    if (r.status === 'notfound') {
      const exam = !$('examField').hidden && $('exam').selectedOptions[0];
      const tips = document.createElement('ul');
      tips.className = 'tips';
      const items = [
        r.note ||
          (exam
            ? `This board was searched for: ${exam.textContent}. If your result is from a different exam or year, pick that one above.`
            : 'This board only publishes its most recently announced result.'),
        'Check the roll number for typos — it must match your admit card exactly.',
        'If the result was announced only minutes ago, the board may still be updating its system.',
      ];
      for (const t of items) {
        const li = document.createElement('li');
        li.textContent = t;
        tips.appendChild(li);
      }
      body.appendChild(tips);
    } else if (r.message) {
      const p = document.createElement('p');
      p.textContent = r.message;
      body.appendChild(p);
    }

    if (b && b.sms) {
      const p = document.createElement('p');
      p.textContent = `By SMS: ${b.sms}.`;
      body.appendChild(p);
    }
    if (b && (b.resultUrl || b.website)) {
      const a = document.createElement('a');
      a.className = 'btn-link official';
      a.href = b.resultUrl || b.website;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = `Open ${b.name} official result page ↗`;
      body.appendChild(a);
    }
    wrap.appendChild(body);
    return wrap;
  }

  const body = document.createElement('div');
  body.className = 'result-body';

  // all label/value fields from the board (fall back to normalized student fields)
  const kv = document.createElement('div');
  kv.className = 'kv';
  let kvData = r.fields && Object.keys(r.fields).length ? r.fields : null;
  if (!kvData) {
    const labels = {
      name: 'Name', fatherName: 'Father Name', group: 'Group', institute: 'Institute',
      obtainedMarks: 'Obtained Marks', totalMarks: 'Total Marks', grade: 'Grade', status: 'Result/Status',
    };
    kvData = {};
    for (const [key, label] of Object.entries(labels)) {
      if (r.student && r.student[key]) kvData[label] = r.student[key];
    }
  }
  // whatever the summary already says is not repeated below it
  const st = r.student || {};
  const same = (v) => String(v).toLowerCase().replace(/\s+/g, ' ').trim();
  const above = [r.rollNo, st.name, st.fatherName, st.obtainedMarks, st.totalMarks, st.grade, 'pass', st.name ? null : (r.fields || {}).Gazette]
    .filter(Boolean).map(same);
  let shown = 0;
  for (const [label, v] of Object.entries(kvData)) {
    if (!v) continue;
    shown++;
    if (above.includes(same(v))) continue;
    kv.insertAdjacentHTML('beforeend', `<div class="k"></div><div class="v"></div>`);
    kv.children[kv.children.length - 2].textContent = label;
    kv.lastElementChild.textContent = v;
  }
  if (kv.children.length) body.appendChild(kv);

  // data tables (pure label/value tables are already shown in the grid above)
  for (const rows of r.tables || []) {
    if (rows.length < 2) continue;
    if (shown && rows.every((cells) => cells.length <= 2)) continue;
    // a details table (its first column repeats the labels above) is not marks
    const labels = Object.keys(kvData).map((k) => same(k).slice(0, 8));
    if (rows.every((cells) => labels.includes(same(cells[0]).replace(/:$/, '').slice(0, 8)))) continue;
    const table = document.createElement('table');
    table.className = 'res';
    rows.forEach((cells, i) => {
      const tr = document.createElement('tr');
      cells.forEach((c) => {
        const td = document.createElement(i === 0 ? 'th' : 'td');
        td.textContent = c;
        tr.appendChild(td);
      });
      table.appendChild(tr);
    });
    body.appendChild(table);
  }

  if (!extra) {
    const print = document.createElement('button');
    print.type = 'button';
    print.className = 'print-btn';
    print.textContent = 'Print or save as PDF';
    print.addEventListener('click', () => window.print());
    body.appendChild(print);
  }

  // board ka asli result card (sandboxed)
  if (r.rawHtml) {
    const det = document.createElement('details');
    det.innerHTML = "<summary>View the board's original result card</summary>";
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', '');
    iframe.srcdoc = r.rawHtml;
    det.appendChild(iframe);
    body.appendChild(det);
  }

  if (extra) {
    wrap.appendChild(body);
    return wrap;
  }

  // keep-browsing tiles (links to the main website)
  const explore = document.createElement('div');
  explore.className = 'explore';
  explore.innerHTML = '<div class="explore-title">What\'s next?</div>';
  const eg = document.createElement('div');
  eg.className = 'explore-grid';
  for (const item of EXPLORE_LINKS) {
    const a = document.createElement('a');
    a.className = 'explore-tile';
    a.href = item.url;
    a.target = '_top';
    a.rel = 'noopener';
    const ico = document.createElement('span');
    ico.textContent = item.icon;
    const lbl = document.createElement('span');
    lbl.textContent = item.label;
    a.append(ico, lbl);
    eg.appendChild(a);
  }
  explore.appendChild(eg);
  body.appendChild(explore);

  wrap.appendChild(body);
  return wrap;
}

init();
