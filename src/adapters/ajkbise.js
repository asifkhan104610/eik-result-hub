// AJK BISE Mirpur — separate small apps per class, each answering with JSON.
const { openPage, submit, notFound, cached, AJAX } = require('./common');

const APPS = {
  'hssc-ii': { url: 'https://hsscresult.ajkbise.net/HSSC-II/', method: 'GET', name: '12th Class (HSSC-II)' },
  'ssc-ii': { url: 'https://sscresult.ajkbise.net/SSC-II/', method: 'POST', name: '10th Class (SSC-II)' },
};
const exams = Object.entries(APPS).map(([id, a]) => ({ id, label: `${a.name} — Latest Announced Result` }));

const getExams = cached(async () => Promise.all(Object.entries(APPS).map(async ([id, a]) => {
  try {
    const { $ } = await openPage(a.url + 'index.php');
    // "Online Result – HSSC 1ST Annual 2026"
    const m = $('body').text().match(/(1st|2nd)\s+Annual\s+((?:19|20)\d{2})/i);
    if (m) return { id, label: `${a.name} — ${m[1].toLowerCase()} Annual ${m[2]}` };
  } catch { /* fall through to the generic name */ }
  return exams.find((e) => e.id === id);
})));

const t = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());

async function lookup({ exam, rollNo }) {
  const app = APPS[exam || 'hssc-ii'];
  if (!app) throw new Error('Unknown exam for AJK Board');
  const page = { url: app.url + 'index.php' };
  const res = app.method === 'POST'
    ? await submit(app.url + 'ajax_data.php', { page, headers: AJAX, body: { rollno: rollNo } })
    : await submit(`${app.url}ajax_data.php?rollno=${encodeURIComponent(rollNo)}`, { page, headers: AJAX });
  const r = (await res.json()).Results;
  if (!r || !t(r.NAME)) return notFound('ajkbise', exam, rollNo);

  // subject name keys and marks keys use different numbering: name -> marks
  const table = [['Subject', 'Marks', 'Result', 'Remarks']];
  const seen = new Set();
  for (const [nameKey, s] of [['SUB21', 'S1'], ['SUB22', 'S2'], ['SUB3', 'S3'], ['SUB3', 'SUB3'], ['SUB23', 'S3P'], ['SUB23', 'SUB23'], ['SUB24', 'S4'], ['SUB25', 'S5'], ['SUB26', 'S6'], ['SUB27', 'S7'], ['SUB28', 'S8']]) {
    const name = t(r[`${nameKey}_NAME`]);
    if (!name || seen.has(nameKey) || !t(r[`${s}_OBT`])) continue;
    seen.add(nameKey);
    table.push([name, t(r[`${s}_OBT`]), t(r[`${s}_PASS`]), t(r[`${s}_REMARKS`])]);
  }
  const fields = {
    'Roll No': t(r.ROLL_NO) || rollNo, Name: t(r.NAME), 'Father Name': t(r.FNAME), Group: t(r.GROUP_NAME),
    Institution: t(r.INS_NAME), 'Obtained Marks': t(r.TOTAL_OBT), 'Total Marks': t(r.TOTAL_MARKS), Result: t(r.RESULT),
  };
  for (const k of Object.keys(fields)) if (!fields[k]) delete fields[k];
  return {
    status: 'found', board: 'ajkbise', exam, rollNo,
    student: {
      rollNo, name: fields.Name, fatherName: fields['Father Name'], group: fields.Group, institute: fields.Institution,
      obtainedMarks: fields['Obtained Marks'], totalMarks: fields['Total Marks'], status: fields.Result,
    },
    fields, tables: table.length > 1 ? [table] : [], rawHtml: null,
  };
}

module.exports = { exams, getExams, lookup };
