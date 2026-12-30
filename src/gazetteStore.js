// Our own copy of the Karachi gazettes, as plain text.
//
// The PDFs are parsed once and kept in data/gazettes, so a lookup never waits
// for the board's server and keeps working when that server is down. A copy is
// shipped with the app; scripts/build-gazettes.js refreshes it.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data', 'gazettes');
const MANIFEST = path.join(DIR, 'manifest.json');

let manifest = {};
let texts = new Map(); // file -> text

function reload() {
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    texts = new Map();
  } catch {
    // no copy yet, or it is being written — keep what is already loaded
  }
}
reload();

const exams = (board) => (manifest[board] || []).map(({ id, label, announced, uploaded, exam }) => ({ id, label, announced, uploaded, exam }));

function text(board, id) {
  const entry = (manifest[board] || []).find((e) => e.id === id);
  if (!entry) return null;
  if (!texts.has(entry.file)) {
    try {
      texts.set(entry.file, fs.readFileSync(path.join(DIR, entry.file), 'utf8'));
    } catch {
      return null;
    }
  }
  return texts.get(entry.file);
}

module.exports = { DIR, MANIFEST, reload, exams, text };
