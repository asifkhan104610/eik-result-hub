// BISE Swat (Saidu Sharif) — bisess.edu.pk result section, a JSON lookup.
// The board's answer also carries the date of birth and internal codes; only
// what a result card shows is passed on.
const { openPage, submit, notFound, AJAX } = require('./common');

const PAGE = 'https://bisess.edu.pk/site/home/results-section';
const API = 'https://bisess.edu.pk/site/home/load_std_info_for_e_dmc_verification';

const TYPES = [
  ['M', '1', '10th Class (SSC-II) — Annual-I'], ['M', '3', '9th Class (SSC-I) — Annual-I'],
  ['I', '2', '12th Class (HSSC-II) — Annual-I'], ['I', '1', '11th Class (HSSC-I) — Annual-I'],
  ['M', '2', '10th Class (SSC-II) — Annual-II'], ['M', '5', '9th Class (SSC-I) — Annual-II'],
  ['I', '3', '12th Class (HSSC-II) — Annual-II'], ['I', '4', '11th Class (HSSC-I) — Annual-II'],
];

function list() {
  const y = new Date().getFullYear();
  return [y, y - 1, y - 2].flatMap((year) => TYPES.map(([c, e, name]) => ({ id: `${c}|${e}|${year}`, label: `${name} ${year}` })));
}
const getExams = async () => { await openPage(PAGE); return list(); };

async function lookup({ exam, rollNo }) {
  const [CLASS, EXAM_CODE, YEAR_] = (exam || list()[0].id).split('|');
  const res = await submit(API, { page: { url: PAGE }, headers: AJAX, body: { YEAR_, ROLL_NO: rollNo, EXAM_CODE, CLASS } });
  const j = await res.json();
  if (!j.status || !j.data || !j.data.NAME) return notFound('biseswat', exam, rollNo);

  const d = j.data;
  const subjects = Array.isArray(d.subject_list) ? d.subject_list : [];
  const parts = CLASS === 'M' ? ['9th', '10th'] : ['11th', '12th'];
  const has = (p) => subjects.some((s) => s[`THEORY_MARKS_OBT_${p}`] != null);
  const shown = parts.filter(has);
  const cell = (s, p) => {
    const th = s[`THEORY_MARKS_OBT_${p}`];
    if (th == null) return '';
    const pr = Number(s[`PRACT_MARKS_OBT_${p}`]);
    return pr ? `${th} + ${pr} (practical)` : String(th);
  };
  const table = [
    ['Subject', ...shown.map((p) => `${p} marks`), 'Obtained', 'Total'],
    ...subjects.map((s) => [s.SUBJECT_NAME, ...shown.map((p) => cell(s, p)), s.TOTAL_MARKS_OBT, s.TOTAL_MARKS].map((v) => (v == null ? '' : String(v)))),
  ];
  const student = {
    rollNo, name: d.NAME, fatherName: d.FATHER_NAME, institute: d.SCHOOL_NAME,
    obtainedMarks: d.MARKS, totalMarks: d.TOTAL_MARKS, grade: d.GRADE, status: d.REMARKS,
  };
  const fields = {
    'Roll No': rollNo, Name: d.NAME, 'Father Name': d.FATHER_NAME, School: d.SCHOOL_NAME,
    'Obtained Marks': d.MARKS, 'Total Marks': d.TOTAL_MARKS, Grade: d.GRADE, Remarks: d.REMARKS,
  };
  for (const k of Object.keys(fields)) if (fields[k] == null || fields[k] === '') delete fields[k];
  return { status: 'found', board: 'biseswat', exam, rollNo, student, fields, tables: subjects.length ? [table] : [], rawHtml: null };
}

module.exports = { exams: list(), getExams, lookup };
