/* The crop window of the admin page: the frame has the shape the website needs,
   the photo is moved and zoomed under it. Gives back a data url, or null when cancelled. */
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const button = (c, x, fn) => { const b = el('button', c, x); b.type = 'button'; b.addEventListener('click', fn); return b; };
const SHAPES = [['Square', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9]];
const kept = new Map();   // the full photo and the last crop of each place, so "Crop" can start again from the full photo

export const forgetPhoto = id => kept.delete(id);

function open(src) {
  return new Promise((res, rej) => {
    const im = new Image(), url = typeof src === 'string' ? src : URL.createObjectURL(src);
    im.onload = () => (im.naturalWidth ? res(im) : rej(new Error('empty photo'))); im.onerror = () => rej(new Error('cannot open')); im.src = url;
  });
}
/* write one part of the photo, small enough for the database */
function write(im, r, clear, max, limit) {
  const c = document.createElement('canvas'), draw = m => {
    const k = Math.min(1, m / Math.max(r.w, r.h)); c.width = Math.max(1, Math.round(r.w * k)); c.height = Math.max(1, Math.round(r.h * k));
    c.getContext('2d').drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  };
  for (let m = max; ; m = Math.round(Math.max(c.width, c.height) * .8)) {
    draw(m);
    // iPhones cannot write webp, so use jpeg there (png when the photo may be see-through)
    let q = .87, type = 'image/webp', url = c.toDataURL(type, q);
    if (!url.startsWith('data:image/webp')) { type = clear ? 'image/png' : 'image/jpeg'; url = c.toDataURL(type, q); }
    while (type !== 'image/png' && url.length > limit && q > .4) { q -= .1; url = c.toDataURL(type, q); }
    if (url.length <= limit || m <= 200) return url;
  }
}

/* id: the place the photo is for. src: a chosen file, or nothing to crop again. now: the photo in use.
   fit: the shape this place shows (width / height). loose: the page trims it a little more on some screens. whole: start with the whole photo */
export async function cropPhoto({ id, src, now, fit, loose = false, whole = false, max, limit, count = '' }) {
  let was = kept.get(id);
  if (src || !was) was = { src: src || now, clear: src ? /png|webp/.test(src.type) : /^data:image\/(png|webp)|\.(png|webp)$/.test(now) };
  const im = await open(was.src), W = im.naturalWidth, H = im.naturalHeight;
  const chips = [['Best fit', fit], ...SHAPES, ['Whole photo', W / H]];
  const s = was.at ? { ...was.at } : { chip: whole ? chips.length - 1 : 0, z: 1, x: W / 2, y: H / 2 };

  const box = el('dialog', 'crop'), head = el('h2', '', 'Crop the photo'), stage = el('div', 'crop-s'), pic = el('img'), frame = el('div', 'crop-f'), hint = el('p', 'muted-s');
  if (count) head.append(el('small', '', count));
  pic.src = im.src; pic.alt = ''; pic.draggable = false; stage.append(pic, frame); stage.tabIndex = 0; stage.setAttribute('aria-label', 'Drag to move the photo, use the bar to zoom');
  const row = el('div', 'crop-c'), zoom = el('label', 'crop-z', 'Zoom'), bar = el('input'); bar.type = 'range'; bar.min = 0; bar.max = 100; bar.step = 'any'; zoom.append(bar);
  const foot = el('div', 'crop-b'); box.append(head, stage, row, zoom, hint, foot);
  const btns = chips.map(([name], i) => { const b = button('', name, () => { s.chip = i; s.z = 1; s.x = W / 2; s.y = H / 2; lay(); }); row.append(b); return b; });

  const MAX = 5; let fw = 0, fh = 0, k = 1;
  const lay = () => {
    const a = chips[s.chip][1], sw = stage.clientWidth, sh = stage.clientHeight; if (!sw) return;
    const pad = 18; fw = Math.min(sw - pad * 2, (sh - pad * 2) * a); fh = fw / a;
    frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
    btns.forEach((b, i) => { b.classList.toggle('on', i === s.chip); b.setAttribute('aria-pressed', i === s.chip); }); put();
  };
  const part = () => { const w = fw / k, h = fh / k; return { x: Math.max(0, s.x - w / 2), y: Math.max(0, s.y - h / 2), w: Math.min(W, w), h: Math.min(H, h) }; };
  const put = () => {
    s.z = Math.max(1, Math.min(MAX, s.z)); k = Math.max(fw / W, fh / H) * s.z;
    const hw = fw / k / 2, hh = fh / k / 2; s.x = Math.max(hw, Math.min(W - hw, s.x)); s.y = Math.max(hh, Math.min(H - hh, s.y));
    pic.style.width = W * k + 'px'; pic.style.height = H * k + 'px';
    pic.style.transform = `translate(${stage.clientWidth / 2 - s.x * k}px,${stage.clientHeight / 2 - s.y * k}px)`;
    bar.value = Math.log(s.z) / Math.log(MAX) * 100;
    const small = Math.max(part().w, part().h) < Math.min(max * .45, 700);
    hint.textContent = small ? 'This part of the photo is small and may look blurry on the website. Zoom out, or choose a bigger photo.'
      : s.chip && Math.abs(chips[s.chip][1] / fit - 1) > .03 && !whole ? 'The page shows a different shape here, so the edges may be trimmed. “Best fit” avoids that.'
      : loose ? (fit < .6 ? 'This is the shape on a phone. Some phones trim the edges a little more.' : 'This is the shape on a computer. Phones and very wide screens trim the edges a little more.') : 'The website shows exactly what is inside the frame.';
    hint.classList.toggle('warn', small);
  };
  const zoomAt = (z, px, py) => {   // the point under the finger or the pointer stays where it is
    const ox = px - stage.clientWidth / 2, oy = py - stage.clientHeight / 2, old = k; z = Math.max(1, Math.min(MAX, z));
    const nk = old / s.z * z; s.x += ox / old - ox / nk; s.y += oy / old - oy / nk; s.z = z; put();
  };
  bar.addEventListener('input', () => zoomAt(Math.pow(MAX, bar.value / 100), stage.clientWidth / 2, stage.clientHeight / 2));
  stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(s.z * Math.exp(-e.deltaY * .0016), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  stage.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); s.x += d[0] * 12 / k; s.y += d[1] * 12 / k; put(); } else if (e.key === '+' || e.key === '-') zoomAt(s.z * (e.key === '+' ? 1.1 : 1 / 1.1), stage.clientWidth / 2, stage.clientHeight / 2);
  });
  const pts = new Map();
  stage.addEventListener('pointerdown', e => { if (e.button) return; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); stage.classList.add('held'); });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const mid = () => { const p = [...pts.values()].slice(0, 2), b = p[1] || p[0]; return [(p[0][0] + b[0]) / 2, (p[0][1] + b[1]) / 2, Math.hypot(p[0][0] - b[0], p[0][1] - b[1])]; };
    const [ax, ay, ad] = mid(); pts.set(e.pointerId, [e.clientX, e.clientY]); const [bx, by, bd] = mid();
    s.x -= (bx - ax) / k; s.y -= (by - ay) / k;
    if (pts.size > 1 && ad > 10) { const r = stage.getBoundingClientRect(); zoomAt(s.z * bd / ad, bx - r.left, by - r.top); } else put();
  });
  const lift = e => { pts.delete(e.pointerId); if (!pts.size) stage.classList.remove('held'); };
  stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);

  document.body.append(box); box.showModal(); lay(); stage.focus({ preventScroll: true });
  const ro = new ResizeObserver(lay); ro.observe(stage);
  return new Promise(res => {
    const end = out => { ro.disconnect(); box.close(); box.remove(); if (im.src.startsWith('blob:')) URL.revokeObjectURL(im.src); res(out); };
    box.addEventListener('cancel', e => { e.preventDefault(); end(null); });
    foot.append(button('btn btn-light press', 'Cancel', () => end(null)), button('btn btn-dark press', 'Use photo', () => {
      const out = write(im, part(), was.clear, max, limit); was.at = { ...s }; kept.set(id, was); end(out);
    }));
  });
}
