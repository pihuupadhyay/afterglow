const test = require('node:test');
const assert = require('node:assert/strict');
const threads = require('../src/threads.js');
const vault = require('../src/vault.js');

const entry = (id, body, tags = []) =>
  ({ id, date: '2026-11-08', title: `Entry ${id}`, body, mood: '', tags });

test('finding earlier pages is accent-insensitive and requires every term', () => {
  const rows = [entry('a', 'Walk by the café', ['rain']), { ...entry('b', 'No café here'), date: '2026-11-09' }];
  assert.deepEqual(threads.browse(rows, 'CAFE rain').map(item => item.id), ['a']);
  assert.deepEqual(threads.browse(rows).map(item => item.id), ['b', 'a']);
  assert.deepEqual(threads.readTags(' café , CAFE, late  evening, '), ['cafe', 'late evening']);
});

test('related pages prioritize tag overlap, require two word matches without a tag, and explain why', () => {
  const rows = [entry('a', 'Lemon beside window.', ['kitchen', 'family']),
    entry('b', 'Cake all gone.', ['kitchen', 'family']),
    entry('c', 'Lemon window at dusk.'),
    entry('d', 'Lemon under tarp.'),
    entry('e', 'Scooter chain.')];
  const index = threads.build(rows);
  const hits = index.related('a');
  assert.deepEqual(hits.map(item => item.entry.id), ['b', 'c']);
  assert.deepEqual(hits[0].tags, ['kitchen', 'family']);
  assert.deepEqual(hits[1].words, ['window', 'lemon']);
  assert.deepEqual(index.topics, [{ tag: 'family', count: 2 }, { tag: 'kitchen', count: 2 }]);
  assert.deepEqual(index.related('missing'), []);
});

test('entry validation rejects impossible dates, empty entries, and duplicate IDs', () => {
  const row = entry('a', 'rain on the glass');
  assert.throws(() => threads.validateEntry({ ...row, date: '2026-02-31' }), /valid date/);
  assert.throws(() => threads.validateEntry({ ...row, body: ' ' }), /Write between/);
  assert.throws(() => threads.validateEntries([row, row]), /duplicate/);
  assert.throws(() => threads.readTags('abcdefghijklmnopqrstuvwxyz'), /25 characters/);
});

test('vault encrypts, authenticates, refreshes its nonce and rejects incorrect passphrases', async () => {
  const pass = 'lemon rinds by the window';
  const { session, raw } = await vault.create(pass);
  assert.equal(session.key.extractable, false);
  assert.deepEqual((await vault.open(raw, pass)).data, []);
  const rows = [entry('a', 'Sent the blue cups home.')];
  const backup = await vault.seal(session, rows);
  assert.ok(!backup.includes('blue cups'));
  assert.notEqual(JSON.parse(backup).iv, JSON.parse(raw).iv);
  assert.deepEqual((await vault.open(backup, pass)).data, rows);
  await assert.rejects(vault.open(backup, 'wrong passphrase'), /Could not unlock/);
  const broken = JSON.parse(backup);
  broken.data = (broken.data[0] === 'A' ? 'B' : 'A') + broken.data.slice(1);
  await assert.rejects(vault.open(JSON.stringify(broken), pass), /Could not unlock/);
  await assert.rejects(vault.open('{"version":2}', pass), /not a supported/);
  await assert.rejects(vault.create('too short'), /12 characters/);
});
