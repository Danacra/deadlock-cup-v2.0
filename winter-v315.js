/* Winter preference is local to this browser, never stored in Supabase. */
(() => {
  'use strict';
  const root = document.documentElement;
  const key = 'dc-season-winter-v315';
  const button = document.getElementById('winterThemeToggle');
  if (!button) return;
  const full = './assets/to-emblem-winter.svg?v=3.15.4';
  const compact = './assets/to-emblem-winter-compact.svg?v=3.15.4';
  const emblemSelector = 'img[src*="to-emblem.png"], img[data-dc-standard-emblem]';
  const favicon = document.querySelector('link[rel~="icon"]');
  const normalFavicon = favicon?.getAttribute('href');
  const normalFaviconType = favicon?.getAttribute('type');
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch (_) {}

  function syncEmblem(img) {
    if (!img.dataset.dcStandardEmblem) {
      const current = img.getAttribute('src') || '';
      if (!/(?:^|\/)to-emblem\.png(?:[?#].*)?$/.test(current)) return;
      img.dataset.dcStandardEmblem = current;
    }
    const next = enabled
      ? (img.closest('.dc-brand-mark, .dc-footer-brand, .t-team-mark') ? compact : full)
      : img.dataset.dcStandardEmblem;
    if (img.getAttribute('src') !== next) img.setAttribute('src', next);
  }

  function apply() {
    root.classList.toggle('dc-winter', enabled);
    button.setAttribute('aria-pressed', String(enabled));
    document.querySelectorAll(emblemSelector).forEach(syncEmblem);
    if (favicon && normalFavicon) {
      favicon.setAttribute('href', enabled ? compact : normalFavicon);
      if (enabled) favicon.setAttribute('type', 'image/svg+xml');
      else if (normalFaviconType) favicon.setAttribute('type', normalFaviconType);
      else favicon.removeAttribute('type');
    }
  }

  apply();
  button.hidden = false;
  button.addEventListener('click', () => {
    enabled = !enabled;
    apply();
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch (_) {}
  });

  // Team cards may be inserted after registration data arrives.
  // Limit processing to newly inserted nodes and their emblem images.
  if ('MutationObserver' in window) {
    const observer = new MutationObserver(records => {
      if (!enabled) return;
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches(emblemSelector)) syncEmblem(node);
          node.querySelectorAll(emblemSelector).forEach(syncEmblem);
        }
      }
    });
    observer.observe(document.body, {childList: true, subtree: true});
  }
})();

