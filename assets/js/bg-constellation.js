// Background for the blog's articles (plain canvas, no libraries): a constellation in 3D, in step with the rest of the
// site (the portfolio's deep space) and with the blog itself (its knowledge graph). Points of light in the graph's
// colours, each linked to its nearest neighbours, hang in a slowly turning cloud. Reading turns it (scrolling through a
// whole article rotates it half a turn), and now and then a spark runs along a link. Near points are larger and
// brighter; far ones fade into the dark. Calm behind the text: the cloud is dimmed over the article column, so it lives
// in the margins. Leans slightly toward a mouse. Pauses when the tab is hidden; a still picture for reduced motion.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, root = document.documentElement, TAU = Math.PI * 2;
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true"); cv.className = "bg-constellation";
  cv.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100vh;height:100lvh;z-index:-1;pointer-events:none";   // lvh: steady while the address bar slides
  document.body.prepend(cv);
  const pr = document.createElement("style"); pr.textContent = "@media print{.bg-constellation{display:none}}"; document.head.append(pr);
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 0, dark = true, raf = 0, last = performance.now(), t = still ? 30 : 0, sy = 0, maxScroll = 1;
  let mx = 0, my = 0, cmx = 0, cmy = 0, laneL = 0, laneR = 0, C = null;
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // ---- the cloud: points in a flattened ball (wider than tall), denser toward the middle. c = colour: 0 the accent
  //      (most), 1 the graph's note violet, 2 its project amber (a few)
  const N = 150, P = [];
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1, a = rnd() * TAU, r = Math.pow(rnd(), .55), s = Math.sqrt(1 - u * u), k = rnd();
    P.push({ x: Math.cos(a) * s * r * 1.3, y: u * r * .78, z: Math.sin(a) * s * r * 1.3, c: k < .12 ? 2 : k < .34 ? 1 : 0, s: rnd(), ph: rnd() * TAU });
  }
  // links: each point to its two nearest neighbours (once per pair, and only short ones)
  const E = [], seen = new Set();
  P.forEach((p, i) => {
    P.map((q, j) => [j, (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 2)
      .forEach(([j, d]) => { const key = Math.min(i, j) * N + Math.max(i, j); if (d < .16 && !seen.has(key)) { seen.add(key); E.push([i, j]); } });
  });
  const SPARKS = Array.from({ length: 6 }, () => ({ e: Math.floor(rnd() * E.length), f: rnd(), v: .2 + rnd() * .3 }));

  // ---- colours per theme: the blog graph's palette (accent teal, note violet, project amber)
  const THEME = {
    dark: { node: ["69,181,194", "167,139,250", "245,158,11"], link: "110,170,190", spark: "210,248,252", lift: ["69,181,194", "124,108,214"], k: .95 },
    light: { node: ["14,143,160", "109,40,217", "163,74,7"], link: "30,90,110", spark: "14,143,160", lift: null, k: .85 },
  };
  let glow = [];   // a soft round glow per node colour, for the near points and the sparks
  const soft = (col) => { const n = 32, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(.25, `rgba(${col},.6)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(0, 0, n, n); return c; };
  const readColor = () => {
    const th = root.dataset.theme; dark = th ? th === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; C = THEME[dark ? "dark" : "light"];
    glow = [...C.node.map(soft), soft(C.spark)];
    const pageBg = getComputedStyle(root).getPropertyValue("--bg").trim();   // the address bar on phones follows the page
    if (pageBg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", pageBg));
  };

  // ---- the article column, so the cloud can be dimmed behind the text
  const col = document.querySelector(".post") || document.querySelector("main");
  const measure = () => {
    maxScroll = Math.max(1, root.scrollHeight - (H || root.clientHeight));
    if (col) { const r = col.getBoundingClientRect(); laneL = r.left; laneR = r.right; }
    if (W && (cv.clientWidth !== W || cv.clientHeight !== H)) size();
  };
  // The canvas's own size; nothing is reallocated unless it really changed. Phones draw at up to 1.25x pixel density.
  function size() {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio || 1, w < 700 ? 1.25 : 1.5);
    if (w === W && h === H && d === dpr) { measure(); return; }
    W = w; H = h; dpr = d; cv.width = Math.round(W * d); cv.height = Math.round(H * d); measure(); draw();
  }

  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), NEAR = new Float32Array(N);
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    cmx += (mx - cmx) * .05; cmy += (my - cmy) * .05; sy = scrollY;
    const phone = W < 700, read = Math.max(0, Math.min(1, sy / maxScroll));
    // turn: a slow drift, plus half a turn across the whole article; a slight tilt that breathes, and the mouse lean
    const yaw = t * .018 + read * Math.PI + cmx * .35, pitch = .32 + Math.sin(t * .04) * .05 + cmy * .2;
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const R = Math.max(W, H) * (phone ? .62 : .5), D = 2.8, cx = W / 2, cy = H * .5;
    for (let i = 0; i < N; i++) {   // rotate, then project with perspective (D = how far the camera stands back)
      const p = P[i], x1 = p.x * ca - p.z * sa, z1 = p.x * sa + p.z * ca, y1 = p.y * cp - z1 * sp, z2 = p.y * sp + z1 * cp, s = D / (D + z2);
      X[i] = cx + x1 * R * s; Y[i] = cy + y1 * R * s; Z[i] = s; NEAR[i] = Math.max(0, Math.min(1, (1.3 - z2) / 2.6));
    }
    const k = C.k, inLane = (x) => x > laneL - 12 && x < laneR + 12;   // glows stay out from behind the text
    // links: thin lines, fading with distance
    ctx.strokeStyle = `rgb(${C.link})`; ctx.lineWidth = dark ? .7 : .8;
    for (const [i, j] of E) {
      const n = Math.min(NEAR[i], NEAR[j]); ctx.globalAlpha = (dark ? .05 + .3 * n * n : .06 + .3 * n * n) * k;
      ctx.beginPath(); ctx.moveTo(X[i], Y[i]); ctx.lineTo(X[j], Y[j]); ctx.stroke();
    }
    // points: near ones larger, with a soft glow; all of them twinkle a little
    for (let i = 0; i < N; i++) {
      const p = P[i], n = NEAR[i], tw = still ? 1 : .8 + .2 * Math.sin(t * (.6 + p.s) + p.ph), r = (.7 + p.s * 1.3) * Z[i] ** 1.8;
      const a = (.18 + .82 * n * n) * tw * k;
      if (n > .45 && !inLane(X[i])) { const g = Math.min(20, r * 5); ctx.globalAlpha = a * (dark ? .32 : .24); ctx.drawImage(glow[p.c], X[i] - g, Y[i] - g, g * 2, g * 2); }
      ctx.globalAlpha = a; ctx.fillStyle = `rgb(${C.node[p.c]})`; ctx.beginPath(); ctx.arc(X[i], Y[i], r, 0, TAU); ctx.fill();
    }
    // sparks running along links, like thoughts passing between linked notes
    for (const s of SPARKS) {
      if (!still) { s.f += s.v * .016; if (s.f > 1) { s.f = 0; s.e = (s.e * 7 + 13) % E.length; } }
      const [i, j] = E[s.e], x = X[i] + (X[j] - X[i]) * s.f, y = Y[i] + (Y[j] - Y[i]) * s.f, n = (NEAR[i] + NEAR[j]) / 2, g = 3 + 5 * n, fade = Math.sin(Math.PI * s.f);
      if (inLane(x)) continue;
      ctx.globalAlpha = (.25 + .75 * n) * fade * k * (dark ? .9 : .7); ctx.drawImage(glow[3], x - g, y - g, g * 2, g * 2);
    }
    ctx.globalAlpha = 1;
    // calm behind the text: thin out the cloud over the article column (soft edges)
    if (laneR > laneL) {
      const calm = phone ? .78 : .82, f = 70, g = ctx.createLinearGradient(laneL - f, 0, laneR + f, 0), span = laneR - laneL + f * 2;
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(Math.min(.49, f * 1.6 / span), `rgba(0,0,0,${calm})`);
      g.addColorStop(Math.max(.51, 1 - f * 1.6 / span), `rgba(0,0,0,${calm})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // dark theme: a faint glow of the accent and violet behind it all, so the page is deep space rather than flat black
    if (C.lift) {
      ctx.globalCompositeOperation = "destination-over";
      for (const [col, x, y, a] of [[C.lift[0], .7, .15, .07], [C.lift[1], .2, .9, .055]]) {
        const rr = Math.max(W, H) * .75, g = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, rr);
        g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function frame(now) { raf = 0; if (document.hidden) return; t += Math.max(0, Math.min(50, now - last)) / 1000; last = now; draw(); raf = requestAnimationFrame(frame); }
  const start = () => { if (!raf && !still) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const redraw = () => { if (still && !raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  addEventListener("resize", size, { passive: true });
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mx = e.clientX / W - .5; my = e.clientY / H - .5; } }, { passive: true });
  if (still) addEventListener("scroll", redraw, { passive: true });
  new MutationObserver(() => { readColor(); redraw(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { readColor(); redraw(); });
  document.addEventListener("visibilitychange", () => (document.hidden ? (cancelAnimationFrame(raf), (raf = 0)) : start()));
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
  readColor(); size(); start();
})();
