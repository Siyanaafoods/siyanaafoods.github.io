// The packet photo on a soft, bending bag shape, so it moves and catches light like real plastic.
// If WebGL is missing the normal picture stays in place and nothing else changes.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ASPECT = 1000 / 1344, PADX = 1.6, PADY = 1.34, COLS = 26, ROWS = 36;

const VERT = `#version 300 es
in vec2 uv; out vec2 vUv; out vec3 vN;
uniform mat3 R; uniform float bend, swing, t;
// height of the bag: puffed in the middle, flat at both seals and along the sides
float puff(vec2 q){ float a = abs(q.x*2.-1.); return .082*pow(max(0.,1.-a*a*a),.75)*smoothstep(.12,.34,q.y)*(1.-smoothstep(.74,.965,q.y)); }
vec3 at(vec2 q){
  float c = q.y-.5;
  return vec3((q.x-.5)*${ASPECT.toFixed(4)} + swing*q.y*q.y*.16, .5-q.y,
    puff(q) + bend*(c*c-.08)*.9 + sin(q.y*8.+q.x*3.+t*2.2)*.004 + swing*(q.x-.5)*c*.35);
}
void main(){
  float e = .012; vec3 p = at(uv);
  vec3 n = normalize(cross(at(uv+vec2(0.,e))-at(uv-vec2(0.,e)), at(uv+vec2(e,0.))-at(uv-vec2(e,0.))));
  vN = R*n; p = R*p; vUv = uv;
  float d = 3.1, k = 1./(d-p.z);
  gl_Position = vec4(p.x*2.*d*k/${(ASPECT * PADX).toFixed(4)}, p.y*2.*d*k/${PADY.toFixed(4)}, -p.z*.2, 1.);
}`;
const FRAG = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vN; out vec4 o; uniform sampler2D tex;
float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
void main(){
  vec4 c = texture(tex, vUv);
  // small creases in the plastic break up the reflections
  vec2 q = vUv*vec2(5.,7.); vec2 cr = vec2(ns(q)-.5, ns(q+9.)-.5)*.34 + vec2(ns(q*3.)-.5, ns(q*3.+5.)-.5)*.14;
  vec3 n = normalize(normalize(vN)+vec3(cr,0.));
  vec3 r = vec3(2.*n.z*n.x, 2.*n.z*n.y, 2.*n.z*n.z-1.);
  float box = (1.-smoothstep(0.,.16,abs(r.x-.62)))*smoothstep(-.9,.1,r.y) + .55*(1.-smoothstep(0.,.1,abs(r.x+.7)))*smoothstep(-.5,.5,r.y);
  float key = pow(max(dot(n, normalize(vec3(.28,.5,.9))),0.), 60.);
  float shade = .84 + .19*max(dot(normalize(vN), normalize(vec3(.15,.35,1.))),0.);
  o = vec4(c.rgb*shade + c.a*(box*.25 + key*.07), c.a);
}`;

export function makePacket(src, opt = {}) {
  const canvas = document.createElement('canvas'), shadow = document.createElement('i');
  canvas.className = 'pk-c'; shadow.className = 'pk-s'; canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  let host = null, ready = false, live = false, raf = 0, last = 0, clock = 0;
  const base = opt.tilt ?? -4;
  const s = { y: 0, vy: 0, rz: base, vz: 0, rx: 0, ry: 0, bend: 0, vb: 0, swing: 0, vs: 0, turn: 0, vt: 0 };
  const aim = { x: 0, y: 0 };
  let U = {}, count = 0, calm = 1, calmTo = 1, sharp = 1;

  if (gl) {
    const sh = (type, code) => { const x = gl.createShader(type); gl.shaderSource(x, code); gl.compileShader(x); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.useProgram(pr);
      const v = [], ix = [];
      for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) v.push(i / COLS, j / ROWS);
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const a = j * (COLS + 1) + i, b = a + COLS + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
      count = ix.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'uv'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['R', 'bend', 'swing', 't'].forEach(k => { U[k] = gl.getUniformLocation(pr, k); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const im = new Image();
      im.onload = () => {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        ready = true; if (host) { draw(); host.classList.add('gl'); wake(); }
      };
      im.src = src;
    }
  }
  canvas.addEventListener('webglcontextlost', () => { ready = false; if (host) host.classList.remove('gl'); });

  function draw() {
    if (!ready || !host || !host.offsetWidth) return;
    const w = host.offsetWidth, hh = w / ASPECT, dpr = Math.min(sharp > 1 ? 3.4 : 2, (devicePixelRatio || 1) * sharp);
    const cw = Math.round(w * PADX * dpr), ch = Math.round(hh * PADY * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
    const rad = Math.PI / 180, idle = still ? 0 : calm;
    const y = s.y + idle * Math.sin(clock * 1.15) * 8;
    const ax = (s.rx + idle * Math.sin(clock * 0.8) * 2.5) * rad, ay = (s.ry + s.turn + idle * Math.sin(clock * 0.62) * 13) * rad, az = -(s.rz + idle * Math.sin(clock * 0.5) * 1.2) * rad;
    const [a, b, c, d, e, f] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
    // R = Rz * Rx * Ry, column order
    gl.uniformMatrix3fv(U.R, false, [e * c - f * b * d, f * c + e * b * d, -a * d, -f * a, e * a, b, e * d + f * b * c, f * d - e * b * c, a * c]);
    gl.uniform1f(U.bend, s.bend); gl.uniform1f(U.swing, s.swing + idle * Math.sin(clock * 1.15 - 0.9) * 0.06); gl.uniform1f(U.t, clock);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    if (opt.onDraw) opt.onDraw((u, v) => {   // where a point of the bag is now, in pixels from the middle
      const X = (u - 0.5) * ASPECT + s.swing * v * v * 0.16, Y = 0.5 - v, Z = 0.06;
      const px = (e * c - f * b * d) * X - f * a * Y + (e * d + f * b * c) * Z, py = (f * c + e * b * d) * X + e * a * Y + (f * d - e * b * c) * Z, pz = -a * d * X + b * Y + a * c * Z;
      const k = 3.1 / (3.1 - pz) * hh; return [px * k, y - py * k];
    });
    canvas.style.transform = `translate(-50%,-50%) translateY(${y.toFixed(1)}px)`;
    const lift = Math.max(0, Math.min(1, -y / 260 + 0.05));
    shadow.style.transform = `translateX(-50%) scale(${(1 - lift * 0.45).toFixed(3)})`; shadow.style.opacity = (0.95 - lift * 0.75).toFixed(3);
  }
  // simple springs, stepped at a steady rate so it feels the same on every screen
  function step(dt) {
    calm += (calmTo - calm) * Math.min(1, dt * 4);
    const pull = (v, val, to, k, c) => (v + ((to - val) * k - v * c) * dt);
    s.vy = pull(s.vy, s.y, 0, 58, 8.5); s.y += s.vy * dt;
    s.vz = pull(s.vz, s.rz, base, 44, 5.5); s.rz += s.vz * dt;
    s.vt = pull(s.vt, s.turn, 0, 30, 5); s.turn += s.vt * dt;
    s.vb = pull(s.vb, s.bend, Math.max(-1, Math.min(1, s.vy / 1900)), 120, 10); s.bend += s.vb * dt;
    s.vs = pull(s.vs, s.swing, Math.max(-1, Math.min(1, -s.vz / 260)), 90, 7); s.swing += s.vs * dt;
    s.rx += (aim.y * 9 * calmTo - s.rx) * Math.min(1, dt * 5); s.ry += (aim.x * 20 * calmTo - s.ry) * Math.min(1, dt * 5);
  }
  function frame(now) {
    raf = 0; if (!live) return;
    if (host.offsetWidth) { let dt = Math.min(0.05, (now - last) / 1000 || 0.016); clock += dt; while (dt > 0) { step(Math.min(dt, 0.008)); dt -= 0.008; } draw(); }
    last = now; raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!still && live && ready && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const seen = new IntersectionObserver(l => { live = l[l.length - 1].isIntersecting; if (live && still) draw(); wake(); }, { rootMargin: '80px' });
  addEventListener('pointermove', e => {
    if (!live || e.pointerType !== 'mouse' || !host) return;
    const r = host.getBoundingClientRect();
    aim.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * 0.5))); aim.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight * 0.7)));
  }, { passive: true });
  addEventListener('resize', () => { if (still) draw(); });

  return {
    get ok() { return !!count; },
    attach(el) { if (!count || host === el) return; host = el; el.append(shadow, canvas); if (ready) { draw(); el.classList.add('gl'); } seen.disconnect(); seen.observe(el); },
    zoom(k) { sharp = k; calmTo = k > 1 ? 0.25 : 1; if (still) draw(); },
    enter() { if (still) return; s.y = -620; s.vy = 300; s.rz = base - 22; s.turn = -34; draw(); },
    hop(power = 1) { if (still) return; s.vy = -560 * power; s.vz += (Math.random() < 0.5 ? -1 : 1) * 90 * power; s.vt += 210 * power; },
  };
}
