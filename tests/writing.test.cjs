const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../src/calendar.js');
const assistant = require('../src/assistant.js');

test('month grid starts Monday and handles leap years and blank cells', () => {
  const leap = calendar.monthGrid('2024-02-29');
  assert.deepEqual(leap.slice(0, 4), [null, null, null, '2024-02-01']);
  assert.equal(leap.filter(Boolean).length, 29);
  assert.equal(leap.length % 7, 0);
  assert.equal(calendar.monthGrid('1900-02-01').filter(Boolean).length, 28);
  assert.equal(calendar.monthGrid('2026-11-01').length, 42);
});

test('month and day navigation preserve local date keys and clamp safely', () => {
  assert.equal(calendar.shiftMonth('2024-01-31', 1), '2024-02-29');
  assert.equal(calendar.shiftMonth('2024-01-31', -1), '2023-12-31');
  assert.equal(calendar.shiftDay('2026-03-08', 1), '2026-03-09');
  assert.equal(calendar.shiftDay('2024-02-29', 1), '2024-03-01');
  assert.equal(calendar.shiftMonth(calendar.MAX, 1), calendar.MAX);
  assert.equal(calendar.shiftDay(calendar.MIN, -1), calendar.MIN);
});

test('calendar buckets multiple entries on the same day instead of overwriting them', () => {
  const first = { id: 'a', date: '2026-11-05' }, second = { id: 'b', date: first.date };
  const third = { id: 'c', date: '2026-11-06' };
  assert.deepEqual([...calendar.indexDays([first, second, third])], [[first.date, [first, second]], [third.date, [third]]]);
});

test('writing assistant validates input and quotes journal text instead of giving it system privileges', () => {
  assert.match(assistant.prepare('start', ''), /\(none\)/);
  assert.match(assistant.prepare('draft', 'A "quote"\nand rain'), /"A \\"quote\\"\\nand rain"/);
  assert.throws(() => assistant.prepare('polish', ' '), /Add a few notes/);
  assert.throws(() => assistant.prepare('draft', 'x'.repeat(2201)), /2,200/);
  assert.throws(() => assistant.prepare('other', ''), /Choose a writing task/);
});

test('rejects Chromium echo responses, even when availability reports that the model is ready', async () => {
  const model = {
    availability: async () => 'available',
    create: async () => ({
      prompt: async input => `On-device model is not available in Chromium, this API is just echoing back the input:\n${input}`,
      destroy() {}
    })
  };
  await assert.rejects(assistant.generate('polish', 'My draft.', { model }), { code: 'MODEL_ECHO' });
  assert.equal(assistant.checkResult('My draft.', assistant.prepare('polish', 'My draft.')), 'My draft.');
});

test('writing assistant opens and destroys a model session and handles unavailable and aborted calls', async () => {
  const events = [];
  const model = {
    availability: async options => { assert.deepEqual(options.expectedOutputs[0].languages, ['en']); return 'downloadable'; },
    async create(options) {
      options.monitor({ addEventListener: (name, fn) => { assert.equal(name, 'downloadprogress'); fn({ loaded: .42 }); } });
      assert.equal(options.initialPrompts[0].role, 'system');
      return { prompt: async text => { events.push(text); return '  Wet streets at dusk. '; }, destroy: () => events.push('closed') };
    }
  };
  assert.equal(await assistant.generate('draft', 'rain', { model, progress: p => events.push(p) }), 'Wet streets at dusk.');
  assert.equal(events[0], 42);
  assert.match(events[1], /Journal material.*"rain"/);
  assert.equal(events[2], 'closed');
  await assert.rejects(assistant.generate('start', '', { model: {} }), /isn’t available/);
  const aborted = AbortSignal.abort();
  await assert.rejects(assistant.generate('start', '', { model, signal: aborted }), { name: 'AbortError' });
});
