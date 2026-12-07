(() => {
  "use strict";
  const root = document.documentElement;
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- theme ---------- */
  const onTheme = [];
  document.querySelector(".mode").addEventListener("click", () => {
    const t = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch (e) {}
    onTheme.forEach((f) => f());
  });

  /* ---------- BibTeX ---------- */
  document.querySelectorAll("button[aria-controls^='bib-']").forEach((b) => {
    b.addEventListener("click", () => {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", open);
      document.getElementById(b.getAttribute("aria-controls")).classList.toggle("open", open);
    });
  });
  document.querySelectorAll(".copy").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(b.nextElementSibling.textContent);
        b.textContent = "Copied";
      } catch { b.textContent = "Select and copy"; }
      setTimeout(() => (b.textContent = "Copy"), 1600);
    });
  });

  /* ---------- section in view ---------- */
  const navLinks = [...document.querySelectorAll(".bar nav a")];
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      navLinks.forEach((a) => a.setAttribute("aria-current", a.hash === "#" + e.target.id));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  document.querySelectorAll("main section[id]").forEach((s) => spy.observe(s));

  /* ---------- LoRD thumbnail: real camera rigs, top view, to scale ----------
     Same data and convention as the paper's teaser: each triangle is a camera, its base is
     the same width for every camera and its depth is proportional to the focal length.
     Rig: [name, [length, width, forward offset, lateral offset of the car centre],
           cameras [x forward, y left, yaw (deg, left positive), horizontal FOV (deg)]] */
  const RIGS = [
    ["nuScenes", [4.084, 1.73, 1.385, 0], [[1.72, 0, 0.6, 65.1], [1.58, 0.5, 55.3, 64.9], [1.58, -0.5, -57.6, 65], [1.05, 0.48, 108.6, 65], [1.06, -0.47, -112.5, 65.2], [0.06, 0.01, 179.5, 90.1]]],
    ["nuPlan", [5.176, 2.022, 1.461, 0], [[-0.49, 0.01, 179.7, 72.2], [1.66, -0.01, -0.2, 72.2], [1.64, 0.14, 54.9, 72.2], [1.30, 0.64, 111.6, 72.2], [-0.49, 0.54, 140.9, 72.2], [1.63, -0.16, -55.2, 72.2], [1.27, -0.63, -111.7, 72.2], [-0.49, -0.51, -141.2, 72.2]]],
    ["Argoverse 2", [4.869, 1.852, 1.339, 0], [[1.63, 0, 0.2, 47.1], [1.54, 0.2, 45.2, 62.6], [1.55, -0.2, -44.9, 62.6], [1.30, 0.27, 99.3, 62.6], [1.31, -0.27, -99.1, 62.6], [1.10, 0.12, 153.2, 62.6], [1.10, -0.13, -153, 62.6], [1.62, 0.25, 0, 62.6], [1.63, -0.25, 0.5, 62.5]]],
    ["Waymo", [5.176, 2.022, 1.461, 0], [[1.54, -0.02, 0.2, 50], [1.50, 0.09, 44.7, 50], [1.49, -0.10, -44.6, 50], [1.43, 0.12, 89.9, 50], [1.43, -0.12, -90, 50.1]]],
    ["KITTI-360", [4.775, 1.82, 1.387, -0.32], [[1.58, 0, 2.2, 103.7], [1.60, -0.60, 1.2, 103.7]]],
    ["NCore", [5.207, 2.121, 1.397, 0], [[1.89, -0.04, -0.1, 119.5], [2.57, 0.92, 67, 119.6], [2.55, -0.93, -66.8, 119.7], [2.10, 1.03, 152, 69.5], [2.07, -1.01, -151.8, 69.4], [1.84, -0.10, 0.1, 28.6], [0.16, 0.31, 179.9, 29.3]]],
    ["PandaSet", [5.176, 2.022, 1.461, 0], [[0.88, 0, -1.6, 52], [1.57, 0.62, 55.9, 91.8], [1.50, -0.62, -59.6, 91.8], [0.60, 0.54, 89.7, 91.8], [0.60, -0.69, -90.4, 92.3], [-0.22, 0, 179.9, 91.5]]],
    ["PCCR rig 1", [5.176, 2.022, 0, 0], [[2.36, 0, 0, 65], [1.09, -0.99, -41, 65], [-0.22, -0.74, -90, 65], [-1.57, -0.99, -135, 65], [-2.44, 0, 180, 65], [-1.63, 0.99, 135, 65], [-0.20, 0.78, 90, 65], [1.23, 0.95, 43, 65]]],
    ["PCCR rig 9", [6.0, 2.55, 1.1, 0], [[3.98, 0, 0, 120], [3.46, 0, 0, 75], [3.32, -1.56, -67.5, 75], [3.62, -1.40, -142.5, 75], [1.76, 0, 180, 75], [3.66, 1.38, 140.5, 75], [3.36, 1.52, 65, 75]]],
  ];
  const canvas = document.getElementById("rigs");
  const label = document.getElementById("rigName");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    const HOLD = 2600, FADE = 700, IMG = 1.5, VIEW_H = 7.6;   // ms, ms, metres, metres
    const D2R = Math.PI / 180;
    let W = 0, H = 0, colors = {}, start = performance.now(), raf = 0, visible = true, offset = 0;

    const readColors = () => { colors = { bg: css("--thumb"), car: "#d5dbdf", edge: "#8d989f", glass: "#9aa5ad", cam: css("--accent") }; };
    readColors();
    onTheme.push(() => { readColors(); if (!raf) draw(performance.now()); });

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawRig(rig, carDims, alpha) {
      const [, [, , cf, cl], cams] = rig;
      const s = H / VIEW_H, cx = W / 2, cy = H / 2 + 0.3 * s;
      const toScreen = (x, y) => [cx - (y - cl) * s, cy - (x - cf) * s];
      ctx.globalAlpha = alpha;
      for (const [x, y, yaw, fov] of cams) {
        const [px, py] = toScreen(x, y);
        const a = yaw * D2R, dx = -Math.sin(a), dy = -Math.cos(a);      // heading on screen
        const d = (IMG / 2) / Math.tan(fov * D2R / 2) * s, hw = IMG / 2 * s;
        const bx = px + dx * d, by = py + dy * d, ex = -dy * hw, ey = dx * hw;
        ctx.beginPath();
        ctx.moveTo(px, py); ctx.lineTo(bx + ex, by + ey); ctx.lineTo(bx - ex, by - ey); ctx.closePath();
        ctx.fillStyle = colors.cam; ctx.globalAlpha = alpha * 0.2; ctx.fill();
        ctx.globalAlpha = alpha * 0.55; ctx.strokeStyle = colors.cam; ctx.lineWidth = 1; ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.beginPath(); ctx.moveTo(bx + ex, by + ey); ctx.lineTo(bx - ex, by - ey);
        ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawCar([L, Wd]) {
      const s = H / VIEW_H, cx = W / 2, cy = H / 2 + 0.3 * s;
      const w = Wd * s, l = L * s;
      ctx.fillStyle = colors.car; ctx.strokeStyle = colors.edge; ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - w / 2, cy - l / 2, w, l, 0.35 * s); else ctx.rect(cx - w / 2, cy - l / 2, w, l);
      ctx.fill(); ctx.stroke();
      // windscreen, so the front reads at a glance
      ctx.fillStyle = colors.glass;
      ctx.beginPath();
      ctx.moveTo(cx - 0.4 * w, cy - 0.13 * l); ctx.lineTo(cx + 0.4 * w, cy - 0.13 * l);
      ctx.lineTo(cx + 0.32 * w, cy - 0.26 * l); ctx.lineTo(cx - 0.32 * w, cy - 0.26 * l);
      ctx.closePath(); ctx.fill();
    }

    const ease = (t) => t * t * (3 - 2 * t);
    let shown = -1;
    function draw(now) {
      const period = HOLD + FADE;
      // rAF stamps the frame start, which can precede `start`: clamp, or the index goes negative
      const tt = Math.max(0, now - start);
      const k = (Math.floor(tt / period) + offset) % RIGS.length;
      const into = tt % period;
      const f = !reduce && into > HOLD ? ease((into - HOLD) / FADE) : 0;   // reduced motion: cut, no fade
      const a = RIGS[k], b = RIGS[(k + 1) % RIGS.length];
      ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, W, H);
      const dims = [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f];
      drawCar(dims);   // under the cameras: several sit inside the body outline
      if (f < 1) drawRig(a, dims, 1 - f);
      if (f > 0) drawRig(b, dims, f);
      const cur = f < 0.5 ? k : (k + 1) % RIGS.length;
      if (cur !== shown) {
        shown = cur;
        label.textContent = `${RIGS[cur][0]} · ${RIGS[cur][2].length} cameras`;
      }
    }

    // reduced motion: redraw once per rig on a timer instead of every frame
    const next = (now) => reduce
      ? setTimeout(() => loop(performance.now()), HOLD + FADE - (Math.max(0, now - start) % (HOLD + FADE)) + 20)
      : requestAnimationFrame(loop);
    function loop(now) { draw(now); raf = visible && !document.hidden ? next(now) : 0; }
    function wake() { if (!raf && visible && !document.hidden) raf = next(performance.now()); }

    size(); draw(performance.now()); wake();
    new ResizeObserver(() => { size(); draw(performance.now()); }).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", wake);
    // with reduced motion a click also skips to the next rig
    canvas.parentElement.addEventListener("click", () => { if (reduce) { offset++; draw(performance.now()); } });
  }
})();
