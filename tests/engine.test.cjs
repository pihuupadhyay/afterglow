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

test('recovery migrates a legacy vault, preserves later entries, and replaces the passphrase', async () => {
  const oldPass = 'my very first passphrase', newPass = 'a better replacement passphrase';
  const { session } = await vault.create(oldPass);
  const legacy = await vault.seal(session, [entry('a', 'Early entry')]);
  assert.equal(vault.hasRecovery(legacy), false);
  await assert.rejects(vault.recover(legacy, 'x'.repeat(43), newPass), /not set up/);
  const updated = await vault.enableRecovery(legacy, oldPass);
  assert.match(updated.code, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(vault.hasRecovery(updated.raw), true);
  assert.ok(!updated.raw.includes(updated.code));
  const later = [entry('a', 'Early entry'), entry('b', 'Written after setting up recovery')];
  const newest = await vault.seal((await vault.open(updated.raw, oldPass)).session, later);
  assert.notEqual(JSON.parse(updated.raw).iv, JSON.parse(newest).iv);
  const wrongKey = (updated.code[0] === 'A' ? 'B' : 'A') + updated.code.slice(1);
  await assert.rejects(vault.recover(newest, wrongKey, newPass), /Could not recover/);
  const reset = await vault.recover(newest, updated.code, newPass);
  assert.deepEqual(reset.data, later);
  await assert.rejects(vault.open(reset.raw, oldPass), /Could not unlock/);
  assert.deepEqual((await vault.open(reset.raw, newPass)).data, later);
  const rotated = await vault.enableRecovery(reset.raw, newPass);
  await assert.rejects(vault.recover(rotated.raw, updated.code, oldPass), /Could not recover/);
  assert.deepEqual((await vault.recover(rotated.raw, rotated.code, oldPass)).data, later);
});

test('a local username and sealed cloud identity survive sign-in and recovery', async () => {
  const passcode = 'a long local passcode';
  const { session } = await vault.create(passcode);
  const profile = vault.username('  Pihu_Notes  ');
  assert.equal(profile, 'pihu_notes');
  assert.throws(() => vault.username('me@somewhere.test'), /3–24/);
  const account = vault.prepareAccount(session);
  assert.match(account.id, /^[a-f0-9]{32}$/);
  assert.equal(account.secret.length, 43);
  const raw = vault.withProfile(await vault.seal(session, [entry('a', 'Notebook sample')]), profile);
  assert.equal(vault.profile(raw), profile);
  assert.ok(!raw.includes(account.secret) && !raw.includes(account.id) && !raw.includes('Notebook sample'));
  const opened = await vault.open(raw, passcode);
  assert.deepEqual(opened.session.account, account);
  assert.equal(opened.profile, profile);
  const recovery = await vault.enableRecovery(raw, passcode);
  const reset = await vault.recover(vault.withProfile(recovery.raw, profile), recovery.code, 'new local passcode');
  assert.deepEqual(reset.session.account, account);
  assert.equal(reset.profile, profile);
});
