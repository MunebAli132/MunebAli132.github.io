{
  // White-light interference colours for each optical path difference, 0 to 3000 nm
  const lobe = (x, m, a, b) => Math.exp(-.5 * ((x - m) / (x < m ? a : b)) ** 2);
  const light = Array.from({ length: 61 }, (_, i) => 400 + i * 5).map(l => [l,
    1.056 * lobe(l, 599.8, 37.9, 31) + .362 * lobe(l, 442, 16, 26.7) - .065 * lobe(l, 501.1, 20.4, 26.2),
    .821 * lobe(l, 568.8, 46.9, 40.5) + .286 * lobe(l, 530.9, 16.3, 31.1),
    1.217 * lobe(l, 437, 11.8, 36) + .681 * lobe(l, 459, 26, 13.8)]);
  const toRgb = ([x, y, z]) => [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z];
  const sum = f => light.reduce((a, [l, x, y, z]) => { const k = f(l); return [a[0] + k * x, a[1] + k * y, a[2] + k * z]; }, [0, 0, 0]);
  const white = toRgb(sum(() => 1));
  const table = Array.from({ length: 3001 }, (_, d) =>
    toRgb(sum(l => .5 - .5 * Math.cos(2 * Math.PI * d / l))).map((v, i) => 255 * Math.min(1, Math.max(0, v / white[i])) ** (1 / 2.2) * .84 + 22));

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
    // Lower the bubble resolution on devices that cannot keep up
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

  // Hero: soap bubbles, coloured by thin-film interference
  const film = document.getElementById('film');
  const gl = film.getContext('webgl', { antialias: false, alpha: false });
  const frag = `precision highp float;
  uniform vec2 res; uniform float t; uniform vec3 B[7]; uniform vec3 P; uniform sampler2D lut;
  float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return .55 * noise(p) + .28 * noise(p * 2.1 + 3.) + .14 * noise(p * 4.3 + 7.); }
  vec3 colour(float nm) { vec3 c = texture2D(lut, vec2(clamp(nm, 0., 2990.) / 3000., .5)).rgb; return c * c; }
  float thickness(vec3 q, float seed) { // nanometres: thin at the top, thicker where the film drains to
    float a = t * .1 + q.y * .9; q.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xz;
    vec3 w = q * vec3(1.3, 2.1, 1.3) + seed;
    float n = fbm(w + vec3(0., t * .07, 0.));
    float m = fbm(w * 1.4 + 3.2 * n - vec3(t * .05));
    return 360. - 210. * q.y + 760. * (m - .47);
  }
  vec3 bubble(vec2 p, vec3 b, float seed) {
    vec2 d = (p - b.xy) / b.z; float r = length(d);
    if (r > 1.) return vec3(0.);
    vec3 n = vec3(d, sqrt(1. - r * r));
    float inside = sqrt(1. - (1. - n.z * n.z) / 1.77);
    float wave = P.z * 150. * sin(length(p - P.xy) / b.z * 22. - t * 7.) * exp(-3. * length(p - P.xy) / b.z);
    vec3 front = colour(2.66 * (thickness(n, seed) + wave) * inside);
    vec3 back = colour(2.66 * thickness(vec3(n.xy, -n.z), seed) * inside);
    float rim = pow(1. - n.z, 1.7), ang = atan(d.y, d.x);
    float key = smoothstep(.55, .62, r) * smoothstep(.88, .8, r) * smoothstep(1.75, 1.85, ang) * smoothstep(2.75, 2.6, ang);
    float low = smoothstep(.66, .72, r) * smoothstep(.9, .84, r) * smoothstep(-1.25, -1.15, ang) * smoothstep(-.45, -.6, ang);
    float glow = .5 + .5 * dot(n, normalize(vec3(-.5, .6, .6)));
    vec3 c = front * (.1 + .3 * glow * glow + 1.05 * rim) + back * .1 + (front * .8 + .3) * key + (front * .7 + .12) * low;
    return c * smoothstep(1., 1. - 2.5 / b.z, r);
  }
  void main() {
    vec2 p = gl_FragCoord.xy; vec3 c = vec3(.0065, .0024, .0095);
    float halo = length(p - B[0].xy) / B[0].z;
    c += vec3(.05, .012, .075) * exp(-1.9 * max(0., halo - .75));
    for (int i = 0; i < 7; i++) c += bubble(p, B[i], float(i) * 4.7);
    gl_FragColor = vec4(pow(min(c, 1.), vec3(.4545)), 1.);
  }`;
  const startFilm = () => {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a');
    gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
    const lut = new Uint8Array(1024 * 4);
    for (let i = 0; i < 1024; i++) lut.set([...table[Math.round(i / 1023 * 3000)], 255], i * 4);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1024, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const at = n => gl.getUniformLocation(pr, n), uRes = at('res'), uT = at('t'), uB = at('B[0]'), uP = at('P');
    // Small bubbles: offset from the big one in its radii, size, drift phase
    const small = [[-.98, .84, .12, 0], [-.93, -.9, .15, 2], [1.05, .82, .09, 4], [-.66, -1.12, .06, 1], [1.02, -.84, .13, 3], [-.72, 1.1, .05, 5]];
    const foot = document.querySelector('.note p');
    const mouse = { x: 0, y: 0, z: 0, aim: 0 };
    const draw = time => {
      const cw = film.clientWidth, ch = film.clientHeight, s = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1.6e6 / (cw * ch))) * quality;
      const w = Math.round(cw * s), h = Math.round(ch * s);
      if (film.width !== w || film.height !== h) { film.width = w; film.height = h; gl.viewport(0, 0, w, h); }
      const phone = cw <= 760, R = phone ? Math.min(cw * .41, 175) : Math.min(ch * .4, cw * .235);
      const X = phone ? cw * .54 : cw * .745, Y = phone ? foot.offsetTop + foot.parentElement.offsetTop - 34 - R : ch * .49;
      const put = (x, y, r) => [x * s, (ch - y) * s, r * s];
      const list = [...put(X, Y + Math.sin(time * .5) * R * .025, R)];
      for (const [x, y, r, k] of small) list.push(...put(X + (x * (phone ? .92 : 1) + Math.sin(time * .23 + k) * .06) * R, Y - (y + Math.sin(time * .31 + k * 2) * .09) * R, r * R));
      mouse.z += (mouse.aim - mouse.z) * .08; mouse.aim *= .985;
      gl.uniform2f(uRes, w, h); gl.uniform1f(uT, time + 12); gl.uniform3fv(uB, list); gl.uniform3f(uP, mouse.x * s, (ch - mouse.y) * s, mouse.z);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const hero = film.parentElement;
    hero.addEventListener('pointermove', e => { const b = film.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; mouse.aim = 1; });
    const it = loop(film, draw, 30);
    new ResizeObserver(() => draw(it.clock)).observe(film);
    return true;
  };
  if (!gl || !startFilm()) { film.hidden = true; film.parentElement.classList.add('flat'); }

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
