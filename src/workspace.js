'use strict';

const StillroomWorkspace = (() => {
  const owned = new Set(['today', 'timeline', 'insights', 'people', 'chat', 'search', 'settings', 'ambient', 'reminders']);
  const make = (tag, text = '', cls = '') => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const dateFull = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const short = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
  const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const date = key => new Date(`${key}T00:00:00Z`);
  const dateLabel = key => dateFull.format(date(key));
  const excerpt = (text, limit = 165) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length > limit ? `${clean.slice(0, limit).trim()}…` : clean;
  };
  const number = new Intl.NumberFormat();
  const moodLabel = value => value[0].toUpperCase() + value.slice(1);
  const count = (n, word) => `${number.format(n)} ${word}${n === 1 ? '' : 's'}`;
  const boardKey = 'stillroom.today-layout.v1';

  function arrangeBoard(grid, tiles) {
    const defaults = Object.keys(tiles);
    let saved;
    try { saved = JSON.parse(localStorage.getItem(boardKey)); } catch { /* Use the default order. */ }
    const valid = Array.isArray(saved) && saved.length > 0 &&
      new Set(saved).size === saved.length && saved.every(id => Object.hasOwn(tiles, id));
    let order = valid ? [...saved, ...defaults.filter(id => !saved.includes(id))] : [...defaults];
    const bar = make('div', '', 'board-bar');
    const toggle = make('button', 'Rearrange cards', 'quiet board-toggle');
    const reset = make('button', 'Reset layout', 'quiet');
    const help = make('p', 'Drag a grip or use the arrows to move a card.', 'fine');
    const status = make('p', '', 'sr-only');
    const heading = make('div', '', 'board-title');
    heading.append(make('p', 'The board', 'overline'), make('h2', 'Your workspace'));
    status.setAttribute('role', 'status');
    toggle.type = reset.type = 'button';
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-controls', grid.id);
    reset.hidden = help.hidden = true;
    bar.append(heading, toggle, reset, help, status);
    const controls = {};
    let drag;
    const clearShift = event => {
      if (event.animationName === 'card-shift') event.target.classList.remove('tile-shift');
    };
    grid.addEventListener('animationend', clearShift);
    grid.addEventListener('animationcancel', clearShift);
    function finish() {
      if (!drag) return;
      drag.target?.classList.remove('tile-target');
      tiles[drag.id].classList.remove('tile-source');
      drag.ghost.remove();
      drag = null;
    }
    function update() {
      order.forEach((id, index) => controls[id].forEach((control, i) =>
        control.setAttribute('aria-disabled', String(i === 0 ? index === 0 : index === order.length - 1))));
    }
    function save() {
      try { localStorage.setItem(boardKey, JSON.stringify(order)); } catch { /* Keep the order for this view. */ }
      update();
    }
    function animateLayout(change) {
      if (document.documentElement.dataset.motion === 'off') { change(); return; }
      const cards = Object.values(tiles);
      const before = cards.map(tile => tile.getBoundingClientRect());
      cards.forEach(tile => tile.classList.remove('tile-shift'));
      change();
      const after = cards.map(tile => tile.getBoundingClientRect());
      cards.forEach((tile, i) => {
        const x = before[i].left - after[i].left, y = before[i].top - after[i].top;
        if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
        tile.style.setProperty('--move-x', `${x}px`);
        tile.style.setProperty('--move-y', `${y}px`);
        tile.classList.add('tile-shift');
      });
    }
    function move(id, index, focus) {
      const from = order.indexOf(id);
      if (index === from || index < 0 || index >= order.length) return;
      order.splice(from, 1);
      order.splice(index, 0, id);
      animateLayout(() => {
        grid.insertBefore(tiles[id], tiles[order[index + 1]] || null);
        save();
      });
      if (focus) focus.focus({ preventScroll: true });
      status.textContent = `${tiles[id].querySelector('h2').textContent} moved to position ${index + 1} of ${order.length}.`;
    }
    for (const [index, id] of defaults.entries()) {
      const tile = tiles[id];
      const title = tile.querySelector('h2').textContent;
      tile.dataset.tile = id;
      const number = make('span', String(index + 1).padStart(2, '0'), 'tile-number');
      number.setAttribute('aria-hidden', 'true');
      tile.append(number);
      const tools = make('div', '', 'tile-tools');
      const grip = make('span', '⠿', 'tile-grip');
      grip.title = `Drag ${title}`;
      grip.setAttribute('aria-hidden', 'true');
      controls[id] = [-1, 1].map(delta => {
        const key = make('button', delta < 0 ? '↑' : '↓', 'quiet tile-arrow');
        key.type = 'button';
        key.setAttribute('aria-label', `Move ${title} ${delta < 0 ? 'earlier' : 'later'}`);
        key.addEventListener('click', () => move(id, order.indexOf(id) + delta, key));
        return key;
      });
      grip.addEventListener('pointerdown', event => {
        if (event.button !== 0 || drag) return;
        event.preventDefault();
        grip.setPointerCapture(event.pointerId);
        const ghost = make('div', title, 'tile-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.left = `${event.clientX}px`;
        ghost.style.top = `${event.clientY}px`;
        document.body.append(ghost);
        tile.classList.add('tile-source');
        drag = { id, pointer: event.pointerId, ghost, target: null };
      });
      function targetAt(event) {
        const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-tile]');
        return hit?.parentElement === grid && hit !== tile ? hit : null;
      }
      grip.addEventListener('pointermove', event => {
        if (drag?.pointer !== event.pointerId) return;
        drag.ghost.style.left = `${event.clientX}px`;
        drag.ghost.style.top = `${event.clientY}px`;
        const target = targetAt(event);
        if (target === drag.target) return;
        drag.target?.classList.remove('tile-target');
        target?.classList.add('tile-target');
        drag.target = target;
      });
      grip.addEventListener('pointerup', event => {
        if (drag?.pointer !== event.pointerId) return;
        const target = targetAt(event);
        finish();
        if (target) move(id, order.indexOf(target.dataset.tile));
      });
      grip.addEventListener('lostpointercapture', event => { if (drag?.pointer === event.pointerId) finish(); });
      tools.append(grip, ...controls[id]);
      tile.prepend(tools);
    }
    grid.append(...order.map(id => tiles[id]));
    update();
    toggle.addEventListener('click', () => {
      const on = toggle.getAttribute('aria-pressed') === 'false';
      toggle.setAttribute('aria-pressed', String(on));
      toggle.textContent = on ? 'Done rearranging' : 'Rearrange cards';
      reset.hidden = help.hidden = !on;
      grid.classList.toggle('is-arranging', on);
      if (!on) finish();
    });
    reset.addEventListener('click', () => {
      finish();
      order = [...defaults];
      animateLayout(() => {
        grid.append(...order.map(id => tiles[id]));
        save();
      });
      status.textContent = 'Default card layout restored.';
    });
    return { bar, finish };
  }

  function create(root, api) {
    let quickDraft = '', quickMood = '', messages = [], days = 7, promptIndex = 0, ambient, cloudSync, stopBoardDrag;
    const button = (text, run, cls = 'quiet') => {
      const b = make('button', text, cls);
      b.type = 'button';
      b.addEventListener('click', () => Promise.resolve().then(run).catch(e => api.fail(e.message)));
      return b;
    };
    const card = (title, cls = '') => {
      const c = make('section', '', `card work-card ${cls}`);
      if (title) c.append(make('h2', title));
      return c;
    };
    function shortcutCard(title, label, links) {
      const panel = card(title, 'shortcut-card');
      panel.prepend(make('p', label, 'overline'));
      const shortcuts = make('div', '', 'shortcut-grid');
      for (const [text, description, view, glyph] of links) {
        const link = button('', () => api.go(view), 'shortcut-link');
        link.append(StillroomPageArt.icon(glyph), make('strong', text), make('span', description));
        shortcuts.append(link);
      }
      panel.append(shortcuts);
      return panel;
    }
    const row = (...children) => {
      const node = make('div', '', 'actions work-actions');
      node.append(...children);
      return node;
    };
    function heading(title, description, target = root) {
      const head = make('header', '', 'work-heading');
      const copy = make('div', '', 'banner-copy');
      const kicker = make('p', '', 'overline');
      kicker.dataset.artKicker = '';
      copy.append(kicker, make('h1', title), make('p', description, 'muted'));
      head.append(copy);
      StillroomPageArt.apply(head, root.dataset.view);
      target.append(head);
    }
    function inputWithLabel(parent, id, title, tag = 'input') {
      const label = make('label', title);
      label.htmlFor = id;
      const field = make(tag);
      field.id = id;
      parent.append(label, field);
      return field;
    }
    function openEntry(entry) {
      return button(entry.title, () => api.open(entry), 'thread-link work-link');
    }
    function listEntries(container, entries, empty = 'No entries yet.', grouped = false) {
      if (!entries.length) { container.append(make('p', empty, 'muted')); return; }
      let currentMonth, items = container;
      for (const entry of entries) {
        if (grouped && entry.date.slice(0, 7) !== currentMonth) {
          currentMonth = entry.date.slice(0, 7);
          const group = make('section', '', 'timeline-month');
          group.append(make('h2', monthYear.format(date(entry.date)), 'work-month'));
          items = make('div', '', 'timeline-items');
          group.append(items);
          container.append(group);
        }
        const item = make('div', '', grouped ? 'work-entry timeline-entry' : 'work-entry');
        const when = make('time', grouped ? '' : dateLabel(entry.date));
        when.dateTime = entry.date;
        if (grouped) {
          when.append(make('strong', String(Number(entry.date.slice(-2)))), make('span', short.format(date(entry.date))));
        }
        const copy = grouped ? make('div', '', 'timeline-entry-copy') : item;
        item.append(when);
        copy.append(openEntry(entry), make('p', excerpt(entry.body), 'muted'));
        if (entry.mood || entry.tags.length) copy.append(make('p', [entry.mood && moodLabel(entry.mood), ...entry.tags.map(tag => `#${tag}`)].filter(Boolean).join(' · '), 'fine'));
        if (grouped) item.append(copy);
        items.append(item);
      }
    }

    function today() {
      const config = api.state();
      const cover = make('header', '', 'today-heading');
      const intro = make('div', '', 'today-intro');
      const when = make('time', dateLabel(config.today), 'today-date');
      when.dateTime = config.today;
      intro.append(when, make('h1', config.name ? `Today, ${config.name}` : 'Today'),
        make('p', 'A space to write, reflect, and keep what matters.', 'today-deck'));
      cover.append(intro);
      StillroomPageArt.apply(cover, 'today');
      root.append(cover);
      const quick = card('', 'quick-card');
      const writing = make('div', '', 'quick-writing');
      writing.append(make('h2', 'Quick entry'));
      const moodRow = make('div', '', 'entry-mood');
      const mood = inputWithLabel(moodRow, 'quick-mood', 'Mood', 'select');
      mood.append(new Option('Not set', ''), ...StillroomThreads.moodOptions.map(value => new Option(moodLabel(value), value)));
      mood.value = quickMood;
      mood.addEventListener('change', () => { quickMood = mood.value; });
      writing.append(moodRow);
      const field = inputWithLabel(writing, 'quick-memory', 'What happened today?', 'textarea');
      field.maxLength = 12000; field.rows = 3; field.value = quickDraft;
      field.placeholder = 'Write a thought or a moment you want to keep…';
      const save = button('Save memory', async () => {
        if (await api.quick(field.value, quickMood)) { quickDraft = ''; quickMood = ''; show('today'); api.say('Memory saved.'); }
      }, 'primary');
      const update = () => { quickDraft = field.value; save.disabled = !quickDraft.trim(); };
      field.addEventListener('input', update);
      update();
      const write = () => {
        const text = quickDraft, chosen = quickMood;
        quickDraft = quickMood = '';
        api.open(null, config.today, text, chosen);
      };
      intro.append(row(button('Start writing ↗', write, 'primary'), button('View timeline', () => api.go('timeline'))));
      writing.append(row(save, button('Write an entry', write)));
      quick.append(writing);

      const grid = make('div', '', 'work-grid dashboard-grid');
      grid.id = 'today-board';
      const recent = card('Recent memories');
      const newest = StillroomThreads.browse(config.entries).slice(0, 2);
      listEntries(recent, newest, 'Your first memory starts here.');
      recent.append(row(button('Full timeline', () => api.go('timeline'))));
      const week = card('Past seven days', 'week-card');
      const dayStrip = make('div', '', 'week-strip');
      const marks = StillroomCalendar.indexDays(config.entries);
      for (let i = -6; i <= 0; i++) {
        const key = StillroomCalendar.shiftDay(config.today, i);
        const day = button('', () => api.calendar(key), 'quiet week-day');
        const weekday = short.format(date(key)), dayNumber = String(Number(key.slice(-2)));
        const total = marks.get(key)?.length ?? 0;
        day.append(make('span', weekday, 'fine'), ' ', make('strong', dayNumber),
          make('span', `, ${monthYear.format(date(key))}, ${total} ${total === 1 ? 'entry' : 'entries'}`, 'sr-only'));
        if (marks.has(key)) day.dataset.marked = 'yes';
        if (!i) day.setAttribute('aria-current', 'date');
        dayStrip.append(day);
      }
      week.append(dayStrip);
      const prompt = card('Writing prompt', 'work-prompt');
      const quote = make('p', StillroomAssistant.frames[promptIndex], 'prompt-quote');
      quote.setAttribute('aria-live', 'polite');
      quote.addEventListener('animationend', () => quote.classList.remove('prompt-swap'));
      quote.addEventListener('animationcancel', () => quote.classList.remove('prompt-swap'));
      const promptCopy = make('div', '', 'prompt-copy');
      promptCopy.append(quote, row(button('Another prompt', () => {
        promptIndex = (promptIndex + 1) % StillroomAssistant.frames.length;
        quote.classList.remove('prompt-swap');
        quote.textContent = StillroomAssistant.frames[promptIndex];
        void quote.offsetWidth;
        if (document.documentElement.dataset.motion !== 'off') quote.classList.add('prompt-swap');
      })));
      prompt.append(promptCopy, StillroomPageArt.illustration('prompt'));
      const chat = card('Journal chat', 'chat-card');
      chat.append(make('p', 'Find entries by person, topic, or date.', 'muted'),
        row(button('Open journal chat', () => api.go('chat'))));
      const latest = newest[0];
      const memory = card('Memory cover', 'memory-card');
      memory.prepend(make('p', latest ? 'Inspired by your latest entry' : 'Illustrated journal', 'overline'));
      memory.append(StillroomPageArt.memoryCover(latest));
      if (latest) {
        const caption = make('div', '', 'memory-caption');
        caption.append(make('p', latest.title, 'memory-title'), make('p', '3D object matched on this device.', 'fine'));
        memory.append(caption, row(button('Open latest entry ↗', () => api.open(latest))));
      } else memory.append(make('p', 'Save an entry to see a 3D cover inspired by its themes.', 'muted'));
      // Reuse the previous tile IDs so saved layouts keep their positions.
      const connections = shortcutCard('Find your way', 'Notebook shortcuts', [
        ['Browse timeline', 'Read entries in order.', 'timeline', 'history'],
        ['Browse calendar', 'Find a particular day.', 'calendar', 'calendar-days'],
        ['Explore people', 'Revisit entries by name.', 'people', 'users'],
        ['Find threads', 'Follow recurring topics.', 'threads', 'network'],
      ]);
      const board = arrangeBoard(grid, { quick, prompt, recent, nebula: memory, week, chat, photo: connections });
      stopBoardDrag = board.finish;
      const panel = make('section', '', 'board-panel');
      panel.append(board.bar, grid);
      root.append(panel);
    }

    function timeline() {
      const { entries } = api.state();
      heading('Timeline', `${number.format(entries.length)} saved ${entries.length === 1 ? 'entry' : 'entries'}, newest first.`);
      const memories = card('', 'timeline-archive');
      if (entries.length) listEntries(memories, StillroomThreads.browse(entries), '', true);
      else {
        memories.classList.add('work-empty');
        memories.append(make('h2', 'Your timeline is waiting'), make('p', 'Start with one small moment.', 'muted'),
          row(button('Write an entry', () => api.open(null), 'primary')));
      }
      root.append(memories);
    }

    function trendGraph(points) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 440 115');
      svg.setAttribute('aria-hidden', 'true');
      svg.classList.add('mood-graph');
      const coords = points.map((point, index) => [20 + 400 * (points.length <= 1 ? .5 : index / (points.length - 1)), 102 - (point.score - 1) * 22]);
      const line = document.createElementNS(ns, 'polyline');
      line.setAttribute('points', coords.map(pair => pair.join(',')).join(' '));
      svg.append(line);
      for (const [x, y] of coords) {
        const dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', 4);
        svg.append(dot);
      }
      return svg;
    }

    function insights(target) {
      const current = api.state();
      const a = StillroomNotebook.insights(current.entries, current.today, days);
      heading('Insights', 'Writing activity and the moods you chose for your entries.', target);
      const trend = card('Mood trend');
      const period = row(...[7, 30, 90].map(n => {
        const b = button(`${n}d`, () => { days = n; show('insights'); root.querySelector(`[data-period="${n}"]`)?.focus({ preventScroll: true }); });
        b.dataset.period = String(n);
        b.setAttribute('aria-pressed', String(n === days));
        return b;
      }));
      period.classList.add('work-segment');
      trend.append(period);
      if (!a.trend.length) trend.append(make('p', 'No mood check-ins in this period.', 'muted'));
      else {
        trend.append(trendGraph(a.trend));
        const values = make('ul', '', 'metric-list');
        for (const point of a.trend) values.append(make('li', `${dateLabel(point.date)} · ${point.score.toFixed(1)} / 5`, 'fine'));
        trend.append(values);
      }
      const totals = make('div', '', 'metric-grid');
      for (const [label, value] of [['Entries', number.format(a.entries)], ['Day streak', number.format(a.streak)],
        ['Avg self-rated mood', a.average === null ? '—' : `${a.average.toFixed(1)}/5`], ['Words', number.format(a.words)]]) {
        const metric = make('div', '', 'card work-metric');
        metric.append(make('strong', value), make('span', label, 'muted'));
        totals.append(metric);
      }
      const breakdown = make('div', '', 'work-grid thirds');
      for (const [title, values, empty] of [
        ['Mood distribution', StillroomThreads.moodOptions.map(mood => [moodLabel(mood), a.moodCounts.get(mood) ?? 0]), 'No moods logged.'],
        ['Top themes', a.tags.slice(0, 7), 'No tags yet.'],
        ['People you write about', a.people.slice(0, 7).map(person => [person.name, person.entries.length]), 'No names found.'],
      ]) {
        const part = card(title);
        if (!values.length) part.append(make('p', empty, 'muted'));
        else {
          const list = make('ul', '', 'metric-list');
          const max = Math.max(1, ...values.map(([, amount]) => amount));
          values.forEach(([name, amount]) => {
            const li = make('li');
            li.append(make('span', name));
            if (title === 'Mood distribution') {
              li.classList.add('mood-distribution-line');
              const bar = make('span', '', 'mood-meter');
              bar.setAttribute('aria-hidden', 'true');
              const value = make('i', '', `mood-fill mood-${name.toLowerCase()}`);
              value.style.width = `${amount / max * 100}%`;
              bar.append(value);
              li.append(bar);
            }
            li.append(make('strong', number.format(amount)));
            list.append(li);
          });
          part.append(list);
        }
        breakdown.append(part);
      }
      target.append(trend, make('h2', 'Lifetime totals', 'work-subheading'), totals, breakdown);
    }

    function people() {
      heading('People', 'Names are suggested on this device. Add or correct them under Entry details → People.');
      const people = StillroomNotebook.people(api.state().entries);
      if (!people.length) {
        const empty = card('No people yet');
        empty.append(make('p', 'Mention someone in an entry, or add their name in Entry details.', 'muted'));
        root.append(empty);
        return;
      }
      const grid = make('div', '', 'work-grid thirds');
      for (const person of people) {
        const c = card(person.name);
        c.append(make('p', `${person.entries.length} ${person.entries.length === 1 ? 'entry' : 'entries'}`, 'fine'));
        const listings = make('div', '', 'people-links');
        person.entries.forEach(entry => listings.append(openEntry(entry)));
        c.append(listings); grid.append(c);
      }
      root.append(grid);
    }

    function search() {
      heading('Search', 'Find a word, title, tag, or name in saved entries. Search stays on your device.');
      const panel = card('');
      const field = inputWithLabel(panel, 'workspace-search', 'Search your notebook');
      field.type = 'search'; field.maxLength = 120; field.placeholder = 'e.g. kitchen, rain, Mom';
      const filters = make('div', '', 'search-filters');
      const mood = inputWithLabel(filters.appendChild(make('div')), 'search-mood', 'Mood', 'select');
      const tag = inputWithLabel(filters.appendChild(make('div')), 'search-tag', 'Tag', 'select');
      mood.append(new Option('Any mood', ''), ...StillroomThreads.moodOptions.map(value => new Option(moodLabel(value), value)));
      const tags = [...new Set(api.state().entries.flatMap(entry => entry.tags))].sort((a, b) => a.localeCompare(b));
      tag.append(new Option('Any tag', ''), ...tags.map(value => new Option(value, value)));
      const output = make('div', '', 'search-output');
      const status = make('p', '', 'fine'); status.setAttribute('role', 'status');
      panel.append(filters, status, output);
      function draw() {
        const query = field.value.trim();
        const filtering = query || mood.value || tag.value;
        const matches = filtering ? StillroomThreads.browse(api.state().entries, query).filter(entry =>
          (!mood.value || entry.mood === mood.value) && (!tag.value || entry.tags.includes(tag.value))) : [];
        output.replaceChildren();
        status.textContent = filtering ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : '';
        listEntries(output, matches, filtering ? 'Nothing matches. Try fewer words or clear a filter.' : 'Enter a word or choose a filter.');
      }
      field.addEventListener('input', draw);
      mood.addEventListener('change', draw);
      tag.addEventListener('change', draw);
      draw(); root.append(panel);
    }

    function chat() {
      heading('Journal chat', 'Ask about a person, a topic, or a date. Stillroom finds matching passages locally and links back to the originals.');
      const panel = card('');
      const history = make('div', '', 'chat-history');
      const status = make('p', '', 'fine'); status.setAttribute('role', 'status');
      const form = make('form');
      const ask = inputWithLabel(form, 'chat-question', 'Ask about your memories');
      ask.placeholder = 'e.g. What did I write about Mom?'; ask.maxLength = 280; ask.required = true; ask.autocomplete = 'off';
      const send = make('button', 'Ask notebook', 'primary');
      form.append(row(send));
      function draw() {
        history.replaceChildren();
        if (!messages.length) history.append(make('p', 'Try a name, a tag, “yesterday,” or a date like 2026-11-26.', 'muted'));
        const byId = new Map(api.state().entries.map(entry => [entry.id, entry]));
        for (const message of messages) {
          history.append(make('p', message.question, 'chat-question'));
          const reply = make('div', '', 'chat-reply');
          const matches = message.ids.map(id => byId.get(id)).filter(Boolean);
          reply.append(make('p', matches.length ? `I found ${matches.length} matching ${matches.length === 1 ? 'passage' : 'passages'}:`
            : 'I didn’t find a match. Try a shorter question, a name, or an exact date.'));
          if (matches.length) listEntries(reply, matches);
          history.append(reply);
        }
      }
      form.addEventListener('submit', event => {
        event.preventDefault();
        const question = ask.value.trim();
        if (!question) return;
        const config = api.state(), matches = StillroomNotebook.recall(config.entries, question, config.today);
        messages = [...messages.slice(-5), { question, ids: matches.map(entry => entry.id) }];
        ask.value = '';
        draw();
        status.textContent = matches.length ? 'Matching passages added to the conversation.' : 'No matching passages.';
        ask.focus();
      });
      draw(); panel.append(history, form, status); root.append(panel);
    }

    function settings() {
      const config = api.state();
      heading('Settings', 'Manage your notebook, appearance, and vault.');
      const grid = make('div', '', 'work-grid halves');
      const profile = card('Profile');
      const name = inputWithLabel(profile, 'display-name', 'Display name');
      name.value = config.preferences.displayName; name.maxLength = 60;
      profile.append(row(button('Save profile', () => api.saveSettings({ displayName: name.value }), 'primary')));
      const appearance = card('Appearance');
      const choices = row();
      choices.classList.add('work-segment');
      for (const [value, text] of [['system', 'System'], ['day', 'Day'], ['night', 'Night']]) {
        const b = button(text, () => {
          StillroomTheme.set(value);
          for (const item of choices.children) item.setAttribute('aria-pressed', String(item === b));
        });
        b.setAttribute('aria-pressed', String(StillroomTheme.get() === value));
        choices.append(b);
      }
      appearance.append(choices); grid.append(profile, appearance); root.append(grid);
      const vault = card('Security & privacy');
      vault.append(make('p', config.private ? 'Vault protection: your journal is encrypted on this device.' : 'This is a sample. Nothing is saved when you leave it.', 'muted'));
      if (config.private) vault.append(row(button('Lock now', api.lock), button('Back up vault', api.backup), button('Recovery key', api.recovery)));
      const ai = card('AI assistant');
      const aiStatus = make('p', '', 'muted');
      const cloud = button('Cloud AI', () => api.cloud());
      cloud.setAttribute('role', 'switch');
      cloudSync = () => {
        const state = api.state();
        cloud.setAttribute('aria-checked', String(state.cloudAllowed));
        cloud.disabled = !state.cloudAvailable;
        aiStatus.textContent = state.cloudAllowed ? 'On. Only excerpts you submit to the writing assistant are sent.'
          : state.cloudAvailable ? 'Off. Journal chat and insights stay on this device.' : 'Cloud editing is not configured.';
      };
      cloudSync(); ai.append(aiStatus, row(cloud));
      const writing = card('Journaling');
      writing.append(row(button('Ambient memory', () => api.go('ambient')), button('Reminders', () => api.go('reminders')),
        button('Export text & metadata', () => api.exportText()), button('Copy JSON', () => api.exportText(true))));
      root.append(vault, ai, writing);
      if (config.private) {
        const danger = card('Reset vault');
        const confirm = inputWithLabel(danger, 'reset-name', `Type your username (${config.username}) to enable reset`);
        confirm.autocomplete = 'off';
        const reset = button('Reset vault', () => api.resetVault(confirm.value), 'quiet danger');
        function check() { reset.disabled = confirm.value.trim().toLowerCase() !== config.username; }
        confirm.addEventListener('input', check);
        check(); danger.append(make('p', 'This removes the notebook from this browser. It does not delete downloaded backup files.', 'muted'), row(reset));
        root.append(danger);
      }
    }

    function reminders() {
      heading('Reminders', 'Choose a daily time. Reminders only run while this notebook is open.');
      const panel = card('Writing time');
      const time = inputWithLabel(panel, 'reminder-time', 'Local time');
      time.type = 'time'; time.value = api.state().preferences.reminder;
      panel.append(row(button('Save reminder', () => api.saveSettings({ reminder: time.value }), 'primary'),
        button('Turn off', async () => { if (await api.saveSettings({ reminder: '' })) time.value = ''; }),
        button('Allow browser notifications', api.notifications)));
      root.append(panel, row(button('Back to Settings', () => api.go('settings'))));
    }

    function record() {
      heading('Ambient memory', 'Record up to a minute. Transcription is on-device only when supported. Get permission from anyone you could record.');
      const panel = card('Recorder');
      const status = make('p', 'Checking on-device transcription…', 'muted');
      status.setAttribute('role', 'status');
      const preview = make('audio');
      preview.controls = true; preview.hidden = true;
      const download = make('a', 'Download audio', 'quiet audio-download'); download.hidden = true;
      const transcript = inputWithLabel(panel, 'audio-transcript', 'Transcript or notes', 'textarea');
      transcript.rows = 4; transcript.maxLength = 12000;
      let speechReady = false, recording = false;
      const consent = make('input');
      consent.type = 'checkbox';
      const consentLabel = make('label', '', 'consent-record');
      consentLabel.append(consent, 'Everyone who might be recorded has agreed.');
      const start = button('Start recording', () => {
        if (!consent.checked || recording) return;
        recording = true;
        start.disabled = true;
        stop.disabled = false;
        preview.hidden = download.hidden = true;
        preview.removeAttribute('src');
        void ambient.start(speechReady);
      }, 'primary');
      const stop = button('Stop recording', () => ambient?.stop());
      const draft = button('Use notes in a draft', () => api.open(null, undefined, transcript.value.trim()));
      const install = button('Download English speech pack', async () => {
        install.disabled = true;
        status.textContent = 'Downloading speech pack…';
        const installed = await StillroomAmbient.installSpeech();
        speechReady = installed;
        status.textContent = installed ? 'English on-device transcription is ready.' : 'The speech pack could not be installed. You can still record audio.';
        install.hidden = installed;
        install.disabled = false;
      });
      install.hidden = true;
      start.disabled = stop.disabled = draft.disabled = true;
      transcript.addEventListener('input', () => { draft.disabled = !transcript.value.trim(); });
      consent.addEventListener('change', () => { start.disabled = !consent.checked || recording; });
      ambient = StillroomAmbient.create({
        status: message => { status.textContent = message; },
        transcript: words => {
          transcript.value = `${transcript.value} ${words}`.trim().slice(0, 12000);
          draft.disabled = !transcript.value;
        },
        audio: (url, mime) => {
          preview.src = url; preview.hidden = false;
          download.href = url;
          download.download = `stillroom-memory.${mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : 'webm'}`;
          download.hidden = false;
        },
        stopped: () => { recording = false; stop.disabled = true; start.disabled = !consent.checked; }
      });
      StillroomAmbient.speechState().then(state => {
        if (!panel.isConnected || recording) return;
        speechReady = state === 'available';
        install.hidden = state !== 'downloadable';
        status.textContent = speechReady ? 'English transcription stays on this device.'
          : state === 'downloadable' ? 'Download the English speech pack for optional local transcription.'
            : 'Local transcription is unavailable here. You can still record audio and type notes.';
      });
      panel.prepend(status, consentLabel, row(start, stop, install), preview, download);
      panel.append(row(draft));
      root.append(panel, row(button('Back to Settings', () => api.go('settings'))));
    }

    const views = { today, timeline, insights, people, search, chat, settings, ambient: record, reminders };
    function close() {
      stopBoardDrag?.(); stopBoardDrag = undefined;
      ambient?.close(); ambient = undefined; cloudSync = undefined; root.replaceChildren();
    }
    function show(view) {
      close();
      root.dataset.view = view;
      if (view === 'insights') {
        const group = make('div', '', 'insights-stack');
        insights(group);
        root.append(group);
      } else views[view]?.();
      if (view === 'search') root.querySelector('#workspace-search')?.focus();
    }
    function reset() { close(); quickDraft = quickMood = ''; messages = []; days = 7; promptIndex = 0; }
    return { show, close, reset, stopRecording: () => ambient?.stop(), hasDraft: () => Boolean(quickDraft.trim()), syncCloud: () => cloudSync?.() };
  }
  return { owned, create };
})();
