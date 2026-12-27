// Data layer: products, settings and reviews from Firebase Firestore,
// falling back to these defaults when Firebase isn't set up yet.
import { FIREBASE_CONFIG } from './firebase-config.js?v=20261227s';

export const FB_VERSION = '10.12.2';
export const fbReady = () => !!FIREBASE_CONFIG.apiKey && !FIREBASE_CONFIG.apiKey.startsWith('PASTE');

export const DEFAULTS = {
  settings: {
    whatsapp: '94763122685',
    currency: 'Rs',
    bulkMinQty: 0,
    bulkPercent: 0,
    announcement_en: '',
    announcement_si: '',
    deliveryNote_en: 'We confirm delivery or pickup details with you on WhatsApp.',
    hoursTitle: 'Any time',
    hoursNote: 'We reply during the day',
    deliveryNote_si: 'බෙදාහැරීම හෝ ලබාගැනීම පිළිබඳ විස්තර WhatsApp හරහා ඔබ සමඟ තහවුරු කරමු.',
  },
  products: [{
    id: 'milk-toffee',
    name_en: 'Milk Toffees',
    name_si: 'කිරි ටොෆි',
    desc_en: 'Soft, crumbly milk toffees made with only fresh milk and sugar.',
    desc_si: 'නැවුම් එළකිරි සහ සීනි පමණක් යොදා සාදන මෘදු කිරි ටොෆි.',
    size_en: '',
    size_si: '',
    price: 250,
    discountType: 'none',      // none | percent | amount
    discountValue: 0,
    badge_en: '',
    badge_si: '',
    image: 'assets/milk-toffee-packet.webp',
    packet3d: true,
    visible: true,
    inStock: true,
    order: 1,
  }],
  reviews: [],
  // the photo beside the two ingredients on the home page (the first one is used), edited in admin (empty = standard photo)
  folder: { cards: ['', '', ''] },
};

const CACHE_KEY = 'siyanaa-data-v1';
// the big landing photo: own photos (empty = standard), the point of each that stays in view, and how strong it shows
export const HERO = { photo: '', at: [50, 50], phone: '', phoneAt: [50, 50], strength: 55 };

export function safeImg(src) {
  if (typeof src !== 'string') return '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src)) return src;
  if (/^assets\/[\w./-]+$/.test(src)) return src;
  return '';
}

export function unitPrice(p) {
  const price = Number(p.price) || 0, v = Number(p.discountValue) || 0;
  if (p.discountType === 'percent' && v > 0) return Math.max(0, Math.round(price * (1 - v / 100)));
  if (p.discountType === 'amount' && v > 0) return Math.max(0, price - v);
  return price;
}

export function discountLabel(p, cur = 'Rs') {
  const v = Number(p.discountValue) || 0;
  if (p.discountType === 'percent' && v > 0) return `-${v}%`;
  if (p.discountType === 'amount' && v > 0) return `-${cur} ${v}`;
  return '';
}

function normalise(d) {
  const settings = { ...DEFAULTS.settings, ...(d.settings || {}) };
  settings.bulkPercent = Math.max(0, Math.min(90, Number(settings.bulkPercent) || 0));   // a slip in admin must never give a total below zero
  const products = (d.products && d.products.length ? d.products : DEFAULTS.products)
    .map(p => ({ ...DEFAULTS.products[0], packet3d: false, ...p }))
    .filter(p => p.visible !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  const reviews = (d.reviews || []).filter(r => r.visible !== false);
  const folder = { ...DEFAULTS.folder, ...(d.folder || {}) };
  return { settings, products, reviews, folder };
}

export function cachedData() {
  try { const c = JSON.parse(localStorage.getItem(CACHE_KEY)); if (c) return normalise(c); } catch (e) { /* ignore */ }
  return normalise(DEFAULTS);
}

/* The website only reads, so it asks Firestore over plain web requests: much smaller and quicker than the Firebase library (admin still uses that). */
const DOCS = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/`;
function plain(v) {
  if ('mapValue' in v) return fields(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain);
  if ('integerValue' in v || 'doubleValue' in v) return Number(v.integerValue ?? v.doubleValue);
  return Object.values(v)[0];
}
const fields = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, plain(v)]));
const docId = d => d.name.split('/').pop();
async function read(path) {
  const r = await fetch(DOCS + path);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Firestore ' + r.status);
  return r.json();
}
async function readAll(name) {
  const out = []; let page = '';
  do { const r = await read(`${name}?pageSize=100${page && '&pageToken=' + encodeURIComponent(page)}`) || {}; out.push(...(r.documents || [])); page = r.nextPageToken || ''; } while (page);
  return out.map(d => ({ id: docId(d), ...fields(d.fields) }));
}

/* Everything in "site" except the photos themselves, in one small answer that index.html asked for at the very start:
   settings, which places have a photo of their own, and when each photo was last changed. */
const INFO_KEY = 'siyanaa-info-v1';
const shapeInfo = raw => ({
  settings: raw.docs.settings || {}, hero: raw.docs.hero ? { ...HERO, ...raw.docs.hero } : { ...HERO, own: false }, shop: { ...SHOP, ...raw.docs.shop }, pages: withPages(raw.docs.pages), ver: raw.ver,
});
export async function siteInfo() {
  let raw;
  try {
    // no answer in 8 seconds: use what this device saw last time
    const r = await Promise.race([window.siteInfo || Promise.reject(new Error('not asked')), new Promise((x, no) => setTimeout(() => no(new Error('slow')), 8000))]);
    raw = { docs: {}, ver: {} };
    (r.documents || []).forEach(d => { const id = docId(d); raw.ver[id] = d.updateTime; if (['settings', 'hero', 'shop', 'pages'].includes(id)) raw.docs[id] = fields(d.fields); });
    try { ['siyanaa-hero-v1', 'siyanaa-shop-v1', 'siyanaa-pages-v1'].forEach(k => localStorage.removeItem(k)); localStorage.setItem(INFO_KEY, JSON.stringify(raw)); } catch (e) { /* ignore */ }
  } catch (e) {
    console.warn('Site info not loaded, using the last known one', e);
    try { raw = JSON.parse(localStorage.getItem(INFO_KEY)); } catch (x) { /* ignore */ }
  }
  if (raw && raw.docs.settings) tidyPhotos(raw.ver);
  return shapeInfo(raw || { docs: {}, ver: {} });
}
async function tidyPhotos(ver) {   // photos that were removed in admin do not stay on the device
  try { const box = await caches.open('siyanaa-photos'); for (const k of await box.keys()) if (!ver[k.url.split('/own-photo/')[1].split('/')[0]]) await box.delete(k); } catch (e) { /* no storage */ }
}

/* one own photo. Kept on the device under the time it was changed: the same photo comes up at once next time, a changed one is fetched again. */
export async function ownPhoto(doc, ver = '', field = 'photo') {
  const base = new URL(`own-photo/${doc}/${field}?v=`, location.origin + '/').href, key = base + encodeURIComponent(ver);
  let box = null;
  try { box = await caches.open('siyanaa-photos'); const hit = ver && await box.match(key); if (hit) return URL.createObjectURL(await hit.blob()); } catch (e) { /* no storage */ }
  const d = await read(`site/${doc}?mask.fieldPaths=${field}`), src = safeImg(d && fields(d.fields)[field]);
  if (!src.startsWith('data:')) return src;
  const blob = await (await fetch(src)).blob();
  try {
    for (const k of await box.keys()) if (k.url.startsWith(base)) await box.delete(k);
    if (ver) await box.put(key, new Response(blob, { headers: { 'Content-Type': blob.type } }));
  } catch (e) { /* storage full */ }
  return URL.createObjectURL(blob);
}

export async function loadData(info) {
  if (!fbReady()) return normalise(DEFAULTS);
  try {
    const [products, reviews, folder] = await Promise.all([readAll('products'), readAll('reviews'), read('site/folder')]);
    const raw = { products, reviews, folder: folder ? fields(folder.fields) : {}, settings: (await info).settings };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(raw)); } catch (e) { /* quota */ }
    return normalise(raw);
  } catch (e) {
    console.warn('Firebase load failed, using cached/default data', e);
    return cachedData();
  }
}

/* the shop page: one small list (words, order, which photos are the shop's own).
   Every own photo is a document of its own, "shop-<id>", read only when somebody opens the page. */
export const SHOP = {
  front: false, at: [50, 0], note: 'Look for the big wooden sign',
  items: [
    { id: 'toffees', text: 'Milk toffees', std: 'assets/shop-toffees.webp' },
    { id: 'curd', text: 'Curd in clay pots', std: 'assets/shop-curd.webp' },
    { id: 'treacle', text: 'Coconut treacle', std: 'assets/shop-treacle.webp' },
  ],
};

/* the photos behind the story and contact pages: settings in one small document, own photos in "page-story", "page-contact" and "page-contact-phone".
   spots = where the three plus signs sit on the story photo, x and y in %, one after the other */
export const PAGES = {
  story: { own: false, notes: true, spots: [21, 52, 45, 62, 78, 72] },
  contact: { own: false, at: [50, 50], phone: false, phoneAt: [50, 50], strength: 55 },
};
export const withPages = raw => ({ story: { ...PAGES.story, ...(raw && raw.story) }, contact: { ...PAGES.contact, ...(raw && raw.contact) } });
