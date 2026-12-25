{
  // Motion: one switch for the whole page
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = calm.matches;
  const loops = [];
  const loop = (el, draw, gap) => { // draw(seconds) while el is on screen
    const it = { seen: false, last: 0, clock: 0, draw, gap };
    new IntersectionObserver(([e]) => { it.seen = e.isIntersecting; }).observe(el);
    loops.push(it);
    draw(0);
    return it;
  };
  let before = 0, slow = 0, quality = 1;
  const tick = now => {
    const dt = Math.min(.1, (now - before) / 1000); before = now;
    // Lower the resolution of the opening scene on devices that cannot keep up
    slow = dt > .045 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 25 && quality > .4) { quality *= .75; slow = 0; }
    if (!paused) for (const it of loops) if (it.seen) {
      it.clock += dt;
      if (now - it.last >= it.gap) { it.last = now; it.draw(it.clock); }
    }
    requestAnimationFrame(tick);
  };
  const pause = document.getElementById('pause');
  const label = () => { pause.textContent = paused ? 'Play animation' : 'Pause animation'; pause.setAttribute('aria-pressed', paused); };
  pause.addEventListener('click', () => { paused = !paused; label(); });
  label();

  // Hero: one cloud of light points that moves through three scenes as the page scrolls
  // 0 interfering waves, 1 hyperspectral cube (one slice per wavelength), 2 spectrum
  const film = document.getElementById('film'), hero = film.closest('.hero');
  const root = document.documentElement;
  const gl = film.getContext('webgl', { antialias: false, alpha: false });
  const vert = `precision highp float;
  attribute vec4 a; // image x, image y, slice, random
  attribute vec3 b; // three more random numbers
  uniform float t, k, asp, px; uniform vec3 m; uniform vec2 look;
  varying vec3 col;
  vec3 spectral(float w) { // 0 violet to 1 red
    vec3 c = clamp(vec3(1.6 - abs(w - .86) * 4.2, 1.35 - abs(w - .54) * 3.6, 1.35 - abs(w - .2) * 3.7), 0., 1.);
    c.r += .55 * clamp(1. - w * 5.5, 0., 1.);
    c = c * c * .85 + c * .15; return mix(c, vec3(dot(c, vec3(.33))), .1);
  }
  float disc(vec2 p, vec2 q, float r) { return 1. - smoothstep(r, r + .03, length(p - q)); }
  float peaks(float w) {
    return .16 + .5 * exp(-pow((w - .2) / .07, 2.)) * (1. + .2 * sin(t * .9)) + .92 * exp(-pow((w - .48) / .09, 2.)) * (1. + .12 * sin(t * .7 + 2.))
      + .68 * exp(-pow((w - .76) / .06, 2.)) * (1. + .2 * sin(t * .8 + 4.)) + .05 * sin(w * 40. + t);
  }
  void main() {
    float narrow = step(asp, 1.);
    // Scene 0: a sea of waves from two sources, plus one that follows the pointer
    float near = 1.1 + 21. * pow(b.y, 1.75);
    vec3 sea = vec3((b.x - .5) * (near * asp * 1.75 + 3.), 0., -near);
    float d1 = length(sea.xz - vec2(-2.6, -8.)), d2 = length(sea.xz - vec2(3.4, -6.4)), d3 = length(sea.xz - m.xy);
    float wave = .5 * sin(d1 * 2.5 - t * 1.9) + .5 * sin(d2 * 2.5 - t * 1.9);
    float touch = m.z * sin(d3 * 3.4 - t * 5.) * exp(-d3 * .42);
    float hgt = wave + 1.5 * touch;
    sea.y = -1.45 + hgt * .27;
    float crest = smoothstep(-.5, 1.05, hgt);
    vec3 cSea = mix(vec3(.12, .04, .5), vec3(.04, .42, 1.), smoothstep(-.9, .15, hgt));
    cSea = mix(cSea, vec3(1., .16, .55), smoothstep(.1, .7, hgt));
    cSea = mix(cSea, vec3(1., .78, .42), smoothstep(.7, 1.3, hgt));
    cSea *= (.12 + .8 * crest) * smoothstep(23., 8., near) * smoothstep(mix(1.7, 2.6, narrow), mix(4.4, 7., narrow), near);

    // Scene 1: the cube
    float w = a.z;
    vec3 q = vec3((a.xy - .5) * 2.3, (w - .5) * (2.9 + .5 * sin(t * .6)));
    float glow = .1 + disc(a.xy, vec2(.3, .68), .17) * exp(-pow((w - .2) / .13, 2.)) + disc(a.xy, vec2(.68, .6), .2) * exp(-pow((w - .52) / .14, 2.))
      + disc(a.xy, vec2(.45, .28), .19) * exp(-pow((w - .8) / .13, 2.)) + .55 * step(.985, max(abs(a.x - .5), abs(a.y - .5)) * 2.);
    float ry = -.75 + t * .16 + look.x * .7, rx = .38 + look.y * .4;
    q.xz = mat2(cos(ry), sin(ry), -sin(ry), cos(ry)) * q.xz;
    q.yz = mat2(cos(rx), sin(rx), -sin(rx), cos(rx)) * q.yz;
    vec3 cube = q * mix(1.3, .66, narrow) + vec3(mix(1.75, 0., narrow), mix(.05, .45, narrow), -5.2);
    vec3 cCube = spectral(w) * min(glow, 1.) * .72;

    // Scene 2: the spectrum
    float v = clamp(w + (b.x - .5) / 26., 0., 1.);
    float top = peaks(v), lift = m.z * .35 * exp(-pow((v - .5 - look.x * .5) / .05, 2.));
    float up = 1. - b.z * b.z;
    vec3 spec = vec3((v - .5) * 2.1 * 5.2 * asp / 1.35, -2.75 + (top + lift) * 3.05 * up, -5.2 + (b.y - .5) * 1.4);
    vec3 cSpec = spectral(v) * (.16 + .8 * pow(up, 5.));

    // Each point leaves at its own moment and swirls on the way
    float s1 = smoothstep(0., 1., clamp(k * 1.6 - a.w * .6, 0., 1.)), s2 = smoothstep(0., 1., clamp((k - 1.) * 1.6 - a.w * .6, 0., 1.));
    vec3 p = mix(mix(sea, cube, s1), spec, s2);
    float fly = 4. * (s1 * (1. - s1) + s2 * (1. - s2));
    p += fly * .75 * vec3(sin(a.w * 40. + t + p.y * 2.), cos(b.x * 40. + t * .8 + p.x * 2.), sin(b.y * 40. + p.x));
    col = mix(mix(cSea, cCube, s1), cSpec, s2) * (1. - .45 * fly);
    float depth = max(.3, -p.z);
    gl_Position = vec4(p.x * 1.35 / asp, p.y * 1.35 + .06 * depth, 0., depth);
    float size = mix(mix(.036, .03, s1), .034, s2);
    gl_PointSize = clamp(size * px / depth, 1.3, px * .022);
  }`;
  const frag = `precision mediump float; varying vec3 col;
  void main() { vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.; if (r > 1.) discard; gl_FragColor = vec4(col * (1. - r) * (1. - r) * 1.5, 1.); }`;
  const scenes = [...document.querySelectorAll('.scene')], hint = document.getElementById('hint');
  const show = (el, o) => { o = Math.max(0, Math.min(1, o)); el.style.opacity = o; el.style.visibility = o ? 'visible' : 'hidden'; };
  const startFilm = () => {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vert)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    const side = innerWidth < 760 ? 38 : 56, slices = 26, count = side * side * slices, data = new Float32Array(count * 7);
    for (let i = 0; i < count; i++) data.set([(i % side) / (side - 1), (Math.floor(i / side) % side) / (side - 1), Math.floor(i / side / side) / (slices - 1), Math.random(), Math.random(), Math.random(), Math.random()], i * 7);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [name, size, from] of [['a', 4, 0], ['b', 3, 16]]) { const at = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, from); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(.027, .012, .047, 1);
    const at = n => gl.getUniformLocation(pr, n), u = { t: at('t'), k: at('k'), asp: at('asp'), px: at('px'), m: at('m'), look: at('look') };
    const mouse = { x: 0, y: 0, lx: 0, ly: 0, on: 0, aim: 0 };
    const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    let k = -1;
    const draw = time => {
      const cw = film.clientWidth, ch = film.clientHeight, s = Math.min(devicePixelRatio || 1, 2) * quality;
      const w = Math.round(cw * s), h = Math.round(ch * s);
      if (film.width !== w || film.height !== h) { film.width = w; film.height = h; gl.viewport(0, 0, w, h); }
      const run = hero.offsetHeight - ch, at = run > 10 ? Math.min(1, Math.max(0, scrollY / run)) : 0;
      const goal = ease((at - .06) / .36) + ease((at - .56) / .32);
      k = k < 0 ? goal : k + (goal - k) * .14;
      mouse.lx += (mouse.x - mouse.lx) * .06; mouse.ly += (mouse.y - mouse.ly) * .06;
      mouse.on += (mouse.aim - mouse.on) * .06; mouse.aim *= .992;
      // Pointer position on the sea plane
      const up = Math.min(-.12, mouse.ly - .06), z = Math.min(16, 1.45 * 1.35 / -up);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.t, time + 20); gl.uniform1f(u.k, k); gl.uniform1f(u.asp, w / h); gl.uniform1f(u.px, h);
      gl.uniform3f(u.m, mouse.lx * z * (w / h) / 1.35, -z, mouse.on); gl.uniform2f(u.look, mouse.lx, mouse.ly);
      gl.drawArrays(gl.POINTS, 0, count);
      show(scenes[0], 1 - k * 2.6); show(scenes[1], 1.7 - Math.abs(k - 1) * 3.4); show(scenes[2], (k - 1.6) * 3.4); show(hint, 1 - k * 4);
    };
    addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; mouse.aim = 1; }, { passive: true });
    const it = loop(film, draw, 0);
    const again = () => { if (paused) draw(it.clock); };
    addEventListener('scroll', again, { passive: true });
    new ResizeObserver(again).observe(film);
    return true;
  };
  if (calm.matches) root.classList.add('still');
  if (!gl || !startFilm()) { film.hidden = true; root.classList.add('still', 'flat'); }

  // Project pictures lean towards the pointer
  if (!calm.matches) for (const card of document.querySelectorAll('.three article')) {
    const pic = card.querySelector('.pic');
    card.addEventListener('pointermove', e => { const r = card.getBoundingClientRect(); pic.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 16}deg`); pic.style.setProperty('--rx', `${(.5 - (e.clientY - r.top) / r.height) * 12}deg`); });
    card.addEventListener('pointerleave', () => { pic.style.removeProperty('--rx'); pic.style.removeProperty('--ry'); });
  }

  // White-light interference: simulated scan signal and its spectrum
  const burst = document.getElementById('burst'), spec = document.getElementById('spec');
  const band = document.getElementById('band'), nm = document.getElementById('nm');
  const drawScan = () => {
    const w = burst.clientWidth, h = 130, width = +band.value, centre = 600; // nm
    if (!w) return;
    const sigma = width / 2.355;
    const lines = Array.from({ length: 101 }, (_, i) => 400 + i * 4).map(l => [l, Math.exp(-((l - centre) ** 2) / (2 * sigma ** 2))]);
    const total = lines.reduce((a, [, p]) => a + p, 0);
    const n = Math.max(500, Math.round(w * 1.5)), pts = [];
    for (let i = 0; i <= n; i++) {
      const z = (i / n - .5) * 8000; // mirror position in nm, path difference is 2z
      const v = lines.reduce((a, [l, p]) => a + p * Math.cos(4 * Math.PI * z / l), 0) / total;
      pts.push(`${(i / n * w).toFixed(1)} ${(h / 2 - v * (h / 2 - 4)).toFixed(1)}`);
    }
    burst.setAttribute('viewBox', `0 0 ${w} ${h}`);
    burst.innerHTML = `<line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}"/><path d="M${pts.join('L')}"/>`;
    const base = h - 24, x = l => (l - 400) / 400 * w;
    spec.setAttribute('viewBox', `0 0 ${w} ${h}`);
    spec.innerHTML = `<path class="fill" d="M0 ${base}L${lines.map(([l, p]) => `${x(l).toFixed(1)} ${(base - p * (base - 4)).toFixed(1)}`).join('L')}L${w} ${base}Z"/>
      <text x="0" y="${h - 5}">400 nm</text><text x="${w / 2}" y="${h - 5}" text-anchor="middle">600 nm</text><text x="${w}" y="${h - 5}" text-anchor="end">800 nm</text>`;
    nm.textContent = `${width} nm`;
  };
  const scanRo = new ResizeObserver(drawScan);
  scanRo.observe(burst);
  band.addEventListener('input', drawScan);

  // Laser spectrum, log scale
  const svg = document.getElementById('laser');
  const peak = Math.max(...laser);
  const drawLaser = () => {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    const y = v => h - 10 - Math.log10(Math.max(v, 1)) / Math.log10(peak) * (h - 34);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = `<path fill="#ff7dbb" d="M0 ${h}L${laser.map((v, i) => `${(i / (laser.length - 1) * w).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}L${w} ${h}Z"/>
      <g fill="#fff" font-size="15" font-weight="600"><text x="${laser.indexOf(peak) / laser.length * w - 12}" y="38" text-anchor="end">Laser line</text><text x="16" y="${h - 22}">Unwanted signal</text></g>`;
  };
  const laserRo = new ResizeObserver(drawLaser);
  laserRo.observe(svg);

  // Two simulated images, each scanned from raw signal to result
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const scan = (id, pixel) => {
    const cv = document.getElementById(id), cx = cv.getContext('2d'), w = 480, h = 320;
    const raw = cx.createImageData(w, h), done = cx.createImageData(w, h);
    for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
      const [a, b] = pixel(x, y);
      raw.data.set([...a, 255], p); done.data.set([...b, 255], p);
    }
    loop(cv, time => {
      const phase = time ? (time / 7) % 1 : .45; // 0 to .45 scan, hold, then scan back
      const at = Math.round(w * (phase < .45 ? phase / .45 : phase < .75 ? 1 : 1 - (phase - .75) / .25));
      cx.putImageData(raw, 0, 0);
      if (at) cx.putImageData(done, 0, 0, 0, 0, at, h);
      if (at && at < w) { cx.fillStyle = '#fff'; cx.fillRect(at - 1, 0, 3, h); }
    }, 33);
  };
  const cells = Array.from({ length: 15 }, (_, i) => ({ x: 50 + (i % 5) * 95 + (rnd() - .5) * 34, y: 58 + Math.floor(i / 5) * 102 + (rnd() - .5) * 30, a: 24 + rnd() * 14, b: 20 + rnd() * 10, t: rnd() * 3, l: 120 + rnd() * 90 }));
  scan('cells', (x, y) => {
    let g = 20 + rnd() * 14;
    for (const c of cells) {
      const dx = x - c.x, dy = y - c.y, co = Math.cos(c.t), si = Math.sin(c.t);
      g += c.l * Math.exp(-((((dx * co + dy * si) / c.a) ** 2 + ((dy * co - dx * si) / c.b) ** 2) ** 1.8) * .7);
    }
    const grey = [g * 1.02, g * .92, g * 1.1];
    return [grey, g > 95 ? [110 + g * .62, g * .52, 60 + g * .55] : grey];
  });
  const tones = [[62, 28, 84], [122, 58, 156], [194, 24, 122]];
  const dots = Array.from({ length: 34 }, () => [rnd() * 480, rnd() * 320, 4 + rnd() * 6, rnd() < .6]);
  scan('classes', (x, y) => {
    const f = Math.sin(x / 74 + Math.sin(y / 58) * 1.4) + Math.cos(y / 66 - x / 170);
    let k = f < -.45 ? 0 : f < .6 ? 1 : 2, c = tones[k], g = 62 + k * 26;
    for (const [a, b, r, kind] of dots) if (Math.hypot(x - a, y - b) < r) { c = kind ? [255, 208, 232] : [120, 214, 240]; g = kind ? 185 : 160; }
    g += (rnd() - .5) * 70;
    return [[g, g * .92, g * 1.08], c];
  });

  // Charts draw themselves and text rises when it comes into view
  const reveal = new IntersectionObserver(list => {
    for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  if (!calm.matches) {
    document.documentElement.classList.add('anim');
    for (const [q, name] of [['main h2, .rows li, .interests, .facts > div, .plain li, .three article, .group li', 'rise']])
      for (const el of document.querySelectorAll(q)) { el.classList.add(name); reveal.observe(el); }
    const draws = [['burst', 'sweep'], ['spec', 'grow'], ['laser', 'sweep']];
    for (const [id, name] of draws) {
      const el = document.getElementById(id);
      const look = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); look.disconnect(); } }, { threshold: .3 });
      el.classList.add(name); look.observe(el.parentElement);
    }
  }
  const bar = document.querySelector('.progress');
  const onScroll = () => { const d = document.documentElement; bar.style.transform = `scaleX(${d.scrollTop / Math.max(1, d.scrollHeight - d.clientHeight)})`; };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  requestAnimationFrame(tick);
}
