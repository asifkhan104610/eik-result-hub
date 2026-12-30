// BISE Rawalpindi — results.biserawalpindi.edu.pk
// Every result has a plain address: Result_Detail?p=<roll>&q=<class>&r=<year>.
// The class and year lists come from the live form.
const { openPage, submit, notFound, cached } = require('./common');
const { cleanHtml } = require('./utils');
const cheerio = require('cheerio');

const BASE = 'https://results.biserawalpindi.edu.pk/';
const exams = []; // dynamic

const NAMES = {
  1: '9th Class (SSC-I) — First Annual',
  2: '10th Class (SSC-II) — First Annual',
  3: '11th Class (HSSC-I) — First Annual',
  4: '12th Class (HSSC-II) — First Annual',
  9: 'Matric (SSC) — Second Annual',
  10: 'Inter (HSSC) — Second Annual',
};

const getExams = cached(async () => {
  const { $ } = await openPage(BASE);
  const opts = (name) => $(`select[name="${name}"] option`).map((_, o) => ({
    value: $(o).attr('value'), text: $(o).text().trim(), selected: $(o).attr('selected') !== undefined,
  })).get();
  const classes = opts('ddl_examtype').filter((c) => NAMES[c.value]);
  const years = opts('ddl_year').slice(0, 3);
  if (!classes.length || !years.length) throw new Error('BISE Rawalpindi result form not found (the site may have changed)');
  const list = [];
  for (const y of years) {
    // the board preselects the result it announced last, so that one goes first
    for (const c of [...classes].sort((a, z) => z.selected - a.selected)) {
      list.push({ id: `${c.value}|${y.value}`, label: `${NAMES[c.value]} ${y.value}` });
    }
  }
  return list;
});

async function lookup({ exam, rollNo }) {
  const [cls, year] = (exam || (await getExams())[0].id).split('|');
  if (!/^\d{1,6}$/.test(rollNo)) return notFound('biserwp', exam, rollNo);
  const url = `${BASE}Result_Detail?p=${rollNo}&q=${encodeURIComponent(cls)}&r=${encodeURIComponent(year)}`;
  const html = await (await submit(url, {})).text();
  if (/No record found/i.test(html)) return notFound('biserwp', exam, rollNo);

  // the page nests its tables, so rows are read from the innermost ones only
  const $ = cheerio.load(html);
  const rows = [];
  $('tr').each((_, tr) => {
    if ($(tr).find('table').length) return;
    const cells = $(tr).children('td,th').map((_, c) => $(c).text().replace(/\s+/g, ' ').trim()).get();
    if (cells.some(Boolean)) rows.push(cells);
  });
  const fields = {};
  const marks = [];
  for (const cells of rows) {
    if (cells.length === 2 && !/office use/i.test(cells[0])) fields[cells[0].replace(/:$/, '')] = cells[1];
    else if (cells.length > 2) marks.push(cells);
  }
  if (!fields['STUDENT NAME']) return notFound('biserwp', exam, rollNo);
  return {
    status: 'found', board: 'biserwp', exam, rollNo,
    student: { rollNo, name: fields['STUDENT NAME'], obtainedMarks: fields['GRAND TOTAL'] || null, status: fields.STATUS || null },
    fields,
    tables: marks.length > 1 ? [marks] : [],
    rawHtml: cleanHtml(html),
  };
}

module.exports = { exams, getExams, lookup };
