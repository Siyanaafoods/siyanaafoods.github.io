// Movement for the site. Everything here is decoration: ordering works without it.
import { makePacket } from './packet.js?v=20261227j';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const part = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const small = matchMedia('(max-width:860px)');
document.documentElement.classList.add('js');

/* one scroll loop for everything that follows the page */
const jobs = [];
let queued = false;
const run = () => { queued = false; jobs.forEach(f => f()); };
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
export function onScroll(f) { jobs.push(f); }
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', () => { mixSize = 0; glide(); queue(); });   // phones resize while the address bar hides, so keep this light
let mixSize = 0;

/* a number or word that changes slides into place */
export function tick(e, text) {
  if (e.textContent === text) return;
  const first = !e.textContent;
  e.textContent = text;
  if (first || still) return;
  e.classList.remove('tk'); void e.offsetWidth; e.classList.add('tk');
}

/* ---------- arrive on scroll ---------- */
const RISE = '.only-t > *, .head, .feat, .mom, .shop-c figure, .txt > *, .made li, .keep li, .askc, .pair > *, .prev, .rev, .split > div, .foot .cta > :not(img), .order > div, #faqList .qa, #faqShort .qa';
const io = new IntersectionObserver(list => list.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add(e.target.dataset.on || 'vis');
  io.unobserve(e.target);
}), { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
export function watchNew(root) {
  $$(RISE, root).forEach(e => {
    e.classList.add('rv');
    e.style.setProperty('--d', Math.min(5, [...e.parentNode.children].indexOf(e)) * 0.07 + 's');
    io.observe(e);
  });
  $$('.play, .bill, .fv, .mapc svg, .only-p', root).forEach(e => {
    e.dataset.on = 'go';
    // the pile waits for its pictures, or on a slow connection the fall is over before they arrive
    const pics = e.matches('.only-p') ? $$('img:not(.own)', e) : [];
    pics.length ? Promise.all(pics.map(i => i.decode().catch(() => {}))).then(() => io.observe(e)) : io.observe(e);
  });
  $$('.step', root).forEach(e => { e.dataset.on = 'seen'; io.observe(e); });
  $$('.tick, .fv, .made .ill, .demo, .stage, .net, .askp, .mix-box, .bgp, .cow, .cow2', root).forEach(e => rest.observe(e));
}
/* looping pictures rest while they are off the screen, so scrolling stays smooth */
const rest = new IntersectionObserver(list => list.forEach(e => e.target.classList.toggle('idle', !e.isIntersecting)), { rootMargin: '60px' });

/* ---------- menu highlight ---------- */
export function markMenu() { glide(); }
function glide() {
  const g = $('#glide'), a = $('#menu li:not(.m-go) a[aria-current]');
  g.style.setProperty('--on', a ? 1 : 0);
  if (!a) return;
  g.style.width = a.offsetWidth + 'px'; g.style.height = a.offsetHeight + 'px';
  g.style.translate = `${a.parentNode.offsetLeft}px ${a.parentNode.offsetTop}px`;
}
export function tabChanged(name) { glide(); run(); if (name === 'order' && orderPack) orderPack.enter(); }
document.fonts && document.fonts.ready.then(glide);

/* ---------- headline words rise ---------- */
{
  let i = 0;
  const h = $('.hero h1');
  [...h.childNodes].forEach(n => {
    if (n.nodeName === 'BR') return;
    const wrap = node => { const o = document.createElement('span'), s = document.createElement('span'); o.className = 'ln'; s.style.setProperty('--i', i++); s.append(node); o.append(s); return o; };
    if (n.nodeType === 1) { const c = n.cloneNode(true); n.replaceWith(wrap(c)); return; }
    const f = document.createDocumentFragment();
    n.textContent.split(/(\s+)/).forEach(w => { if (w) f.append(/^\s+$/.test(w) ? ' ' : wrap(w)); });
    n.replaceWith(f);
  });
}

/* ---------- the cow: eyes follow you, blinks, hops when tapped ---------- */
const EYES = `<svg viewBox="0 0 779 900" aria-hidden="true"><defs><clipPath id="eL"><ellipse cx="188.5" cy="202.5" rx="20" ry="34" transform="rotate(6 188.5 202.5)"/></clipPath><clipPath id="eR"><ellipse cx="370.5" cy="230.5" rx="32.5" ry="46.5"/></clipPath></defs>
<g class="breathe"><image href="assets/cow-eyes.webp" width="779" height="900"/>
<g clip-path="url(#eL)"><g class="pup" data-r="5 7"><ellipse cx="188" cy="209.500" rx="15.500" ry="25.500" transform="rotate(6 188 209.500)"/><path d="M178 213c0 22 14 24 18 6-5 7-13 6-18-6z" fill="#3d3d3d"/><ellipse cx="192" cy="200" rx="5.500" ry="8" fill="#fff"/><circle cx="193.500" cy="213" r="1.500" fill="#fff"/></g><rect class="lid" x="160" y="160" width="56" height="80" fill="#3f3f3f"/></g>
<g clip-path="url(#eR)"><g class="pup" data-r="8 10"><ellipse cx="370.500" cy="238.500" rx="23.500" ry="34"/><path d="M354 241c0 34 32 34 32 0-6 22-26 22-32 0z" fill="#3d3d3d"/><ellipse cx="379" cy="228" rx="7" ry="10" fill="#fff"/><circle cx="363" cy="242" r="1.800" fill="#fff"/></g><rect class="lid" x="332" y="178" width="78" height="106" fill="#3f3f3f"/></g></g></svg>`;
const cows = $$('[data-cow]');
cows.forEach((c, k) => { c.innerHTML = EYES.replace(/\be([LR])\b/g, `e$1${k}`);  c.classList.add('wait'); });
// the eyes are drawn on top of the picture, so nothing shows until the picture is here
const cowPic = new Image(); cowPic.src = 'assets/cow-eyes.webp';
cowPic.decode().then(() => cows.forEach(c => c.classList.remove('wait')), () => {});
function look(x, y) {
  cows.forEach(c => {
    if (!c.offsetWidth) return;
    const r = c.getBoundingClientRect(), s = r.width / 779;
    const dx = x - (r.left + 280 * s), dy = y - (r.top + 218 * s), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160);
    $$('.pup', c).forEach(p => { const [a, b] = p.dataset.r.split(' '); p.style.transform = `translate(${dx / d * a * k}px, ${dy / d * b * k}px)`; });
  });
}
let lastMove = 0;
const toffees = $$('.stage .t'), net = $('.net');
if (!still) {
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    lastMove = performance.now(); look(e.clientX, e.clientY);
    if (e.pointerType === 'mouse') { net.style.setProperty('--px', (e.clientX / innerWidth - 0.5) * 14); net.style.setProperty('--py', (e.clientY / innerHeight - 0.5) * 14); }
    if (e.pointerType === 'mouse') toffees.forEach((t, i) => { const k = i ? 26 : -20; t.style.translate = `${(e.clientX / innerWidth - 0.5) * k}px ${(e.clientY / innerHeight - 0.5) * k}px`; });
  }, { passive: true });
  // no pointer around (phones): look about now and then
  setInterval(() => { if (!document.hidden && performance.now() - lastMove > 4000) look(innerWidth * (Math.random() * 1.6 - 0.3), innerHeight * Math.random()); }, 2400);
  const blink = () => { cows.forEach(c => { c.classList.add('blink'); setTimeout(() => c.classList.remove('blink'), 130); }); setTimeout(blink, 2200 + Math.random() * 3200); };
  setTimeout(blink, 1800);
}
/* ---------- toffee crumbs ---------- */
function crumbs(x, y, n = 14, spread = 130, host = document.body) {
  if (still) return;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'), s = 4 + Math.random() * 9, a = Math.random() * Math.PI * 2, d = spread * (0.4 + Math.random() * 0.8);
    c.className = 'crumb'; c.style.width = c.style.height = s + 'px';
    c.style.background = ['#c08a50', '#a86f38', '#dcae74'][i % 3];
    if (host !== document.body) c.style.position = 'absolute';
    host.append(c);
    const ex = x + Math.cos(a) * d, ey = y + Math.sin(a) * d * 0.7;
    c.animate([
      { transform: `translate(${x}px,${y}px) rotate(0)`, opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' },
      { transform: `translate(${ex}px,${ey}px) rotate(${200 * Math.random()}deg)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { transform: `translate(${ex + Math.cos(a) * 20}px,${ey + 150}px) rotate(${420 * Math.random()}deg)`, opacity: 0 },
    ], { duration: 900 + Math.random() * 400 }).onfinish = () => c.remove();
  }
}
toffees.forEach(t => {
  if (!still) { t.classList.add('fall'); t.addEventListener('animationend', () => t.classList.remove('fall'), { once: true }); }
});
[...toffees, $('.foot .roll')].forEach(t => t.addEventListener('click', () => {
  const r = t.getBoundingClientRect();
  crumbs(r.left + r.width / 2, r.top + r.height / 2, 14, r.width * 0.75);
  if (!still) t.animate([{ scale: 1 }, { scale: 0.86 }, { scale: 1.07 }, { scale: 1 }], { duration: 450, easing: 'ease-out' });
}));

/* the pile: toffees fall in one after the other (css), a few crumbs jump when the last one lands; each one hops when tapped */
const pile = $('#pile'), pieces = $$('img:not(.own)', pile);
pieces[3].addEventListener('animationend', e => { if (e.animationName === 'drop') crumbs(pile.offsetWidth * 0.5, pile.offsetHeight * 0.48, 9, pile.offsetWidth * 0.3, pile); });
pieces.forEach(t => t.addEventListener('click', () => {
  crumbs(t.offsetLeft + t.offsetWidth / 2, t.offsetTop + t.offsetHeight / 2, 10, t.offsetWidth * 0.6, pile);
  if (!still) t.animate([{ scale: 1 }, { scale: 0.88 }, { scale: 1.06 }, { scale: 1 }], { duration: 450, easing: 'ease-out' });
}));

/* ---------- the packet: drops in, sways, and hops when tapped ---------- */
const PACK = 'assets/milk-toffee-packet.webp', heroBtn = $('#heroPacket'), heroPack = makePacket(PACK);
heroPack.attach(heroBtn);
if (!location.hash || location.hash === '#home') heroPack.enter();   // it drops in on the first view only, not across the words when coming back from another page
heroBtn.addEventListener('click', () => {
  heroPack.hop();
  const r = heroBtn.getBoundingClientRect(); crumbs(r.left + r.width / 2, r.top + r.height * 0.45, 16, r.width * 0.7);
});
/* the order page packet: plus marks sit on the bag, and each one is also a close-up view */
export const VIEWS = [
  { at: [0.5, 0.5], zoom: 1 },
  { at: [0.55, 0.47], zoom: 2.4, spot: [0.33, 0.4], text: 'Cut by hand, so no two pieces are quite the same.' },
  { at: [0.79, 0.47], zoom: 2.5, spot: [0.82, 0.49], text: 'In every 100\u00a0g: sugar 79.4\u00a0g, salt 0.11\u00a0g and fat 0.6\u00a0g.' },
  { at: [0.7, 0.8], zoom: 2.2, spot: [0.7, 0.82], text: 'Only two ingredients: fresh milk and sugar.' },
];
const pdPack = $('#pdPack'), hots = $('#pdHots');
let orderPack = null;
export function stagePacket(src, onSpot) {
  const own = src === PACK;
  $('#pd').classList.toggle('views', own);
  if (own && !hots.children.length) VIEWS.forEach((v, i) => {
    if (!v.spot) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'hot'; b.setAttribute('aria-label', v.text);
    b.innerHTML = '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></i>';
    b.style.left = v.spot[0] * 100 + '%'; b.style.top = v.spot[1] * 100 + '%';
    b.addEventListener('click', () => onSpot(i)); hots.append(b);
  });
  if (own && !orderPack) {
    const marks = VIEWS.filter(v => v.spot);
    orderPack = makePacket(PACK, { onDraw: at => [...hots.children].forEach((b, i) => {
      const [x, y] = at(...marks[i].spot); b.style.left = b.style.top = '50%'; b.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    }) });
    if (orderPack.ok) orderPack.attach(pdPack);
    pdPack.addEventListener('click', () => { if (pdPack.classList.contains('gl')) orderPack.hop(0.8); });
  }
}
export function packetView(i) {
  const v = VIEWS[i];
  pdPack.style.transform = i ? `translate(${((0.5 - v.at[0]) * v.zoom * 100).toFixed(1)}%, ${((0.5 - v.at[1]) * v.zoom * 100 + 4).toFixed(1)}%) scale(${v.zoom})` : '';
  $('#pd').classList.toggle('close', i > 0);
  if (orderPack) orderPack.zoom(v.zoom);
}
export const packetHop = () => orderPack && $('#pd').classList.contains('views') && orderPack.hop(0.7);

/* ---------- scroll scene: milk + sugar = toffee ---------- */
const mix = $('#mix'), tiles = $$('.tile', mix), faces = $$('.face', mix), says = $$('.mix-say h2', mix), steam = $('.steam', mix), swirl = $('.swirl', mix), piece = $('.mix-t', mix), goo = $('.goo', mix);
const WHITE = [255, 255, 255], GOLD = [201, 141, 79];
let wasDone = null;
function drawMix() {
  if (!mix.offsetWidth) return;
  const r = mix.getBoundingClientRect();
  if (!still && (r.bottom < -50 || r.top > innerHeight + 50)) return;
  if (!mixSize) { mixSize = tiles[0].offsetWidth; paintMix(still ? 1 : mixAt); }
  if (still) { paintMix(1); return; }
  if (!small.matches) { paintMix(clamp(-r.top / (r.height - innerHeight))); return; }   // pinned full screen on computers
  // phones: the page never stops. The card scrolls by as usual and the scene plays on its way up,
  // easing towards the finger so a fast flick still shows every step
  const from = Math.min(innerHeight * 0.74, innerHeight - r.height * 0.72), to = Math.max(84, (innerHeight - r.height) / 2 - 10);
  mixTo = clamp((from - r.top) / (from - to));
  if (!mixRaf && mixTo !== mixAt) { mixLast = performance.now(); mixRaf = requestAnimationFrame(followMix); }
}
let mixTo = 0, mixAt = 0, mixRaf = 0, mixLast = 0;
function followMix(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - mixLast) / 1000)), d = mixTo - mixAt, most = dt / 1.7;
  mixLast = now;
  mixAt = Math.abs(d) < 0.0015 ? mixTo : mixAt + clamp(d * (1 - Math.exp(-dt * 10)), -most, most);
  paintMix(mixAt);
  mixRaf = mixAt === mixTo ? 0 : requestAnimationFrame(followMix);
}
function paintMix(p) {
  const join = ease(part(p, 0.06, 0.36)), cook = part(p, 0.34, 0.68), done = part(p, 0.7, 0.8);
  const size = mixSize, gap = size * 0.66 * (1 - join), turn = cook * 180;
  const col = WHITE.map((w, i) => Math.round(w + (GOLD[i] - w) * ease(cook)));
  tiles.forEach((t, i) => {
    const side = i ? 1 : -1;
    t.style.transform = `translate(${side * gap}px, ${Math.sin(cook * Math.PI * 4) * 6}px) rotate(${side * (1 - join) * 7 + turn}deg) scale(${1 + Math.sin(cook * Math.PI) * 0.14})`;
    t.style.background = `rgb(${col})`;
    faces[i].style.transform = `translate(${side * gap}px,0) rotate(${side * (1 - join) * 7}deg)`;
    faces[i].style.opacity = 1 - part(join, 0.25, 0.7);
  });
  goo.style.opacity = 1 - part(p, 0.71, 0.74);
  swirl.style.opacity = part(p, 0.4, 0.46) * (1 - part(p, 0.66, 0.7)) * 0.75;
  swirl.style.transform = `rotate(${p * 1500}deg)`;
  steam.style.opacity = part(p, 0.4, 0.48) * (1 - part(p, 0.68, 0.74));
  const pop = done < 1 ? 0.55 + 0.45 * (1 - Math.pow(1 - done, 3)) : 1;
  piece.style.opacity = part(p, 0.7, 0.74);
  piece.style.transform = `translate(-50%,-50%) scale(${pop}) rotate(${(1 - done) * -40 + part(p, 0.8, 1) * 8}deg)`;
  const n = p < 0.34 ? 0 : p < 0.71 ? 1 : 2;
  says.forEach((h, i) => { h.classList.toggle('on', i === n); h.classList.toggle('past', i < n); });
  const isDone = p > 0.74, box = goo.parentNode;
  box.classList.toggle('boil', p > 0.38 && p < 0.76); box.classList.toggle('done', p > 0.71);
  if (isDone && wasDone === false && small.matches) crumbs(box.offsetWidth / 2, box.offsetHeight / 2, 8, size * 1.1, box);
  else if (isDone && wasDone === false) { const b = piece.getBoundingClientRect(); crumbs(b.left + b.width / 2, b.top + b.height / 2, 22, size * 1.3); }
  wasDone = isDone;
}
onScroll(drawMix);

/* ---------- cards settle back as the next one covers them; photo zoom; footer toffee ---------- */
const stack = $$('.stack .step'), bgp = $('#bgp'), field = $('#field'), foot = $('.foot .roll');
const fieldPic = $('.field-i'), bgpPic = $('.bgp-i'), bgpTop = $('.bgp .top');
onScroll(() => {
  if (still) return;
  const big = !small.matches, vh = innerHeight, y = scrollY;
  if (big && stack[0].offsetWidth) {
    const at = stack.map(s => s.getBoundingClientRect()), h = stack[0].offsetHeight, pinned = getComputedStyle(stack[0]).position === 'sticky';
    stack.forEach((s, i) => { s.style.scale = pinned && at[i + 1] ? 1 - clamp(1 - (at[i + 1].top - at[i].top) / h) * 0.045 : ''; });
  }
  if (big && y < 1600 && field.offsetWidth) fieldPic.style.scale = 1 + clamp(y / field.offsetHeight) * 0.06;
  if (y < 1600 && bgp.offsetWidth) { const s = clamp(y / bgp.offsetHeight); bgpTop.style.opacity = clamp(1 - s * 1.8); if (big) bgpPic.style.scale = 1 + s * 0.07; }
  if (foot.offsetWidth) { const t = foot.getBoundingClientRect().top; if (t < vh + 200) foot.style.setProperty('--r', ((t / vh - 0.4) * 60).toFixed(1) + 'deg'); }
});

/* ---------- story: the dotted path draws itself between the pinned cards ---------- */
const path = $('.path');
onScroll(() => {
  if (still || !path.offsetWidth) return;
  const r = path.getBoundingClientRect();
  if (r.bottom < -200 || r.top > innerHeight + 200) return;
  const t = clamp((innerHeight * 0.75 - r.top) / r.height), lis = $$('.made li', path), on = lis.map(li => li.offsetTop + 30 < t * r.height);
  path.style.setProperty('--t', t.toFixed(3));
  lis.forEach((li, i) => li.classList.toggle('on', on[i]));
});

/* ---------- story: cook a batch with the slider ---------- */
{
  const box = $('#cook'), bar = $('input', box), word = $('strong', box);
  const STAGES = [[0, 'Fresh milk and sugar'], [18, 'Warm and creamy'], [45, 'Light caramel'], [72, 'Golden and thick'], [92, 'Set and cut']];
  const set = v => { box.style.setProperty('--p', v); tick(word, STAGES.filter(s => v >= s[0]).pop()[1]); };
  let auto = 0;
  const stop = () => { cancelAnimationFrame(auto); auto = -1; };
  bar.addEventListener('pointerdown', stop); bar.addEventListener('keydown', stop);
  bar.addEventListener('input', () => { stop(); set(+bar.value); });
  // cooks a little by itself once, to show what the slider does
  if (!still) new IntersectionObserver((l, o) => {
    if (!l[0].isIntersecting || auto < 0) return;
    o.disconnect(); const t0 = performance.now();
    const step = now => { const k = clamp((now - t0) / 2600), v = Math.round(ease(k) * 60); bar.value = v; set(v); if (k < 1) auto = requestAnimationFrame(step); };
    auto = requestAnimationFrame(step);
  }, { threshold: 0.6 }).observe(box);
}

/* ---------- packet leans towards the pointer ---------- */
$$('.tilt').forEach(b => {
  if (still) return;
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 26 + 'deg'); b.style.setProperty('--rx', (0.5 - (e.clientY - r.top) / r.height) * 18 + 'deg'); });
  b.addEventListener('pointerleave', () => { b.style.setProperty('--ry', '0deg'); b.style.setProperty('--rx', '0deg'); });
});

/* ---------- packet flies up into the menu when added ---------- */
export function flyToCart(img) {
  if (still || !img) return;
  const a = img.getBoundingClientRect(), b = $('.nav>.btn').getBoundingClientRect(), c = img.cloneNode();
  c.className = 'fly'; c.removeAttribute('style'); c.style.width = a.width + 'px'; c.style.height = a.height + 'px';
  document.body.append(c);
  const dx = b.left + b.width / 2 - a.width / 2, dy = b.top + b.height / 2 - a.height / 2;
  c.animate([
    { transform: `translate(${a.left}px,${a.top}px) scale(1)`, opacity: 1 },
    { transform: `translate(${(a.left + dx) / 2 + 40}px,${Math.min(a.top, dy) - 10}px) scale(.55) rotate(10deg)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px,${dy}px) scale(.07) rotate(20deg)`, opacity: 0.4 },
  ], { duration: 750, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => c.remove();
}
