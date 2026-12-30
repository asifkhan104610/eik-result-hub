// BISE Malakand — latest announced SSC and HSSC results (form with a token)
const { openPage, submit, notFound, fromCard, cached, AJAX } = require('./common');

const PAGE = 'https://bisemalakand.edu.pk/results/latest-annual';
const exams = []; // dynamic

const getExams = cached(async () => {
  const { $ } = await openPage(PAGE);
  const heading = $('h1').first().text().replace(/\s+/g, ' ').trim(); // "Result: HSSC Latest Annual-I 2026"
  const session = (heading.match(/Annual[-\s]*I{1,2}\s*(?:19|20)\d{2}/i) || [''])[0];
  const list = [];
  for (const [level, name] of [['hssc', 'HSSC'], ['ssc', 'SSC']]) {
    $(`form[action*="/${level}/search"] select[name=exam_code] option`).each((_, o) => {
      list.push({ id: `${level}|${$(o).attr('value')}`, label: `${$(o).text().trim()} Class (${name}) — ${session || 'Latest Result'}` });
    });
  }
  if (!list.length) throw new Error('BISE Malakand result form not found (the site may have changed)');
  return list;
});

async function lookup({ exam, rollNo }) {
  const [level, code] = (exam || (await getExams())[0].id).split('|');
  if (!['ssc', 'hssc'].includes(level)) throw new Error('Unknown exam for BISE Malakand');
  const page = await openPage(PAGE);
  const form = page.$(`form[action*="/${level}/search"]`).first();
  if (!form.length) throw new Error('BISE Malakand result form not found (the site may have changed)');
  const res = await submit(form.attr('action'), {
    page, headers: AJAX,
    body: { _token: form.find('input[name=_token]').attr('value'), exam_code: code, roll_no: rollNo, by_rollno: '1', latest_result: '1' },
  });
  const j = await res.json();
  if (!j.success || !j.html) return notFound('bisemalakand', exam, rollNo);
  const card = fromCard({ board: 'bisemalakand', exam, rollNo, html: j.html });
  if (card.status === 'found') {
    delete card.fields.Reg; // the "Reg: No." label read a second time
    card.student.status = null; // "Regular" is the candidate type, not the result
  }
  return card;
}

module.exports = { exams, getExams, lookup };
