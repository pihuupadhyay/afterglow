'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const storeKey = 'stillroom.encrypted-vault.v1';
  const notice = $('notice'), dialog = $('confirm');
  const fields = ['date', 'mood', 'title', 'body', 'tags'];
  let stored = null, session = null, entries = [], selected = null, basis = '', view = 'journal', mode = 'sample', busy = false;
  let calendarDate = today(), draftRequest, suggestion = '', promptIndex = 0;
  const narrow = matchMedia('(max-width: 700px)');
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const longDate = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const weekdayDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
  const dayLabel = date => longDate.format(new Date(`${date}T00:00:00Z`));
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  function element(tag, content, className) {
    const el = document.createElement(tag);
    if (content !== undefined) el.textContent = content;
    if (className) el.className = className;
    return el;
  }
  function today() {
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }
  function line() {
    return Object.fromEntries(fields.map(name => [name, $(name).value]));
  }
  const isDirty = () => (mode === 'sample' || mode === 'unlocked') && JSON.stringify(line()) !== basis;

  function tell(message = '', error = false) {
    const inGate = mode === 'create' || mode === 'locked';
    const target = inGate ? $('auth-status') : notice;
    (inGate ? notice : $('auth-status')).textContent = '';
    target.textContent = message;
    target.classList.toggle('error', error);
  }

  async function run(work) {
    if (busy) return;
    busy = true;
    const buttons = [...document.querySelectorAll('button')].filter(button => !button.disabled);
    buttons.forEach(button => { button.disabled = true; });
    try { await work(); } catch (error) { tell(error.message, true); }
    finally { buttons.forEach(button => { button.disabled = false; }); busy = false; }
  }

  function approve(title, description) {
    if (dialog.open) return Promise.resolve(false);
    $('confirm-title').textContent = title;
    $('confirm-copy').textContent = description;
    dialog.returnValue = 'cancel';
    dialog.showModal();
    return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true }));
  }
  const leave = () => isDirty() ? approve('Leave this draft?', 'Your unsaved edits will be lost.') : Promise.resolve(true);

  function persist(raw) {
    if (localStorage.getItem(storeKey) !== stored) throw new Error('The vault changed in another tab. Reload before saving to avoid overwriting it.');
    try { localStorage.setItem(storeKey, raw); }
    catch { throw new Error('Could not save to browser storage. Check available space or whether site storage is blocked.'); }
    stored = raw;
  }

  function refreshContext() {
    const active = mode === 'sample' || mode === 'unlocked';
    $('tabs').hidden = !active;
    $('gate').hidden = active;
    $('desk-hero').hidden = !active;
    $('journal').hidden = !active || view !== 'journal';
    $('threads').hidden = !active || view !== 'threads';
    $('calendar').hidden = !active || view !== 'calendar';
    $('export').hidden = mode !== 'unlocked';
    $('vault-control').hidden = !active;
    $('vault-control').textContent = mode === 'unlocked' ? 'Lock vault' : 'Sign in';
    $('today-label').textContent = weekdayDate.format(new Date(`${today()}T00:00:00Z`));
    $('context').textContent = mode === 'sample' ? 'Sample notebook · Session only' : mode === 'unlocked' ? 'Private vault · Unlocked' : '';
    for (const tab of $('tabs').querySelectorAll('button')) tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
  }

  function renderGate() {
    const creating = mode === 'create';
    $('vault-title').textContent = creating ? 'Start your journal' : 'Sign in to Stillroom';
    $('vault-description').textContent = creating ? 'Set a passphrase to create your local vault. Use at least 12 characters.'
      : 'Welcome back. Enter your passphrase to open the journal on this device.';
    $('password').autocomplete = creating && !$('backup').files.length ? 'new-password' : 'current-password';
    $('repeat').hidden = !creating || Boolean($('backup').files.length);
    $('repeat-label').hidden = $('repeat').hidden;
    $('restore').hidden = !creating;
    $('vault-submit').textContent = !creating ? 'Sign in' : $('backup').files.length ? 'Restore backup' : 'Create vault';
  }

  function revealPassword(show) {
    for (const id of ['password', 'repeat']) $(id).type = show ? 'text' : 'password';
    $('reveal').setAttribute('aria-pressed', String(show));
    $('reveal').textContent = show ? 'Hide' : 'Show';
    $('reveal').setAttribute('aria-label', show ? 'Hide passphrases' : 'Show passphrases');
  }

  function goToVault(focus = true) {
    mode = stored === null ? 'create' : 'locked';
    session = null;
    entries = [];
    $('filter').value = '';
    $('vault-form').reset();
    $('restore').open = false;
    revealPassword(false);
    fill(null);
    $('entries').replaceChildren();
    $('anchor').replaceChildren();
    $('anchor').onchange = null;
    $('thread-list').replaceChildren();
    $('tag-summary').replaceChildren();
    $('thread-title').textContent = 'What comes back';
    $('thread-note').textContent = '';
    $('calendar-entries').replaceChildren();
    $('calendar-days').replaceChildren();
    $('calendar-day-title').textContent = '';
    dialog.returnValue = 'cancel';
    tell();
    renderGate();
    refreshContext();
    if (focus) $('password').focus();
  }

  function showJournal(nextMode) {
    mode = nextMode;
    view = 'journal';
    $('vault-form').reset();
    $('filter').value = '';
    calendarDate = StillroomThreads.browse(entries)[0]?.date ?? today();
    $('entry-index').open = !narrow.matches;
    tell();
    fill(StillroomThreads.browse(entries)[0] ?? null);
    refreshContext();
  }

  function fill(entry, date = today()) {
    selected = entry?.id ?? null;
    const values = { date: entry?.date ?? date, title: entry?.title ?? '',
      body: entry?.body ?? '', mood: entry?.mood ?? '', tags: entry?.tags.join(', ') ?? '' };
    for (const name of fields) $(name).value = values[name];
    basis = JSON.stringify(line());
    $('entry-details').open = false;
    $('edit-title').textContent = entry ? 'On the page' : 'A new entry';
    $('entry-meta').textContent = dayLabel(values.date);
    $('delete').hidden = !entry;
    wordCount();
    resetAssistant();
    if (mode === 'sample' || mode === 'unlocked') renderTimeline();
  }

  function wordCount() {
    $('words').textContent = plural(StillroomThreads.tokens($('body').value).length, 'word');
  }

  function renderCalendar(focusDay = false) {
    const days = StillroomCalendar.indexDays(StillroomThreads.browse(entries));
    const visible = StillroomCalendar.monthGrid(calendarDate);
    const prefix = calendarDate.slice(0, 7);
    const now = today();
    $('calendar-month').textContent = month.format(new Date(`${prefix}-01T00:00:00Z`));
    $('month-prev').disabled = prefix === StillroomCalendar.MIN.slice(0, 7);
    $('month-next').disabled = prefix === StillroomCalendar.MAX.slice(0, 7);
    $('calendar-days').replaceChildren(...visible.map(date => {
      if (!date) return element('span', '', 'empty-day');
      const rows = days.get(date) ?? [];
      const button = element('button', undefined, `day-button${rows.length ? ' has-entry' : ''}`);
      button.type = 'button';
      button.dataset.date = date;
      button.tabIndex = date === calendarDate ? 0 : -1;
      button.setAttribute('aria-pressed', String(date === calendarDate));
      if (date === now) button.setAttribute('aria-current', 'date');
      button.setAttribute('aria-label', `${dayLabel(date)}, ${rows.length === 1 ? '1 entry' : rows.length ? `${rows.length} entries` : 'no entries'}`);
      button.append(element('span', String(Number(date.slice(-2)))));
      if (rows.length) {
        const marks = element('span', undefined, 'day-marks');
        marks.setAttribute('aria-hidden', 'true');
        for (const { mood } of rows.slice(0, 3)) marks.append(element('i', '', `mood mood-${mood || 'unset'}`));
        button.append(marks);
      }
      return button;
    }));
    const writtenDays = visible.filter(date => days.has(date)).length;
    $('calendar-summary').textContent = `You wrote on ${plural(writtenDays, 'day')} this month. Dots mark days with entries.`;
    $('calendar-day-label').textContent = calendarDate === now ? 'TODAY' : 'ON THIS DAY';
    $('calendar-day-title').textContent = weekdayDate.format(new Date(`${calendarDate}T00:00:00Z`));
    const dayEntries = days.get(calendarDate) ?? [];
    $('calendar-day-note').textContent = dayEntries.length ? 'Open an entry or add another for this date.' : 'A blank page, if you want one.';
    $('calendar-entries').replaceChildren(...dayEntries.map(entry => {
      const li = element('li'), button = element('button', entry.title, 'thread-link');
      button.type = 'button';
      button.addEventListener('click', () => openPage(entry, entry.date));
      li.append(button, element('p', entry.mood || 'No mood set', 'fine'));
      return li;
    }));
    if (focusDay) $('calendar-days').querySelector('[aria-pressed="true"]')?.focus();
  }

  function openPage(entry, date) {
    calendarDate = entry?.date ?? date;
    setView('journal');
    fill(entry, date);
    $(entry ? 'body' : 'title').focus();
  }

  function moveCalendar(date, focusDay = false) {
    calendarDate = date;
    renderCalendar(focusDay);
  }

  function assistantStatus(message, isError = false) {
    $('ai-status').textContent = message;
    $('ai-status').classList.toggle('error', isError);
  }

  function resetAssistant() {
    draftRequest?.abort();
    draftRequest = null;
    suggestion = '';
    $('assistant-panel').open = false;
    $('ai-context').value = '';
    $('ai-output').textContent = '';
    $('ai-result').hidden = true;
    $('ai-stop').hidden = true;
    $('ai-generate').disabled = false;
    assistantStatus('');
  }

  function renderTimeline() {
    const visible = StillroomThreads.browse(entries, $('filter').value);
    const rows = [];
    let currentMonth;
    for (const entry of visible) {
      if (entry.date.slice(0, 7) !== currentMonth) {
        currentMonth = entry.date.slice(0, 7);
        rows.push(element('h3', month.format(new Date(`${entry.date}T00:00:00Z`)), 'month'));
      }
      const button = element('button', undefined, 'entry-row');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(entry.id === selected));
      const date = element('span', entry.date.slice(-2), 'day');
      date.setAttribute('aria-hidden', 'true');
      const text = element('span', undefined, 'row-text');
      text.append(element('strong', entry.title), element('small', `${dayLabel(entry.date)}${entry.mood ? ` · ${entry.mood}` : ''}`));
      const dot = element('span', '', `mood mood-${entry.mood || 'unset'}`);
      button.append(date, text, dot);
      button.addEventListener('click', async () => {
        if (busy || entry.id === selected || !(await leave()) || busy) return;
        if (narrow.matches) $('entry-index').open = false;
        tell(); fill(entry); $('title').focus();
      });
      rows.push(button);
    }
    if (!visible.length) rows.push(element('p', entries.length ? 'Nothing matches that search.' : 'Your first entry will appear here.', 'muted'));
    $('entries').replaceChildren(...rows);
  }

  function renderThreads() {
    const index = StillroomThreads.build(entries);
    const options = StillroomThreads.browse(entries);
    $('anchor').replaceChildren(...options.map(entry => new Option(entry.title, entry.id)));
    $('anchor').disabled = options.length === 0;
    if (selected && options.some(entry => entry.id === selected)) $('anchor').value = selected;
    const topics = element('div', undefined, 'tags');
    for (const { tag, count } of index.topics.slice(0, 12)) {
      const button = element('button', `${tag} · ${count}`, 'quiet');
      button.type = 'button';
      button.addEventListener('click', () => {
        setView('journal');
        $('entry-index').open = true;
        $('filter').value = tag;
        renderTimeline();
        $('filter').focus();
      });
      topics.append(button);
    }
    $('tag-summary').replaceChildren(...(index.topics.length ? [element('h3', 'Recurring tags'), topics] : []));
    function draw() {
      const anchor = options.find(entry => entry.id === $('anchor').value);
      $('thread-title').textContent = anchor ? anchor.title : 'No pages to connect yet';
      $('thread-note').textContent = 'Matches use shared tags and words only. They’re suggestions, not a reading of your mood.';
      const related = anchor ? index.related(anchor.id).slice(0, 8) : [];
      const rows = related.map(({ entry, tags, words }) => {
        const li = element('li');
        const link = element('button', entry.title, 'thread-link');
        link.type = 'button';
        link.addEventListener('click', () => { fill(entry); setView('journal'); $('title').focus(); });
        const reason = [tags.length && `Tags: ${tags.join(', ')}`, words.length && `Shared words: ${words.join(', ')}`].filter(Boolean).join(' · ');
        li.append(element('time', dayLabel(entry.date)), link, element('p', reason, 'fine'));
        li.firstChild.dateTime = entry.date;
        return li;
      });
      if (!rows.length) rows.push(element('li', anchor ? 'No strong thread yet. Try another entry or add a few tags.' : 'Write an entry to get started.', 'muted'));
      $('thread-list').replaceChildren(...rows);
    }
    $('anchor').onchange = draw;
    draw();
  }

  function setView(next) {
    if (next !== 'journal') resetAssistant();
    view = next;
    refreshContext();
    tell();
    if (next === 'threads') renderThreads();
    if (next === 'calendar') renderCalendar();
  }

  $('tabs').addEventListener('click', async event => {
    const next = event.target.closest('button')?.dataset.view;
    if (!next || next === view || busy || !(await leave()) || busy) return;
    if (isDirty()) fill(entries.find(entry => entry.id === selected) ?? null, JSON.parse(basis).date);
    if (next === 'calendar' && $('date').value) calendarDate = $('date').value;
    setView(next);
  });
  $('reveal').addEventListener('click', () => revealPassword($('password').type === 'password'));
  $('vault-control').addEventListener('click', async () => { if (!busy && await leave() && !busy) goToVault(); });
  $('return').addEventListener('click', () => {
    if (busy) return;
    entries = StillroomThreads.validateEntries(StillroomSample);
    showJournal('sample');
    $('vault-control').focus();
  });
  $('backup').addEventListener('change', renderGate);
  $('vault-form').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const pass = $('password').value;
      if (mode === 'locked') {
        const opened = await StillroomVault.open(stored, pass);
        entries = StillroomThreads.validateEntries(opened.data);
        session = opened.session;
      } else if (mode === 'create') {
        const file = $('backup').files[0];
        let opened;
        if (file) {
          if (file.size > StillroomVault.maxEnvelope) throw new Error('This backup is too large.');
          opened = await StillroomVault.open(await file.text(), pass);
        } else {
          if (pass !== $('repeat').value) throw new Error('The passphrases do not match.');
          opened = await StillroomVault.create(pass);
        }
        const next = StillroomThreads.validateEntries(opened.data ?? []);
        persist(opened.raw);
        entries = next;
        session = opened.session;
      } else return;
      showJournal('unlocked');
      $('title').focus();
      tell('Vault unlocked.');
    });
  });
  $('new').addEventListener('click', async () => {
    if (busy || !(await leave()) || busy) return;
    if (narrow.matches) $('entry-index').open = false;
    tell(); fill(null); $('title').focus();
  });
  $('write-today').addEventListener('click', async () => {
    if (busy || !(await leave()) || busy) return;
    const date = today();
    const matching = entries.filter(entry => entry.date === date);
    if (matching.length > 1) {
      fill(matching[0]);
      calendarDate = date;
      setView('calendar');
      $('calendar-days').querySelector('[aria-pressed="true"]')?.focus();
    } else openPage(matching[0], date);
  });
  for (let i = 0; i < 7; i++) {
    $('weekdays').append(element('span', weekdayShort.format(new Date(Date.UTC(2024, 0, 1 + i)))));
  }
  $('calendar-days').addEventListener('click', event => {
    const date = event.target.closest('button')?.dataset.date;
    if (date) moveCalendar(date, true);
  });
  $('calendar-days').addEventListener('keydown', event => {
    const date = event.target.closest('button')?.dataset.date;
    if (!date || event.altKey || event.ctrlKey || event.metaKey) return;
    const shifts = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -StillroomCalendar.weekday(date), End: 6 - StillroomCalendar.weekday(date) };
    let target;
    if (Object.hasOwn(shifts, event.key)) target = StillroomCalendar.shiftDay(date, shifts[event.key]);
    else if (event.key === 'PageUp' || event.key === 'PageDown') target = StillroomCalendar.shiftMonth(date, event.key === 'PageUp' ? -1 : 1);
    if (!target) return;
    event.preventDefault();
    moveCalendar(target, true);
  });
  $('month-prev').addEventListener('click', () => moveCalendar(StillroomCalendar.shiftMonth(calendarDate, -1)));
  $('month-next').addEventListener('click', () => moveCalendar(StillroomCalendar.shiftMonth(calendarDate, 1)));
  $('calendar-today').addEventListener('click', () => moveCalendar(today(), true));
  $('calendar-write').addEventListener('click', () => openPage(null, calendarDate));
  $('filter').addEventListener('input', renderTimeline);
  $('body').addEventListener('input', wordCount);
  $('date').addEventListener('invalid', () => { $('entry-details').open = true; });
  narrow.addEventListener('change', () => { $('entry-index').open = !narrow.matches; });
  let paused = false;
  try { paused = sessionStorage.getItem('stillroom.pause-motion') === 'yes'; } catch { /* Use the in-memory setting. */ }
  function motionSetting() {
    $('motion').hidden = lessMotion.matches;
    document.documentElement.dataset.motion = paused || lessMotion.matches ? 'off' : 'on';
    $('motion').textContent = paused ? 'Resume motion' : 'Pause motion';
  }
  $('motion').addEventListener('click', () => {
    paused = !paused;
    try { sessionStorage.setItem('stillroom.pause-motion', paused ? 'yes' : 'no'); } catch { /* Keep the current setting. */ }
    motionSetting();
  });
  lessMotion.addEventListener('change', motionSetting);
  motionSetting();

  function displayPrompt() {
    $('writing-prompt').textContent = StillroomAssistant.frames[promptIndex];
  }
  promptIndex = Number(today().slice(-2)) % StillroomAssistant.frames.length;
  displayPrompt();
  $('another-prompt').addEventListener('click', () => {
    promptIndex = (promptIndex + 1) % StillroomAssistant.frames.length;
    displayPrompt();
  });
  $('assistant-panel').addEventListener('toggle', async () => {
    if (!$('assistant-panel').open) {
      draftRequest?.abort();
      return;
    }
    const state = await StillroomAssistant.availability();
    if (!$('assistant-panel').open) return;
    $('ai-controls').hidden = state === 'unavailable';
    $('ai-capability').textContent = state === 'unavailable'
      ? 'On-device AI isn’t available here. The prompts below work in any browser.'
      : state === 'available' ? 'Suggestions run on this device. Only the notes you put below are used.'
        : 'Your browser can download the AI model when you first generate. Your notes stay on this device.';
  });
  $('ai-use-entry').addEventListener('click', () => {
    const body = $('body').value;
    if (body.length > StillroomAssistant.maxInput) {
      assistantStatus('This entry is longer than 2,200 characters. Paste a shorter passage instead.', true);
      return;
    }
    $('ai-context').value = body;
    $('ai-context').focus();
    assistantStatus(body ? 'Entry copied into the assistant field. Nothing has run yet.' : 'The entry is still blank.');
  });
  $('ai-stop').addEventListener('click', () => draftRequest?.abort());
  $('ai-generate').addEventListener('click', async () => {
    if (busy || draftRequest) return;
    const kind = $('ai-task').value;
    const controller = new AbortController();
    draftRequest = controller;
    suggestion = '';
    $('ai-output').textContent = '';
    $('ai-result').hidden = true;
    $('ai-generate').disabled = true;
    $('ai-stop').hidden = false;
    assistantStatus('Working on a suggestion…');
    try {
      const result = await StillroomAssistant.generate(kind, $('ai-context').value, {
        signal: controller.signal,
        progress: percent => {
          if (draftRequest === controller && Number.isFinite(percent)) assistantStatus(`Downloading the on-device model… ${percent}%`);
        }
      });
      if (draftRequest !== controller || controller.signal.aborted) return;
      suggestion = result;
      $('ai-output').textContent = result;
      $('ai-result').hidden = false;
      $('ai-apply').hidden = kind === 'start';
      assistantStatus('Suggestion ready. Nothing was added to your entry.');
    } catch (error) {
      if (draftRequest === controller) {
        assistantStatus(controller.signal.aborted ? 'Suggestion stopped.' : (error.name === 'QuotaExceededError'
          ? 'The on-device model couldn’t fit this passage. Try fewer notes.' : error.message || 'Could not generate a suggestion.'), !controller.signal.aborted);
      }
    } finally {
      if (draftRequest === controller) {
        draftRequest = null;
        $('ai-generate').disabled = false;
        $('ai-stop').hidden = true;
      }
    }
  });
  function insertSuggestion(text) {
    if (text.length > $('body').maxLength) {
      assistantStatus('The resulting entry would be longer than 12,000 characters. Shorten the draft first.', true);
      return;
    }
    $('body').value = text;
    wordCount();
    $('body').focus();
    assistantStatus('Added to the editor. Review it, then save if you want to keep it.');
  }
  $('ai-append').addEventListener('click', () => {
    if (busy || !suggestion) return;
    const body = $('body').value.trimEnd();
    insertSuggestion(body ? `${body}\n\n${suggestion}` : suggestion);
  });
  $('ai-replace').addEventListener('click', async () => {
    if (busy || !suggestion) return;
    const replacement = suggestion;
    if ($('body').value && !(await approve('Replace the entry text?', 'This replaces the text in the editor, not the saved entry. You can still leave without saving.'))) return;
    if (!busy && replacement === suggestion) insertSuggestion(replacement);
  });
  $('entry-form').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const values = line();
      const id = selected ?? (crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
        byte => byte.toString(16).padStart(2, '0')).join(''));
      const item = StillroomThreads.validateEntry({ ...values, id, tags: StillroomThreads.readTags(values.tags) });
      const next = StillroomThreads.validateEntries([...entries.filter(entry => entry.id !== id), item]);
      if (mode === 'unlocked') persist(await StillroomVault.seal(session, next));
      entries = next;
      calendarDate = item.date;
      fill(item);
      tell(mode === 'sample' ? 'Saved in this sample session only.' : 'Saved in the encrypted vault.');
    });
  });
  $('delete').addEventListener('click', async () => {
    if (!selected || busy || !(await approve('Delete this entry?', 'The entry and any unsaved changes will be removed from this journal.')) || busy) return;
    run(async () => {
      const next = entries.filter(entry => entry.id !== selected);
      if (mode === 'unlocked') persist(await StillroomVault.seal(session, next));
      entries = next;
      fill(StillroomThreads.browse(entries)[0] ?? null);
      tell('Entry deleted.');
    });
  });
  $('export').addEventListener('click', () => {
    if (busy || mode !== 'unlocked' || !stored) return;
    const url = URL.createObjectURL(new Blob([stored], { type: 'application/json' }));
    const link = element('a');
    link.href = url;
    link.download = `stillroom-${today()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    tell(isDirty() ? 'Encrypted backup downloaded. Unsaved edits are not included.' : 'Encrypted backup downloaded.');
  });
  window.addEventListener('beforeunload', event => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = true;
  });

  try { stored = localStorage.getItem(storeKey); } catch { /* The sample still works without storage. */ }
  goToVault(false);
})();
