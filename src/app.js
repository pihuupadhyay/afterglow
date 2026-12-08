'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const storeKey = 'stillroom.encrypted-vault.v1';
  const notice = $('notice'), dialog = $('confirm');
  const fields = ['date', 'mood', 'title', 'body', 'tags', 'people-names'];
  let stored = null, session = null, entries = [], selected = null, basis = '', view = 'journal', mode = 'sample', busy = false;
  let profileName = '', gateChoice = 'signup', signupStep = 1;
  let calendarDate = today(), draftRequest, suggestion = '', promptIndex = 0;
  let deviceState = 'checking', echoed = false;
  let confirmation;
  let workspace, preferences = StillroomVault.settings(), reminderDay = '';
  let entryListPreference;
  try { entryListPreference = sessionStorage.getItem('stillroom.entries-view'); } catch { /* Use the screen-size default. */ }
  const narrow = matchMedia('(max-width: 700px)');
  const wideSidebar = matchMedia('(min-width: 1000px)');
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let desktopSidebar = true, mobileSidebar = false;
  try { desktopSidebar = sessionStorage.getItem('stillroom.sidebar.v1') !== 'closed'; } catch { /* Use the desktop default. */ }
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
    finally { buttons.forEach(button => { button.disabled = false; }); busy = false; refreshProvider(); }
  }

  function resolveConfirmation(accepted) {
    const resolve = confirmation;
    confirmation = null;
    if (dialog.open) dialog.close(accepted ? 'yes' : 'cancel');
    resolve?.(accepted);
  }
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    resolveConfirmation(event.submitter?.value === 'yes');
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    resolveConfirmation(false);
  });
  dialog.addEventListener('close', () => { if (!dialog.open && confirmation) resolveConfirmation(false); });
  function approve(title, description, action = 'Continue') {
    if (dialog.open || confirmation) return Promise.resolve(false);
    $('confirm-title').textContent = title;
    $('confirm-copy').textContent = description;
    $('confirm-yes').textContent = action;
    dialog.returnValue = 'cancel';
    dialog.showModal();
    return new Promise(resolve => { confirmation = resolve; });
  }
  const leave = () => isDirty() ? approve('Leave this draft?', 'Your unsaved edits will be lost.') : Promise.resolve(true);

  function persist(raw, name = profileName) {
    if (localStorage.getItem(storeKey) !== stored) throw new Error('The vault changed in another tab. Reload before saving to avoid overwriting it.');
    if (name) raw = StillroomVault.withProfile(raw, name);
    try { localStorage.setItem(storeKey, raw); }
    catch { throw new Error('Could not save to browser storage. Check available space or whether site storage is blocked.'); }
    stored = raw;
    profileName = name;
  }

  const notebookOpen = () => mode === 'sample' || mode === 'unlocked';
  const sidebarOpen = () => wideSidebar.matches ? desktopSidebar : mobileSidebar;
  function syncSidebar() {
    const active = notebookOpen(), open = active && sidebarOpen();
    const drawer = open && !wideSidebar.matches;
    const toggle = $('sidebar-toggle'), sidebar = $('app-sidebar');
    if (active && !open && sidebar.contains(document.activeElement)) toggle.focus();
    document.body.dataset.sidebar = !active ? 'inactive' : open ? 'open' : 'closed';
    toggle.hidden = !active;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Hide sidebar' : 'Show sidebar');
    toggle.title = open ? 'Hide sidebar' : 'Show sidebar';
    sidebar.inert = active && !open;
    if (active && !open) sidebar.setAttribute('aria-hidden', 'true');
    else sidebar.removeAttribute('aria-hidden');
    $('sidebar-scrim').hidden = !drawer;
    document.querySelector('main').inert = drawer;
    document.querySelector('footer').inert = drawer;
    $('rail-status').hidden = !active;
    $('rail-status').textContent = mode === 'sample' ? 'Sample notebook · Session only' : 'Private notebook · Stored on this device';
  }
  function setSidebar(open, focus = true) {
    if (!notebookOpen()) return;
    if (wideSidebar.matches) {
      desktopSidebar = open;
      try { sessionStorage.setItem('stillroom.sidebar.v1', open ? 'open' : 'closed'); } catch { /* Keep the in-memory setting. */ }
    } else mobileSidebar = open;
    syncSidebar();
    if (!focus) return;
    if (open && !wideSidebar.matches) $('tabs').querySelector('[aria-pressed="true"]')?.focus();
    else if (!open) $('sidebar-toggle').focus();
  }
  $('sidebar-toggle').addEventListener('click', () => {
    setSidebar(!sidebarOpen());
    AfterglowSound.play('drawer');
  });
  $('sidebar-scrim').addEventListener('click', () => setSidebar(false));
  wideSidebar.addEventListener('change', () => { mobileSidebar = false; syncSidebar(); });
  document.addEventListener('keydown', event => {
    if (!notebookOpen() || wideSidebar.matches || !mobileSidebar || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') { event.preventDefault(); setSidebar(false); return; }
    if (event.key !== 'Tab') return;
    const controls = [$('sidebar-toggle'), ...$('app-sidebar').querySelectorAll('button:not([disabled]), a[href]')]
      .filter(el => el.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });

  function refreshContext() {
    const active = notebookOpen();
    const opening = mode === 'opening';
    document.body.dataset.surface = opening ? 'opening' : !active ? 'locked' : StillroomWorkspace.owned.has(view) ? 'workspace' : 'editor';
    document.body.dataset.view = active ? view : '';
    $('tabs').hidden = !active;
    $('gate').hidden = active || opening;
    $('unlock-scene').hidden = !opening;
    $('workspace').hidden = !active || !StillroomWorkspace.owned.has(view);
    $('desk-hero').hidden = !active || StillroomWorkspace.owned.has(view);
    if (!$('desk-hero').hidden) {
      $('desk-hero').querySelector('h1').textContent = { journal: 'Journal', calendar: 'Calendar', threads: 'Threads' }[view] || 'Your notebook';
      StillroomPageArt.apply($('desk-hero'), view);
    }
    $('journal').hidden = !active || view !== 'journal';
    $('threads').hidden = !active || view !== 'threads';
    $('calendar').hidden = !active || view !== 'calendar';
    $('vault-tools').hidden = mode !== 'unlocked';
    $('setup-recovery').textContent = session?.recovery ? 'Replace recovery key' : 'Set up recovery key';
    $('vault-control').hidden = !active;
    $('vault-control').textContent = mode === 'unlocked' ? 'Lock vault' : 'Sign in';
    $('today-label').textContent = weekdayDate.format(new Date(`${today()}T00:00:00Z`));
    $('context').textContent = mode === 'sample' ? 'Sample notebook · Session only' : mode === 'unlocked' ? `${preferences.displayName || profileName} · Private notebook` : '';
    const navView = view === 'ambient' ? 'settings' : view;
    for (const tab of $('tabs').querySelectorAll('button')) tab.setAttribute('aria-pressed', String(tab.dataset.view === navView));
    syncSidebar();
  }

  function renderGate() {
    const empty = mode === 'create', signingUp = gateChoice === 'signup';
    const restoring = empty && Boolean($('backup').files.length);
    const staged = empty && signingUp && !restoring;
    const first = staged && signupStep === 1, second = staged && signupStep === 2;
    $('auth-step-label').textContent = staged ? `STEP ${signupStep} OF 2` : 'ON THIS DEVICE';
    $('signup-back').hidden = !second;
    $('auth-choices').hidden = second;
    $('vault-title').textContent = second ? 'Choose your passcode' : signingUp ? 'Make it yours' : 'Welcome back';
    $('vault-description').textContent = restoring ? 'Enter the notebook username and passcode from your backup.'
      : first ? 'Choose a username for your notebook.'
        : second ? 'Use at least 12 characters. You’ll use this passcode to open your notebook.'
      : signingUp ? 'This browser already has a notebook. Sign in to keep using it.'
      : empty ? 'There’s no notebook in this browser yet. Sign up or restore a backup.'
        : profileName ? 'Enter your username and passcode to open this notebook.'
          : 'Keep your existing notebook: choose a username and enter the passcode you already use.';
    for (const button of document.querySelectorAll('[data-auth]')) button.setAttribute('aria-pressed', String(button.dataset.auth === gateChoice));
    const fields = restoring || signingUp === empty;
    $('vault-fields').hidden = !fields;
    $('vault-submit').hidden = !fields;
    $('username-fields').hidden = second;
    $('username').disabled = !fields || second;
    $('password-fields').hidden = first;
    $('password').disabled = !fields || first;
    $('password').autocomplete = signingUp && !restoring ? 'new-password' : 'current-password';
    $('repeat').hidden = !second;
    $('repeat-label').hidden = $('repeat').hidden;
    $('restore').hidden = !empty || second;
    $('forgot').hidden = (empty && !restoring) || (!empty && signingUp);
    $('forgot').querySelector('summary').textContent = restoring ? 'Restore with a recovery key' : 'Forgot password?';
    $('locked-reset').hidden = mode !== 'locked' || signingUp;
    const canRecover = !empty && StillroomVault.hasRecovery(stored);
    $('recover-form').hidden = !canRecover && !restoring;
    $('forgot-note').textContent = canRecover || restoring ? 'Enter the recovery key you saved and choose a new passcode.'
      : 'This notebook doesn’t have a recovery key. A passcode can’t be reset without one.';
    $('vault-submit').textContent = restoring ? 'Restore backup' : first ? 'Continue to passcode' : signingUp ? 'Create notebook' : 'Open notebook';
  }

  function revealPassword(show) {
    for (const id of ['password', 'repeat']) $(id).type = show ? 'text' : 'password';
    $('reveal').setAttribute('aria-pressed', String(show));
    $('reveal').textContent = show ? 'Hide' : 'Show';
    $('reveal').setAttribute('aria-label', show ? 'Hide passcodes' : 'Show passcodes');
  }

  function goToVault(focus = true) {
    mode = stored === null ? 'create' : 'locked';
    gateChoice = stored === null ? 'signup' : 'signin';
    signupStep = 1;
    mobileSidebar = false;
    delete document.body.dataset.transition;
    session = null;
    StillroomCloud.attach(null);
    workspace?.reset();
    preferences = StillroomVault.settings();
    reminderDay = '';
    $('reminder-banner').hidden = true;
    entries = [];
    $('filter').value = '';
    $('vault-form').reset();
    $('recover-form').reset();
    $('username').value = profileName;
    $('recover-username').value = profileName;
    $('recover-status').textContent = '';
    $('erase-token').value = '';
    $('erase-vault').disabled = true;
    $('forgot').open = false;
    $('locked-reset').open = false;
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
    if (focus) $(profileName ? 'password' : 'username').focus();
  }

  function showJournal(nextMode) {
    mode = nextMode;
    mobileSidebar = false;
    delete document.body.dataset.transition;
    StillroomCloud.attach(mode === 'unlocked' ? session?.account : null, mode === 'sample');
    preferences = StillroomVault.settings(mode === 'unlocked' ? session.settings : undefined);
    view = 'today';
    workspace.reset();
    $('vault-form').reset();
    $('recover-form').reset();
    $('forgot').open = false;
    $('filter').value = '';
    calendarDate = StillroomThreads.browse(entries)[0]?.date ?? today();
    updateEntryIndex();
    tell();
    fill(StillroomThreads.browse(entries)[0] ?? null);
    refreshContext();
    workspace.show(view);
    checkReminder();
  }

  function fill(entry, date = today()) {
    selected = entry?.id ?? null;
    const values = { date: entry?.date ?? date, title: entry?.title ?? '',
      body: entry?.body ?? '', mood: entry?.mood ?? '', tags: entry?.tags.join(', ') ?? '',
      'people-names': entry?.people?.join(', ') ?? '' };
    for (const name of fields) $(name).value = values[name];
    const editor = $('entry-form');
    editor.dataset.pageTurn = editor.dataset.pageTurn === 'one' ? 'two' : 'one';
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

  function openPage(entry, date = today(), text = '', mood = '') {
    calendarDate = entry?.date ?? date;
    setView('journal');
    fill(entry, date);
    if (!entry) {
      if (text) { $('body').value = text; wordCount(); }
      if (mood) $('mood').value = mood;
    }
    $(entry || text ? 'body' : 'title').focus();
  }

  function moveCalendar(date, focusDay = false) {
    if (date !== calendarDate) AfterglowSound.play('tap');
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
    $('assistant-panel').open = false;
    $('ai-context').value = '';
    clearSuggestion();
    $('ai-stop').hidden = true;
    $('ai-generate').disabled = false;
    assistantStatus('');
  }

  function clearSuggestion() {
    suggestion = '';
    $('ai-output').textContent = '';
    $('ai-result').hidden = true;
  }

  function aiExcerptLimit() {
    return mode === 'sample' && $('ai-provider').value === 'cloud' ? StillroomCloud.sampleLimit : StillroomAssistant.maxInput;
  }

  function refreshProvider() {
    const cloud = $('ai-provider').value === 'cloud';
    const example = mode === 'sample';
    const allowed = StillroomCloud.cloudAllowed();
    $('cloud-toggle').disabled = busy || !StillroomCloud.enabled;
    $('cloud-toggle').setAttribute('aria-checked', String(allowed));
    $('cloud-pill').textContent = allowed ? 'On' : 'Off';
    $('ai-controls').hidden = cloud ? !StillroomCloud.available()
      : echoed || deviceState === 'checking' || deviceState === 'unavailable';
    $('ai-access').hidden = !cloud || !StillroomCloud.enabled || allowed;
    $('ai-cloud-action').disabled = busy;
    $('ai-cloud-action').textContent = example ? 'Turn on sample Cloud AI' : 'Turn on Cloud AI';
    const limit = aiExcerptLimit();
    $('ai-context').maxLength = limit;
    $('ai-limit').textContent = `(up to ${limit.toLocaleString()} characters)`;
    $('ai-generate').disabled = busy || Boolean(draftRequest) || (cloud && !allowed);
    $('ai-capability').textContent = cloud
      ? !StillroomCloud.enabled ? 'Cloud AI isn’t connected on this site yet.'
        : example ? (allowed ? 'Sample Cloud AI is on. Use fictional text; the sample has a shared daily limit.'
          : 'Try Cloud AI without signing in. Use fictional text; the sample has a shared daily limit.')
          : allowed ? 'Cloud AI is on. Generate sends only the notes below to Cloudflare Workers AI.'
            : 'Cloud AI is off. Use the switch above the entry to turn it on.'
      : echoed ? 'This browser exposes a test model, not a working editor. Try Cloud AI or a writing prompt.'
        : deviceState === 'checking' ? 'Checking browser support…'
          : deviceState === 'unavailable' ? 'On-device AI isn’t available here. The writing prompts still work.'
            : deviceState === 'available' ? 'Edits run on this device. Only the text below is used.'
              : 'Your browser may download a model when you first generate. Your notes stay on this device.';
    workspace?.syncCloud();
  }

  function updateEntryIndex() {
    $('entry-index').open = entryListPreference ? entryListPreference === 'open' : !narrow.matches;
  }

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = element('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderTimeline() {
    const visible = StillroomThreads.browse(entries, $('filter').value);
    const rows = [];
    let currentMonth;
    for (const [i, entry] of visible.entries()) {
      if (entry.date.slice(0, 7) !== currentMonth) {
        currentMonth = entry.date.slice(0, 7);
        rows.push(element('h3', month.format(new Date(`${entry.date}T00:00:00Z`)), 'month'));
      }
      const button = element('button', undefined, 'entry-row');
      button.type = 'button';
      button.style.setProperty('--row-delay', `${Math.min(i, 6) * 22}ms`);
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
    delete document.body.dataset.transition;
    if (next !== 'journal') resetAssistant();
    if (!StillroomWorkspace.owned.has(next)) workspace?.close();
    view = next;
    refreshContext();
    tell();
    if (next === 'threads') renderThreads();
    if (next === 'calendar') renderCalendar();
    if (StillroomWorkspace.owned.has(next)) workspace.show(next);
  }

  async function navigateView(next) {
    if (!next || busy) return;
    if (next === view) {
      if (!wideSidebar.matches && mobileSidebar) setSidebar(false);
      return;
    }
    if (!(await leave()) || busy) return;
    const fromDrawer = !wideSidebar.matches && mobileSidebar;
    if (fromDrawer) setSidebar(false, false);
    if (isDirty()) fill(entries.find(entry => entry.id === selected) ?? null, JSON.parse(basis).date);
    if (next === 'calendar' && $('date').value) calendarDate = $('date').value;
    setView(next);
    AfterglowSound.play('click');
    if (fromDrawer) {
      const heading = StillroomWorkspace.owned.has(next) ? $('workspace').querySelector('h1') : $('desk-hero').querySelector('h1');
      if (heading) { heading.tabIndex = -1; heading.focus(); }
    }
  }
  $('tabs').addEventListener('click', event => { void navigateView(event.target.closest('button')?.dataset.view); });
  $('reveal').addEventListener('click', () => revealPassword($('password').type === 'password'));
  async function lockNotebook() {
    if (busy || !(await leave()) || busy) return;
    if (workspace.hasDraft() && !(await approve('Discard the quick entry?', 'The unsaved quick entry will be cleared when you lock the notebook.'))) return;
    if (!busy) goToVault();
  }
  $('vault-control').addEventListener('click', lockNotebook);
  $('return').addEventListener('click', () => run(async () => {
    entries = StillroomThreads.validateEntries(StillroomSample);
    await showUnlockScene('Opening the sample notebook…');
    showJournal('sample');
    AfterglowSound.play('open');
    const heading = $('workspace').querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }));
  $('backup').addEventListener('change', renderGate);
  for (const button of document.querySelectorAll('[data-auth]')) button.addEventListener('click', () => {
    if (busy) return;
    gateChoice = button.dataset.auth;
    signupStep = 1;
    $('backup').value = '';
    $('password').value = '';
    $('repeat').value = '';
    revealPassword(false);
    tell();
    renderGate();
  });
  $('signup-back').addEventListener('click', () => {
    if (busy) return;
    signupStep = 1;
    $('password').value = $('repeat').value = '';
    revealPassword(false);
    tell();
    renderGate();
    $('username').focus();
  });

  async function showUnlockScene(message = 'Opening your notebook…') {
    if (lessMotion.matches || document.documentElement.dataset.motion === 'off' || document.hidden) return;
    const star = $('unlock-star');
    await new Promise(resolve => {
      function finish() {
        clearTimeout(timer);
        star.removeEventListener('animationend', ended);
        lessMotion.removeEventListener('change', preferenceChanged);
        document.removeEventListener('visibilitychange', visibilityChanged);
        resolve();
      }
      const ended = event => { if (event.target === star) finish(); };
      const preferenceChanged = () => { if (lessMotion.matches) finish(); };
      const visibilityChanged = () => { if (document.hidden) finish(); };
      const timer = setTimeout(finish, 1600);
      star.addEventListener('animationend', ended);
      lessMotion.addEventListener('change', preferenceChanged);
      document.addEventListener('visibilitychange', visibilityChanged);
      $('unlock-status').textContent = message;
      mode = 'opening';
      tell();
      refreshContext();
      $('unlock-scene-title').focus({ preventScroll: true });
    });
  }

  async function enterVault(opened, name, rewrite) {
    if (opened.profile && opened.profile !== name) throw new Error('That username does not match this notebook.');
    const next = StillroomThreads.validateEntries(opened.data ?? []);
    if (rewrite || !opened.session.account || !profileName) {
      StillroomVault.prepareAccount(opened.session);
      persist(await StillroomVault.seal(opened.session, next), name);
    }
    entries = next;
    session = opened.session;
    await showUnlockScene();
    showJournal('unlocked');
    AfterglowSound.play('open');
    document.body.dataset.transition = 'unlocked';
    $('quick-memory').focus({ preventScroll: true });
  }
  $('vault-form').addEventListener('submit', event => {
    event.preventDefault();
    if ($('vault-fields').hidden) return;
    run(async () => {
      const name = StillroomVault.username($('username').value);
      if (mode === 'create' && gateChoice === 'signup' && signupStep === 1 && !$('backup').files.length) {
        $('username').value = name;
        signupStep = 2;
        tell();
        renderGate();
        $('password').focus();
        return;
      }
      const pass = $('password').value;
      if (mode === 'locked') {
        if (profileName && profileName !== name) throw new Error('That username does not match this notebook.');
        await enterVault(await StillroomVault.open(stored, pass), name, false);
      } else if (mode === 'create') {
        const file = $('backup').files[0];
        let opened;
        if (file) {
          if (file.size > StillroomVault.maxEnvelope) throw new Error('This backup is too large.');
          opened = await StillroomVault.open(await file.text(), pass);
        } else {
          if (gateChoice !== 'signup') throw new Error('Sign up or restore a backup first.');
          if (pass !== $('repeat').value) throw new Error('The passcodes do not match.');
          opened = await StillroomVault.create(pass);
        }
        await enterVault(opened, name, true);
      } else return;
      tell('Notebook unlocked.');
    });
  });
  $('recover-form').addEventListener('submit', event => {
    event.preventDefault();
    const file = mode === 'create' && $('backup').files[0];
    if (mode !== 'locked' && !file) return;
    run(async () => {
      const status = $('recover-status');
      status.textContent = '';
      try {
        const name = StillroomVault.username($('recover-username').value);
        if (profileName && profileName !== name) throw new Error('That username does not match this notebook.');
        const pass = $('recover-pass').value;
        if (pass !== $('recover-repeat').value) throw new Error('The new passcodes do not match.');
        if (file && file.size > StillroomVault.maxEnvelope) throw new Error('This backup is too large.');
        const opened = await StillroomVault.recover(file ? await file.text() : stored, $('recover-code').value, pass);
        await enterVault(opened, name, true);
        tell('Passcode reset. Your notebook is unlocked.');
      } catch (error) {
        status.classList.add('error');
        status.textContent = error.message;
      }
    });
  });
  const recoveryDialog = $('recovery-dialog');
  function recoveryReset() {
    $('setup-recovery-form').reset();
    $('setup-recovery-form').hidden = false;
    $('recovery-result').hidden = true;
    $('recovery-output').textContent = '';
    $('recovery-status').textContent = '';
  }
  $('setup-recovery').addEventListener('click', () => {
    if (busy || mode !== 'unlocked') return;
    recoveryReset();
    $('recovery-title').textContent = session.recovery ? 'Replace recovery key' : 'Set up a recovery key';
    recoveryDialog.showModal();
    $('recovery-password').focus();
  });
  recoveryDialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  recoveryDialog.addEventListener('close', recoveryReset);
  recoveryDialog.querySelectorAll('[data-close-recovery]').forEach(button => {
    button.addEventListener('click', () => {
      if (busy) return;
      recoveryReset();
      recoveryDialog.close();
    });
  });
  $('setup-recovery-form').addEventListener('submit', event => {
    event.preventDefault();
    if (mode !== 'unlocked' || !recoveryDialog.open) return;
    run(async () => {
      const status = $('recovery-status');
      status.textContent = '';
      try {
        const updated = await StillroomVault.enableRecovery(stored, $('recovery-password').value);
        persist(updated.raw);
        session = updated.session;
        refreshContext();
        $('setup-recovery-form').reset();
        $('setup-recovery-form').hidden = true;
        $('recovery-output').textContent = updated.code;
        $('recovery-result').hidden = false;
        $('recovery-title').textContent = 'Save your recovery key';
      } catch (error) {
        status.classList.add('error');
        status.textContent = error.message;
      }
    });
  });
  $('download-recovery').addEventListener('click', () => {
    const code = $('recovery-output').textContent;
    if (code) download(`stillroom-recovery-${today()}.txt`, `${code}\n`, 'text/plain');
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
  $('entry-index').querySelector('summary').addEventListener('click', () => {
    entryListPreference = $('entry-index').open ? 'closed' : 'open';
    try { sessionStorage.setItem('stillroom.entries-view', entryListPreference); } catch { /* Keep the in-memory preference. */ }
  });
  narrow.addEventListener('change', updateEntryIndex);
  window.addEventListener('focus', refreshProvider);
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
    $('editor-prompt-art').replaceChildren(StillroomPageArt.promptArt(promptIndex));
  }
  promptIndex = Number(today().slice(-2)) % StillroomAssistant.frames.length;
  displayPrompt();
  $('another-prompt').addEventListener('click', () => {
    AfterglowSound.play('paper');
    promptIndex = (promptIndex + 1) % StillroomAssistant.frames.length;
    displayPrompt();
  });
  $('ai-open').addEventListener('click', () => {
    if (!$('assistant-panel').open) $('ai-task').value = 'polish';
    $('assistant-panel').open = true;
    $('assistant-panel').querySelector('summary').focus();
  });
  $('ai-provider').addEventListener('change', () => {
    draftRequest?.abort();
    clearSuggestion();
    assistantStatus('');
    refreshProvider();
  });
  async function toggleCloud(openAssistant = true) {
    if (busy || !StillroomCloud.enabled) return;
    if (StillroomCloud.cloudAllowed()) {
      StillroomCloud.setAllowed(false);
      if ($('ai-provider').value === 'cloud') {
        draftRequest?.abort();
        clearSuggestion();
        assistantStatus('Cloud AI is off. No new excerpts will be sent.');
      }
      refreshProvider();
      return;
    }
    if (!StillroomCloud.available()) {
      $('ai-provider').value = 'cloud';
      if (openAssistant) $('assistant-panel').open = true;
      refreshProvider();
      if (openAssistant) $('ai-cloud-action').focus();
      return;
    }
    if (!StillroomCloud.hasConsent() && !(await approve('Turn on Cloud AI?',
      mode === 'sample' ? 'Generate sends only the notes you enter to Cloudflare Workers AI. Use fictional text in the sample. The sample has a shared daily limit.'
        : 'While this notebook is unlocked, Generate can send the notes in the assistant field to Cloudflare Workers AI. Nothing is sent automatically. You can switch it off anytime.',
      'Turn on'))) return;
    if (!StillroomCloud.available()) {
      refreshProvider();
      return;
    }
    StillroomCloud.setAllowed(true);
    if ($('ai-provider').value !== 'cloud') {
      draftRequest?.abort();
      clearSuggestion();
    }
    $('ai-provider').value = 'cloud';
    if (openAssistant) $('assistant-panel').open = true;
    refreshProvider();
    assistantStatus('Cloud AI is on. Only Generate sends an excerpt.');
  }
  $('cloud-toggle').addEventListener('click', () => toggleCloud());
  $('ai-cloud-action').addEventListener('click', () => {
    if (busy || !StillroomCloud.enabled) return;
    $('cloud-toggle').click();
  });
  $('assistant-panel').addEventListener('toggle', async () => {
    $('ai-open').setAttribute('aria-expanded', String($('assistant-panel').open));
    if (!$('assistant-panel').open) {
      draftRequest?.abort();
      return;
    }
    deviceState = await StillroomAssistant.availability();
    if (!$('assistant-panel').open) return;
    if ((deviceState === 'unavailable' || echoed) && StillroomCloud.enabled) $('ai-provider').value = 'cloud';
    refreshProvider();
  });
  $('ai-use-entry').addEventListener('click', () => {
    const body = $('body').value;
    const limit = aiExcerptLimit();
    if (body.length > limit) {
      assistantStatus(`This entry is longer than ${limit.toLocaleString()} characters. Paste a shorter passage instead.`, true);
      return;
    }
    $('ai-context').value = body;
    $('ai-context').focus();
    assistantStatus(body ? 'Entry copied into the assistant field. Nothing has run yet.' : 'The entry is still blank.');
  });
  $('ai-stop').addEventListener('click', () => draftRequest?.abort());
  $('ai-generate').addEventListener('click', async () => {
    if (busy || draftRequest) return;
    const kind = $('ai-task').value, notes = $('ai-context').value;
    const cloud = $('ai-provider').value === 'cloud';
    const limit = aiExcerptLimit();
    if (notes.trim().length > limit) {
      assistantStatus(`Use an excerpt of ${limit.toLocaleString()} characters or fewer.`, true);
      return;
    }
    let input;
    try { input = StillroomAssistant.prepare(kind, notes); }
    catch (error) { assistantStatus(error.message, true); return; }
    if (cloud && !StillroomCloud.cloudAllowed()) {
      refreshProvider();
      return;
    }
    if (busy || draftRequest || !$('assistant-panel').open) return;
    const controller = new AbortController();
    draftRequest = controller;
    suggestion = '';
    $('ai-output').textContent = '';
    $('ai-result').hidden = true;
    $('ai-generate').disabled = true;
    $('ai-stop').hidden = false;
    assistantStatus('Working on a suggestion…');
    try {
      const result = cloud ? StillroomAssistant.checkResult(await StillroomCloud.edit(kind, notes.trim(), controller.signal), input)
        : await StillroomAssistant.generate(kind, notes, {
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
        if (!cloud && error.code === 'MODEL_ECHO') echoed = true;
        refreshProvider();
        assistantStatus(controller.signal.aborted ? 'Suggestion stopped.' : (error.name === 'QuotaExceededError'
          ? 'The on-device model couldn’t fit this passage. Try fewer notes.' : error.message || 'Could not generate a suggestion.'), !controller.signal.aborted);
      }
    } finally {
      if (draftRequest === controller) {
        draftRequest = null;
        $('ai-stop').hidden = true;
        refreshProvider();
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
  function entryId() {
    return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
  }
  async function replaceEntries(next) {
    const validated = StillroomThreads.validateEntries(next);
    if (mode === 'unlocked') persist(await StillroomVault.seal(session, validated));
    entries = validated;
  }
  async function saveQuick(text, mood) {
    if (!['unlocked', 'sample'].includes(mode) || !text.trim() || busy) return false;
    let saved = false;
    await run(async () => {
      const item = StillroomThreads.validateEntry({
        id: entryId(), date: today(), title: StillroomNotebook.quickTitle(text), body: text,
        tags: [], mood
      });
      await replaceEntries([...entries, item]);
      calendarDate = item.date;
      fill(item);
      saved = true;
      AfterglowSound.play('save');
    });
    return saved;
  }
  $('entry-form').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const values = line();
      const id = selected ?? entryId();
      const item = StillroomThreads.validateEntry({ ...values, id, tags: StillroomThreads.readTags(values.tags),
        people: StillroomThreads.readPeople(values['people-names']) });
      await replaceEntries([...entries.filter(entry => entry.id !== id), item]);
      calendarDate = item.date;
      fill(item);
      tell(mode === 'sample' ? 'Saved in this sample session only.' : 'Saved in the encrypted vault.');
      AfterglowSound.play('save');
    });
  });
  $('delete').addEventListener('click', async () => {
    if (!selected || busy || !(await approve('Delete this entry?', 'The entry and any unsaved changes will be removed from this journal.')) || busy) return;
    run(async () => {
      await replaceEntries(entries.filter(entry => entry.id !== selected));
      fill(StillroomThreads.browse(entries)[0] ?? null);
      tell('Entry deleted.');
    });
  });
  $('export').addEventListener('click', () => {
    if (busy || mode !== 'unlocked' || !stored) return;
    download(`stillroom-${today()}.json`, stored, 'application/json');
    tell(isDirty() ? 'Encrypted backup downloaded. Unsaved edits are not included.' : 'Encrypted backup downloaded.');
  });

  function checkReminder() {
    if (!['sample', 'unlocked'].includes(mode) || !preferences.reminder || reminderDay === today()) return;
    const now = new Date();
    const localTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (localTime < preferences.reminder) return;
    reminderDay = today();
    $('reminder-banner').hidden = false;
    if (mode === 'unlocked' && typeof Notification === 'function' && Notification.permission === 'granted') {
      try { new Notification('Afterglow', { body: 'It’s time for a little writing.' }); } catch { /* The in-app reminder still appears. */ }
    }
  }
  $('dismiss-reminder').addEventListener('click', () => { $('reminder-banner').hidden = true; });

  async function saveSettings(change) {
    if (!['sample', 'unlocked'].includes(mode) || busy) return false;
    const next = StillroomVault.settings({ ...preferences, ...change });
    let saved = false;
    await run(async () => {
      if (mode === 'unlocked') {
        persist(await StillroomVault.seal({ ...session, settings: next }, entries));
        session.settings = next;
      }
      if (next.reminder !== preferences.reminder) {
        reminderDay = '';
        $('reminder-banner').hidden = true;
      }
      preferences = next;
      refreshContext();
      tell(Object.hasOwn(change, 'reminder') ? (next.reminder ? `Reminder saved for ${next.reminder}.` : 'Reminder turned off.') : 'Profile saved.');
      checkReminder();
      saved = true;
    });
    return saved;
  }

  async function enableNotifications() {
    if (typeof Notification !== 'function') { tell('This browser does not support notifications. In-app reminders still work.'); return; }
    const access = await Notification.requestPermission();
    tell(access === 'granted' ? 'Browser notifications are allowed while this notebook is open.'
      : 'Browser notifications are off. In-app reminders still work.');
  }
  async function exportText(copy = false) {
    if (busy || !(await approve('Export readable text?', 'This export is not encrypted. It contains saved text, dates, tags, people, and moods.', copy ? 'Copy JSON' : 'Download JSON'))) return;
    const text = JSON.stringify({ format: 'stillroom-text', version: 1, entries }, null, 2);
    if (copy) {
      try { await navigator.clipboard.writeText(text); tell('Readable JSON copied. Your clipboard manager may keep a copy.'); }
      catch { tell('Could not copy to the clipboard. Use Export text & metadata to download it instead.', true); }
      return;
    }
    download(`stillroom-text-${today()}.json`, text, 'application/json');
    tell('Readable export downloaded. Unsaved drafts are not included.');
  }
  async function eraseNotebook() {
    await run(async () => {
      if (localStorage.getItem(storeKey) !== stored) throw new Error('The vault changed in another tab. Reload before resetting it.');
      localStorage.removeItem(storeKey);
      stored = null;
      profileName = '';
      goToVault(false);
      tell('The vault was removed from this browser.');
    });
    $('erase-vault').disabled = mode !== 'locked' || $('erase-token').value !== 'ERASE';
  }
  $('erase-token').addEventListener('input', () => { $('erase-vault').disabled = $('erase-token').value !== 'ERASE'; });
  $('locked-backup').addEventListener('click', () => {
    if (mode !== 'locked' || !stored || busy) return;
    download(`stillroom-locked-${today()}.json`, stored, 'application/json');
    tell('Encrypted copy downloaded. You’ll still need its passcode or recovery key to open it.');
  });
  $('erase-vault').addEventListener('click', async () => {
    if (mode !== 'locked' || !stored || busy || $('erase-token').value !== 'ERASE') return;
    if (!(await approve('Erase this notebook?', 'This permanently removes the encrypted entries on this device. Downloaded backups stay intact.', 'Erase notebook'))) return;
    if (!busy && mode === 'locked' && $('erase-token').value === 'ERASE') await eraseNotebook();
  });
  async function resetVault(input) {
    if (mode !== 'unlocked' || input.trim().toLowerCase() !== profileName || busy ||
        !(await approve('Reset this vault?', 'This permanently removes the encrypted notebook from this browser. Verify your backup first.', 'Reset vault'))) return;
    await eraseNotebook();
  }
  workspace = StillroomWorkspace.create($('workspace'), {
    state: () => ({ entries, today: today(), name: preferences.displayName || (mode === 'unlocked' ? profileName : ''),
      preferences, username: profileName, private: mode === 'unlocked',
      cloudAllowed: StillroomCloud.cloudAllowed(), cloudAvailable: StillroomCloud.available() }),
    say: message => tell(message),
    fail: message => tell(message, true),
    go: navigateView,
    open: async (entry, date, text, mood) => {
      if (!busy && await leave() && !busy) openPage(entry, date, text, mood);
    },
    calendar: key => { if (!busy) { calendarDate = key; setView('calendar'); } },
    quick: saveQuick, saveSettings, notifications: enableNotifications,
    lock: lockNotebook, backup: () => $('export').click(), recovery: () => $('setup-recovery').click(),
    cloud: () => toggleCloud(false), exportText, resetVault
  });
  setInterval(checkReminder, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) workspace.stopRecording();
    else checkReminder();
  });
  window.addEventListener('pagehide', () => workspace.stopRecording());
  window.addEventListener('beforeunload', event => {
    if (!isDirty() && !workspace.hasDraft()) return;
    event.preventDefault();
    event.returnValue = true;
  });

  try {
    stored = localStorage.getItem(storeKey);
    profileName = StillroomVault.profile(stored);
  } catch { /* The sample still works without storage. */ }
  try {
    sessionStorage.removeItem('stillroom.google-session.v1');
    sessionStorage.removeItem('stillroom.google-pkce');
  } catch { /* Old Google sessions are no longer used. */ }
  goToVault(false);
  StillroomTheme.bind($('theme-toggle'));
  $('theme-toggle').addEventListener('click', () => AfterglowSound.play('shimmer'));
  refreshProvider();
})();
