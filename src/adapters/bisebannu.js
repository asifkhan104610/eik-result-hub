// BISE Bannu — biseb.edu.pk result pages, protected by a captcha the student types.
const { openPage, submit, notFound, fromCard, cached } = require('./common');
const { UA, htmlToText } = require('./utils');

const BASE = 'https://biseb.edu.pk/';
const needsCaptcha = true;
const exams = []; // dynamic

const getExams = cached(async () => {
  const { $ } = await openPage(BASE + 'results.php');
  const list = [];
  $('a[href*="result-search.php?id="]').each((_, a) => {
    const id = ($(a).attr('href').match(/id=(\d+)/) || [])[1];
    const row = $(a).closest('tr').find('td').map((_, td) => $(td).text().replace(/\s+/g, ' ').trim()).get();
    const label = row.find((c) => /SSC/i.test(c) && /20\d\d/.test(c));
    if (id && label && list.length < 8) list.push({ id, label: label.replace(/\s*Examination\s*Results?/i, '').trim() });
  });
  if (!list.length) throw new Error('BISE Bannu result list not found (the site may have changed)');
  return list;
});

async function startSession() {
  const [latest] = await getExams();
  const page = await openPage(`${BASE}result-search.php?id=${latest.id}&rd_id=0`);
  const img = await fetch(BASE + 'captcha/captcha.php', { headers: { 'User-Agent': UA, Referer: page.url, Cookie: page.cookie }, signal: AbortSignal.timeout(20000) });
  if (!img.ok) throw new Error(`Could not download the captcha image (HTTP ${img.status})`);
  const mime = img.headers.get('content-type') || 'image/png';
  return {
    data: { cookie: page.cookie },
    image: `data:${mime};base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}`,
  };
}

async function lookup({ exam, rollNo, captcha, session }) {
  const bad = (message) => ({ status: 'badcaptcha', board: 'bisebannu', exam, rollNo, message });
  if (!session || !captcha) return bad('Please enter the captcha code shown in the image');
  const id = exam || (await getExams())[0].id;
  if (!/^\d+$/.test(id)) throw new Error('Unknown exam for BISE Bannu');
  const url = `${BASE}result-search.php?id=${id}&rd_id=0`;
  const html = await (await submit(url, {
    page: { url, cookie: session.data.cookie },
    body: { id, action: 'by_id', roll_number: rollNo, userstring1: captcha, search: 'Search' },
  })).text();
  const card = fromCard({ board: 'bisebannu', exam, rollNo, html });
  if (card.status === 'found') return card;
  const text = htmlToText(html);
  if (/(invalid|incorrect|wrong|correct).{0,30}(captcha|code)|(captcha|code).{0,30}(invalid|incorrect|wrong|not match)/i.test(text)) {
    return bad('The board rejected the captcha code — please try the new image');
  }
  if (/no (record|result)|not found/i.test(text)) return notFound('bisebannu', exam, rollNo);
  return bad('No result returned — the captcha code may be wrong, or there is no record for this roll number');
}

module.exports = { exams, getExams, startSession, lookup, needsCaptcha };
