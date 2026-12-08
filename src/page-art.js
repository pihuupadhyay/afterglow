'use strict';

const StillroomPageArt = (() => {
  const layouts = {
    vault: ['Private notebook', 'home', 'lock-keyhole'],
    today: ['Daily notebook', 'paper', 'notebook-pen'],
    journal: ['Write', 'paper', 'pen-line'],
    timeline: ['Look back', 'street', 'history'],
    calendar: ['Plan & reflect', 'garden', 'calendar-days'],
    threads: ['Connections', 'street', 'network'],
    insights: ['Writing patterns', 'garden', 'chart-no-axes-combined'],
    people: ['Named in your journal', 'home', 'users'],
    search: ['Find an entry', 'paper', 'search'],
    chat: ['Explore your journal', 'home', 'messages-square'],
    settings: ['Notebook preferences', 'paper', 'sliders-horizontal'],
    ambient: ['Capture a moment', 'garden', 'audio-lines'],
    reminders: ['Build a habit', 'home', 'bell'],
    privacy: ['Stillroom information', 'home', 'shield-check'],
    terms: ['Stillroom information', 'paper', 'file-text'],
    credits: ['Stillroom information', 'garden', 'sparkles'],
    prompt: ['Writing prompt', 'garden', 'lightbulb'],
  };
  const descriptions = {
    home: 'Illustration of warm lamplight over a kitchen sink and two blue mugs.',
    street: 'Illustration of a rainlit canal and glowing shop windows at dusk.',
    garden: 'Illustration of a sunlit stepping-stone path through ferns.',
    paper: 'Illustration of an open notebook, envelopes, and a fountain pen.',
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

  function print(scene, mood = '') {
    const art = document.createElement('div');
    art.className = 'illustration-print';
    art.dataset.scene = scene;
    if (mood) art.dataset.tone = mood;
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', descriptions[scene]);
    return art;
  }

  function memoryCover(entry) {
    if (!entry) return print('paper');
    // All four compositions share one asset URL. No part of a journal entry is sent to select artwork.
    const topic = [entry.title, ...entry.tags].join(' ').toLowerCase();
    const body = entry.body.toLowerCase();
    let scene = 'paper', best = 0;
    for (const [candidate, words] of themes) {
      const score = (new Set(topic.match(words)).size * 3) + new Set(body.match(words)).size;
      if (score > best) { scene = candidate; best = score; }
    }
    return print(scene, entry.mood);
  }

  function illustration(key) {
    const scene = document.createElement('div');
    scene.className = 'page-art';
    scene.setAttribute('aria-hidden', 'true');
    const [, motif, name] = layouts[key];
    const badge = document.createElement('span');
    badge.className = 'art-badge';
    badge.append(icon(name));
    scene.append(print(motif), badge);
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
