'use strict';

const StillroomPageArt = (() => {
  const layouts = {
    vault: ['Private notebook', 'shield', 'lock-keyhole'],
    today: ['Daily notebook'],
    journal: ['Write', 'notebook', 'pen-line'],
    timeline: ['Look back', 'clock', 'history'],
    calendar: ['Plan & reflect', 'calendar', 'calendar-days'],
    threads: ['Connections', 'link', 'network'],
    insights: ['Writing patterns', 'chart', 'chart-no-axes-combined'],
    people: ['Named in your journal', 'heart', 'users'],
    chat: ['Explore your journal', 'chat', 'messages-square'],
    settings: ['Notebook preferences', 'settings', 'sliders-horizontal'],
    ambient: ['Capture a moment', 'microphone', 'audio-lines'],
    reminders: ['Build a habit', 'notification', 'bell'],
    privacy: ['Afterglow information', 'shield', 'shield-check'],
    terms: ['Afterglow information', 'notebook', 'file-text'],
    credits: ['Afterglow information', 'star', 'sparkles'],
    prompt: ['Writing prompt', 'star', 'lightbulb'],
  };
  const promptObjects = ['cup', 'headphone', 'bookmark', 'camera', 'sun', 'chat'];
  // One atlas URL is shared by all matches, so a request cannot reveal the chosen topic.
  const photos = {
    home: [0, 'Sunlight falling on a kitchen sink framed by wooden windows.', 'season youn', 'sunlight-streams-into-a-kitchen-with-wooden-windows-and-sink-WUayDKfVYew'],
    street: [1, 'Buildings and evening lights reflected in an Osaka canal.', 'Tobias Reich', 'city-canal-at-night-with-illuminated-buildings-and-reflections-aqqzuOnkVtE'],
    garden: [2, 'Sunlight and mist among trees and ferns.', 'Mitchell Orr', 'sunlight-streams-through-a-misty-forest-filled-with-lush-ferns-szGbbTdm8jA'],
    paper: [3, 'A person sitting by a window with an open book.', 'Kelly Sikkema', 'a-woman-sitting-on-a-window-sill-reading-a-book-_Cb76otX0Zg'],
    people: [4, 'Flowers, candles, and plates set for dinner.', 'Oksana Demenko', 'a-table-set-for-a-meal-with-drinks-and-food-zNrqpL1dJmc'],
    coffee: [5, 'Steam rising from a mug beside an open book.', 'Inka Kapturewska', 'a-cup-of-coffee-and-a-book-on-a-window-sill-YcbkFEPdOJ0'],
  };
  const themes = [
    ['home', /\b(kitchen|cooking|cook|baking|baked|cake|sink|breakfast|soup|recipes?)\b/g],
    ['street', /\b(rain(?:y|ed|fall)?|canal|walk(?:s|ed|ing)?|streets?|city|bus|train|commute|pavement|bookshop|sidewalk)\b/g],
    ['garden', /\b(gardens?|forest|trees?|flowers?|hike|hiking|park|ferns?|plants?|leaves|mountain|nature|outdoors)\b/g],
    ['paper', /\b(wrote|write|writing|letters?|postcards?|book|journal|read|reading|notebook|papers?)\b/g],
    ['people', /\b(friend(?:s|ship)?|family|together|party|birthday|celebrat\w*|dinner|guests?)\b/g],
    ['coffee', /\b(coffee|caf[eé]|tea|latte|mugs?|espresso|cappuccino)\b/g],
  ];

  function icon(name) {
    const image = document.createElement('img');
    image.src = `assets/lucide/${name}.svg`;
    image.alt = '';
    image.width = image.height = 24;
    image.decoding = 'async';
    return image;
  }

  function objectArt(name) {
    const art = document.createElement('img');
    art.className = 'object-art';
    art.dataset.object = name;
    art.src = `assets/objects/${name}.webp`;
    art.alt = '';
    art.width = art.height = 400;
    art.decoding = 'async';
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
    const stage = document.createElement('figure');
    stage.className = 'memory-photo-stage';
    stage.dataset.scene = scene;
    const [i, description, photographer, source] = photos[scene];
    const image = document.createElement('div');
    image.className = 'memory-photo';
    image.style.setProperty('--photo-x', `${(i % 3) * 50}%`);
    image.style.setProperty('--photo-y', `${Math.floor(i / 3) * 100}%`);
    image.setAttribute('role', 'img');
    image.setAttribute('aria-label', description);
    const credit = document.createElement('figcaption');
    credit.className = 'fine';
    const link = document.createElement('a');
    link.href = `https://unsplash.com/photos/${source}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = `Photo by ${photographer}`;
    credit.append(link);
    stage.append(image, credit);
    return stage;
  }

  function illustration(key, object) {
    const scene = document.createElement('div');
    scene.className = 'page-art';
    scene.setAttribute('aria-hidden', 'true');
    const [, motif, name] = layouts[key];
    const badge = document.createElement('span');
    badge.className = 'art-badge';
    badge.append(icon(name));
    scene.append(objectArt(object || motif), badge);
    return scene;
  }

  function apply(banner, key) {
    if (!Object.hasOwn(layouts, key) || banner.dataset.artApplied === key) return;
    banner.classList.add('view-ribbon');
    banner.dataset.artApplied = key;
    const kicker = banner.querySelector('[data-art-kicker]');
    if (kicker) kicker.textContent = layouts[key][0];
    banner.querySelector(':scope > .page-art')?.remove();
    if (layouts[key][1]) banner.append(illustration(key));
  }

  for (const banner of document.querySelectorAll('[data-page-art]')) apply(banner, banner.dataset.pageArt);
  const promptArt = index => illustration('prompt', promptObjects[index % promptObjects.length]);
  return { icon, apply, promptArt, memoryCover };
})();
