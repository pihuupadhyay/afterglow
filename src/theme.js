'use strict';

const StillroomTheme = (() => {
  const key = 'stillroom.theme.v1';
  let theme = 'night';
  try {
    const saved = localStorage.getItem(key);
    if (['day', 'night', 'system'].includes(saved)) theme = saved;
  } catch { /* Night is the default. */ }
  const system = matchMedia('(prefers-color-scheme: dark)');
  const resolved = () => theme === 'system' ? (system.matches ? 'night' : 'day') : theme;
  const listeners = new Set();

  function apply() {
    document.documentElement.dataset.theme = resolved();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved() === 'day' ? '#f7efe8' : '#191620');
    listeners.forEach(listener => listener());
  }
  apply();
  system.addEventListener('change', apply);

  function set(value) {
    if (!['day', 'night', 'system'].includes(value)) return;
    theme = value;
    try { localStorage.setItem(key, theme); } catch { /* Keep this tab’s preference. */ }
    apply();
  }

  function bind(button) {
    const label = button.querySelector('.theme-name');
    function render() {
      button.setAttribute('aria-checked', String(resolved() === 'night'));
      label.textContent = resolved() === 'night' ? 'Night' : 'Day';
    }
    button.addEventListener('click', () => set(resolved() === 'night' ? 'day' : 'night'));
    listeners.add(render);
    render();
  }
  return { bind, set, get: () => theme };
})();
