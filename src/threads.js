'use strict';

const StillroomThreads = (() => {
  const moodOptions = Object.freeze(['great', 'good', 'meh', 'bad', 'awful']);
  const moods = new Set(['', ...moodOptions]);
  const legacyMoods = new Map([['bright', 'great'], ['tender', 'good'], ['quiet', 'meh'], ['restless', 'bad'], ['heavy', 'awful']]);
  const normalizeMood = value => legacyMoods.get(value) ?? value;
  const stop = new Set('about after again also along another around away back because before being both could down each entry even every first from have here into journal just like little made make many more most much myself need never next note notes only other over page pages really same should some something still than that their them then there these they thing think this those through time today together under until very want were what when where which while will with without work would your'.split(' '));
  const fold = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const tokens = text => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

  function readTags(text) {
    const tags = [...new Set(text.split(',').map(tag => fold(tag.trim()).replace(/\s+/g, ' ')).filter(Boolean))];
    if (tags.length > 8 || tags.some(tag => tag.length > 25)) throw new Error('Use up to eight tags, each 25 characters or shorter.');
    return tags;
  }
  function readPeople(text) {
    const names = new Map();
    for (const raw of text.split(',')) {
      const name = raw.trim().replace(/\s+/g, ' ');
      if (!name) continue;
      if (name.length > 45 || !/\p{L}/u.test(name)) throw new Error('Use names up to 45 characters long.');
      names.set(fold(name), name);
    }
    if (names.size > 12) throw new Error('Use up to 12 people per entry.');
    return [...names.values()];
  }

  function validateEntry(data) {
    if (!data || typeof data.id !== 'string' || !/^[a-z0-9-]{1,60}$/i.test(data.id)) throw new Error('Invalid entry ID.');
    const date = data.date;
    if (typeof date !== 'string' || !/^(19|20)\d\d-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Choose a valid date between 1900 and 2099.');
    if (typeof data.title !== 'string' || !data.title.trim() || data.title.length > 100) throw new Error('Give the entry a title of 1–100 characters.');
    if (typeof data.body !== 'string' || !data.body.trim() || data.body.length > 12000) throw new Error('Write between 1 and 12,000 characters.');
    const mood = normalizeMood(data.mood);
    if (!moods.has(mood)) throw new Error('Choose a listed mood.');
    if (!Array.isArray(data.tags) || data.tags.some(tag => typeof tag !== 'string' || tag.includes(','))) throw new Error('Invalid tags.');
    if (data.people !== undefined && (!Array.isArray(data.people) || data.people.some(name => typeof name !== 'string' || name.includes(',')))) {
      throw new Error('Invalid list of people.');
    }
    const people = readPeople(data.people?.join(',') ?? '');
    return { id: data.id, date, title: data.title.trim(), body: data.body.trim(), mood, tags: readTags(data.tags.join(',')),
      ...(people.length ? { people } : {}) };
  }

  function validateEntries(data) {
    if (!Array.isArray(data) || data.length > 500) throw new Error('A vault can hold at most 500 entries.');
    const entries = data.map(validateEntry);
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('The vault contains duplicate entry IDs.');
    return entries;
  }

  function browse(entries, query = '') {
    const words = fold(query.trim()).split(/\s+/).filter(Boolean);
    return entries.filter(entry => {
      const haystack = fold([entry.title, entry.body, ...entry.tags, ...(entry.people ?? [])].join('\n'));
      return words.every(word => haystack.includes(word));
    }).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  }

  function build(entries) {
    const entryById = new Map(), tagIndex = new Map(), wordIndex = new Map();
    const add = (index, key, id) => {
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(id);
    };
    for (const entry of entries) {
      const words = new Set(tokens(`${entry.title} ${entry.body}`).filter(word => word.length > 3 && !stop.has(word)));
      const tags = new Set(entry.tags);
      entryById.set(entry.id, { entry, tags, words });
      for (const tag of tags) add(tagIndex, tag, entry.id);
      for (const word of words) add(wordIndex, word, entry.id);
    }
    function related(id) {
      const anchor = entryById.get(id);
      if (!anchor) return [];
      const candidates = new Map();
      function accumulate(values, index, field) {
        for (const value of values) for (const other of index.get(value)) {
          if (other === id) continue;
          if (!candidates.has(other)) candidates.set(other, { tags: [], words: [] });
          candidates.get(other)[field].push(value);
        }
      }
      accumulate(anchor.tags, tagIndex, 'tags');
      accumulate(anchor.words, wordIndex, 'words');
      const hits = [];
      for (const [other, { tags, words }] of candidates) {
        if (!tags.length && words.length < 2) continue;
        const candidate = entryById.get(other);
        const tagOverlap = tags.length / (anchor.tags.size + candidate.tags.size - tags.length || 1);
        const wordOverlap = words.length / (anchor.words.size + candidate.words.size - words.length || 1);
        const score = .76 * tagOverlap + .24 * wordOverlap;
        words.sort((a, b) => wordIndex.get(a).size - wordIndex.get(b).size || a.localeCompare(b));
        hits.push({ entry: candidate.entry, score, tags, words: words.slice(0, 4) });
      }
      return hits.sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date) || a.entry.id.localeCompare(b.entry.id));
    }
    const topics = [...tagIndex].map(([tag, ids]) => ({ tag, count: ids.size }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    return { related, topics };
  }
  return { tokens, readTags, readPeople, validateEntry, validateEntries, browse, build, moodOptions, normalizeMood };
})();

if (typeof module !== 'undefined') module.exports = StillroomThreads;
