// Building blocks shared by the form-based boards.
const cheerio = require('cheerio');
const { UA, retry, cleanHtml, extractTables, splitTables, extractPairs, htmlToText, pickStudentFields } = require('./utils');

const cookiesOf = (res) =>
  (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map((c) => c.split(';')[0]).join('; ');

// Opens a page the way a browser does and keeps its cookies, so the form's own
// security token is still valid when the roll number is submitted.
async function openPage(url, timeoutMs = 25000) {
  return retry(async () => {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    return { url: res.url, html, $: cheerio.load(html), cookie: cookiesOf(res) };
  });
}

async function submit(url, { page, body, headers = {}, timeoutMs = 25000 } = {}) {
  return retry(async () => {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        'User-Agent': UA,
        ...(page ? { Referer: page.url } : {}),
        ...(page && page.cookie ? { Cookie: page.cookie } : {}),
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...headers,
      },
      body: body ? new URLSearchParams(body).toString() : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  });
}

const AJAX = { 'X-Requested-With': 'XMLHttpRequest' };

// Every input and select of a form, with the values a browser would send
function formFields($, selector) {
  const out = {};
  $(selector).first().find('input, select').each((_, el) => {
    const name = $(el).attr('name');
    const type = ($(el).attr('type') || '').toLowerCase();
    if (!name || ['submit', 'button', 'reset', 'radio', 'checkbox'].includes(type)) return;
    out[name] = el.name === 'select'
      ? $(el).find('option[selected]').attr('value') || $(el).find('option').first().attr('value') || ''
      : $(el).attr('value') || '';
  });
  return out;
}

const notFound = (board, exam, rollNo, note) => ({ status: 'notfound', board, exam, rollNo, ...(note ? { note } : {}) });

// Turns a result card page into the app's normal answer. Without a student name
// it is not a result card, and guessing would show a student a wrong answer.
function fromCard({ board, exam, rollNo, html }) {
  const text = htmlToText(html);
  const all = extractTables(html);
  const { dataTables } = splitTables(all);
  const fields = extractPairs(all, text, html);
  delete fields.Disclaimer;
  const student = pickStudentFields(fields);
  if (!student.name) return notFound(board, exam, rollNo);
  return { status: 'found', board, exam, rollNo, student, fields, tables: dataTables, rawHtml: cleanHtml(html) };
}

// Remembers a value for a while. Failures are thrown: the server keeps the last
// good list for students and needs to see the failure for its health check.
function cached(load, ttlMs = 10 * 60 * 1000) {
  let at = 0;
  let value = null;
  return async () => {
    if (value && Date.now() - at < ttlMs) return value;
    value = await load();
    at = Date.now();
    return value;
  };
}

module.exports = { openPage, submit, cookiesOf, formFields, notFound, fromCard, cached, AJAX };
