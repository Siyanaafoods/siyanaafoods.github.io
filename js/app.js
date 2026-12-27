import { STRINGS } from './i18n.js?v=20261227s';
import { tabChanged, markMenu, onScroll, tick, flyToCart, watchNew, stagePacket, packetView, packetHop, VIEWS } from './motion.js?v=20261227s';
import { loadData, cachedData, fbReady, DEFAULTS, unitPrice, discountLabel, safeImg, siteInfo, ownPhoto } from './store.js?v=20261227s';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

let data = fbReady() ? cachedData() : { settings: { ...DEFAULTS.settings }, products: DEFAULTS.products.slice(), reviews: [], folder: { ...DEFAULTS.folder } };
// the saved cart, only whole numbers of packets (a broken or changed one must not reach the order)
let cart = Object.fromEntries(Object.entries(store.get('sf-cart', {}) || {}).filter(([, q]) => Number.isInteger(q) && q > 0 && q < 1000));

const t = k => STRINGS[k] ?? k;
const money = n => `${data.settings.currency || 'Rs'} ${Math.round(n).toLocaleString('en-LK')}`;
const waNumber = () => String(data.settings.whatsapp || DEFAULTS.settings.whatsapp).replace(/\D/g, '');
const packets = n => `${n} ${n === 1 ? 'packet' : 'packets'}`;

/* ---------------- tabs ---------------- */
const TITLES = { home: 'Milk toffees made with only milk and sugar', story: 'Our story', shop: 'Our shop', order: 'Order', faq: 'FAQ', contact: 'Contact' };
let current = null;
const phone = matchMedia('(max-width:860px)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
let leaving = [];
/* phones: the old page fades out, and only then the new page fades in */
function showTab(name, { scroll = true, instant = false, toCart = false } = {}) {
  if (!TITLES[name]) name = 'home';
  if (name === current) { if (toCart) return showCart(); if (scroll) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); return; }
  const soft = !instant && current && phone.matches && !calm.matches;
  current = name;
  leaving.forEach(clearTimeout); leaving = [];
  $$('#menu a, #dock a').forEach(a => { if (a.dataset.tabLink === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  markMenu();
  const swap = () => {
    $$('.tab').forEach(s => { s.hidden = s.id !== `tab-${name}`; });
    $('#foot').classList.toggle('slim', name === 'order' || name === 'contact' || name === 'shop');
    document.title = `${name === 'home' ? 'Siyanaa Foods' : TITLES[name]} | ${name === 'home' ? TITLES.home : 'Siyanaa Foods'}`;
    if (scroll) scrollTo(0, 0);
    tabChanged(name);
    if (name === 'shop') openShop();
    if (name === 'story' || name === 'contact') openPage(name);
    if (toCart) requestAnimationFrame(() => requestAnimationFrame(showCart));
  };
  if (!soft) { document.body.classList.remove('away'); swap(); return; }
  document.body.classList.add('away');
  leaving.push(setTimeout(() => { swap(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('away'))); }, 190));
}
/* Order now with packets already in the cart: slide down to the cart card, just under the top bar.
   offsetTop, not the drawn position, because the page may still be moving in */
function showCart() {
  let y = 0;
  for (let e = $('#cart'); e; e = e.offsetParent) y += e.offsetTop;
  scrollTo({ top: Math.max(0, y - $('.nav').getBoundingClientRect().bottom - 14), behavior: calm.matches ? 'auto' : 'smooth' });
}
function go(name, instant = false, toCart = false) {
  if (location.hash !== '#' + name) history.pushState(null, '', '#' + name);
  showTab(name, { instant, toCart });
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-tab-link]');
  if (a) { e.preventDefault(); go(a.dataset.tabLink, false, a.matches('.nav .btn, .dock-o') && totals().qty > 0); }
});
addEventListener('popstate', () => showTab(location.hash.slice(1) || 'home', { instant: true }));

/* big sentences: words turn dark as you scroll past them */
$$('.say').forEach(say => [...say.childNodes].forEach(n => {
  if (n.nodeType !== 3) return;
  const f = document.createDocumentFragment();
  n.textContent.split(/(\s+)/).forEach(w => f.append(/^\s*$/.test(w) ? w : el('span', 'w', w)));
  n.replaceWith(f);
}));
function fillWords() {
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  $$('.tab:not([hidden]) .say').forEach(say => {
    const p = atEnd ? 1 : (innerHeight * 0.85 - say.getBoundingClientRect().top) / (innerHeight * 0.6);
    const ws = $$('.w', say);
    ws.forEach((w, i) => w.classList.toggle('on', i / ws.length < p));
    $$('.in', say).forEach(x => { const prev = x.previousElementSibling; x.classList.toggle('on', p > 0 && (!prev || prev.classList.contains('on'))); });
  });
}

onScroll(fillWords);

/* ---------------- products and cart ---------------- */
const productImg = p => safeImg(p.image) || 'assets/milk-toffee-packet.webp';
const inStock = p => p.inStock !== false;

function priceEl(p, cls = 'price') {
  const s = el('span', cls, money(unitPrice(p)));
  if (unitPrice(p) < p.price) s.append(el('s', '', money(p.price)));
  return s;
}
function stepper(p) {
  const q = cart[p.id], box = el('div', 'qty');
  const minus = el('button', '', '–'), plus = el('button', '', '+');
  minus.type = plus.type = 'button';
  minus.setAttribute('aria-label', `Remove one ${p.name_en}`); plus.setAttribute('aria-label', `Add one ${p.name_en}`);
  minus.addEventListener('click', () => setQty(p.id, q - 1));
  plus.addEventListener('click', () => setQty(p.id, q + 1));
  box.append(minus, el('output', '', q), plus);
  return box;
}
/* product view: one product at a time, picked with the round pictures when there are several */
let chosen = '', want = 1, view = 0, info = 0;
const pick = () => data.products.find(p => p.id === chosen) || data.products[0];
const isPacket = p => productImg(p) === 'assets/milk-toffee-packet.webp';
// a button with its price: what it does, a thin line, how much
const priced = (b, text, price) => b.replaceChildren(...(text ? [text + ' ', el('span', 'bp', price)] : [t('out')]));
function renderProducts() {
  const p = pick(); $('#pd').hidden = !p; if (!p) return;
  if (p.id !== chosen) { chosen = p.id; want = 1; info = 0; showView(0); }
  const ok = inStock(p), badge = discountLabel(p, data.settings.currency) || p.badge_en, img = $('#pdImg');
  if (img.getAttribute('src') !== productImg(p)) img.src = productImg(p);
  img.alt = p.name_en || ''; stagePacket(productImg(p), showView);
  $('#pdName').textContent = p.name_en || '';
  $('#pdPrice').replaceChildren(...priceEl(p).childNodes, ...(badge ? [el('span', 'badge', badge)] : []));
  $('#pdDesc').textContent = [p.desc_en, p.size_en].filter(Boolean).join(' ');
  $('#pdDesc').hidden = !$('#pdDesc').textContent;
  $('#pdPick').hidden = data.products.length < 2;
  $('#products').replaceChildren(...data.products.map(x => {
    const b = el('button', 'sw' + (inStock(x) ? '' : ' out')), i = el('img'); b.type = 'button'; i.src = productImg(x); i.alt = '';
    b.setAttribute('aria-label', x.name_en || ''); b.setAttribute('aria-pressed', String(x === p)); b.append(i);
    b.addEventListener('click', () => { if (x.id === chosen) return; chosen = x.id; want = 1; info = 0; showView(0); renderProducts(); refocus('#products button', x.name_en); });
    return b;
  }));
  tick($('#pdQty'), String(want)); $('#pdMinus').disabled = want < 2 || !ok; $('#pdPlus').disabled = !ok;
  priced($('#pdAdd'), ok && 'Add to cart', money(unitPrice(p) * want)); $('#pdFee').hidden = !ok; $('#pdAdd').disabled = $('#pdFab').disabled = !ok;
  const s = data.settings, bn = $('#bulkNote'), on = s.bulkMinQty > 0 && s.bulkPercent > 0;
  bn.hidden = !on;
  if (on) bn.textContent = t('bulk.note').replace('{n}', s.bulkMinQty).replace('{p}', s.bulkPercent);
  const tabs = [...(isPacket(p) ? [['Ingredients', 'Fresh milk and sugar. Nothing else is added. Contains milk.']] : []), ['Storage', t('faq')[3][1]], ['Delivery', s.deliveryNote_en || t('faq')[4][1]]];
  info = Math.min(info, tabs.length - 1);
  $('#pdTabs').replaceChildren(...tabs.map(([name], i) => {
    const b = el('button', '', name); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(i === info)); b.tabIndex = i === info ? 0 : -1;
    const open = n => { info = (n + tabs.length) % tabs.length; renderProducts(); $$('#pdTabs button')[info].focus({ preventScroll: true }); };
    b.addEventListener('click', () => open(i));
    b.addEventListener('keydown', e => { if (e.key === 'ArrowRight') open(i + 1); if (e.key === 'ArrowLeft') open(i - 1); });
    return b;
  }));
  $('#pdInfo').textContent = tabs[info][1];
}
function showView(n) {
  view = (n + VIEWS.length) % VIEWS.length;
  packetView(view); tick($('#pdNo'), '0' + (view + 1));
  if (VIEWS[view].text) $('#pdCap').textContent = VIEWS[view].text;
  $('#pdCap').classList.toggle('on', view > 0);
}
const refocus = (sel, label) => { const b = label && $$(sel).find(x => x.getAttribute('aria-label') === label); if (b) b.focus({ preventScroll: true }); };
const setWant = n => { want = Math.max(1, Math.min(999, n)); renderProducts(); };
function addWanted() {
  const p = pick(); if (!p || !inStock(p)) return;
  showView(0); flyToCart($('#pdImg')); setQty(p.id, (cart[p.id] || 0) + want); want = 1; renderProducts(); toast(t('toast.added'));
}
$('#pdMinus').addEventListener('click', () => setWant(want - 1));
$('#pdPlus').addEventListener('click', () => setWant(want + 1));
$('#pdPrev').addEventListener('click', () => showView(view - 1));
$('#pdNext').addEventListener('click', () => showView(view + 1));
$('#pdAdd').addEventListener('click', addWanted); $('#pdFab').addEventListener('click', addWanted);
const toCheckout = smooth => { const y = $('#checkout').getBoundingClientRect().top + scrollY - (innerWidth > 860 ? 0 : 30); scrollTo({ top: y, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
$('#pdGo').addEventListener('click', e => { e.preventDefault(); toCheckout(true); });
function setQty(id, q) {
  q = Math.max(0, Math.min(999, q));
  if (q > (cart[id] || 0)) packetHop();
  if (q) cart[id] = q; else delete cart[id];
  store.set('sf-cart', cart);
  const label = document.activeElement && document.activeElement.getAttribute('aria-label');
  renderProducts(); renderCart();
  refocus('#cartLines button', label);
}
function totals() {
  let sub = 0, disc = 0, qty = 0;
  const lines = [];
  data.products.forEach(p => {
    const q = cart[p.id];
    if (!q || !inStock(p)) return;
    const u = unitPrice(p);
    sub += p.price * q; disc += (p.price - u) * q; qty += q;
    lines.push({ p, q, u });
  });
  const s = data.settings;
  const bulk = s.bulkMinQty > 0 && s.bulkPercent > 0 && qty >= s.bulkMinQty ? Math.round((sub - disc) * s.bulkPercent / 100) : 0;
  return { lines, sub, disc, bulk, qty, total: sub - disc - bulk };
}
const feeNote = () => { $('#cartFee').hidden = $('#sums').hidden || $('#mPick').checked; };
function renderCart() {
  const T = totals(), box = $('#cartLines'), had = $$('.line', box).map(x => x.dataset.id); box.textContent = '';
  T.lines.forEach(({ p, q, u }) => {
    const r = el('div', had.includes(p.id) ? 'line' : 'line new'), im = el('div', 'im'), img = el('img'); img.src = productImg(p); img.alt = ''; im.append(img);
    const mid = el('div'); mid.append(el('b', '', p.name_en || ''), el('span', '', `${money(u)} each`), stepper(p));
    r.dataset.id = p.id; r.append(im, mid, el('span', 'amt', money(u * q))); box.append(r);
  });
  $('#cartEmpty').hidden = T.lines.length > 0;
  $('#pdGo').hidden = !T.qty; $('#pdGo').textContent = `Finish your order (${packets(T.qty)})`;
  $('#sums').hidden = !T.lines.length; feeNote();
  $('#rowSub').hidden = !T.disc && !T.bulk;
  $('#sumSub').textContent = money(T.sub);
  $('#rowDisc').hidden = !T.disc; $('#sumDisc').textContent = '−' + money(T.disc);
  $('#rowBulk').hidden = !T.bulk; $('#sumBulk').textContent = '−' + money(T.bulk);
  tick($('#sumTot'), money(T.total));
  const c = $('#cartCount'); if (T.qty && c.textContent !== String(T.qty)) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  c.textContent = T.qty; c.hidden = !T.qty;
  renderPreview();
}

/* ---------------- home: order demo uses the first product ---------------- */
let hq = 1;
function renderHome() {
  const p = data.products[0]; if (!p) return;
  const total = money(unitPrice(p) * hq);
  $('#hImg').src = productImg(p); $('#hImg').alt = p.name_en || '';
  $('#hName').textContent = $('#bName').textContent = p.name_en || '';
  $('#hPrice').replaceChildren(...priceEl(p).childNodes);
  fan(p); tick($('#hQty'), String(hq)); $('#hMinus').disabled = hq === 1;
  $$('[data-h=packets]').forEach(e => tick(e, packets(hq)));
  $$('[data-h=total]').forEach(e => tick(e, total));
  priced($('#hAdd'), inStock(p) && `Order ${packets(hq)}`, total);
  $('#hAdd').disabled = !inStock(p);
  $('#fPrice').textContent = $('#bPrice').textContent = money(unitPrice(p));
  const list = $('#ftProducts'); list.textContent = '';
  data.products.slice(0, 5).forEach(x => {
    const b = el('a', '', x.name_en || ''), li = el('li'); b.href = '#order'; b.dataset.tabLink = 'order';
    b.addEventListener('click', () => { if (x.id !== chosen) { chosen = x.id; want = 1; info = 0; showView(0); renderProducts(); } });
    li.append(b); list.append(li);
  });
  const bulk = el('a', '', 'Large orders'), li = el('li'); bulk.href = '#contact'; bulk.dataset.tabLink = 'contact'; li.append(bulk); list.append(li);
}
// packets fan out behind the first one, up to five
function fan(p) {
  const box = $('#hFan'), main = $('#hImg');
  while ($$('.ex', box).length < 4) { const i = el('img', 'ex'); i.alt = ''; box.insertBefore(i, box.firstChild); }
  const n = Math.min(5, hq), all = [main, ...$$('.ex', box).reverse()];
  all.forEach((im, k) => {
    im.src = productImg(p);
    im.classList.toggle('on', k < n);
    const side = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
    im.style.transform = k < n ? `translateX(${side * 17}px) rotate(${side * 7}deg)` : 'none';
  });
}
$('#hMinus').addEventListener('click', () => { hq = Math.max(1, hq - 1); renderHome(); });
$('#hPlus').addEventListener('click', () => { hq = Math.min(999, hq + 1); renderHome(); });
$('#hAdd').addEventListener('click', () => { setQty(data.products[0].id, hq); go('order', true); toCheckout(false); });

// the pile of toffees on the home page, or the shop's own photo from admin
function renderPile() {
  const own = safeImg((data.folder.cards || [])[0]), im = $('#pilePhoto');
  if (own) im.src = own;
  im.hidden = !own; $('#pile').classList.toggle('photo', !!own);
}

/* the shop page. The list comes first; photos are fetched when the page is opened. */
const inUse = siteInfo();   // which photos are in use; nothing that admin can change is shown before this is known
let shop, pages, shopSeen = false;
const ownPics = new Map(), ownPic = (id, field = 'photo') => { const k = id + field; if (!ownPics.has(k)) ownPics.set(k, inUse.then(d => ownPhoto(id, d.ver[id], field)).catch(() => '')); return ownPics.get(k); };
inUse.then(d => { shop = d.shop; pages = d.pages; window.siteReady = true; });
async function reveal(box, im, src) {
  if (src) { im.removeAttribute('srcset'); im.src = src; }
  try { await im.decode(); } catch (e) { /* shown anyway */ }
  box.classList.remove('wait');
}
function drawShop() {
  $('#shopNote').textContent = shop.note || '';
  const front = $('#shopFront'), im = $('img', front);
  if (shop.front) {
    front.classList.add('wait'); front.style.setProperty('--at', `${+shop.at[0] || 0}% ${+shop.at[1] || 0}%`);
    ownPic('shop-front').then(src => reveal(front, im, src));
  } else reveal(front, im);
  const items = (shop.items || []).slice(0, 12), box = $('#shopList');
  $('#shopSold').hidden = !items.length; box.textContent = '';
  const row = el('div', 'shop-r'); box.append(row);
  Promise.all(items.map(async x => { const src = safeImg(x.std) || await ownPic('shop-' + x.id); return src && { src, text: x.text }; }))
    .then(l => shopRow(box, row, l.filter(Boolean)));
}
/* the endless row: the photos are repeated until the screen is full, and the row jumps back by one round without it being seen */
let rowStop = () => {};
function shopRow(box, row, list) {
  rowStop(); $('#shopSold').hidden = !list.length; if (!list.length) return;
  const card = (x, copy) => {
    const f = el('figure', 'wait'), ph = el('div', 'ph'), p = el('img'); p.alt = x.text || 'Photo of the shop'; p.draggable = false; if (copy) f.setAttribute('aria-hidden', 'true');
    ph.append(p); f.append(ph); if (x.text) f.append(el('figcaption', '', x.text)); reveal(f, p, x.src); return f;
  };
  list.forEach(x => row.append(card(x)));
  const runs = list.length > 1; box.classList.toggle('runs', runs); box.classList.toggle('still', !runs); if (!runs) { box.removeAttribute('tabindex'); return; }
  box.tabIndex = 0;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, DRIFT = calm ? 0 : 34;
  let round = 0, x = 0, v = -DRIFT, way = -1, held = null, seen = false, raf = 0, last = 0;
  const fill = () => {
    const a = row.children[0], b = row.children[1]; if (!box.offsetWidth) return;
    const r = (b.getBoundingClientRect().left - a.getBoundingClientRect().left) * list.length; if (round) x *= r / round; round = r;
    const need = Math.ceil(box.offsetWidth / round) + 1;
    for (let n = row.children.length / list.length; n < need; n++) list.forEach(p => row.append(card(p, true)));
    put();
  };
  const put = () => { x = -(((-x % round) + round) % round); row.style.transform = `translate3d(${x}px,0,0)`; };
  const step = t => {
    raf = 0; const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    if (!held) { v += (way * DRIFT - v) * (1 - Math.exp(-dt * 2.6)); x += v * dt; put(); }
    if (seen && (DRIFT || held || Math.abs(v) > 2)) raf = requestAnimationFrame(step);
  };
  const go = () => { if (!raf && seen && round) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { fill(); go(); } }); io.observe(box);
  const ro = new ResizeObserver(fill); ro.observe(box);
  const off = new AbortController(), on = (n, fn, o) => box.addEventListener(n, fn, { signal: off.signal, ...o });
  on('pointerdown', e => {
    if (held || e.button) return;
    held = { id: e.pointerId, at: e.clientX, from: x, path: [[e.timeStamp, e.clientX]] }; v = 0; box.classList.add('held');
    if (e.pointerType === 'mouse') box.setPointerCapture(e.pointerId);
  });
  on('pointermove', e => {
    if (!held || held.id !== e.pointerId) return;
    x = held.from + e.clientX - held.at; put();
    held.path.push([e.timeStamp, e.clientX]); while (held.path.length > 2 && e.timeStamp - held.path[0][0] > 90) held.path.shift();
  });
  const drop = e => {
    if (!held || held.id !== e.pointerId) return;
    const p = held.path, [t0, x0] = p[0], [t1, x1] = p[p.length - 1], moved = e.type === 'pointerup' && Math.abs(e.clientX - held.at) > 6;
    if (moved) { way = Math.sign(e.clientX - held.at); v = e.timeStamp - t1 < 80 && t1 > t0 ? Math.max(-2600, Math.min(2600, (x1 - x0) / (t1 - t0) * 1000)) : 0; if (Math.abs(v) > 60) way = Math.sign(v); }
    held = null; box.classList.remove('held'); go();
  };
  on('pointerup', drop); on('pointercancel', drop);
  on('wheel', e => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); x -= e.deltaX; way = -Math.sign(e.deltaX); put(); go(); }, { passive: false });
  on('keydown', e => { const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!d) return; e.preventDefault(); way = d; v = d * 900; go(); });
  rowStop = () => { off.abort(); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
}
function openShop() { if (shopSeen) return; shopSeen = true; inUse.then(drawShop); }

/* the photos behind the story and contact pages, fetched when the page is opened */
const pageSeen = new Set();
async function swapPhoto(box, im, src, more) {   // no src: the standard photo
  let own = !!src;
  if (own) {
    const pre = new Image(); pre.src = src;
    try { await pre.decode(); im.src = src; if (more) more.srcset = src; box.classList.add('own'); } catch (e) { own = false; }
  }
  try { await im.decode(); } catch (e) { /* shown anyway */ }
  box.classList.remove('swap'); return own;
}
function drawPage(name) {
  const p = pages[name];
  if (name === 'story') {
    const box = $('#bgp'), im = $('.bgp-i > img', box);
    box.classList.toggle('plain', !p.notes);
    (p.own ? ownPic('page-story') : Promise.resolve('')).then(src => swapPhoto(box, im, src)).then(ok => {
      if (!ok) return;
      im.alt = ''; $$('.spot', box).forEach((s, i) => { s.style.setProperty('--x', p.spots[i * 2] + '%'); s.style.setProperty('--y', p.spots[i * 2 + 1] + '%'); });
      placeSpots();
    });
    return;
  }
  const box = $('#hi'), tall = matchMedia('(max-width:480px)').matches && p.phone;
  box.style.setProperty('--photo', Math.max(20, Math.min(100, +p.strength || 55)) / 100);
  const at = tall ? p.phoneAt : p.at; box.style.setProperty('--at', `${+at[0] || 0}% ${+at[1] || 0}%`);
  (tall || p.own ? ownPic(tall ? 'page-contact-phone' : 'page-contact') : Promise.resolve('')).then(src => swapPhoto(box, $('.hi-f img', box), src, $('.hi-f source', box)));
}
function openPage(name) { if (pageSeen.has(name)) return; pageSeen.add(name); inUse.then(() => drawPage(name)); }
/* own story photo: plus signs outside a narrow screen are left out, and their notes stay inside it */
function placeSpots() {
  const box = $('#bgp'); if (!box.classList.contains('own') || !box.offsetWidth) return;
  box.style.setProperty('--tx', Math.round($('.lead', box).getBoundingClientRect().bottom - box.getBoundingClientRect().top) + 'px');   // the photo starts under the words
  const r = $('.bgp-i').getBoundingClientRect(), half = innerWidth <= 600 ? 95 : 115, all = $$('.spot', box);
  all.forEach(s => {
    const x = r.left + r.width * parseFloat(s.style.getPropertyValue('--x')) / 100;
    s.classList.toggle('off', x < 30 || x > innerWidth - 30);
    s.style.setProperty('--dx', Math.round(Math.max(half - x, Math.min(innerWidth - half - x, 0))) + 'px');
  });
  const seen = all.filter(s => !s.classList.contains('off'));
  if (seen.length && !seen.some(s => $('[aria-expanded=true]', s))) openSpot($('button', seen[0]));
}
addEventListener('resize', placeSpots);

/* landing photo: the shop's own photo from admin, or the standard field */
const fieldBox = $('#field'), fieldPic = $('.field-i'), fieldSrc = $('source', fieldPic), fieldImg = $('img', fieldPic);
const FIELD = [fieldImg.getAttribute('src'), fieldSrc.getAttribute('srcset')];
const tallScreen = matchMedia('(max-width:480px)');
async function drawHero() {
  const h = (await inUse).hero, pos = v => `${+v[0] || 0}% ${+v[1] || 0}%`;
  const has = 'own' in h, tall = tallScreen.matches;   // photos saved before "own" was noted have to be asked for
  const get = (on, field) => (!has || on ? ownPic('hero', field) : '');
  const first = await get(tall ? h.ownPhone : h.own, tall ? 'phone' : 'photo'), src = first || await get(tall ? h.own : h.ownPhone, tall ? 'photo' : 'phone');
  const at = pos((tall === !!first) ? h.phoneAt : h.at); let own = !!src;
  if (own) { const pre = new Image(); pre.src = src; try { await pre.decode(); } catch (e) { own = false; } }
  fieldImg.src = own ? src : FIELD[0]; fieldSrc.srcset = own ? src : FIELD[1];
  if (own) { fieldSrc.removeAttribute('width'); fieldSrc.removeAttribute('height'); }
  fieldBox.classList.toggle('own', own); fieldBox.style.setProperty('--at1', at); fieldBox.style.setProperty('--at2', at);
  fieldBox.style.setProperty('--photo', Math.max(20, Math.min(100, +h.strength || 55)) / 100);
  try { await fieldImg.decode(); } catch (e) { /* shown anyway */ }
  fieldPic.classList.remove('swap');
}
tallScreen.addEventListener('change', drawHero);

function renderReviews() {
  const box = $('#reviews'); box.textContent = '';
  $('#reviewsSec').hidden = !data.reviews.length;
  data.reviews.forEach(r => {
    const n = Math.max(1, Math.min(5, +r.rating || 5)), c = el('div', 'rev'), s = el('div', 'stars', '★'.repeat(n) + '☆'.repeat(5 - n));
    s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} out of 5 stars`);
    c.append(s, el('p', '', r.text || ''), el('b', '', r.name || '')); box.append(c);
  });
}
function faqItem([q, a], open) {
  const d = el('details', 'qa'); d.open = open;
  d.append(el('summary', '', q), el('p', '', a));
  return d;
}
function renderSettings() {
  const s = data.settings, n = waNumber();
  $$('.wa-link').forEach(a => { a.href = `https://wa.me/${n}${a.dataset.ask ? '?text=' + encodeURIComponent(a.dataset.ask) : ''}`; });
  $('#waText').textContent = n.startsWith('94') && n.length === 11 ? `0${n.slice(2, 4)} ${n.slice(4, 7)} ${n.slice(7)}` : `+${n}`;
  $('#announce').hidden = !s.announcement_en; $('#announce').textContent = s.announcement_en || '';
  $('#deliveryNote').textContent = s.deliveryNote_en || '';
  $('#hoursTitle').textContent = s.hoursTitle || 'Any time';
  $('#hoursNote').textContent = s.hoursNote || '';
}
function renderAll() { renderProducts(); renderCart(); renderHome(); renderPile(); renderReviews(); renderSettings(); }

/* ---------------- order form -> WhatsApp ---------------- */
const form = $('#orderForm');
const saved = store.get('sf-details', {}) || {};
['name', 'phone', 'address', 'city'].forEach(k => { if (typeof saved[k] === 'string') form.elements[k].value = saved[k]; });
const syncMethod = () => { $('#addrBox').hidden = form.elements.method.value === 'Pickup'; feeNote(); };
form.addEventListener('change', syncMethod); syncMethod();
form.addEventListener('input', e => { const f = e.target.closest('.fld.bad'); if (f) f.classList.remove('bad'); });

/* the WhatsApp message, also shown live beside the form */
const newId = () => { const d = new Date(), two = n => String(n).padStart(2, '0'); return `SF-${two(d.getFullYear() % 100)}${two(d.getMonth() + 1)}${two(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`; };
let orderId = newId();
function message(T) {
  const val = k => form.elements[k].value.replace(/\s+/g, ' ').trim(), pickup = form.elements.method.value === 'Pickup';
  const L = ['*New order · Siyanaa Foods*', `Order: ${orderId}`, ''];
  T.lines.forEach(({ p, q, u }) => L.push(`• ${p.name_en}${p.size_en ? ` (${p.size_en})` : ''} × ${q} = ${money(u * q)}`));
  L.push('');
  if (T.disc || T.bulk) L.push(`Subtotal: ${money(T.sub)}`);
  if (T.disc) L.push(`Discount: −${money(T.disc)}`);
  if (T.bulk) L.push(`Bulk discount: −${money(T.bulk)}`);
  L.push(`*Total: ${money(T.total)}*`, '', `Name: ${val('name')}`, `Phone: ${val('phone')}`, pickup ? 'Pickup' : 'Delivery');
  if (!pickup) L.push(`Address: ${val('address')}${val('city') ? ', ' + val('city') : ''}`);
  if (val('notes')) L.push(`Notes: ${val('notes')}`);
  L.push('', 'Please confirm my order. Thank you!');
  return L;
}
function renderPreview() {
  const T = totals(), box = $('#preview'), v = k => form.elements[k].value.trim(), pickup = form.elements.method.value === 'Pickup';
  const packed = T.qty > 0, filled = !!(v('name') && v('phone') && (pickup || v('address')));
  // the same order as message(), laid out as a small slip
  const row = (cls, a, b, hint) => { const r = el('div', cls); r.append(el('span', '', a), el('b', b ? '' : 'todo', b || hint)); return r; };
  $('#prevNote').textContent = !packed ? 'Your order will show here' : filled ? 'Ready to send on WhatsApp' : 'Fill in your details to finish';
  box.className = packed ? 'slip' : 'hint';
  if (!packed) box.textContent = 'Hello! Add a packet and I\u2019ll write your WhatsApp message for you.';
  else {
    box.replaceChildren(row('sl-h', 'New order', orderId),
      ...T.lines.map(({ p, q, u }) => row('sl-i', `${q} × ${p.name_en}`, money(u * q))),
      ...(T.bulk ? [row('sl-i', 'Bulk discount', '−' + money(T.bulk))] : []),
      row('sl-t', 'Total', money(T.total)),
      row('sl-d', 'Name', v('name'), 'Not filled yet'), row('sl-d', 'Phone', v('phone'), 'Not filled yet'),
      pickup ? row('sl-d', 'Pickup', 'I will collect it') : row('sl-d', 'Deliver to', [v('address'), v('city')].filter(Boolean).join(', '), 'Not filled yet'),
      ...(v('notes') ? [row('sl-d', 'Notes', v('notes'))] : []));
  }
  $$('#prog li').forEach((li, i) => {
    const done = [packed, filled][i], now = i === (!packed ? 0 : !filled ? 1 : 2);
    li.classList.toggle('done', !!done); li.classList.toggle('now', now);
    if (now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
}
form.addEventListener('input', renderPreview); form.addEventListener('change', renderPreview);
form.addEventListener('submit', e => {
  e.preventDefault();
  const f = form.elements, err = $('#formErr'), val = k => f[k].value.trim();
  $$('.fld', form).forEach(x => x.classList.remove('bad'));
  const T = totals();
  if (!T.lines.length) { err.textContent = t('form.errbag'); return; }
  const pickup = f.method.value === 'Pickup';
  const missing = ['name', 'phone'].concat(pickup ? [] : ['address']).filter(k => !val(k));
  if (missing.length) {
    err.textContent = pickup ? 'Please fill in your name and phone number.' : t('form.err');
    missing.forEach(k => f[k].closest('.fld').classList.add('bad'));
    f[missing[0]].focus();
    return;
  }
  if (val('phone').replace(/\D/g, '').length < 9) {
    err.textContent = 'Please check your phone number.';
    f.phone.closest('.fld').classList.add('bad'); f.phone.focus();
    return;
  }
  err.textContent = '';
  const L = message(T);
  store.set('sf-details', { name: val('name'), phone: val('phone'), address: val('address'), city: val('city') });
  const url = `https://wa.me/${waNumber()}?text=${encodeURIComponent(L.join('\n'))}`;
  const w = window.open(url, '_blank');
  if (w) w.opener = null; else location.href = url;
  orderId = newId(); renderPreview();
});

/* ask a question from the FAQ page */
$('#askForm').addEventListener('submit', e => {
  e.preventDefault();
  const q = e.target.elements.q.value.trim(); if (!q) return;
  const url = `https://wa.me/${waNumber()}?text=${encodeURIComponent('Hello, I have a question: ' + q)}`, w = window.open(url, '_blank');
  if (w) w.opener = null; else location.href = url;
});

/* story photo: tap a plus to read about that piece */
const spots = $$('.spot button');
const openSpot = b => spots.forEach(x => x.setAttribute('aria-expanded', String(x === b)));
spots.forEach(b => {
  b.addEventListener('click', () => openSpot(b.getAttribute('aria-expanded') === 'true' ? null : b));
  b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') openSpot(b); });
});

let toastT = 0;
function toast(msg) {
  const x = $('#toast'); x.textContent = msg; x.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => x.classList.remove('on'), 1800);
}

/* ---------------- start ---------------- */
$('#yr').textContent = new Date().getFullYear();
t('faq').forEach((x, i) => $('#faqList').append(faqItem(x, i === 0)));
[1, 2, 3, 4].forEach((n, i) => $('#faqShort').append(faqItem(t('faq')[n], i === 0)));
renderAll();
watchNew(document);
showTab(location.hash.slice(1) || 'home', { scroll: false });
drawHero();
const settled = () => { $('#pile').classList.remove('hold'); $('#tab-order').classList.remove('hold'); };
loadData(inUse).then(d => { data = d; renderAll(); }).catch(() => {}).then(settled);
