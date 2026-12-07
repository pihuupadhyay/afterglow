'use strict';

const StillroomNotebook = (() => {
  const moodScale = { awful: 1, bad: 2, meh: 3, good: 4, great: 5 };
  const normalize = text => StillroomThreads.tokens(text).join(' ');
  const ignoredNames = new Set('Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Christmas Easter Home Work'.split(' '));
  const stop = new Set('about after again and before can did does entry entries happened have how journal look me memory memories my of recall remember show the this today tomorrow want was were what when where who with would you yesterday'.split(' '));

  function peopleIn(entry) {
    if (entry.people?.length) return entry.people;
    const text = entry.body;
    const names = new Map();
    const add = name => {
      const clean = name[0].toUpperCase() + name.slice(1);
      if (!ignoredNames.has(clean)) names.set(normalize(clean), clean);
    };
    for (const match of text.matchAll(/\b(mom|dad|mum|grandma|grandpa|nana|papa)\b/gi)) add(match[1].toLowerCase());
    for (const match of text.matchAll(/\b(?:[Cc]alled|[Mm]et|[Tt]exted|[Ss]aw|[Vv]isited|[Ss]poke to|[Mm]y friend|[Ww]ith)\s+(\p{Lu}[\p{L}\p{M}'’-]{1,44})/gu)) add(match[1]);
    return [...names.values()].slice(0, 12);
  }

  function people(entries) {
    const map = new Map();
    for (const entry of StillroomThreads.browse(entries)) for (const name of peopleIn(entry)) {
      const key = normalize(name);
      if (!map.has(key)) map.set(key, { name, entries: [] });
      map.get(key).entries.push(entry);
    }
    return [...map.values()].sort((a, b) => b.entries.length - a.entries.length || a.name.localeCompare(b.name));
  }

  function insights(entries, today, days) {
    const occupied = new Set(entries.map(entry => entry.date));
    let cursor = occupied.has(today) ? today : StillroomCalendar.shiftDay(today, -1);
    let streak = 0;
    while (occupied.has(cursor)) {
      streak++;
      const previous = StillroomCalendar.shiftDay(cursor, -1);
      if (previous === cursor) break;
      cursor = previous;
    }
    const start = StillroomCalendar.shiftDay(today, 1 - days);
    const range = entries.filter(e => e.date >= start && e.date <= today);
    const moodCounts = new Map(), dayMoods = new Map(), tags = new Map();
    let moodSum = 0, moodCount = 0;
    for (const entry of range) {
      for (const tag of entry.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
      const mood = StillroomThreads.normalizeMood(entry.mood);
      if (!Object.hasOwn(moodScale, mood)) continue;
      const score = moodScale[mood];
      moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
      if (!dayMoods.has(entry.date)) dayMoods.set(entry.date, { sum: 0, count: 0 });
      dayMoods.get(entry.date).sum += score;
      dayMoods.get(entry.date).count++;
    }
    for (const entry of entries) {
      const mood = StillroomThreads.normalizeMood(entry.mood);
      if (Object.hasOwn(moodScale, mood)) { moodSum += moodScale[mood]; moodCount++; }
    }
    const trend = [...dayMoods].sort(([a], [b]) => a.localeCompare(b)).map(([date, row]) => ({
      date, score: row.sum / row.count, count: row.count
    }));
    return {
      range: range.length, entries: entries.length, streak,
      words: entries.reduce((sum, entry) => sum + StillroomThreads.tokens(entry.body).length, 0),
      average: moodCount ? moodSum / moodCount : null,
      trend, moodCounts, tags: [...tags].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      people: people(range)
    };
  }

  function recall(entries, question, today) {
    const date = question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
      ?? (/\byesterday\b/i.test(question) ? StillroomCalendar.shiftDay(today, -1) : /\btoday\b/i.test(question) ? today : null);
    const words = [...new Set(StillroomThreads.tokens(question.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' '))
      .filter(word => word.length > 2 && !stop.has(word)))];
    if (!date && !words.length) return [];
    return entries.flatMap(entry => {
      if (date && entry.date !== date) return [];
      const title = new Set(StillroomThreads.tokens(entry.title));
      const details = new Set(StillroomThreads.tokens([...entry.tags, ...peopleIn(entry)].join(' ')));
      const body = new Set(StillroomThreads.tokens(entry.body));
      const score = words.reduce((sum, word) => sum + (title.has(word) ? 5 : 0) + (details.has(word) ? 4 : 0) + (body.has(word) ? 2 : 0), 0);
      return date || score ? [{ entry, score }] : [];
    }).sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date)).slice(0, 5).map(result => result.entry);
  }

  const quickTitle = body => body.trim().split(/[\n.!?]/, 1)[0].trim().slice(0, 82) || 'A quick memory';
  return { moodScale, peopleIn, people, insights, recall, quickTitle };
})();

if (typeof module !== 'undefined') module.exports = StillroomNotebook;
