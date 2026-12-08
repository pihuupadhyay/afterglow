'use strict';

const StillroomPageArt = (() => {
  const layouts = {
    vault: ['Private notebook', 'lock-keyhole', 'book-open', 'shield-check'],
    today: ['Daily notebook', 'notebook-pen', 'sparkles', 'bookmark'],
    journal: ['Write', 'notebook-pen', 'pen-line', 'bookmark'],
    timeline: ['Look back', 'history', 'route', 'bookmark'],
    calendar: ['Plan & reflect', 'calendar-days', 'check', 'bell'],
    threads: ['Connections', 'network', 'tags', 'file-text'],
    insights: ['Writing patterns', 'chart-no-axes-combined', 'activity', 'sparkles'],
    people: ['Named in your journal', 'users', 'quote', 'bookmark'],
    search: ['Find an entry', 'search', 'tags', 'file-text'],
    chat: ['Explore your journal', 'messages-square', 'quote', 'search'],
    settings: ['Notebook preferences', 'sliders-horizontal', 'moon', 'shield-check'],
    ambient: ['Capture a moment', 'audio-lines', 'mic', 'bookmark'],
    reminders: ['Build a habit', 'bell', 'calendar-days', 'check'],
    privacy: ['Stillroom information', 'shield-check', 'lock-keyhole', 'file-text'],
    terms: ['Stillroom information', 'file-text', 'check', 'book-open'],
    credits: ['Stillroom information', 'sparkles', 'pen-line', 'bookmark'],
    prompt: ['Writing prompt', 'lightbulb', 'sparkles', 'pen-line'],
  };

  function icon(name) {
    const image = document.createElement('img');
    image.src = `assets/lucide/${name}.svg`;
    image.alt = '';
    image.width = image.height = 24;
    image.decoding = 'async';
    return image;
  }

  function illustration(key) {
    const scene = document.createElement('div');
    scene.className = 'page-art';
    scene.setAttribute('aria-hidden', 'true');
    const [, ...icons] = layouts[key];
    for (const [i, name] of icons.entries()) {
      const layer = document.createElement('span');
      layer.className = `art-glyph art-glyph-${i}`;
      layer.append(icon(name));
      scene.append(layer);
    }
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
  return { icon, apply, illustration };
})();
