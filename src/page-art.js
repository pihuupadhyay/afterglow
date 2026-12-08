'use strict';

const StillroomPageArt = (() => {
  const layouts = {
    vault: ['Private notebook', 'shield', 'lock-keyhole'],
    today: ['Daily notebook', 'notebook', 'notebook-pen'],
    journal: ['Write', 'notebook', 'pen-line'],
    timeline: ['Look back', 'clock', 'history'],
    calendar: ['Plan & reflect', 'calendar', 'calendar-days'],
    threads: ['Connections', 'link', 'network'],
    insights: ['Writing patterns', 'chart', 'chart-no-axes-combined'],
    people: ['Named in your journal', 'heart', 'users'],
    search: ['Find an entry', 'search', 'search'],
    chat: ['Explore your journal', 'chat', 'messages-square'],
    settings: ['Notebook preferences', 'settings', 'sliders-horizontal'],
    ambient: ['Capture a moment', 'microphone', 'audio-lines'],
    reminders: ['Build a habit', 'notification', 'bell'],
    privacy: ['Afterglow information', 'shield', 'shield-check'],
    terms: ['Afterglow information', 'notebook', 'file-text'],
    credits: ['Afterglow information', 'star', 'sparkles'],
    prompt: ['Writing prompt', 'star', 'lightbulb'],
  };
  // Atlas order matches the four columns of the self-hosted 3dicons sprite.
  const objects = ['notebook', 'chart', 'calendar', 'clock', 'chat', 'settings', 'shield', 'microphone',
    'notification', 'link', 'search', 'cup', 'umbrella', 'sun', 'heart', 'star'];
  const memoryObjects = {
    home: ['cup', 'A 3D teacup with a curl of steam.'],
    street: ['umbrella', 'A 3D umbrella in shades of coral and violet.'],
    garden: ['sun', 'A 3D sun with colorful rounded rays.'],
    paper: ['notebook', 'A 3D notebook with a ribbon bookmark.'],
  };
  const themes = [
    ['home', /\b(kitchen|cooking|cook|baking|baked|cake|dinner|sink|coffee|tea|mugs?|cups?|breakfast|soup|recipes?)\b/g],
    ['street', /\b(rain(?:y|ed|fall)?|canal|walk(?:s|ed|ing)?|streets?|city|bus|train|commute|pavement|bookshop|sidewalk)\b/g],
    ['garden', /\b(gardens?|forest|trees?|flowers?|hike|hiking|park|ferns?|plants?|leaves|mountain|nature|outdoors)\b/g],
    ['paper', /\b(wrote|write|writing|letters?|postcards?|book|journal|read|reading|notebook|papers?)\b/g],
  ];

  function icon(name) {
    const image = document.createElement('img');
    image.src = `assets/lucide/${name}.svg`;
    image.alt = '';
    image.width = image.height = 24;
    image.decoding = 'async';
    return image;
  }

  function objectArt(name, description = '') {
    const art = document.createElement('div');
    const index = objects.indexOf(name);
    art.className = 'object-art';
    art.dataset.object = name;
    art.style.setProperty('--object-x', `${(index % 4) * 100 / 3}%`);
    art.style.setProperty('--object-y', `${Math.floor(index / 4) * 100 / 3}%`);
    if (description) {
      art.setAttribute('role', 'img');
      art.setAttribute('aria-label', description);
    }
    return art;
  }

  function memoryCover(entry) {
    let scene = 'paper', best = 0;
    if (entry) {
      // The matching uses one common asset URL and sends no part of a journal entry.
      const topic = [entry.title, ...entry.tags].join(' ').toLowerCase();
      const body = entry.body.toLowerCase();
      for (const [candidate, words] of themes) {
        const score = (new Set(topic.match(words)).size * 3) + new Set(body.match(words)).size;
        if (score > best) { scene = candidate; best = score; }
      }
    }
    const stage = document.createElement('div');
    stage.className = 'memory-object-stage';
    stage.dataset.scene = scene;
    if (entry?.mood) stage.dataset.tone = entry.mood;
    stage.append(objectArt(...memoryObjects[scene]));
    return stage;
  }

  function illustration(key) {
    const scene = document.createElement('div');
    scene.className = 'page-art';
    scene.setAttribute('aria-hidden', 'true');
    const [, motif, name] = layouts[key];
    const badge = document.createElement('span');
    badge.className = 'art-badge';
    badge.append(icon(name));
    scene.append(objectArt(motif), badge);
    return scene;
  }

  function apply(banner, key) {
    if (!Object.hasOwn(layouts, key) || banner.dataset.artApplied === key) return;
    banner.classList.add('view-ribbon');
    banner.dataset.artApplied = key;
    const kicker = banner.querySelector('[data-art-kicker]');
    if (kicker) kicker.textContent = layouts[key][0];
    banner.querySelector(':scope > .page-art')?.remove();
    banner.append(illustration(key));
  }

  for (const banner of document.querySelectorAll('[data-page-art]')) apply(banner, banner.dataset.pageArt);
  return { icon, apply, illustration, memoryCover };
})();
