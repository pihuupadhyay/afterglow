'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const storeKey = 'stillroom.encrypted-vault.v1';
  const notice = $('notice'), dialog = $('confirm');
  const fields = ['date', 'mood', 'title', 'body', 'tags'];
  let stored = null, session = null, entries = [], selected = null, basis = '', view = 'journal', mode = 'sample', busy = false;
  const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const longDate = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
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
    notice.textContent = message;
    notice.classList.toggle('error', error);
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
    $('journal').hidden = !active || view !== 'journal';
    $('threads').hidden = !active || view !== 'threads';
    $('export').hidden = mode !== 'unlocked';
    $('vault-control').hidden = !active;
    $('vault-control').textContent = mode === 'unlocked' ? 'Lock vault' : stored ? 'Unlock vault' : 'Private vault';
    $('edition').textContent = mode === 'sample' ? 'THE SAMPLE JOURNAL' : 'YOUR LOCAL JOURNAL';
    $('context').textContent = mode === 'sample' ? 'You’re reading a fictional journal. Try writing here, or open a private vault to keep your own entries.'
      : mode === 'unlocked' ? 'Unlocked on this device. Lock the vault when you step away.' : '';
    for (const tab of $('tabs').querySelectorAll('button')) tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
  }

  function renderGate() {
    const creating = mode === 'create';
    $('vault-title').textContent = creating ? 'Start a private journal' : 'Unlock your journal';
    $('vault-description').textContent = creating ? 'Choose a long passphrase you won’t forget, or select a Stillroom backup and enter its original passphrase.'
      : 'Enter your passphrase to open the journal stored in this browser.';
    $('password').autocomplete = creating && !$('backup').files.length ? 'new-password' : 'current-password';
    $('repeat').hidden = !creating || Boolean($('backup').files.length);
    $('repeat-label').hidden = $('repeat').hidden;
    $('restore').hidden = !creating;
    $('vault-submit').textContent = !creating ? 'Unlock' : $('backup').files.length ? 'Restore backup' : 'Create vault';
  }

  function goToVault() {
    mode = stored === null ? 'create' : 'locked';
    session = null;
    entries = [];
    $('filter').value = '';
    $('vault-form').reset();
    fill(null);
    $('entries').replaceChildren();
    $('anchor').replaceChildren();
    $('anchor').onchange = null;
    $('thread-list').replaceChildren();
    $('tag-summary').replaceChildren();
    $('thread-title').textContent = 'What comes back';
    $('thread-note').textContent = '';
    dialog.returnValue = 'cancel';
    tell();
    renderGate();
    refreshContext();
    $('password').focus();
  }

  function showJournal(nextMode) {
    mode = nextMode;
    view = 'journal';
    $('vault-form').reset();
    $('filter').value = '';
    tell();
    fill(StillroomThreads.browse(entries)[0] ?? null);
    refreshContext();
  }

  function fill(entry) {
    selected = entry?.id ?? null;
    const values = { date: entry?.date ?? today(), title: entry?.title ?? '',
      body: entry?.body ?? '', mood: entry?.mood ?? '', tags: entry?.tags.join(', ') ?? '' };
    for (const name of fields) $(name).value = values[name];
    basis = JSON.stringify(line());
    $('edit-title').textContent = entry ? 'On the page' : 'A new entry';
    $('entry-meta').textContent = entry ? dayLabel(entry.date) : 'A FRESH PAGE';
    $('delete').hidden = !entry;
    wordCount();
    if (mode === 'sample' || mode === 'unlocked') renderTimeline();
  }

  function wordCount() {
    $('words').textContent = plural(StillroomThreads.tokens($('body').value).length, 'word');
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
      button.addEventListener('click', () => { setView('journal'); $('filter').value = tag; renderTimeline(); $('filter').focus(); });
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
    view = next;
    refreshContext();
    tell();
    if (next === 'threads') renderThreads();
  }

  $('tabs').addEventListener('click', async event => {
    const next = event.target.closest('button')?.dataset.view;
    if (!next || next === view || busy || !(await leave()) || busy) return;
    if (isDirty()) fill(entries.find(entry => entry.id === selected) ?? null);
    setView(next);
  });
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
    tell(); fill(null); $('title').focus();
  });
  $('filter').addEventListener('input', renderTimeline);
  $('body').addEventListener('input', wordCount);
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
  if (stored !== null) goToVault();
  else {
    entries = StillroomThreads.validateEntries(StillroomSample);
    showJournal('sample');
  }
})();
