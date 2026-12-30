#!/usr/bin/env node
// Downloads new or changed Karachi gazettes and stores their text.
// Runs in its own process, because parsing a large PDF blocks for seconds.
//   npm run gazettes
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DIR, MANIFEST } = require('../src/gazetteStore');
const { UA } = require('../src/adapters/utils');
const { parsePdf, pathFor } = require('../src/adapters/gazette');

const SITES = {
  biek: ['https://biek.edu.pk/'],
  bsek: ['https://bsek.edu.pk/', 'https://stagging.bsek.edu.pk/'],
};

async function get(hosts, rel, method) {
  let last;
  for (const h of hosts) {
    try {
      const res = await fetch(new URL(rel, h).href, { method, headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(method === 'HEAD' ? 25000 : 180000) });
      if (res.ok) return res;
      last = new Error(`HTTP ${res.status}`);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch { /* first run */ }
  let changed = 0;

  for (const [board, hosts] of Object.entries(SITES)) {
    let list;
    try {
      list = await require(`../src/adapters/${board}`).getLiveExams();
    } catch (e) {
      console.log(`${board}: ${e.message} — keeping the stored copy`);
      continue;
    }
    const old = new Map((manifest[board] || []).map((e) => [e.id, e]));
    const next = await Promise.all(list.map(async (exam) => {
      const had = old.get(exam.id);
      try {
        const head = await get(hosts, pathFor(exam.id), 'HEAD');
        const version = [head.headers.get('last-modified'), head.headers.get('content-length')].join('|');
        const mod = new Date(head.headers.get('last-modified') || NaN);
        // BSEK re-uploads old files, so its file dates say nothing about the result
        const uploaded = board === 'biek' && !exam.announced && !Number.isNaN(mod.getTime()) ? mod.toISOString().slice(0, 10) : undefined;
        const file = `${board}-${crypto.createHash('md5').update(exam.id).digest('hex').slice(0, 12)}.txt`;
        if (had && had.version === version && fs.existsSync(path.join(DIR, had.file))) return { ...exam, uploaded, version, file: had.file };
        return { ...exam, uploaded, version, file, fetch: true };
      } catch (e) {
        console.log(`${board}: ${exam.label}: ${e.message}`);
        return had || null;
      }
    }));

    // one PDF at a time keeps memory low on the small server
    const done = [];
    for (const e of next.filter(Boolean)) {
      if (e.fetch) {
        delete e.fetch;
        try {
          const res = await get(hosts, pathFor(e.id), 'GET');
          const text = await parsePdf(Buffer.from(await res.arrayBuffer()));
          fs.writeFileSync(path.join(DIR, e.file), text);
          changed++;
          console.log(`${board}: stored ${e.label} (${(text.match(/\d{4,8}\s*\(/g) || []).length} roll numbers)`);
        } catch (err) {
          console.log(`${board}: ${e.label}: ${err.message}`);
          if (old.has(e.id)) done.push(old.get(e.id));
          continue;
        }
      }
      done.push(e);
    }
    // a gazette the board has since removed stays available to students
    for (const e of old.values()) if (!done.some((d) => d.id === e.id)) done.push(e);
    done.sort((a, z) => (z.announced || z.uploaded || '').localeCompare(a.announced || a.uploaded || ''));
    manifest[board] = done;
  }

  // written to the side first, so the server never reads a half-written file
  fs.writeFileSync(MANIFEST + '.tmp', JSON.stringify(manifest, null, 1));
  fs.renameSync(MANIFEST + '.tmp', MANIFEST);
  console.log(`${changed} gazette(s) updated`);
})();
