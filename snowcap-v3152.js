/* Snow accumulation for display headings. No app state or network access. */
(() => {
  'use strict';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // Generate ice/snow atop a high-DPI alpha mask of the actual text glyphs.
  function makeSnow(mask, width, height, size, scale = 1) {
    const out = new Uint8ClampedArray(width * height * 4);
    const depth = clamp(size * .082, 3.2, 11) * scale;
    const alpha = (x, y) => mask[(y * width + x) * 4 + 3];
    const edges = Array.from({length: width}, () => []);
    const gap = Math.max(2, Math.round(depth * .8));
    for (let x = 1; x < width - 1; x++) {
      let clear = gap + 1;
      for (let y = 1; y < height - 2; y++) {
        if (alpha(x, y) < 125) { clear++; continue; }
        if (clear >= gap && alpha(x, y + 1) >= 100) edges[x].push(y);
        clear = 0;
      }
    }
    const reach = Math.max(2, Math.round(scale * 2.4));
    const near = (x, y) => {
      if (x < 0 || x >= width) return null;
      let best = null, dist = Infinity;
      for (const e of edges[x]) {
        const d = Math.abs(e - y);
        if (d < dist && d <= reach * 1.65) { best = e; dist = d; }
      }
      return best;
    };
    const put = (x, y, r, g, b, a) => {
      if (y < 0 || y >= height || a <= 0) return;
      const i = (y * width + x) * 4, sa = clamp(a, 0, 1),
        da = out[i + 3] / 255, oa = sa + da * (1 - sa);
      if (oa <= 0) return;
      out[i] = (r * sa + out[i] * da * (1 - sa)) / oa;
      out[i + 1] = (g * sa + out[i + 1] * da * (1 - sa)) / oa;
      out[i + 2] = (b * sa + out[i + 2] * da * (1 - sa)) / oa;
      out[i + 3] = 255 * oa;
    };
    for (let x = 1; x < width - 1; x++) {
      const px = x / scale;
      for (const y of edges[x]) {
        const l = near(x - reach, y), r = near(x + reach, y);
        if (l === null && r === null) continue;
        // Steep sidewalls do not hold much snow.
        const slope = l !== null && r !== null ? Math.abs(r - l) / (reach * 2) : .6;
        if (slope > 1.25) continue;
        const support = l === null || r === null ? .53 : 1;
        const wav = .83 + .13 * Math.sin(px * .19) + .09 * Math.sin(px * .43 + y / scale * .1)
          + .06 * Math.sin(px * .91 + .4);
        const mound = depth * wav * support * (1 - .24 * slope);
        const top = y - Math.max(scale * 1.1, mound);
        const tail = Math.max(scale, depth * (.22 + .105 * Math.sin(px * .33 + y / scale * .2)));
        const bottom = y + tail * support;
        // A short shaded rim separates snow even from white letterforms.
        for (let py = Math.floor(bottom); py <= Math.ceil(bottom + 2 * scale); py++) {
          const a = .40 * clamp(1 - (py - bottom) / (2 * scale), 0, 1);
          put(x, py, 41, 79, 104, a);
        }
        for (let py = Math.floor(top); py < Math.ceil(bottom); py++) {
          const coverage = clamp(Math.min(py + 1 - top, bottom - py, 1), 0, 1);
          const t = clamp((py - top) / Math.max(1, bottom - top), 0, 1);
          const frost = t > .56 ? (t - .56) / .44 : 0;
          const grain = Math.sin((x * 127.1 + py * 311.7) * .031) * 2.6;
          put(x, py, 250 - 100 * frost + grain, 253 - 58 * frost + grain,
              255 - 30 * frost + grain, coverage * .99);
        }
      }
    }
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = makeSnow;
  if (typeof document === 'undefined') return;

  const headings = [...document.querySelectorAll('.hero-left h1, .section-heading h2')];
  if (!headings.length) return;
  const root = document.documentElement;
  const items = headings.map(el => {
    const canvas = document.createElement('canvas');
    canvas.className = 'dc-snowcap-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
    return {el, canvas, last: ''};
  });

  function render(item, forced = false) {
    const {el, canvas} = item;
    if (!root.classList.contains('dc-winter')) { item.last = ''; return; }
    const bounds = el.getBoundingClientRect();
    if (bounds.width < 5 || bounds.height < 5 || !el.getClientRects().length) {
      item.last = ''; return;
    }
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize) || 48;
    const scale = Math.min(2, Math.max(1, devicePixelRatio || 1));
    const pad = Math.ceil(Math.max(15, size * .22));
    const width = Math.ceil((bounds.width + pad * 2) * scale);
    const height = Math.ceil((bounds.height + pad * 2) * scale);
    if (width > 5000 || height > 3000 || width * height > 8000000) return;
    const sig = [width, height, style.fontFamily, style.fontSize, style.fontWeight, el.textContent].join('|');
    if (!forced && sig === item.last) return;

    canvas.width = width;
    canvas.height = height;
    canvas.style.width = width / scale + 'px';
    canvas.style.height = height / scale + 'px';
    canvas.style.left = -pad + 'px';
    canvas.style.top = -pad + 'px';

    const mask = document.createElement('canvas');
    mask.width = width; mask.height = height;
    const m = mask.getContext('2d', {willReadFrequently: true});
    const c = canvas.getContext('2d');
    if (!m || !c) return;
    m.scale(scale, scale);
    m.fillStyle = '#fff';
    m.textBaseline = 'alphabetic';
    m.textAlign = 'left';

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent === canvas || parent.closest('[aria-hidden=true]')) continue;
      const st = getComputedStyle(parent);
      m.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
      const text = node.nodeValue || '';
      let offset = 0;
      for (const raw of text) {
        const start = offset; offset += raw.length;
        if (!raw.trim()) continue;
        const range = document.createRange();
        range.setStart(node, start); range.setEnd(node, offset);
        const rect = range.getBoundingClientRect();
        range.detach?.();
        if (!rect.width || !rect.height) continue;
        const char = st.textTransform === 'uppercase' ? raw.toUpperCase() : raw;
        const metrics = m.measureText(char), fontSize = parseFloat(st.fontSize) || size;
        const a = Number.isFinite(metrics.fontBoundingBoxAscent) ? metrics.fontBoundingBoxAscent : fontSize * .82;
        const d = Number.isFinite(metrics.fontBoundingBoxDescent) ? metrics.fontBoundingBoxDescent : fontSize * .18;
        // Range rectangles are font boxes; compensate for any line-box difference.
        const baseline = rect.top - bounds.top + pad + (rect.height - a - d) / 2 + a;
        m.fillText(char, rect.left - bounds.left + pad, baseline);
      }
    }

    const pixels = m.getImageData(0, 0, width, height).data;
    const result = c.createImageData(width, height);
    result.data.set(makeSnow(pixels, width, height, size, scale));
    c.putImageData(result, 0, 0);
    item.last = sig;
  }

  let pending = false, forceNext = false;
  function schedule(force = false) {
    forceNext = forceNext || force;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const refresh = forceNext;
      forceNext = false;
      for (const item of items) {
        try { render(item, refresh); } catch (e) { /* decoration must never interrupt the app */ }
      }
    });
  }
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(() => schedule());
    for (const {el} of items) resize.observe(el);
  }
  window.addEventListener('resize', () => schedule(true), {passive: true});
  document.fonts?.ready.then(() => schedule(true)).catch(() => {});
  document.fonts?.addEventListener?.('loadingdone', () => schedule(true));
  if ('MutationObserver' in window) {
    new MutationObserver(() => schedule(true)).observe(root, {attributes: true, attributeFilter:['class']});
    const views = document.querySelectorAll('.view');
    const observer = new MutationObserver(() => schedule(true));
    for (const view of views) observer.observe(view, {attributes:true, attributeFilter:['hidden','class']});
  }
  schedule(true);
})();
