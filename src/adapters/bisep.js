// BISE Peshawar — cloud.bisep.edu.pk, always the latest announced result.
// The search needs the page's own token and session cookie.
const { openPage, submit, notFound, fromCard, cached, AJAX } = require('./common');
const { htmlToText } = require('./utils');

const BASE = 'https://cloud.bisep.edu.pk/';
const exams = [];

const getExams = cached(async () => {
  const { $ } = await openPage(BASE);
  const m = $('title').text().match(/(H?SSC[^|]*?(?:19|20)\d{2})/i); // "… | HSSC Annual-I Examination 2026 Results"
  return m ? [{ id: 'current', label: m[1].replace(/\s+Examination/i, '').replace(/\s+/g, ' ').trim() }] : [];
});

async function lookup({ rollNo }) {
  if (!/^\d{1,8}$/.test(rollNo)) return notFound('bisep', 'current', rollNo);
  const page = await openPage(BASE);
  const token = page.$('#ResultToken').attr('value');
  if (!token) throw new Error('Peshawar board result form not found (the site may have changed)');
  const html = await (await submit(`${BASE}ShowResult.php?Search=RollNo&RollNo=${rollNo}&token=${encodeURIComponent(token)}`, { page, headers: AJAX })).text();
  if (/not found|invalid roll/i.test(htmlToText(html))) return notFound('bisep', 'current', rollNo);
  return fromCard({ board: 'bisep', exam: 'current', rollNo, html });
}

module.exports = { exams, getExams, lookup };
