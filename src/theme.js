'use strict';

const StillroomTheme = (() => {
  const key = 'stillroom.theme.v1';
  let theme = 'night';
  try { if (localStorage.getItem(key) === 'day') theme = 'day'; } catch { /* Night is the default. */ }

  function apply() {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#f7efe8' : '#191620');
  }
  apply();

  function bind(button) {
    const label = button.querySelector('.theme-name');
    function render() {
      button.setAttribute('aria-checked', String(theme === 'night'));
      label.textContent = theme === 'night' ? 'Night' : 'Day';
    }
    button.addEventListener('click', () => {
      theme = theme === 'night' ? 'day' : 'night';
      try { localStorage.setItem(key, theme); } catch { /* Keep this tab’s preference. */ }
      apply();
      render();
    });
    render();
  }
  return { bind };
})();
