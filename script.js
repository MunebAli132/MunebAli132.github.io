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

  // Hero: a surface of rounded pillars, scanned in height. Fringes glow where height meets focus.
  const film = document.getElementById('film'), fx = film.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const near = .8, far = 7.5, pitch = .82;
  let W = 0, H = 0, img, high, lit, fog;
  const surface = (x, depth) => {
    const z = depth + pitch * .52;
    const i = Math.round(x / pitch), k = Math.round(z / pitch);
    const r = Math.hypot(x - i * pitch, z - k * pitch) / .3;
    const tall = .34 + .2 * Math.sin(i * 2.1 + k * 1.3) + .1 * Math.cos(k * 2.7 - i);
    return Math.max(.08, tall) * Math.exp(-(r ** 4)) + .035 * Math.sin(x * 1.7 + z);
  };
  // Work out once which point of the surface each pixel sees, walking each column from near to far
  const build = () => {
    const cw = film.clientWidth, ch = film.clientHeight;
    const s = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5e5 / (cw * ch)));
    W = film.width = Math.round(cw * s); H = film.height = Math.round(ch * s);
    img = fx.createImageData(W, H);
    high = new Float32Array(W * H); lit = new Float32Array(W * H); fog = new Float32Array(W * H);
    const f = H * 1.05, horizon = H * .16, steps = 700;
    for (let px = 0; px < W; px++) {
      let top = H, h0 = 0, y0 = H + 1;
      for (let n = 0; n <= steps && top > 0; n++) {
        const z = near * (far / near) ** (n / steps), x = (px - W / 2) * z / f;
        const h = surface(x, z), y = horizon + (.98 - h) * f / z;
        if (y < top) {
          const side = (surface(x + .02, z) - h) / .02, face = (surface(x, z + .02) - h) / .02;
          const l = Math.min(1.3, Math.max(.12, .55 + .3 * side - .06 * Math.abs(face))), g = Math.min(1, (far - z) / 3.6);
          for (let py = top - 1; py >= Math.max(0, Math.ceil(y)); py--) {
            const p = py * W + px, k = y0 > y ? Math.min(1, Math.max(0, (y0 - py) / (y0 - y))) : 1;
            high[p] = h0 + (h - h0) * k; lit[p] = l; fog[p] = g;
          }
          top = Math.max(0, Math.ceil(y));
        }
        h0 = h; y0 = y;
      }
    }
  };
  const paint = time => {
    const focus = .25 + .24 * Math.sin(time / 2600), d = img.data;
    for (let i = 0, p = 0; i < high.length; i++, p += 4) {
      const g = fog[i];
      if (!g) continue;
      const path = Math.abs(high[i] - focus) * 5200; // optical path difference, nm
      const glow = path < 2600 ? Math.exp(-((path / 1050) ** 2)) : 0, t = table[Math.min(3000, path | 0)], l = lit[i] * (1 - glow);
      d[p] = 20 + g * (100 * l + t[0] * glow - 20);
      d[p + 1] = 8 + g * (42 * l + t[1] * glow - 8);
      d[p + 2] = 25 + g * (132 * l + t[2] * glow - 25);
      d[p + 3] = 255;
    }
    fx.putImageData(img, 0, 0);
  };
  let seen = true, last = 0;
  const loop = now => {
    if (!seen || still.matches) return;
    if (now - last > 40) { last = now; paint(now); }
    requestAnimationFrame(loop);
  };
  const filmRo = new ResizeObserver(() => { build(); paint(still.matches ? 0 : performance.now()); });
  filmRo.observe(film);
  const filmIo = new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) requestAnimationFrame(loop); });
  filmIo.observe(film);
  still.addEventListener('change', () => { paint(0); requestAnimationFrame(loop); });
  requestAnimationFrame(loop);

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

  // Simulated cells with the segmented area coloured
  const cv = document.getElementById('cells'), cc = cv.getContext('2d'), pic = cc.createImageData(480, 320);
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cells = Array.from({ length: 15 }, (_, i) => ({ x: 50 + (i % 5) * 95 + (rnd() - .5) * 34, y: 58 + Math.floor(i / 5) * 102 + (rnd() - .5) * 30, a: 24 + rnd() * 14, b: 20 + rnd() * 10, t: rnd() * 3, l: 120 + rnd() * 90 }));
  for (let y = 0, p = 0; y < 320; y++) for (let x = 0; x < 480; x++, p += 4) {
    let g = 20 + rnd() * 14;
    for (const c of cells) {
      const dx = x - c.x, dy = y - c.y, co = Math.cos(c.t), si = Math.sin(c.t);
      g += c.l * Math.exp(-((((dx * co + dy * si) / c.a) ** 2 + ((dy * co - dx * si) / c.b) ** 2) ** 1.8) * .7);
    }
    const hit = g > 95;
    pic.data[p] = hit ? 110 + g * .62 : g * 1.1; pic.data[p + 1] = hit ? g * .52 : g * .8; pic.data[p + 2] = hit ? 60 + g * .55 : g * 1.3; pic.data[p + 3] = 255;
  }
  cc.putImageData(pic, 0, 0);

  // Simulated classification map: three regions with nanoparticles
  const cm = document.getElementById('classes').getContext('2d'), map = cm.createImageData(480, 320);
  const tones = [[62, 28, 84], [122, 58, 156], [194, 24, 122]];
  const dots = Array.from({ length: 34 }, () => [rnd() * 480, rnd() * 320, 4 + rnd() * 6, rnd() < .6]);
  for (let y = 0, p = 0; y < 320; y++) for (let x = 0; x < 480; x++, p += 4) {
    const f = Math.sin(x / 74 + Math.sin(y / 58) * 1.4) + Math.cos(y / 66 - x / 170);
    let c = tones[f < -.45 ? 0 : f < .6 ? 1 : 2];
    for (const [a, b, r, kind] of dots) if (Math.hypot(x - a, y - b) < r) c = kind ? [255, 208, 232] : [120, 214, 240];
    map.data.set([...c, 255], p);
  }
  cm.putImageData(map, 0, 0);
}
