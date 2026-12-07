const test = require('node:test');
const assert = require('node:assert/strict');
global.StillroomThreads = require('../src/threads.js');
global.StillroomCalendar = require('../src/calendar.js');
const notebook = require('../src/notebook.js');
const vault = require('../src/vault.js');

const make = (id, date, body, mood = '', tags = []) => ({ id, date, title: id, body, mood, tags });
const rows = [
  make('basil', '2026-11-19', 'I met Maya and bought basil.', 'quiet', ['plants']),
  make('rain', '2026-11-20', 'I called Mom in the rain.', 'tender', ['family']),
  { ...make('tea', '2026-11-20', 'Tea with Maya.', 'bright', ['family']), people: ['Maya', 'Nisha'] },
  make('walk', '2026-10-01', 'I walked by myself.')
];

test('insights treat calendar days independently from entry count, and do not infer an unlogged mood', () => {
  const result = notebook.insights(rows, '2026-11-21', 7);
  assert.equal(result.range, 3);
  assert.equal(result.entries, 4);
  assert.equal(result.streak, 2);
  assert.equal(result.average, 4);
  assert.deepEqual(result.trend.map(p => [p.date, p.score, p.count]), [['2026-11-19', 3, 1], ['2026-11-20', 4.5, 2]]);
  assert.deepEqual(result.tags, [['family', 2], ['plants', 1]]);
  assert.equal(result.moodCounts.get('meh'), 1);
  assert.equal(result.moodCounts.get('good'), 1);
  assert.equal(result.moodCounts.get('great'), 1);
  assert.equal(notebook.insights([], '2026-11-21', 90).average, null);
  assert.equal(notebook.insights([make('early', '1900-01-01', 'First')], '1900-01-01', 7).streak, 1);
});

test('legacy moods map to the five current labels without changing the entry text', () => {
  for (const [old, next] of [['bright', 'great'], ['tender', 'good'], ['quiet', 'meh'], ['restless', 'bad'], ['heavy', 'awful']]) {
    const result = StillroomThreads.validateEntry({ ...rows[0], mood: old });
    assert.equal(result.mood, next);
    assert.equal(result.body, rows[0].body);
  }
  assert.deepEqual(StillroomThreads.moodOptions, ['great', 'good', 'meh', 'bad', 'awful']);
  assert.throws(() => StillroomThreads.validateEntry({ ...rows[0], mood: 'excellent' }), /listed mood/);
});

test('people and journal chat use named entries and local date and topic matching', () => {
  assert.deepEqual(notebook.people(rows).map(item => [item.name, item.entries.length]), [['Maya', 2], ['Mom', 1], ['Nisha', 1]]);
  assert.deepEqual(notebook.recall(rows, 'When did I call Mom?', '2026-11-21').map(entry => entry.id), ['rain']);
  assert.deepEqual(notebook.recall(rows, 'What happened yesterday?', '2026-11-21').map(entry => entry.id), ['rain', 'tea']);
  assert.deepEqual(notebook.recall(rows, 'plants 2026-11-19', '2026-11-21').map(entry => entry.id), ['basil']);
  assert.deepEqual(notebook.recall(rows, 'Did I see a unicorn?', '2026-11-21'), []);
  assert.equal(notebook.quickTitle('  Rain today. I got soaked.  '), 'Rain today');
});

test('vault settings and named people survive encryption and recovery', async () => {
  const pass = 'fictional local passcode';
  const { session } = await vault.create(pass);
  vault.prepareAccount(session);
  session.settings = { displayName: ' Pihu ', reminder: '08:35' };
  const raw = await vault.seal(session, rows);
  assert.ok(!raw.includes('08:35') && !raw.includes('Pihu'));
  const opened = await vault.open(raw, pass);
  assert.deepEqual(opened.session.settings, { displayName: 'Pihu', reminder: '08:35' });
  assert.deepEqual(opened.data[2].people, ['Maya', 'Nisha']);
  const backup = await vault.enableRecovery(raw, pass);
  const reset = await vault.recover(backup.raw, backup.code, 'new fictional passcode');
  assert.deepEqual(reset.session.settings, { displayName: 'Pihu', reminder: '08:35' });
  assert.equal(StillroomThreads.validateEntry({ ...rows[0], people: ['Aziz', 'AZIZ'] }).people.length, 1);
  assert.equal(vault.settings({ reminder: '25:80' }).reminder, '');
});
