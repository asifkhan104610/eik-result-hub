// BBISE Quetta — bbise.edu.pk/Result serves the newest exam, and
// result.bbise.edu.pk the earlier ones. Both are plain forms with a token.
const { openPage, submit, formFields, notFound, fromCard, cached } = require('./common');
const cheerio = require('cheerio');
const { htmlToText, extractTables, cleanHtml } = require('./utils');

const NOW = 'https://bbise.edu.pk/Result';
const OLD = 'https://result.bbise.edu.pk/Results/';
const exams = []; // dynamic

const getExams = cached(async () => {
  const list = [];
  const read = ($, sel) => $(sel).map((_, o) => ({ v: $(o).attr('value'), t: $(o).text().trim() })).get();
  try {
    const { $ } = await openPage(NOW);
    const f = 'form[action="/Result/Search"] ';
    const level = $(f + 'input[name=ExamLevel]').attr('value');
    const year = read($, f + 'select[name=Year] option')[0];
    const session = read($, f + 'select[name=Session] option')[0];
    if (level && year && session) {
      for (const p of read($, f + 'select[name=Part] option').reverse()) {
        list.push({ id: `now|${level}|${year.v}|${session.v}|${p.v}`, label: `${p.t} Class (${level}) — ${session.t} ${year.v}` });
      }
    }
  } catch { /* the archive below still works */ }
  const y = new Date().getFullYear();
  for (const year of [y, y - 1]) {
    for (const [level, parts] of [['SSC', ['9th', '10th']], ['HSSC', ['11th', '12th']]]) {
      for (const [s, sName] of [['1', 'Annual'], ['2', 'Supplementary']]) {
        for (const p of [2, 1]) list.push({ id: `old|${level}|${year}|${s}|${p}`, label: `${parts[p - 1]} Class (${level}) — ${sName} ${year}` });
      }
    }
  }
  return list;
});

async function lookup({ exam, rollNo }) {
  const [site, level, Year, Session, Part] = (exam || (await getExams())[0].id).split('|');
  if (!['SSC', 'HSSC'].includes(level)) throw new Error('Unknown exam for BBISE Quetta');
  const now = site === 'now';
  const page = await openPage(now ? NOW : OLD + level);
  const selector = now ? 'form[action="/Result/Search"]' : 'form[action="/Results/Search"]';
  const body = { ...formFields(page.$, selector), RollNo: rollNo, Year, Session, Part };
  if (!body.__RequestVerificationToken) throw new Error('BBISE Quetta result form not found (the site may have changed)');
  const html = await (await submit(new URL(now ? '/Result/Search' : '/Results/Search', page.url).href, { page, body })).text();
  if (/no result (was )?found/i.test(htmlToText(html))) return notFound('bbiseqta', exam, rollNo);

  const old = fromCard({ board: 'bbiseqta', exam, rollNo, html });
  if (old.status === 'found') return old;
  // the new site prints its details as <span>label</span><strong>value</strong>
  const $ = cheerio.load(html);
  const fields = {};
  $('article section div').each((_, d) => {
    const k = $(d).children('span').first().text().trim();
    const v = $(d).children('strong').first().text().replace(/\s+/g, ' ').trim();
    if (k && v && !/^not provided/i.test(v)) fields[k] = v;
  });
  if (!fields.Name) return notFound('bbiseqta', exam, rollNo);
  // "Maximum<br>marks" would otherwise read as one word
  const tables = extractTables(html.replace(/<br\s*\/?>/gi, ' '));
  return {
    status: 'found', board: 'bbiseqta', exam, rollNo,
    student: { rollNo, name: fields.Name, fatherName: fields['Father Name'] || null, obtainedMarks: fields['Total Obtained'] || null, status: fields.Remarks || null },
    fields, tables, rawHtml: cleanHtml($.html($('article').first())),
  };
}

module.exports = { exams, getExams, lookup };
