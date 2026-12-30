// Keeps every board's exam list ready in memory and checks each board in the
// background, so the page opens at once and a broken board is noticed early.
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { BOARDS } = require('./boards');
const adapters = require('./adapters');
const store = require('./gazetteStore');

const SEED = path.join(__dirname, '..', 'data', 'exams.json');
const EVERY = 10 * 60 * 1000;
const state = {}; // id -> { exams, ok, error, checkedAt, failures, offline }

let seed = {};
try { seed = JSON.parse(fs.readFileSync(SEED, 'utf8')); } catch { /* first run */ }
for (const id of Object.keys(adapters)) {
  state[id] = { exams: seed[id] || adapters[id].exams || [], ok: null, error: null, checkedAt: null, failures: 0, offline: false };
}

const withTimeout = (p, ms) => {
  let t;
  return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timed out')), ms); })]).finally(() => clearTimeout(t));
};

// 403 means the board's site turns this server away (some only answer inside
// Pakistan). Students can still open that site themselves, so the app sends them there.
const isBlock = (msg) => /HTTP 403/.test(msg || '');
const blocked = (s) => Boolean(s) && (isBlock(s.error) || s.lookupBlockedUntil > Date.now());

function lookupFailed(id, err) {
  state[id].lookupError = `${new Date().toISOString()} ${err.message}`;
  if (isBlock(err.message)) state[id].lookupBlockedUntil = Date.now() + 6 * 60 * 60 * 1000;
}

async function check(id) {
  const a = adapters[id];
  const s = state[id];
  try {
    // for the Karachi boards the live page is checked too, not just our copy
    const load = a.getLiveExams || a.getExams || (async () => a.exams);
    const live = await withTimeout(load(), 60000);
    const exams = a.getLiveExams ? await a.getExams() : live;
    if (exams.length) s.exams = exams;
    Object.assign(s, { ok: true, error: null, failures: 0, offline: false });
    if (a.isOpen) s.offline = !(await withTimeout(a.isOpen(), 40000));
  } catch (e) {
    s.failures++;
    Object.assign(s, { ok: false, error: e.message });
  }
  s.checkedAt = new Date().toISOString();
}

async function checkAll() {
  const ids = Object.keys(adapters);
  // a few at a time: gentle on the boards and on this small server
  await Promise.all([0, 1, 2, 3].map(async () => { while (ids.length) await check(ids.shift()); }));
}

function refreshGazettes() {
  const child = fork(path.join(__dirname, '..', 'scripts', 'build-gazettes.js'), { stdio: ['ignore', 'inherit', 'ignore', 'ipc'] });
  child.on('error', (e) => console.error('gazette refresh:', e.message));
  child.on('exit', () => store.reload());
}

function start() {
  const loop = (fn, ms) => { const run = () => Promise.resolve(fn()).catch((e) => console.error(e.message)); run(); setInterval(run, ms); };
  loop(checkAll, EVERY);
  loop(refreshGazettes, 30 * 60 * 1000);
}

function boards() {
  return BOARDS.map((b) => {
    const a = adapters[b.id];
    const s = state[b.id];
    return {
      id: b.id, name: b.name, province: b.province, website: b.website, resultUrl: b.resultUrl,
      supported: Boolean(a) && !blocked(s), needsCaptcha: Boolean(a && a.needsCaptcha), autoSearch: Boolean(a && a.autoSearch),
      // one failed check is often just a slow moment; our own copies never go down
      down: Boolean(s && s.failures >= 2 && !a.autoSearch), offline: Boolean(s && s.offline),
      exams: s ? s.exams : [], note: b.note || null, sms: b.sms || null, blocked: blocked(s),
    };
  });
}

function health() {
  const list = Object.entries(state).map(([id, s]) => ({ id, ok: s.ok, offline: s.offline, failures: s.failures, error: s.error, blocked: blocked(s), lookupError: s.lookupError || null, exams: s.exams.length, checkedAt: s.checkedAt }));
  return { broken: list.filter((b) => b.failures >= 3 && !b.blocked).map((b) => b.id), boards: list };
}

const saveSeed = () => fs.writeFileSync(SEED, JSON.stringify(Object.fromEntries(Object.entries(state).map(([id, s]) => [id, s.exams])), null, 1));

module.exports = { start, boards, health, checkAll, saveSeed, state, lookupFailed };
