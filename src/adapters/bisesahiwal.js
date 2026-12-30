// BISE Sahiwal — bisesahiwal.edu.pk/allresult/ (class + year + session form)
const { openPage, submit, formFields, notFound, cached } = require('./common');
const cheerio = require('cheerio');
const { htmlToText, cleanHtml } = require('./utils');

const PAGE = 'https://bisesahiwal.edu.pk/allresult/';
const exams = []; // dynamic

const NAMES = { 1: '9th Class (SSC-I)', 2: '10th Class (SSC-II)', 3: '11th Class (HSSC-I)', 4: '12th Class (HSSC-II)' };

const getExams = cached(async () => {
  const { $ } = await openPage(PAGE);
  const years = $('select[name=year] option').map((_, o) => $(o).attr('value')).get().filter((y) => /^20\d\d$/.test(y)).slice(0, 3);
  if (!years.length) throw new Error('BISE Sahiwal result form not found (the site may have changed)');
  const list = [];
  for (const y of years) {
    for (const [c, name] of Object.entries(NAMES)) list.push({ id: `${c}|${y}|1`, label: `${name} — First Annual ${y}` });
    list.push({ id: `2|${y}|2`, label: `10th Class (SSC-II) — Second Annual ${y}` });
    list.push({ id: `4|${y}|2`, label: `12th Class (HSSC-II) — Second Annual ${y}` });
  }
  return list;
});

async function lookup({ exam, rollNo }) {
  const [cls, year, sess] = (exam || (await getExams())[0].id).split('|');
  const page = await openPage(PAGE);
  const body = { ...formFields(page.$, 'form[action="route.php"]'), class: cls, year, sess, rno: rollNo, commit: 'GET RESULT' };
  const html = await (await submit(new URL('route.php', PAGE).href, { page, body })).text();
  if (/STATUS\s+NOT\s+FOUND|valid Roll Number/i.test(htmlToText(html))) return notFound('bisesahiwal', exam, rollNo);

  // nested layout tables: only the innermost rows are data
  const $ = cheerio.load(html);
  const rows = $('tr').map((_, tr) => {
    if ($(tr).find('table').length) return null;
    return { cells: $(tr).children('td,th').map((_, c) => $(c).text().replace(/\s+/g, ' ').trim()).get() };
  }).get();
  const fields = { 'Roll No': rollNo };
  const marks = [['Subject', 'Maximum', 'Part I', 'Part II', 'Practical', 'Total']];
  for (const { cells } of rows) {
    if (/^(Name|Father's Name|Institution\/District):$/.test(cells[0]) && cells[1]) fields[cells[0].slice(0, -1)] = cells[1];
    const result = /^Result (\S.*)$/.exec(cells[0] || '');
    if (result && !fields.Result) fields.Result = result[1];
    if (/^\d{1,2}$/.test(cells[0]) && cells.length >= 7 && /[A-Z]{3}/.test(cells[1])) marks.push(cells.slice(1, 7));
    if (cells[1] === 'Total' && /^\d+$/.test(cells[2])) {
      const nums = cells.slice(2).filter((c) => /^\d+$/.test(c));
      fields['Total Marks'] = nums[0];
      if (nums.length > 1) fields['Obtained Marks'] = nums[nums.length - 1];
      const g = cells.indexOf('GRADE');
      if (g > 0 && cells[g + 1]) fields.Grade = cells[g + 1];
    }
  }
  if (!fields.Name) return notFound('bisesahiwal', exam, rollNo);
  return {
    status: 'found', board: 'bisesahiwal', exam, rollNo,
    student: {
      rollNo, name: fields.Name, fatherName: fields["Father's Name"] || null, institute: fields['Institution/District'] || null,
      obtainedMarks: fields['Obtained Marks'] || null, totalMarks: fields['Total Marks'] || null, grade: fields.Grade || null, status: fields.Result || null,
    },
    fields, tables: marks.length > 1 ? [marks] : [], rawHtml: cleanHtml(html),
  };
}

module.exports = { exams, getExams, lookup };
