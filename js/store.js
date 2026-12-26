// Data layer: products, settings and reviews from Firebase Firestore,
// falling back to these defaults when Firebase isn't set up yet.
import { FIREBASE_CONFIG } from './firebase-config.js?v=20261227l';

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

const CACHE_KEY = 'siyanaa-data-v1', HERO_KEY = 'siyanaa-hero-v1';
// the big landing photo: own photos (empty = standard), the point of each that stays in view, and how strong it shows
export const HERO = { photo: '', at: [50, 50], phone: '', phoneAt: [50, 50], strength: 55 };

export function safeImg(src) {
  if (typeof src !== 'string') return '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src)) return src;
  if (/^https:\/\//i.test(src)) return src;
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

export async function firebase() {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}/`;
  const [app, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]);
  const a = app.getApps().length ? app.getApp() : app.initializeApp(FIREBASE_CONFIG);
  return { app: a, fs, db: fs.getFirestore(a) };
}

export async function loadData() {
  if (!fbReady()) return normalise(DEFAULTS);
  try {
    const { fs, db } = await firebase();
    const [pSnap, sSnap, rSnap, fSnap] = await Promise.all([
      fs.getDocs(fs.collection(db, 'products')),
      fs.getDoc(fs.doc(db, 'site', 'settings')),
      fs.getDocs(fs.collection(db, 'reviews')),
      fs.getDoc(fs.doc(db, 'site', 'folder')),
    ]);
    const raw = {
      folder: fSnap.exists() ? fSnap.data() : {},
      products: pSnap.docs.map(d => ({ id: d.id, ...d.data() })),
      settings: sSnap.exists() ? sSnap.data() : {},
      reviews: rSnap.docs.map(d => ({ id: d.id, ...d.data() })),
    };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(raw)); } catch (e) { /* quota */ }
    return normalise(raw);
  } catch (e) {
    console.warn('Firebase load failed, using cached/default data', e);
    return cachedData();
  }
}

/* the landing photo is loaded on its own, so a big photo never holds up the prices */
export function cachedHero() {
  try { const c = JSON.parse(localStorage.getItem(HERO_KEY)); if (c) return { ...HERO, ...c }; } catch (e) { /* ignore */ }
  return { ...HERO };
}
export async function loadHero() {
  const { fs, db } = await firebase();
  const d = await fs.getDoc(fs.doc(db, 'site', 'hero')), raw = d.exists() ? d.data() : {};
  try { localStorage.setItem(HERO_KEY, JSON.stringify(raw)); } catch (e) { try { localStorage.removeItem(HERO_KEY); } catch (x) { /* ignore */ } }
  return { ...HERO, ...raw };
}

/* the shop page: one small list (words, order, which photos are the shop's own).
   Every own photo is a document of its own, "shop-<id>", read only when somebody opens the page. */
const SHOP_KEY = 'siyanaa-shop-v1';
export const SHOP = {
  front: false, at: [50, 0], note: 'Look for the big wooden sign',
  items: [
    { id: 'toffees', text: 'Milk toffees', std: 'assets/shop-toffees.webp' },
    { id: 'curd', text: 'Curd in clay pots', std: 'assets/shop-curd.webp' },
    { id: 'treacle', text: 'Coconut treacle', std: 'assets/shop-treacle.webp' },
  ],
};
export function cachedShop() {
  try { const c = JSON.parse(localStorage.getItem(SHOP_KEY)); if (c) return { ...SHOP, ...c }; } catch (e) { /* ignore */ }
  return { ...SHOP };
}
export async function loadShop() {
  const { fs, db } = await firebase();
  const d = await fs.getDoc(fs.doc(db, 'site', 'shop')), raw = d.exists() ? d.data() : {};
  try { localStorage.setItem(SHOP_KEY, JSON.stringify(raw)); } catch (e) { /* ignore */ }
  return { ...SHOP, ...raw };
}
export async function ownPhoto(name) {
  const { fs, db } = await firebase();
  const d = await fs.getDoc(fs.doc(db, 'site', name));
  return d.exists() ? safeImg(d.data().photo) : '';
}

/* the photos behind the story and contact pages: settings in one small document, own photos in "page-story", "page-contact" and "page-contact-phone".
   spots = where the three plus signs sit on the story photo, x and y in %, one after the other */
const PAGES_KEY = 'siyanaa-pages-v1';
export const PAGES = {
  story: { own: false, notes: true, spots: [21, 52, 45, 62, 78, 72] },
  contact: { own: false, at: [50, 50], phone: false, phoneAt: [50, 50], strength: 55 },
};
export const withPages = raw => ({ story: { ...PAGES.story, ...(raw && raw.story) }, contact: { ...PAGES.contact, ...(raw && raw.contact) } });
export function cachedPages() {
  try { return withPages(JSON.parse(localStorage.getItem(PAGES_KEY))); } catch (e) { return withPages(); }
}
export async function loadPages() {
  const { fs, db } = await firebase();
  const d = await fs.getDoc(fs.doc(db, 'site', 'pages')), raw = d.exists() ? d.data() : {};
  try { localStorage.setItem(PAGES_KEY, JSON.stringify(raw)); } catch (e) { /* ignore */ }
  return withPages(raw);
}
