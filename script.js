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
  const label = () => { pause.title = paused ? 'Play animation' : 'Pause animation'; pause.setAttribute('aria-label', pause.title); pause.setAttribute('aria-pressed', paused); };
  pause.addEventListener('click', () => { paused = !paused; label(); });
  label();

  // Hero: one cloud of light points that moves through three scenes as the page scrolls
  // 0 interfering waves, 1 hyperspectral cube (one slice per wavelength), 2 spectrum
  // The same cloud returns at the end of the page and spells a greeting
  const film = document.getElementById('film'), hero = film.closest('.hero');
  const root = document.documentElement;
  const gl = film.getContext('webgl', { antialias: false, alpha: false });
  const vert = `precision highp float;
  attribute vec4 a; // image x, image y, slice, random
  attribute vec3 b; // three more random numbers
  attribute vec2 c; // place in the greeting, 1 unit wide
  uniform float t, k, f, asp, px; uniform vec3 m; uniform vec2 look;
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
    if (f >= 0.) {
      float half_ = 5.2 * asp / 1.35, s3 = smoothstep(0., 1., clamp(f * 1.7 - a.w * .7, 0., 1.));
      vec3 cloud = vec3((b.x - .5) * half_ * 2.6, (b.y - .5) * 9., -3.2 - b.z * 5.);
      cloud += .4 * vec3(sin(t * .5 + b.y * 20.), cos(t * .4 + b.x * 20.), 0.);
      vec3 word = vec3(c * half_ * mix(1.5, 1.84, narrow) + vec2(0., mix(.95, 1.25, narrow)), -5.2);
      word.y += .07 * sin(word.x * 1.7 - t * 1.6);
      word.xy += (b.xy - .5) * .03;
      vec2 away = word.xy - vec2(look.x * half_, (look.y - .06) * 5.2 / 1.35);
      float push = m.z * exp(-dot(away, away) * 1.1);
      word += vec3(normalize(away + .001) * push * (.5 + b.z), push * (b.x - .3) * 2.);
      p = mix(cloud, word, s3);
      col = spectral(clamp(c.x * .95 + .5 + .06 * sin(t * .6), 0., 1.)) * mix(.3, .34 + .4 * step(.8, b.z) + push, s3);
    }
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
    // Sample the greeting's letters into one place per point
    const word = gl.createBuffer(); let wordFor = null;
    const spell = narrow => {
      if (wordFor === narrow) return;
      wordFor = narrow;
      const cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true }), lines = narrow ? ['Say', 'hello'] : ['Say hello'];
      cv.width = 1000; cv.height = narrow ? 760 : 320;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
      let size = 460; const font = () => { x.font = `800 ${size}px Schibsted, Arial, sans-serif`; };
      font(); while (Math.max(...lines.map(l => x.measureText(l).width)) > 960) { size -= 6; font(); }
      lines.forEach((l, i) => x.fillText(l, 500, cv.height / 2 + (i - (lines.length - 1) / 2) * size * .84));
      const d = x.getImageData(0, 0, cv.width, cv.height).data, ink = [];
      for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 128) ink.push(n);
      const spots = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) { const n = ink[Math.floor(Math.random() * ink.length)]; spots[i * 2] = (n % 1000 + Math.random()) / 1000 - .5; spots[i * 2 + 1] = (cv.height / 2 - Math.floor(n / 1000) - Math.random()) / 1000; }
      gl.bindBuffer(gl.ARRAY_BUFFER, word); gl.bufferData(gl.ARRAY_BUFFER, spots, gl.STATIC_DRAW);
      const at = gl.getAttribLocation(pr, 'c'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    };
    spell(innerWidth < 760);
    document.fonts?.load('800 40px Schibsted').then(() => { const n = wordFor; wordFor = null; spell(n); });
    const stage = film.parentElement, finale = document.getElementById('finale');
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(.027, .012, .047, 1);
    const at = n => gl.getUniformLocation(pr, n), u = { t: at('t'), k: at('k'), f: at('f'), asp: at('asp'), px: at('px'), m: at('m'), look: at('look') };
    const mouse = { x: 0, y: 0, lx: 0, ly: 0, on: 0, aim: 0 };
    const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    let k = -1;
    const draw = time => {
      const cw = film.clientWidth, ch = film.clientHeight, s = Math.min(devicePixelRatio || 1, 2) * quality;
      const end = film.parentElement === finale;
      const w = Math.round(cw * s), h = Math.round(ch * s);
      if (film.width !== w || film.height !== h) { film.width = w; film.height = h; gl.viewport(0, 0, w, h); }
      const run = hero.offsetHeight - ch, at = run > 10 ? Math.min(1, Math.max(0, scrollY / run)) : 0;
      const goal = ease((at - .06) / .36) + ease((at - .56) / .32);
      k = k < 0 ? goal : k + (goal - k) * (paused ? 1 : .14);
      mouse.lx += (mouse.x - mouse.lx) * .06; mouse.ly += (mouse.y - mouse.ly) * .06;
      mouse.on += (mouse.aim - mouse.on) * .06; mouse.aim *= .992;
      // Pointer position on the sea plane
      const up = Math.min(-.12, mouse.ly - .06), z = Math.min(16, 1.45 * 1.35 / -up);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.t, time + 20); gl.uniform1f(u.k, k); gl.uniform1f(u.asp, w / h); gl.uniform1f(u.px, h);
      gl.uniform3f(u.m, mouse.lx * z * (w / h) / 1.35, -z, mouse.on); gl.uniform2f(u.look, mouse.lx, mouse.ly);
      const box = end ? film.getBoundingClientRect() : null;
      if (end) { gl.uniform2f(u.look, mouse.lx, mouse.ly + 2 * box.top / innerHeight); spell(cw < 760); }
      gl.uniform1f(u.f, end ? Math.min(1, Math.max(0, (innerHeight - box.top) / innerHeight * 1.35 - .3)) : -1);
      gl.drawArrays(gl.POINTS, 0, count);
      if (end) return;
      show(scenes[0], 1 - k * 2.6); show(scenes[1], 1.7 - Math.abs(k - 1) * 3.4); show(scenes[2], (k - 1.6) * 3.4); show(hint, 1 - k * 4);
    };
    addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; mouse.aim = 1; }, { passive: true });
    const it = loop(film, draw, 0);
    const again = () => { if (paused) draw(it.clock); };
    addEventListener('scroll', again, { passive: true });
    new ResizeObserver(again).observe(film);
    // Move the one canvas to whichever end of the page is near
    if (!calm.matches) addEventListener('scroll', () => {
      const home = finale.getBoundingClientRect().top < innerHeight * 1.5 ? finale : stage;
      if (film.parentElement !== home) { home.prepend(film); draw(it.clock); }
    }, { passive: true });
    return true;
  };
  if (calm.matches) root.classList.add('still');
  if (!gl || !startFilm()) { film.hidden = true; root.classList.add('still', 'flat'); }

  // Journey: a globe of light points that turns to each city as the page scrolls
  const globe = document.getElementById('globe'), gx = globe.getContext('2d'), journey = document.getElementById('journey');
  const stops = [...journey.querySelectorAll('li')];
  const rad = Math.PI / 180;
  const place = (lat, lon) => [Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad)];
  const cities = [[32.08, 72.67], [47.5, 19.04], [62.6, 29.76], [51.05, 3.72], [34.77, 137.39], [45.44, 4.39], [48.57, 7.75]].map(c => place(...c));
  const zoom = [1.15, 1.4, 1.45, 1.6, 1.15, 1.7, 1.75];
  const ground = [];
  land.forEach((runs, r) => {
    const lat = -56 + r * 1.1, m = Math.round(360 * Math.cos(lat * rad) / 1.1);
    for (let i = 0; i < runs.length; i += 2) for (let n = 0; n < runs[i + 1]; n++) ground.push(place(lat, -180 + (runs[i] + n) * 360 / m));
  });
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const slerp = (a, b, f) => { const o = Math.acos(Math.min(1, dot(a, b))), s = Math.sin(o) || 1; return a.map((v, i) => (Math.sin((1 - f) * o) * v + Math.sin(f * o) * b[i]) / s); };
  const smooth = x => x * x * (3 - 2 * x);
  let where = calm.matches ? 6 : 0;
  // City buttons: each one scrolls to its own stop
  const chips = [...journey.querySelectorAll('.cities button')], prev = document.getElementById('prev'), next = document.getElementById('next');
  let here = -1, bound = null;
  const arrive = n => {
    if (n === here) return;
    here = n;
    stops.forEach((li, i) => li.classList.toggle('on', i === n));
    chips.forEach((b, i) => i === n ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    prev.setAttribute('aria-disabled', n === 0); next.setAttribute('aria-disabled', n === 6);
  };
  const travel = n => {
    bound = Math.max(0, Math.min(6, n));
    const run = journey.offsetHeight - globe.clientHeight;
    scrollTo({ top: journey.offsetTop + run * (bound / 6 + .03) / 1.06 });
  };
  chips.forEach((b, i) => b.addEventListener('click', () => travel(i)));
  prev.addEventListener('click', () => travel((bound ?? here) - 1));
  next.addEventListener('click', () => travel((bound ?? here) + 1));
  addEventListener('scrollend', () => { bound = null; });
  const drawGlobe = time => {
    const cw = globe.clientWidth, ch = globe.clientHeight, s = Math.min(devicePixelRatio || 1, 1.75);
    if (globe.width !== Math.round(cw * s)|| globe.height !== Math.round(ch * s)) { globe.width = Math.round(cw * s); globe.height = Math.round(ch * s); }
    gx.setTransform(s, 0, 0, s, 0, 0);
    gx.clearRect(0, 0, cw, ch);
    const run = journey.offsetHeight - ch, at = calm.matches || run < 10 ? 6 : Math.min(1, Math.max(0, -journey.getBoundingClientRect().top / run * 1.06 - .03)) * 6;
    // Rest at each city, travel in between
    const rest = Math.min(5, Math.floor(at)), goal = rest + smooth(Math.min(1, Math.max(0, (at - rest - .22) / .56)));
    where += (goal - where) * (paused ? 1 : .16);
    const i = Math.min(5, Math.floor(where)), f = where - i, a = cities[i], b = cities[i + 1];
    const far = Math.acos(dot(a, b)), eye = slerp(a, b, f);
    arrive(Math.round(where));
    const phone = cw <= 760, R = (phone ? cw * .47 : Math.min(ch * .43, cw * .3)) * (zoom[i] + (zoom[i + 1] - zoom[i]) * f - Math.sin(Math.PI * f) * Math.min(.7, far * .6));
    const X = phone ? cw * .5 : cw * .7, Y = phone ? ch * .34 : ch * .5;
    // Turn so that the eye point faces the viewer, north up, with a slight sway
    const lon = Math.atan2(eye[0], eye[2]) + Math.sin(time * .3) * .05, lat = Math.asin(eye[1]) * .92;
    const cl = Math.cos(lon), sl = Math.sin(lon), ct = Math.cos(lat), st = Math.sin(lat);
    const turn = (p, h = 1) => { const x = p[0] * cl - p[2] * sl, z = p[0] * sl + p[2] * cl; return [X + x * R * h, Y - (p[1] * ct - z * st) * R * h, (p[1] * st + z * ct) * h]; };
    const halo = gx.createRadialGradient(X, Y, R * .8, X, Y, R * 1.25);
    halo.addColorStop(0, '#2a1a6e00'); halo.addColorStop(.4, '#4a35c066'); halo.addColorStop(1, '#4a35c000');
    gx.fillStyle = halo; gx.fillRect(0, 0, cw, ch);
    gx.fillStyle = '#0b0618'; gx.beginPath(); gx.arc(X, Y, R, 0, 7); gx.fill();
    const size = Math.max(1.6, R / 150), sweep = time * .5;
    for (let band = 0; band < 5; band++) {
      gx.fillStyle = ['#3f3fae', '#5068e8', '#62a0ff', '#b79aff', '#ff8cc8'][band];
      gx.beginPath();
      for (const p of ground) {
        const q = turn(p);
        if (q[2] < .02 || q[0] < -4 || q[0] > cw + 4 || q[1] < -4 || q[1] > ch + 4) continue;
        // Light washes over the land in slow waves around the current place
        const d = Math.acos(Math.min(1, dot(p, eye))), l = q[2] * 2.2 + 1.1 * Math.sin(d * 16 - sweep * 5) * Math.exp(-d * 1.8) + 1.4 * Math.exp(-d * 5);
        if (Math.max(0, Math.min(4, Math.floor(l))) === band) gx.rect(q[0] - size / 2, q[1] - size / 2, size, size);
      }
      gx.fill();
    }
    gx.lineCap = 'round';
    for (let n = 0; n <= i; n++) {
      const upto = n < i ? 1 : f, span = Math.acos(dot(cities[n], cities[n + 1])), steps = 60;
      let last = null;
      for (let k = 0; k <= steps * upto; k++) {
        const g = k / steps, q = turn(slerp(cities[n], cities[n + 1], g), 1 + Math.sin(Math.PI * g) * Math.min(.3, span * .28));
        const hidden = q[2] < 0 && Math.hypot(q[0] - X, q[1] - Y) < R;
        if (last && !hidden) {
          gx.strokeStyle = `hsl(${265 + g * 150} 100% 68% / ${n === i || n === i - 1 ? 1 : .45})`; gx.lineWidth = n === i ? 3.5 : 2;
          gx.beginPath(); gx.moveTo(last[0], last[1]); gx.lineTo(q[0], q[1]); gx.stroke();
        }
        last = hidden ? null : q;
      }
      if (n === i && f > .02 && f < .98 && last) { gx.fillStyle = '#fff'; gx.shadowColor = '#ff9acb'; gx.shadowBlur = 22; gx.beginPath(); gx.arc(last[0], last[1], 5.5, 0, 7); gx.fill(); gx.shadowBlur = 0; }
    }
    cities.forEach((p, n) => {
      if (n > where + .05) return;
      const q = turn(p); if (q[2] < 0) return;
      const now = n === Math.round(where);
      gx.fillStyle = now ? '#fff' : '#ff9acb'; gx.beginPath(); gx.arc(q[0], q[1], now ? 6 : 3.5, 0, 7); gx.fill();
      if (now) { const w = (time * .7) % 1; gx.strokeStyle = `rgba(255,255,255,${1 - w})`; gx.lineWidth = 2; gx.beginPath(); gx.arc(q[0], q[1], 6 + w * 30, 0, 7); gx.stroke(); }
    });
  };
  const globeLoop = loop(globe, drawGlobe, 0);
  const globeAgain = () => { if (paused) drawGlobe(globeLoop.clock); };
  addEventListener('scroll', globeAgain, { passive: true });
  new ResizeObserver(globeAgain).observe(globe);

  // Publications take on a thin-film sheen under the pointer
  for (const li of document.querySelectorAll('#publications .rows li')) li.addEventListener('pointermove', e => { const r = li.getBoundingClientRect(); li.style.setProperty('--mx', `${e.clientX - r.left}px`); li.style.setProperty('--my', `${e.clientY - r.top}px`); });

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
    for (const [q, name] of [['main section:not(#journey) h2, .rows li, .interests, .facts > div, .plain li, .three article, .group li', 'rise']])
      for (const el of document.querySelectorAll(q)) { el.classList.add(name); reveal.observe(el); }
    const draws = [['burst', 'sweep'], ['spec', 'grow'], ['laser', 'sweep']];
    for (const [id, name] of draws) {
      const el = document.getElementById(id);
      const look = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); look.disconnect(); } }, { threshold: .3 });
      el.classList.add(name); look.observe(el.parentElement);
    }
  }
  // Menu: mark the current section and keep it in view on small screens
  const links = [...document.querySelectorAll('nav a:not(.home)')], parts = links.map(a => document.querySelector(a.hash));
  let current = null;
  const mark = () => {
    const end = scrollY + innerHeight > root.scrollHeight - 4;
    const now = end ? links.length - 1 : parts.reduce((f, el, i) => el.getBoundingClientRect().top < innerHeight * .4 ? i : f, -1);
    if (now === current) return;
    current = now;
    links.forEach((a, i) => i === now ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
    const nav = links[0].parentElement, a = links[now];
    nav.scrollTo({ left: a ? a.offsetLeft - nav.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2 : 0, behavior: calm.matches ? 'auto' : 'smooth' });
  };
  const bar = document.querySelector('.progress');
  const onScroll = () => { mark(); const d = document.documentElement; bar.style.transform = `scaleX(${d.scrollTop / Math.max(1, d.scrollHeight - d.clientHeight)})`; };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  requestAnimationFrame(tick);
}
