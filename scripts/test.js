#!/usr/bin/env node
// Offline checks of the gazette reader against known answers:  npm test
const assert = require('assert');
const store = require('../src/gazetteStore');
const { searchAll, searchGazette, normalizeGazette } = require('../src/adapters/gazette');

const find = (rollNo, board = 'biek') => searchAll({ board, rollNo, list: store.exams(board), textOf: (id) => store.text(board, id) });
const all = (r) => [r, ...(r.more || [])].map((x) => `${x.fields.Gazette}: ${x.fields.Marks} ${x.fields.Result}`).join('\n');

assert.match(all(find('700008')), /Pre-Engineering Part-I.*204 NOT PROMOTED — cleared only 4 of 6/);
assert.match(all(find('700002')), /Pre-Engineering Part-I.*PASS — promoted/);
assert.match(all(find('496005')), /Home Economics Part-I.*350 PASS/); // printed as "496 005"
assert.match(all(find('41012')), /354 NOT PROMOTED — cleared only 5 of 6/); // "FIVE PAPERS:"
assert.match(all(find('750032')), /248 out of 600 PASS/); // printed as (248/600)
assert.match(find('382284').fields.Note || '', /withheld/i);
assert.strictEqual(find('901742').more.length, 1); // same number in two exams
assert.strictEqual(find('01742').status, 'notfound'); // the tail of someone else's number
assert.ok(!store.exams('bsek').some((e) => /chromebook/i.test(e.label)));
const t = normalizeGazette('SIX PAPERS:\n41 001 (407)\nFIVE PAPERS:\n41 012 (354)');
assert.strictEqual(searchGazette({ text: t, board: 'x', exam: 'x', rollNo: '41001', gazetteName: 'x' }).student.status, 'PASS (promoted)');
console.log('gazette tests passed');
