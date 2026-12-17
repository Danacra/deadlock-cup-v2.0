/* Winter preference is local to this browser, never stored in Supabase. */
(() => {
  'use strict';
  const root = document.documentElement;
  const key = 'dc-season-winter-v315';
  const button = document.getElementById('winterThemeToggle');
  if (!button) return;
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch (_) {}
  function apply() {
    root.classList.toggle('dc-winter', enabled);
    button.setAttribute('aria-pressed', String(enabled));
  }
  apply();
  button.hidden = false;
  button.addEventListener('click', () => {
    enabled = !enabled;
    apply();
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch (_) {}
  });
})();
