import { FIREBASE_CONFIG } from './firebase-config.js?v=20261227s';
import { FB_VERSION, fbReady, DEFAULTS, unitPrice, safeImg, HERO, SHOP, PAGES, withPages } from './store.js?v=20261227s';
import { cropPhoto, forgetPhoto } from './crop.js?v=20261227s';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let fs, db, auth, authMod;
let products = [], reviews = [], settings = {}, folder = {}, hero = {};
let removedP = new Set(), removedR = new Set();
let shop = {}, pages = withPages(), shopPics = {};  // own shop and page photos by id
const shopNew = new Set(), shopGone = new Set();     // which photo documents to write or remove
let dirty = false;

function setDirty(v = true) {
  dirty = v;
  $('#status').textContent = v ? 'You have unsaved changes' : 'All changes saved';
}
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// never work inside somebody else's page, and never over a plain http link
if (window.top !== window.self) { document.body.textContent = 'Open this page in its own tab.'; throw new Error('framed'); }
if (location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname)) location.replace('https:' + location.href.slice(5));

/* signed out by itself after 12 hours without use, so a phone or computer left signed in does not stay open */
const SEEN = 'sf-admin-seen', IDLE = 12 * 3600e3;
const seen = () => { try { localStorage.setItem(SEEN, Date.now()); } catch (e) { /* private mode */ } };
const idle = () => { try { return Date.now() - Number(localStorage.getItem(SEEN) || 0) > IDLE; } catch (e) { return false; } };

if (!fbReady()) {
  $('#setup').hidden = false;
} else {
  boot().catch(e => { console.error(e); $('.adm > .muted').textContent = 'This page could not load. Check your internet connection and refresh.'; });
}

async function boot() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}/`;
  const [appMod, fsMod, aMod] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')]);
  const app = appMod.initializeApp(FIREBASE_CONFIG);
  fs = fsMod; db = fs.getFirestore(app); authMod = aMod; auth = aMod.getAuth(app);
  aMod.onAuthStateChanged(auth, user => {
    if (user && idle()) { aMod.signOut(auth); return; }
    $('#login').hidden = !!user;
    $('#editor').hidden = !user;
    $('#logout').hidden = !user;
    $('#who').textContent = user ? user.email : '';
    if (user) load();
  });
  ['pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { if (auth.currentUser && !idle()) seen(); }));
  setInterval(() => { if (auth.currentUser && idle() && !dirty) aMod.signOut(auth); }, 60000);
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target.elements, err = $('#loginErr');
  err.hidden = true;
  seen();
  try { await authMod.signInWithEmailAndPassword(auth, f.email.value.trim(), f.password.value); f.password.value = ''; }
  catch (x) { err.hidden = false; err.textContent = x.code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes and try again.' : x.code === 'auth/network-request-failed' ? 'No internet connection. Try again.' : 'Sign in failed. Check the email and password.'; }
});
$('#logout').addEventListener('click', () => authMod.signOut(auth));

async function load() {
  const [p, s, r, f, h, sh, pg] = await Promise.all([
    fs.getDocs(fs.collection(db, 'products')),
    fs.getDoc(fs.doc(db, 'site', 'settings')),
    fs.getDocs(fs.collection(db, 'reviews')),
    fs.getDoc(fs.doc(db, 'site', 'folder')),
    fs.getDoc(fs.doc(db, 'site', 'hero')),
    fs.getDoc(fs.doc(db, 'site', 'shop')),
    fs.getDoc(fs.doc(db, 'site', 'pages')),
  ]);
  shop = { ...SHOP, ...(sh.exists() ? sh.data() : {}) };
  shop.items = shop.items.map(x => ({ ...x })); shop.at = [...shop.at];
  pages = withPages(pg.exists() ? pg.data() : {});
  const pgIds = [pages.story.own && 'page-story', pages.contact.own && 'page-contact', pages.contact.phone && 'page-contact-phone'].filter(Boolean);
  shopPics = {}; shopNew.clear(); shopGone.clear();
  await Promise.all([...pgIds, ...(shop.front ? ['front'] : []), ...shop.items.filter(x => !x.std).map(x => x.id)].map(async id => {
    const o = await fs.getDoc(fs.doc(db, 'site', photoDoc(id))); shopPics[id] = o.exists() ? o.data().photo : '';
  }));
  folder = { ...DEFAULTS.folder, ...(f.exists() ? f.data() : {}) };
  folder.cards = [0, 1, 2].map(i => (folder.cards || [])[i] || '');
  hero = { ...HERO, ...(h.exists() ? h.data() : {}) };
  products = p.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
  reviews = r.docs.map(d => ({ id: d.id, ...d.data() }));
  settings = { ...DEFAULTS.settings, ...(s.exists() ? s.data() : {}) };
  removedP.clear(); removedR.clear();
  const firstRun = !products.length;
  if (firstRun) products = DEFAULTS.products.map(x => ({ ...x }));
  renderProducts(); renderSettings(); renderReviews(); renderFolder(); renderHero(); renderShop(); renderPages();
  setDirty(firstRun);
  if (firstRun) $('#status').textContent = 'First time: press Save to publish the default product';
}

/* ---------- tabs ---------- */
$$('.tabs button').forEach(b => b.addEventListener('click', () => {
  $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  $$('section[data-pane]').forEach(s => { s.hidden = s.dataset.pane !== b.dataset.pane; });
}));

/* ---------- helpers ---------- */
function field(label, value, onInput, { type = 'text', textarea = false, attrs = {} } = {}) {
  const l = document.createElement('label'); l.className = 'fld';
  const s = document.createElement('span'); s.textContent = label;
  const i = document.createElement(textarea ? 'textarea' : 'input');
  if (!textarea) i.type = type; else i.rows = 2;
  i.value = value ?? '';
  Object.entries(attrs).forEach(([k, v]) => i.setAttribute(k, v));
  i.addEventListener('input', () => { onInput(type === 'number' ? Number(i.value) : i.value); setDirty(); });
  l.append(s, i);
  return l;
}
function toggle(label, checked, onChange) {
  const l = document.createElement('label'); l.className = 'tog';
  const i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!checked;
  i.addEventListener('change', () => { onChange(i.checked); setDirty(); });
  l.append(i, document.createTextNode(label));
  return l;
}
function slug(s) { return (s || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) + '-' + Math.random().toString(36).slice(2, 6); }

/* width / height each place on the website shows, and how big a photo it may keep */
const FIT = {
  product: { fit: 3 / 4, whole: true, max: 1000, limit: 600000 },
  side: { fit: 1 / .92, max: 1200, limit: 500000 },
  hero: { fit: 1.3, loose: true, max: 2000, limit: 640000 },
  heroPhone: { fit: .4, loose: true, max: 1400, limit: 330000 },
  front: { fit: 1 / .76, loose: true, max: 1900, limit: 700000 },
  counter: { fit: 1 / 1.06, max: 1100, limit: 420000 },
  story: { fit: 1.5038, loose: true, max: 2000, limit: 700000 },
  contact: { fit: 1.7, loose: true, max: 2000, limit: 700000 },
  contactPhone: { fit: .41, loose: true, max: 1400, limit: 330000 },
};
/* opens the crop window for a chosen file, or for the photo in use when there is no file */
async function crop(place, id, src, now, count) {
  try { return await cropPhoto({ id, src, now, count, ...FIT[place] }); }
  catch (x) { console.error(x); alert((src ? `"${src.name}"` : 'That photo') + ' could not be opened. Try a JPG or PNG.'); return null; }
}

/* ---------- products ---------- */
function renderProducts() {
  const box = $('#plist'); box.innerHTML = '';
  products.forEach((p, idx) => {
    const card = document.createElement('div'); card.className = 'card pcard';
    const left = document.createElement('div');
    const th = document.createElement('div'); th.className = 'pthumb';
    const im = document.createElement('img'); im.alt = ''; const src = safeImg(p.image); if (src) im.src = src; th.appendChild(im);
    const set = async f => { const o = await crop('product', 'product-' + p.id, f, safeImg(p.image)); if (o) { p.image = im.src = o; cr.hidden = false; setDirty(); } };
    const up = picker(set), cr = btn('Crop', 'btn-light', () => set()); cr.hidden = !src;
    const act0 = document.createElement('div'); act0.className = 'row'; act0.style.cssText = 'margin-top:10px;gap:6px'; act0.append(btn('Change photo', 'btn-light', () => up.click()), cr);
    left.append(th, act0, up);

    const right = document.createElement('div');
    const g1 = document.createElement('div'); g1.className = 'grid';
    g1.append(
      field('Name', p.name_en, v => p.name_en = v),
      field('Size / weight', p.size_en, v => p.size_en = v, { attrs: { placeholder: 'e.g. 100 g · 12 pieces' } }),
    );
    const g2 = document.createElement('div'); g2.className = 'grid'; g2.style.marginTop = '14px';
    g2.append(
      field('Description', p.desc_en, v => p.desc_en = v, { textarea: true }),
    );
    const g3 = document.createElement('div'); g3.className = 'grid'; g3.style.marginTop = '14px';
    const final = document.createElement('p'); final.className = 'final';
    const upd = () => { final.textContent = `Customers pay: ${settings.currency || 'Rs'} ${unitPrice(p)}`; };
    const sel = document.createElement('label'); sel.className = 'fld';
    const ss = document.createElement('span'); ss.textContent = 'Discount type';
    const s = document.createElement('select');
    [['none', 'No discount'], ['percent', '% off'], ['amount', 'Amount off']].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); });
    s.value = p.discountType || 'none';
    s.addEventListener('change', () => { p.discountType = s.value; upd(); setDirty(); });
    sel.append(ss, s);
    const price = field('Price', p.price, v => { p.price = v; upd(); }, { type: 'number', attrs: { min: 0 } });
    const dv = field('Discount value', p.discountValue, v => { p.discountValue = v; upd(); }, { type: 'number', attrs: { min: 0 } });
    g3.append(price, sel, dv,
      field('Badge (optional)', p.badge_en, v => p.badge_en = v, { attrs: { placeholder: 'e.g. New' } }),
      field('Sort order', p.order, v => p.order = v, { type: 'number' }),
    );
    upd();
    const tg = document.createElement('div'); tg.className = 'row'; tg.style.margin = '14px 0';
    tg.append(
      toggle('Show on website', p.visible !== false, v => p.visible = v),
      toggle('In stock', p.inStock !== false, v => p.inStock = v),
    );
    const act = document.createElement('div'); act.className = 'row';
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn btn-red btn-sm press'; del.textContent = 'Delete product';
    del.addEventListener('click', () => {
      if (!confirm(`Delete "${p.name_en || 'this product'}"? It is removed from the website when you press Save.`)) return;
      if (p._saved !== false) removedP.add(p.id);
      products.splice(idx, 1); renderProducts(); setDirty();
    });
    act.append(final, del);
    right.append(g1, g2, g3, tg, act);
    card.append(left, right);
    box.appendChild(card);
  });
}
$('#addProduct').addEventListener('click', () => {
  products.push({ ...DEFAULTS.products[0], id: slug('product'), name_en: '', desc_en: '', image: '', price: 0, order: products.length + 1, _saved: false });
  renderProducts(); setDirty();
  $('#plist').lastElementChild.scrollIntoView({ behavior: 'smooth' });
});

/* ---------- settings ---------- */
const SKEYS = ['whatsapp', 'currency', 'bulkMinQty', 'bulkPercent', 'announcement_en', 'deliveryNote_en', 'hoursTitle', 'hoursNote'];
function renderSettings() {
  SKEYS.forEach(k => {
    const el = $('#s_' + k); el.value = settings[k] ?? '';
    el.oninput = () => { settings[k] = el.type === 'number' ? Number(el.value) : el.value; setDirty(); };
  });
}

/* ---------- home photos ---------- */
function renderFolder() {
  const cb = $('#f_cards'); cb.innerHTML = '';
  ['Photo'].forEach((label, i) => {
    const wrap = document.createElement('div');
    const th = document.createElement('div'); th.className = 'pthumb'; th.style.width = 'min(100%, 300px)'; th.style.height = 'auto'; th.style.aspectRatio = '1 / .92';
    const im = document.createElement('img'); im.alt = ''; const src = safeImg(folder.cards[i]); if (src) im.src = src; th.appendChild(im);
    const cap = document.createElement('p'); cap.className = 'muted-s'; cap.textContent = label;
    im.style.cssText = 'width:100%;height:100%;object-fit:cover';
    const set = async f => { const o = await crop('side', 'side', f, safeImg(folder.cards[i])); if (o) { folder.cards[i] = o; renderFolder(); setDirty(); } };
    const up = picker(set), row = document.createElement('div'); row.className = 'row'; row.style.marginTop = '8px'; row.append(btn('Choose photo', 'btn-light', () => up.click()));
    if (src) row.append(btn('Crop', 'btn-light', () => set()), btn('Remove', 'btn-red', () => { folder.cards[i] = ''; forgetPhoto('side'); renderFolder(); setDirty(); }));
    wrap.append(cap, th, row, up); cb.appendChild(wrap);
  });
}

/* ---------- landing photo ---------- */
const STANDARD = ['assets/field.webp', 'assets/field-tall.webp'];
function renderHero() {
  const box = $('#f_hero'); box.innerHTML = '';
  [['photo', 'at', 'Photo', 'hero'], ['phone', 'phoneAt', 'Tall photo for phones (optional)', 'heroPhone']].forEach(([key, at, label, place], i) => {
    const wrap = document.createElement('div'), cap = document.createElement('p'); cap.className = 'muted-s'; cap.textContent = label;
    const th = document.createElement('div'); th.className = 'hthumb' + (i ? ' tall' : '');
    const im = document.createElement('img'), dot = document.createElement('i'); im.alt = ''; th.append(im, dot);
    const show = () => {
      const own = safeImg(hero[key]); th.classList.toggle('own', !!own);
      im.src = own || (i && safeImg(hero.photo)) || STANDARD[i]; im.style.opacity = hero.strength / 100;
      const [x, y] = hero[at]; dot.style.left = x + '%'; dot.style.top = y + '%';
    };
    th.addEventListener('click', e => {
      if (!safeImg(hero[key])) return;
      const r = im.getBoundingClientRect(), pc = (v, a, l) => Math.round(Math.max(0, Math.min(100, (v - a) / l * 100)));
      hero[at] = [pc(e.clientX, r.left, r.width), pc(e.clientY, r.top, r.height)]; show(); setDirty();
    });
    const set = async f => { const o = await crop(place, place, f, safeImg(hero[key])); if (o) { hero[key] = o; hero[at] = [50, 50]; renderHero(); setDirty(); } };
    const up = picker(set), row = document.createElement('div'); row.className = 'row'; row.style.marginTop = '8px'; row.append(btn('Choose photo', 'btn-light', () => up.click()));
    if (safeImg(hero[key])) row.append(btn('Crop', 'btn-light', () => set()), btn(i ? 'Remove' : 'Use the standard photo', 'btn-red', () => { hero[key] = ''; hero[at] = [50, 50]; forgetPhoto(place); renderHero(); setDirty(); }));
    wrap.append(cap, th, row, up); box.append(wrap); show();
  });
  const bar = $('#f_strength'); bar.value = hero.strength;
  bar.oninput = () => { hero.strength = +bar.value; box.querySelectorAll('img').forEach(im => { im.style.opacity = hero.strength / 100; }); setDirty(); };
}

/* ---------- shop page photos ---------- */
const photoDoc = id => (id.startsWith('page-') ? id : 'shop-' + id);
const btn = (text, cls, onClick) => { const b = document.createElement('button'); b.type = 'button'; b.className = `btn ${cls} btn-sm press`; b.textContent = text; b.addEventListener('click', onClick); return b; };
function picker(onPick) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true;
  i.addEventListener('change', () => { if (i.files[0]) onPick(i.files[0]); i.value = ''; });
  return i;
}
async function shopSet(place, id, file, now = '', count = '') {
  const o = await crop(place, id, file, now || safeImg(shopPics[id]), count); if (!o) return false;
  shopPics[id] = o; shopNew.add(id); shopGone.delete(id); setDirty(); return true;
}
function shopDrop(id) { forgetPhoto(id); delete shopPics[id]; shopNew.delete(id); shopGone.add(id); }
function renderShop() {
  const box = $('#sh_front'); box.innerHTML = '';
  const th = document.createElement('div'), im = document.createElement('img'), dot = document.createElement('i'); im.alt = '';
  th.className = 'hthumb' + (shop.front ? ' own' : ''); im.src = (shop.front && safeImg(shopPics.front)) || 'assets/shop-front-s.webp'; th.append(im, dot);
  const place = () => { dot.style.left = shop.at[0] + '%'; dot.style.top = shop.at[1] + '%'; }; place();
  th.addEventListener('click', e => {
    if (!shop.front) return;
    const r = im.getBoundingClientRect(), pc = (v, a, l) => Math.round(Math.max(0, Math.min(100, (v - a) / l * 100)));
    shop.at = [pc(e.clientX, r.left, r.width), pc(e.clientY, r.top, r.height)]; place(); setDirty();
  });
  const set = async f => { if (await shopSet('front', 'front', f)) { shop.front = true; shop.at = [50, 30]; renderShop(); } }, up = picker(set);
  const row = document.createElement('div'); row.className = 'row'; row.style.marginTop = '8px'; row.append(btn('Choose photo', 'btn-light', () => up.click()));
  if (shop.front) row.append(btn('Crop', 'btn-light', () => set()), btn('Use the standard photo', 'btn-red', () => { shopDrop('front'); shop.front = false; shop.at = [...SHOP.at]; renderShop(); setDirty(); }));
  box.append(th, row, up);
  $('#sh_note').replaceChildren(field('Line under the address', shop.note, v => shop.note = v, { attrs: { maxlength: 60 } }));

  const list = $('#sh_items'); list.innerHTML = '';
  shop.items.forEach((x, i) => {
    const c = document.createElement('div'), t = document.createElement('div'), p = document.createElement('img');
    t.className = 'pthumb'; p.alt = ''; p.src = safeImg(x.std) || safeImg(shopPics[x.id]); t.append(p);
    const set = async f => { if (await shopSet('counter', x.id, f, safeImg(x.std))) { delete x.std; renderShop(); } }, pick = picker(set);
    const move = n => { shop.items.splice(i, 1); shop.items.splice(i + n, 0, x); renderShop(); setDirty(); };
    const r = document.createElement('div'); r.className = 'row';
    const l = btn('←', 'btn-light', () => move(-1)), g = btn('→', 'btn-light', () => move(1)); l.setAttribute('aria-label', 'Move earlier'); g.setAttribute('aria-label', 'Move later');
    l.disabled = !i; g.disabled = i === shop.items.length - 1;
    r.append(btn('Change', 'btn-light', () => pick.click()), btn('Crop', 'btn-light', () => set()), l, g, btn('Remove', 'btn-red', () => { if (!x.std) shopDrop(x.id); shop.items.splice(i, 1); renderShop(); setDirty(); }));
    c.append(t, field('Words under the photo', x.text, v => x.text = v, { attrs: { maxlength: 60 } }), r, pick); list.append(c);
  });
  $('#sh_add').disabled = shop.items.length >= 12;
}
$('#sh_add').addEventListener('click', () => $('#sh_file').click());
$('#sh_file').addEventListener('change', async e => {
  const files = [...e.target.files].slice(0, 12 - shop.items.length); e.target.value = '';
  for (const [n, f] of files.entries()) {
    const id = slug('photo');
    if (await shopSet('counter', id, f, '', files.length > 1 ? `Photo ${n + 1} of ${files.length}` : '')) { shop.items.push({ id, text: '' }); renderShop(); }
  }
});

/* ---------- story and contact photos ---------- */
function renderPages() {
  const st = pages.story, box = $('#pg_story'); box.innerHTML = '';
  const th = document.createElement('div'), im = document.createElement('img'); im.alt = ''; im.draggable = false;
  const mark = () => { th.className = 'spotp' + (st.own ? ' own' : '') + (st.notes ? '' : ' plain'); };
  im.src = (st.own && safeImg(shopPics['page-story'])) || 'assets/toffee-closeup.jpg'; th.append(im); mark();
  ['Only two ingredients', 'Golden from cooking', 'Cut by hand'].forEach((t, i) => {
    const b = document.createElement('b'), put = () => { b.style.left = st.spots[i * 2] + '%'; b.style.top = st.spots[i * 2 + 1] + '%'; };
    b.textContent = i + 1; b.title = t; put();
    b.addEventListener('pointerdown', e => { if (st.own) { b.setPointerCapture(e.pointerId); e.preventDefault(); } });
    b.addEventListener('pointermove', e => {
      if (!b.hasPointerCapture(e.pointerId)) return;
      const r = th.getBoundingClientRect(), pc = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v * 100)));
      st.spots[i * 2] = pc((e.clientX - r.left) / r.width, 5, 95); st.spots[i * 2 + 1] = pc((e.clientY - r.top) / r.height, 35, 85); put(); setDirty();
    });
    th.append(b);
  });
  const set = async f => { if (await shopSet('story', 'page-story', f)) { st.own = true; renderPages(); } }, up = picker(set);
  const row = document.createElement('div'); row.className = 'row'; row.style.margin = '10px 0 14px'; row.append(btn('Choose photo', 'btn-light', () => up.click()));
  if (st.own) row.append(btn('Crop', 'btn-light', () => set()), btn('Use the standard photo', 'btn-red', () => { shopDrop('page-story'); st.own = false; st.spots = [...PAGES.story.spots]; renderPages(); setDirty(); }));
  const key = document.createElement('p'); key.className = 'muted-s'; key.textContent = '1 Only two ingredients, 2 Golden from cooking, 3 Cut by hand';
  box.append(th, row, up, toggle('Show the plus signs with notes', st.notes, v => { st.notes = v; mark(); }), key);

  const ct = pages.contact, cb = $('#pg_contact'); cb.innerHTML = '';
  [['own', 'at', 'page-contact', 'Photo', 'contact'], ['phone', 'phoneAt', 'page-contact-phone', 'Tall photo for phones (optional)', 'contactPhone']].forEach(([on, at, id, label, slot], i) => {
    const wrap = document.createElement('div'), cap = document.createElement('p'); cap.className = 'muted-s'; cap.textContent = label;
    const t = document.createElement('div'), pic = document.createElement('img'), dot = document.createElement('i'); pic.alt = '';
    t.className = 'hthumb' + (i ? ' tall' : '') + (ct[on] ? ' own' : ''); t.append(pic, dot);
    pic.src = (ct[on] && safeImg(shopPics[id])) || (i && ct.own && safeImg(shopPics['page-contact'])) || STANDARD[i]; pic.style.opacity = ct.strength / 100;
    const place = () => { dot.style.left = ct[at][0] + '%'; dot.style.top = ct[at][1] + '%'; }; place();
    t.addEventListener('click', e => {
      if (!ct[on]) return;
      const r = pic.getBoundingClientRect(), pc = (v, a, l) => Math.round(Math.max(0, Math.min(100, (v - a) / l * 100)));
      ct[at] = [pc(e.clientX, r.left, r.width), pc(e.clientY, r.top, r.height)]; place(); setDirty();
    });
    const set = async f => { if (await shopSet(slot, id, f)) { ct[on] = true; ct[at] = [50, 50]; renderPages(); } }, pk = picker(set);
    const r2 = document.createElement('div'); r2.className = 'row'; r2.style.marginTop = '8px'; r2.append(btn('Choose photo', 'btn-light', () => pk.click()));
    if (ct[on]) r2.append(btn('Crop', 'btn-light', () => set()), btn(i ? 'Remove' : 'Use the standard photo', 'btn-red', () => { shopDrop(id); ct[on] = false; ct[at] = [50, 50]; renderPages(); setDirty(); }));
    wrap.append(cap, t, r2, pk); cb.append(wrap);
  });
  const bar = $('#pg_strength'); bar.value = ct.strength;
  bar.oninput = () => { ct.strength = +bar.value; cb.querySelectorAll('img').forEach(x => { x.style.opacity = ct.strength / 100; }); setDirty(); };
}

/* ---------- reviews ---------- */
function renderReviews() {
  const box = $('#rlist'); box.innerHTML = '';
  reviews.forEach((r, idx) => {
    const c = document.createElement('div'); c.className = 'card';
    const g = document.createElement('div'); g.className = 'grid';
    g.append(
      field('Customer name', r.name, v => r.name = v),
      field('Stars (1-5)', r.rating ?? 5, v => r.rating = v, { type: 'number', attrs: { min: 1, max: 5 } }),
    );
    const t = field('Review', r.text, v => r.text = v, { textarea: true }); t.style.marginTop = '14px';
    const row = document.createElement('div'); row.className = 'row'; row.style.marginTop = '14px';
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn btn-red btn-sm press'; del.textContent = 'Delete';
    del.addEventListener('click', () => { if (r._saved !== false) removedR.add(r.id); reviews.splice(idx, 1); renderReviews(); setDirty(); });
    row.append(toggle('Show on website', r.visible !== false, v => r.visible = v), del);
    c.append(g, t, row); box.appendChild(c);
  });
}
$('#addReview').addEventListener('click', () => { reviews.push({ id: slug('review'), name: '', text: '', rating: 5, visible: true, _saved: false }); renderReviews(); setDirty(); });

/* ---------- save ---------- */
const clean = o => { const c = { ...o }; delete c.id; delete c._saved; return c; };
$('#saveBtn').addEventListener('click', async () => {
  const bad = products.find(p => !p.name_en || !(p.price >= 0));
  if (bad) { alert('Every product needs an English name and a price.'); return; }
  const btn = $('#saveBtn'); btn.disabled = true; $('#status').textContent = 'Saving…';
  try {
    // photos first and one at a time (one save can hold 10 MB at most), then the lists that point to them
    for (const id of [...shopNew]) { const one = fs.writeBatch(db); one.set(fs.doc(db, 'site', photoDoc(id)), { photo: shopPics[id] }); await one.commit(); shopNew.delete(id); }
    const b = fs.writeBatch(db);
    products.forEach(p => b.set(fs.doc(db, 'products', p.id), clean(p)));
    removedP.forEach(id => b.delete(fs.doc(db, 'products', id)));
    reviews.forEach(r => b.set(fs.doc(db, 'reviews', r.id), clean(r)));
    removedR.forEach(id => b.delete(fs.doc(db, 'reviews', id)));
    settings.whatsapp = String(settings.whatsapp || '').replace(/\D/g, '');
    b.set(fs.doc(db, 'site', 'settings'), settings);
    b.set(fs.doc(db, 'site', 'folder'), { cards: folder.cards });
    hero.own = !!safeImg(hero.photo); hero.ownPhone = !!safeImg(hero.phone);   // the website reads these first, without the photos
    b.set(fs.doc(db, 'site', 'hero'), hero);
    b.set(fs.doc(db, 'site', 'shop'), shop);
    b.set(fs.doc(db, 'site', 'pages'), pages);
    shopGone.forEach(id => b.delete(fs.doc(db, 'site', photoDoc(id))));
    await b.commit();
    products.forEach(p => delete p._saved); reviews.forEach(r => delete r._saved);
    removedP.clear(); removedR.clear(); shopNew.clear(); shopGone.clear();
    setDirty(false);
  } catch (e) {
    console.error(e);
    $('#status').textContent = e.code === 'permission-denied'
      ? 'Not allowed: this login is not in the Firestore rules'
      : 'Save failed. Check your connection and try again.';
  } finally { btn.disabled = false; }
});
