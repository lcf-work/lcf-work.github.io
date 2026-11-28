/* GlanceGS project page: interactions. No build step, no dependencies besides KaTeX. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SVGNS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs = {}, text) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };

  /* ------------------------------------------------------------ math */
  function renderMath(root = document) {
    if (!window.katex) return;
    $$(".m", root).forEach((el) => {
      if (el.dataset.done) return;
      try { katex.render(el.textContent, el, { throwOnError: false, displayMode: false }); el.dataset.done = 1; } catch (e) { /* keep source */ }
    });
    $$(".d", root).forEach((el) => {
      if (el.dataset.done) return;
      try { katex.render(el.textContent, el, { throwOnError: false, displayMode: true }); el.dataset.done = 1; } catch (e) { /* keep source */ }
    });
  }

  /* ------------------------------------------------------------ nav */
  function initNav() {
    const nav = $("#nav");
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const links = $$(".nav-links a");
    const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
    const sections = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.remove("active"));
        const a = byId.get(e.target.id);
        if (a) a.classList.add("active");
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach((s) => io.observe(s));

    $$('.btn[aria-disabled="true"]').forEach((b) => b.addEventListener("click", (e) => e.preventDefault()));
  }

  /* ------------------------------------------------------------ videos that play only while visible */
  const playObserver = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) {
        if (v.preload === "none") v.preload = "auto";
        const p = v.play(); if (p && p.catch) p.catch(() => {});
      } else {
        v.pause();
      }
    });
  }, { threshold: 0.25 });

  function initAutoplay() {
    const hero = $(".hero-video video");
    if (reduceMotion) {
      hero.removeAttribute("autoplay"); hero.pause(); hero.controls = true;
      $$("video.autoplay").forEach((v) => { v.controls = true; });
      return;
    }
    playObserver.observe(hero);
    $$("video.autoplay").forEach((v) => playObserver.observe(v));
  }

  /* ------------------------------------------------------------ UIG explorer */
  const R_MIN = 1e-4;
  const I_MAX = -Math.log(R_MIN); // 9.21 nats
  // Same ramp as the paper figure: reliable (teal) -> unknown (magenta).
  const RAMP = [[0, [47, 122, 115]], [0.35, [143, 138, 67]], [0.6, [217, 147, 46]], [0.8, [218, 95, 110]], [1, [196, 35, 127]]];
  function rampColor(t) {
    t = Math.max(0, Math.min(1, t));
    for (let k = 1; k < RAMP.length; k++) {
      if (t <= RAMP[k][0]) {
        const [t0, c0] = RAMP[k - 1], [t1, c1] = RAMP[k];
        const f = (t - t0) / (t1 - t0);
        return c0.map((c, i) => Math.round(c + (c1[i] - c) * f));
      }
    }
    return RAMP[RAMP.length - 1][1];
  }
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const lum = (c) => {
    const s = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
  };

  const PRESETS = {
    empty:      { a: [0, 0, 0],          lr: [-0.3, -0.3, -0.3] },
    reliable:   { a: [0.9, 0.8, 0.9],    lr: [-0.01, -0.02, -0.02] },
    unreliable: { a: [0.9, 0.8, 0.9],    lr: [-1.7, -1.3, -1.0] },
    sparse:     { a: [0.25, 0.2, 0.15],  lr: [-0.05, -0.22, -0.52] },
  };

  function initExplorer() {
    const box = $("#uig-explorer");
    if (!box) return;
    const state = { a: PRESETS.sparse.a.slice(), lr: PRESETS.sparse.lr.slice() };
    const gX = [250, 380, 505];
    const gLayer = $("#ray-gaussians");
    const ctrlRoot = $("#ray-controls");
    const bar = $("#outcome-bar");
    const sub = ["₁", "₂", "₃"];

    // SVG Gaussians
    const gNodes = gX.map((x, i) => {
      const g = svgEl("g");
      const ell = svgEl("ellipse", { cx: x, cy: 85, rx: 46, ry: 30, "stroke-width": 2, "stroke-dasharray": "5 4" });
      const name = svgEl("text", { x, y: 42, "text-anchor": "middle", class: "svg-label" }, "Gaussian " + (i + 1));
      const w = svgEl("text", { x, y: 136, "text-anchor": "middle", class: "svg-small" });
      g.append(ell, name, w);
      gLayer.append(g);
      return { ell, w };
    });
    const tText = svgEl("text", { x: 675, y: 136, "text-anchor": "middle", class: "svg-small" });
    gLayer.append(tText);

    // Bar segments
    const segs = [0, 1, 2, 3].map((k) => {
      const d = document.createElement("div");
      d.className = "outcome-seg" + (k === 3 ? " is-unknown" : "");
      bar.append(d);
      return d;
    });

    // Controls
    const ctrls = state.a.map((_, i) => {
      const c = document.createElement("div");
      c.className = "ctrl";
      c.innerHTML =
        `<div class="ctrl-title"><i></i>Gaussian ${i + 1}</div>` +
        `<label for="a${i}">opacity α<output id="ao${i}"></output></label>` +
        `<input type="range" id="a${i}" min="0" max="1" step="0.01">` +
        `<label for="r${i}">reliability r<output id="ro${i}"></output></label>` +
        `<input type="range" id="r${i}" min="-4" max="-0.004" step="0.01">` +
        `<p class="ii">I = −ln r = <b id="io${i}"></b> nats</p>`;
      ctrlRoot.append(c);
      const a = $(`#a${i}`, c), r = $(`#r${i}`, c);
      a.addEventListener("input", () => { state.a[i] = +a.value; clearPreset(); update(); });
      r.addEventListener("input", () => { state.lr[i] = +r.value; clearPreset(); update(); });
      return { a, r, dot: $("i", c), ao: $(`#ao${i}`, c), ro: $(`#ro${i}`, c), io: $(`#io${i}`, c) };
    });

    const presetBtns = $$(".presets button", box);
    function clearPreset() { presetBtns.forEach((b) => b.classList.remove("on")); }
    presetBtns.forEach((b) => b.addEventListener("click", () => {
      const p = PRESETS[b.dataset.preset];
      state.a = p.a.slice(); state.lr = p.lr.slice();
      presetBtns.forEach((x) => x.classList.toggle("on", x === b));
      update();
    }));
    presetBtns.find((b) => b.dataset.preset === "sparse").classList.add("on");

    const fmtR = (r) => (r < 0.001 ? r.toExponential(1) : r < 0.1 ? r.toFixed(3) : r.toFixed(2));

    function update() {
      let trans = 1, surf = 0;
      const w = [], I = [];
      for (let i = 0; i < 3; i++) {
        const r = Math.max(R_MIN, Math.pow(10, state.lr[i]));
        I[i] = -Math.log(r);
        w[i] = state.a[i] * trans;
        trans *= 1 - state.a[i];
        surf += w[i] * I[i];
      }
      const T = trans, unk = T * I_MAX, G = surf + unk;

      for (let i = 0; i < 3; i++) {
        const col = rampColor(I[i] / I_MAX);
        gNodes[i].ell.setAttribute("fill", rgb(col));
        gNodes[i].ell.setAttribute("fill-opacity", (0.08 + 0.82 * state.a[i]).toFixed(3));
        gNodes[i].ell.setAttribute("stroke", rgb(col));
        gNodes[i].w.textContent = `w${sub[i]} = ${w[i].toFixed(2)}`;
        const c = ctrls[i];
        c.a.value = state.a[i]; c.r.value = state.lr[i];
        c.ao.textContent = state.a[i].toFixed(2);
        c.ro.textContent = fmtR(Math.pow(10, state.lr[i]));
        c.io.textContent = I[i].toFixed(2);
        c.dot.style.background = rgb(col);
      }
      tText.textContent = `T = ${T.toFixed(2)}`;

      const parts = [...w, T];
      const cols = [...I.map((v) => rampColor(v / I_MAX)), rampColor(1)];
      parts.forEach((p, k) => {
        const s = segs[k];
        s.style.flex = `${p} 1 0`;
        s.style.display = p < 0.004 ? "none" : "flex";
        s.style.backgroundColor = rgb(cols[k]);
        s.classList.toggle("dark-text", lum(cols[k]) > 0.3);
        const label = k < 3 ? `w${sub[k]} ${p.toFixed(2)}` : `T ${p.toFixed(2)}`;
        s.textContent = p > 0.12 ? label : "";
        s.title = label;
      });

      $("#g-value").textContent = G.toFixed(2);
      $("#g-surf").textContent = surf.toFixed(2);
      $("#g-unk").textContent = unk.toFixed(2);
      $("#g-mark").style.left = `${(G / I_MAX) * 100}%`;
    }
    $("#imax-label").innerHTML = `I<sub>max</sub> = ${I_MAX.toFixed(2)}`;
    update();
  }

  /* ------------------------------------------------------------ ablation dot plot */
  function initAblation() {
    const host = $("#abl-chart");
    if (!host) return;
    const rows = [
      { ds: "Gibson",       base: 25.94, baseName: "ActiveGS",    v: [24.63, 28.95, 30.35] },
      { ds: "Matterport3D", base: 23.50, baseName: "ActiveSplat", v: [21.81, 25.62, 26.77] },
      { ds: "HM3D",         base: 23.43, baseName: "ActiveSplat", v: [21.32, 25.72, 27.75] },
    ];
    // Ordered steps of the same system -> one hue, light to dark.
    const series = [
      { name: "No transit capture", color: "#f0a3c6" },
      { name: "Transit, forward-facing", color: "#dc5f98" },
      { name: "GlanceGS (glancing)", color: "#b3105c" },
    ];
    const legend = $("#abl-legend");
    legend.innerHTML =
      series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join("") +
      `<span><i class="diamond"></i>Best published baseline</span>`;

    const tip = $("#abl-tip");
    const card = host.closest(".chart-card");
    function show(evt, html) {
      tip.innerHTML = html;
      const cr = card.getBoundingClientRect();
      const tr = evt.target.getBoundingClientRect();
      tip.style.left = `${Math.min(Math.max(tr.left + tr.width / 2 - cr.left, 120), cr.width - 120)}px`;
      tip.style.top = `${tr.top - cr.top}px`;
      tip.style.opacity = 1;
    }
    const hide = () => { tip.style.opacity = 0; };

    // Drawn at the container's pixel width so text stays at its CSS size on any screen.
    let lastW = 0;
    function draw() {
    const W = Math.max(290, Math.round(host.clientWidth));
    if (W === lastW) return;
    lastW = W;
    host.textContent = "";
    const L = W < 400 ? 88 : 100, R = 48, top = 12, rowH = 58, H = top + rows.length * rowH + 34;
    const x0 = 20, x1 = 31;
    const sx = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    const grid = svgEl("g", { class: "grid" });
    for (let t = 20; t <= 30; t += 2) {
      grid.append(svgEl("line", { x1: sx(t), x2: sx(t), y1: top, y2: top + rows.length * rowH }));
      grid.append(svgEl("text", { x: sx(t), y: top + rows.length * rowH + 16, "text-anchor": "middle" }, String(t)));
    }
    svg.append(grid);
    svg.append(svgEl("text", { x: W - R, y: H - 2, "text-anchor": "end", class: "axis-label" }, "PSNR (dB)"));

    rows.forEach((row, ri) => {
      const cy = top + ri * rowH + rowH / 2;
      svg.append(svgEl("text", { x: 0, y: cy + 4, class: "row-label" }, row.ds));
      svg.append(svgEl("line", { x1: sx(row.v[0]), x2: sx(row.v[2]), y1: cy, y2: cy, stroke: "#d6d1c8", "stroke-width": 2, "stroke-linecap": "round" }));
      // baseline diamond
      const bx = sx(row.base);
      svg.append(svgEl("rect", { x: bx - 5, y: cy - 5, width: 10, height: 10, transform: `rotate(45 ${bx} ${cy})`, fill: "#fff", stroke: "#6f7584", "stroke-width": 2 }));
      const bh = svgEl("circle", { cx: bx, cy, r: 12, class: "hit", tabindex: 0 });
      const bTxt = `<b>${row.ds}</b> · ${row.baseName} (best published): ${row.base.toFixed(2)} dB`;
      bh.addEventListener("pointerenter", (e) => show(e, bTxt)); bh.addEventListener("pointerleave", hide);
      bh.addEventListener("focus", (e) => show(e, bTxt)); bh.addEventListener("blur", hide);
      svg.append(bh);

      row.v.forEach((v, si) => {
        const cx = sx(v);
        svg.append(svgEl("circle", { cx, cy, r: 7, fill: series[si].color, stroke: "#fff", "stroke-width": 2 }));
        const hit = svgEl("circle", { cx, cy, r: 13, class: "hit", tabindex: 0 });
        const txt = `<b>${row.ds}</b> · ${series[si].name}: ${v.toFixed(2)} dB`;
        hit.addEventListener("pointerenter", (e) => show(e, txt)); hit.addEventListener("pointerleave", hide);
        hit.addEventListener("focus", (e) => show(e, txt)); hit.addEventListener("blur", hide);
        svg.append(hit);
      });
      // label only the full system, plus its gain over the best baseline
      svg.append(svgEl("text", { x: sx(row.v[2]) + 13, y: cy + 4, class: "val" }, row.v[2].toFixed(2)));
      svg.append(svgEl("text", { x: sx(row.v[2]), y: cy - 14, "text-anchor": "middle", class: "axis-label" }, `+${(row.v[2] - row.base).toFixed(1)} dB`));
    });
    host.append(svg);
    }
    draw();
    if ("ResizeObserver" in window) new ResizeObserver(() => draw()).observe(host);
  }

  /* ------------------------------------------------------------ figure lightbox */
  function initLightbox() {
    const imgs = $$(".figure img, .figure-card img, .callout-fig img");
    if (!imgs.length) return;
    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Enlarged figure");
    box.hidden = true;
    box.innerHTML = `<button type="button" class="lightbox-close" aria-label="Close">×</button><img alt="">`;
    document.body.append(box);
    const big = $("img", box), closeBtn = $("button", box);
    let opener = null;
    const close = () => { box.hidden = true; document.body.style.overflow = ""; if (opener) opener.focus(); };
    imgs.forEach((im) => {
      im.classList.add("zoomable");
      im.tabIndex = 0;
      im.setAttribute("role", "button");
      im.setAttribute("aria-label", "Enlarge figure: " + (im.alt || ""));
      const open = () => {
        opener = im; big.src = im.currentSrc || im.src; big.alt = im.alt;
        box.hidden = false; document.body.style.overflow = "hidden"; closeBtn.focus();
      };
      im.addEventListener("click", open);
      im.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
    box.addEventListener("click", (e) => { if (e.target !== big) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden) close(); });
  }

  /* ------------------------------------------------------------ comparison slider */
  function initCompare() {
    const stage = $("#cmp-stage");
    if (!stage) return;
    const SCENES = {
      "6HMiy15cxis": { naruto: 22.80, activegs: 26.01, activesplat: 21.73, ours: 27.19 },
      "T7nCRmufFNR": { naruto: 23.09, activegs: 21.05, activesplat: 20.34, ours: 26.61 },
      "4h4JxvG3cip": { naruto: 19.93, activegs: 22.14, activesplat: 19.87, ours: 26.14 },
    };
    const NAMES = { naruto: "NARUTO", activegs: "ActiveGS", activesplat: "ActiveSplat", gt: "Ground truth", ours: "GlanceGS" };
    const st = { scene: "6HMiy15cxis", method: "activegs", pos: 50 };
    const path = (s, m) => `static/images/compare/${s}_${m}.jpg`;

    const sceneRoot = $("#cmp-scenes"), methRoot = $("#cmp-methods");
    Object.keys(SCENES).forEach((s) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = s; b.dataset.v = s;
      b.addEventListener("click", () => { st.scene = s; render(); });
      sceneRoot.append(b);
    });
    ["naruto", "activegs", "activesplat", "gt"].forEach((m) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = (m === "gt" ? "" : "vs ") + NAMES[m]; b.dataset.v = m;
      b.addEventListener("click", () => { st.method = m; render(); });
      methRoot.append(b);
    });

    // preload everything (15 small JPEGs) once the card is near the viewport
    const pre = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      Object.keys(SCENES).forEach((s) => ["gt", "naruto", "activegs", "activesplat", "ours"].forEach((m) => { new Image().src = path(s, m); }));
      pre.disconnect();
    }, { rootMargin: "400px" });
    pre.observe(stage);

    const left = $("#cmp-left"), right = $("#cmp-right"), wrap = $("#cmp-right-wrap"), handle = $("#cmp-handle");
    const range = $("#cmp-range");
    function setPos(p) {
      st.pos = Math.max(0, Math.min(100, p));
      wrap.style.clipPath = `inset(0 0 0 ${st.pos}%)`;
      handle.style.left = `${st.pos}%`;
      range.value = st.pos;
    }
    function render() {
      const d = SCENES[st.scene];
      left.src = path(st.scene, st.method); left.alt = `${NAMES[st.method]} rendering of ${st.scene}`;
      right.src = path(st.scene, "ours"); right.alt = `GlanceGS rendering of ${st.scene}`;
      $("#cmp-gt").src = path(st.scene, "gt");
      $("#cmp-left-tag").innerHTML = st.method === "gt" ? "Ground truth" : `${NAMES[st.method]}<small>${d[st.method].toFixed(2)} dB</small>`;
      $("#cmp-right-tag").innerHTML = `GlanceGS<small>${d.ours.toFixed(2)} dB</small>`;
      $$("button", sceneRoot).forEach((b) => b.classList.toggle("on", b.dataset.v === st.scene));
      $$("button", methRoot).forEach((b) => b.classList.toggle("on", b.dataset.v === st.method));
      const bars = $("#cmp-bars");
      bars.innerHTML = ["naruto", "activegs", "activesplat", "ours"].map((m) => {
        const v = d[m], pct = (v / 30) * 100;
        const cls = m === "ours" ? "is-ours" : m === st.method ? "is-sel" : "";
        return `<div class="pbar ${cls}"><span class="nm">${NAMES[m]}</span><span class="tr"><span class="fl" style="width:${pct}%;display:block"></span><span class="v" style="left:${pct}%">${v.toFixed(2)}</span></span></div>`;
      }).join("") + `<p class="psnr-caption">Per-view PSNR (dB), axis from 0 to 30</p>`;
    }

    let dragging = false;
    const fromEvent = (e) => {
      const r = stage.getBoundingClientRect();
      setPos(((e.clientX - r.left) / r.width) * 100);
    };
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true; stage.setPointerCapture(e.pointerId); fromEvent(e);
    });
    stage.addEventListener("pointermove", (e) => { if (dragging) fromEvent(e); });
    const end = () => { dragging = false; };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    range.addEventListener("input", () => setPos(+range.value));

    render(); setPos(50);
  }

  /* ------------------------------------------------------------ gallery */
  function initGallery() {
    const root = $("#gallery");
    if (!root) return;
    const scenes = [
      ["Denmark", "Gibson"], ["Elmira", "Gibson"], ["Eudora", "Gibson"], ["Ribera", "Gibson"],
      ["17DRP5sb8fy", "MP3D"], ["2t7WUuJeko7", "MP3D"], ["GdvgFV5R1Z5", "MP3D"], ["pLe4wQe7qrG", "MP3D"],
      ["4h4JxvG3cip", "HM3D"], ["6HMiy15cxis", "HM3D"], ["T7nCRmufFNR", "HM3D"],
    ];
    const label = { Gibson: "Gibson", MP3D: "Matterport3D", HM3D: "HM3D" };
    scenes.forEach(([s, ds]) => {
      const f = document.createElement("figure");
      f.className = "tile"; f.dataset.ds = ds;
      f.innerHTML =
        `<video src="static/videos/fly_${s}.mp4" poster="static/images/posters/fly_${s}.jpg" muted loop playsinline preload="none" aria-label="Fly-through of the ${s} reconstruction"></video>` +
        `<figcaption>${s}<small>${label[ds]}</small></figcaption>`;
      root.append(f);
      const v = $("video", f);
      if (reduceMotion) v.controls = true; else playObserver.observe(v);
    });
    const btns = $$("#gal-filter button");
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((x) => x.classList.toggle("on", x === b));
      $$(".tile", root).forEach((t) => { t.hidden = !(b.dataset.ds === "all" || t.dataset.ds === b.dataset.ds); });
    }));
  }

  /* ------------------------------------------------------------ bibtex */
  function initBib() {
    const btn = $("#copy-bib");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      const text = $("#bib-text").textContent;
      try { await navigator.clipboard.writeText(text); }
      catch (e) {
        const ta = document.createElement("textarea"); ta.value = text; document.body.append(ta); ta.select();
        document.execCommand("copy"); ta.remove();
      }
      btn.textContent = "Copied";
      setTimeout(() => { btn.textContent = "Copy"; }, 1600);
    });
  }

  /* ------------------------------------------------------------ video chapters */
  function initChapters() {
    const v = $("#main-video");
    if (!v) return;
    $$(".chapters button").forEach((b) => b.addEventListener("click", () => {
      v.currentTime = +b.dataset.t;
      const p = v.play(); if (p && p.catch) p.catch(() => {});
    }));
  }

  function init() {
    renderMath();
    initNav();
    initAutoplay();
    initExplorer();
    initAblation();
    initCompare();
    initGallery();
    initBib();
    initChapters();
    initLightbox();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
