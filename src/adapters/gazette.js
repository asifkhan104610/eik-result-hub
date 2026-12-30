// Shared helpers for boards that publish results as gazette PDFs
// (BIEK, BSEK). Format in these PDFs: ROLLNO(MARKS) or ROLLNO(MARKS+ GRACE)
const pdfParse = require('pdf-parse');
const { UA } = require('./utils');

const pdfCache = new Map(); // url -> { at, text }
const PDF_TTL = 12 * 60 * 60 * 1000;

// pdf-parse's default text extraction reads these multi-column gazette grids out of
// visual order, so headers ("6 Papers") and the roll rows beneath them get interleaved
// wrongly. We render each page by sorting the text items top-to-bottom then left-to-right
// (their real reading order), which keeps every "N Papers" header directly above its rows.
function renderPageInOrder(pageData) {
  return pageData
    .getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false })
    .then((tc) => {
      const items = tc.items
        .filter((it) => it.str && it.str.trim() !== '')
        .map((it) => ({ x: it.transform[4], y: it.transform[5], s: it.str }));
      items.sort((a, b) => b.y - a.y || a.x - b.x); // top first, then left
      const lines = [];
      let cur = null;
      for (const it of items) {
        if (!cur || Math.abs(it.y - cur.y) > 3) {
          cur = { y: it.y, parts: [] };
          lines.push(cur);
        }
        cur.parts.push(it);
      }
      return lines
        .map((ln) => ln.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' '))
        .join('\n');
    });
}

async function parsePdf(buf) {
  return normalizeGazette((await pdfParse(buf, { pagerender: renderPageInOrder })).text);
}

async function getPdfText(url) {
  const hit = pdfCache.get(url);
  if (hit && Date.now() - hit.at < PDF_TTL) return hit.text;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: controller.signal });
    if (!res.ok) throw new Error(`Could not download gazette PDF (HTTP ${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    const text = await parsePdf(buf);
    pdfCache.set(url, { at: Date.now(), text });
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// Small groups (Home Economics, Special Candidates) come typed differently:
// "496 005 (350)" for the number and "SIX PAPERS:" for the heading.
const NUMBER_WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN'];
function normalizeGazette(text) {
  return text
    .replace(/(?<![\d-])(\d{2,3}) (\d{3})(?=\s*\(\s*\d)/g, '$1$2')
    .replace(new RegExp(`^[^\\S\\n]*(${NUMBER_WORDS.join('|')})\\s+PAPERS?\\b`, 'gim'), (_, w) => `${NUMBER_WORDS.indexOf(w.toUpperCase()) + 1} Papers`);
}

// At its end a gazette lists the numbers whose result is held, by reason
function heldReason(text, rollNo) {
  const start = text.search(/unfair\s+means\s+are|WITH\s*-?\s*HELD\s+for|Withheld\/UMean/i);
  if (start < 0) return null;
  const at = text.slice(start).search(new RegExp('(?<!\\d)' + rollNo + '(?!\\d)(?!\\s*\\()'));
  if (at < 0) return null;
  let reason = null;
  for (const m of text.slice(start, start + at).matchAll(/unfair\s+means\s+are|WITH\s*-?\s*HELD\s+for\s+want\s+of\s+([^\n.]+)|Withheld\/UMean/gi)) {
    if (m[1]) reason = `Marks sheet withheld: ${m[1].replace(/\s+/g, ' ').trim()} is missing. Contact the board.`;
    else if (/^unfair/i.test(m[0])) reason = 'The board will declare this result later, after deciding the case. Contact the board.';
    else reason = 'This result is withheld by the board. Contact the board.';
  }
  return reason;
}

// Searches a gazette's text for a roll number; returns a normalized result
function searchGazette({ text, board, exam, rollNo, gazetteName }) {
  // ROLLNO(MARKS), ROLLNO(MARKS+ GRACE), ROLLNO(MARKS^ N)
  // (a longer roll number that merely ends in these digits is someone else)
  const re = new RegExp('(?<!\\d)' + rollNo + '\\s*\\(\\s*(\\d+)(?:\\s*/\\s*(\\d+))?\\s*(?:([+^])\\s*(\\d+))?\\s*\\)');
  // capture groups: marks, "out of" (only some special cases), +/^, extra marks
  const m = re.exec(text);

  const held = heldReason(text, rollNo);

  // "Papers-cleared" gazettes (BIEK Part-I / Class XI, and some annual gazettes):
  // candidates are grouped under "6 Papers" / "5 Papers" / … / "1 Paper" headers, where
  // the number is HOW MANY PAPERS the candidate CLEARED. Being listed is NOT a full pass —
  // only clearing ALL papers is a pass; the rest cleared only part and must reappear in the
  // remaining papers. (Previously everyone with marks was shown as "PASS — listed", which
  // wrongly passed every partial candidate.)
  const paperHeaders = [];
  {
    const hre = /(?:^|\n)[^\S\n]*(\d{1,2})\s*Papers?\b/gi;
    let hm;
    while ((hm = hre.exec(text)) !== null) paperHeaders.push({ index: hm.index, n: parseInt(hm[1], 10) });
  }
  const papersFormat = paperHeaders.length >= 2;

  if (m && papersFormat) {
    const base = parseInt(m[1], 10);
    const extra = m[4] ? parseInt(m[4], 10) : 0;
    const total = m[3] === '+' ? base + extra : base;
    const marksLabel = m[3] === '+' ? `${base} + ${extra} (grace) = ${total}` : String(total);

    const maxPapers = Math.max(...paperHeaders.map((h) => h.n));
    let cleared = maxPapers; // nearest "N Papers" header before this roll = papers cleared
    for (const h of paperHeaders) {
      if (h.index <= m.index) cleared = h.n;
      else break;
    }
    const failed = Math.max(0, maxPapers - cleared);
    const fullPass = cleared >= maxPapers;
    const result = fullPass
      ? `PASS — promoted (cleared all ${maxPapers} papers)`
      : `NOT PROMOTED — cleared only ${cleared} of ${maxPapers} papers; must reappear in ${failed} paper${failed === 1 ? '' : 's'}`;

    return {
      status: 'found',
      board,
      exam,
      rollNo,
      student: {
        rollNo,
        obtainedMarks: String(total),
        status: fullPass ? 'PASS (promoted)' : `FAIL — cleared ${cleared} of ${maxPapers} papers`,
      },
      fields: {
        'Roll No': rollNo,
        Marks: marksLabel,
        'Papers cleared': `${cleared} of ${maxPapers}`,
        Result: result,
        Gazette: gazetteName,
      },
      tables: [],
      rawHtml: null,
    };
  }

  if (m) {
    const base = parseInt(m[1], 10);
    const extra = m[4] ? parseInt(m[4], 10) : 0;
    const total = m[3] === '+' ? base + extra : base;
    const marksLabel = m[3] === '+' ? `${base} + ${extra} (grace) = ${total}` : m[2] ? `${base} out of ${m[2]}` : String(base);
    return {
      status: 'found',
      board,
      exam,
      rollNo,
      student: { rollNo, obtainedMarks: String(total), ...(m[2] ? { totalMarks: m[2] } : {}), status: 'PASS (listed in gazette)' },
      fields: {
        'Roll No': rollNo,
        Marks: marksLabel,
        Result: 'PASS — listed in gazette',
        ...(held ? { Note: held } : {}),
        Gazette: gazetteName,
      },
      tables: [],
      rawHtml: null,
    };
  }

  // Roll number mentioned without marks (withheld/UFM lists etc.)
  if (new RegExp('\\b' + rollNo + '\\b').test(text)) {
    return {
      status: 'found',
      mentionOnly: true,
      board,
      exam,
      rollNo,
      student: { rollNo, status: 'Mentioned in gazette without marks (possibly withheld/UFM)' },
      fields: {
        'Roll No': rollNo,
        Note: held || 'Mentioned in gazette but no marks listed — contact the board',
        Gazette: gazetteName,
      },
      tables: [],
      rawHtml: null,
    };
  }

  return {
    status: 'notfound',
    board,
    exam,
    rollNo,
    note: 'Roll number not found in this gazette — the group may be wrong, or the candidate is not in the pass list',
  };
}

// Known group-name abbreviations used in gazette filenames
const ABBREV = {
  HE: 'Home Economics',
  SG: 'Science General',
  HG: 'Humanities General',
};

const EXAM_WORDS = new Set([
  'HSC', 'HSSC', 'SSC', 'PART', 'I', 'II', 'IX', 'X', 'XI', 'XII',
  'ANNUAL', 'SUPPLEMENTARY', 'SUPPLY', 'SPECIAL', 'CLASS', 'EXAM', 'EXAMINATION',
]);

const KEEP_UPPER = new Set(['HSC', 'HSSC', 'SSC', 'I', 'II', 'IX', 'X', 'XI', 'XII']);

function titleToken(t) {
  if (KEEP_UPPER.has(t)) return t;
  return t.charAt(0) + t.slice(1).toLowerCase();
}

// Turns a gazette filename into a friendly label,
// e.g. "general_gazette_2026.pdf" -> "General Group Result 2026",
// "RESULT-GAZZETTE-PRE-ENGINEERING-HSC-PART-II-SUPPLEMENTARY-2025.pdf"
//   -> "Pre-Engineering — HSC Part-II Supplementary 2025"
function prettyName(relPath) {
  const raw = decodeURIComponent(relPath.split('/').pop() || relPath)
    .replace(/\.pdf$/i, '')
    .replace(/[-_.]+/g, ' ')
    .replace(/\b(result|gaz+z*et+e*s?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return relPath.toUpperCase();

  const tokens = raw.toUpperCase().split(' ');
  let year = null;
  const groupTokens = [];
  const examTokens = [];
  for (const t of tokens) {
    if (/^(19|20)\d{2}$/.test(t)) year = t;
    else if (EXAM_WORDS.has(t)) examTokens.push(t);
    else groupTokens.push(ABBREV[t] || titleToken(t));
  }

  // merge PART I / PART II into Part-I / Part-II
  const exam = examTokens
    .map(titleToken)
    .join(' ')
    .replace(/\bPart (I{1,2})\b/g, 'Part-$1');

  let group = groupTokens.join(' ').replace(/\bPre (Engineering|Medical)\b/gi, 'Pre-$1');

  if (!exam) {
    // plain "<group> <year>" gazette (e.g. BSEK) -> "<Group> Group Result <year>"
    const label = [group, group && !/group/i.test(group) ? 'Group' : '', 'Result', year]
      .filter(Boolean)
      .join(' ');
    return label.trim();
  }
  return [group, group ? '—' : '', exam, year].filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

const idFor = (relPath) => Buffer.from(relPath).toString('base64url');
const pathFor = (id) => Buffer.from(id, 'base64url').toString();

// Students rarely know which gazette holds their number, so every stored one is
// searched. The same number can belong to different exams, so all hits return.
function searchAll({ board, rollNo, list, textOf }) {
  const hits = [];
  const mentions = [];
  for (const g of list) {
    const text = textOf(g.id);
    if (!text) continue;
    const r = searchGazette({ text, board, exam: g.id, rollNo, gazetteName: g.label });
    if (r.status === 'found') (r.mentionOnly ? mentions : hits).push(r);
  }
  const found = hits.length ? hits : mentions;
  if (!found.length) {
    return {
      status: 'notfound', board, exam: 'auto', rollNo,
      note: `Searched all ${list.length} result gazettes of this board. Gazettes mostly list candidates who passed, so a missing number can mean the candidate did not pass, or the result is not announced yet.`,
    };
  }
  return { ...found[0], more: found.slice(1) };
}

module.exports = { parsePdf, normalizeGazette, searchAll, getPdfText, searchGazette, prettyName, idFor, pathFor };
