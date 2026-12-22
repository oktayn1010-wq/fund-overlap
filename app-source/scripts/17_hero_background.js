/* Backgrounds: faint price lines drifting behind the overview headline, and thin market lines behind every page.
   Both are flat lines with no glow, and both stay still when the visitor has asked for reduced motion. */

/* Calm backdrop: a few faint price lines drifting slowly left, like a chart that keeps going. */
function setUpHeroLines() {
  const view = document.getElementById("view-overview");
  if (!view || view.querySelector(".hero-lines")) return;
  const canvas = document.createElement("canvas");
  canvas.className = "hero-lines"; canvas.setAttribute("aria-hidden", "true");
  view.prepend(canvas);
  const context = canvas.getContext("2d");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  // The analysed funds' real month end prices, each scaled to start at 1, drawn on a log scale like a growth chart.
  let loadedFor = "", stripTop = 0, series = [], months = [], low = 0, high = 1, born = 0, frame = 0, onScreen = true, width = 0, height = 0;
  function load() {
    const pool = typeof includedFunds === "function" ? includedFunds() : (typeof fundNames === "function" ? fundNames() : []);
    const funds = pool.filter((fund) => (priceSeries(fund) || []).length > 24);
    loadedFor = funds.join("|");
    if (!funds.length) return false;
    const lists = funds.map((fund) => priceSeries(fund));
    const shortest = Math.min(...lists.map((list) => list.length));
    months = lists[0].slice(-shortest).map((point) => point[0]);
    series = funds.map((fund, i) => {
      const points = lists[i].slice(-shortest), first = points[0][1];
      return { fund: fund, values: points.map((point) => Math.log(point[1] / first)) };
    });
    const all = series.flatMap((series) => series.values);
    low = Math.min(...all); high = Math.max(...all);
    const best = series.reduce((seriesA, seriesB) => (seriesB.values.at(-1) > seriesA.values.at(-1) ? seriesB : seriesA));
    series.forEach((series) => { series.lead = series === best; });
    born = performance.now();
    return true;
  }
  function resize() {
    // On narrow screens the chart sits in its own strip under the buttons, so the canvas reaches below them.
    // Rects are in screen pixels; the page may be scaled, so the CSS height is converted back to layout pixels.
    const actions = view.querySelector(".hero-actions");
    stripTop = 0;
    if (actions && window.innerWidth < 1000) {
      const scale = canvas.getBoundingClientRect().height / (canvas.offsetHeight || 1) || 1;
      const below = actions.getBoundingClientRect().bottom - view.getBoundingClientRect().top;
      canvas.style.setProperty("height", `${Math.round((below + 170) / scale)}px`, "important");
      stripTop = below + 48;
      const hero = view.querySelector(".hero-centre");
      if (hero) hero.style.setProperty("padding-bottom", "180px", "important");   // room for a short strip, so the findings start soon after
    } else {
      canvas.style.removeProperty("height");
      view.querySelector(".hero-centre")?.style.removeProperty("padding-bottom");
    }
    const box = canvas.getBoundingClientRect(), pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = box.width; height = box.height;
    canvas.width = Math.round(width * pixelRatio); canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }
  // Wide screens: the chart fills the right half beside the headline. Narrow screens: a strip under the buttons.
  const plot = () => {
    const edge = Math.max(24, (width - 1200) / 2 + 24), right = width - edge;
    if (width >= 1000) return { left: edge + (right - edge) * 0.54, right, top: 150, bottom: height - 96 };
    return { left: edge, right, top: stripTop || height - 200, bottom: height - 64 };
  };
  function draw(now) {
    context.clearRect(0, 0, width, height);
    const wanted = (typeof includedFunds === "function" ? includedFunds() : []).filter((fund) => (priceSeries(fund) || []).length > 24).join("|");
    if ((!series.length || wanted !== loadedFor) && !load()) return;
    const { left, right, top, bottom } = plot();
    const x = (i) => left + (i / (months.length - 1)) * (right - left);
    const y = (value) => bottom - ((value - low) / (high - low || 1)) * (bottom - top);
    // Year marks along the foot, like the axis of a price chart.
    context.font = "500 12px 'IBM Plex Sans', Arial, sans-serif"; context.textBaseline = "top";
    const yearGap = ((right - left) / (months.length - 1)) * 12, every = yearGap < 44 ? 2 : 1;
    months.forEach((month, i) => {
      if (!/^\d{4}-01/.test(month) || i === 0) return;
      if (Number(month.slice(0, 4)) % every) return;
      context.fillStyle = "rgba(163, 180, 222, 0.10)"; context.fillRect(Math.round(x(i)), top - 16, 1, bottom - top + 16);
      context.fillStyle = "rgba(163, 180, 222, 0.45)"; context.fillText(month.slice(0, 4), x(i) + 6, bottom + 14);
    });
    context.fillStyle = "rgba(163, 180, 222, 0.18)"; context.fillRect(left, Math.round(bottom), right - left, 1);
    // One moment on load: the lines draw in from left to right.
    const progress = still.matches ? 1 : Math.min(1, (now - born) / 2600);
    const eased = 1 - Math.pow(1 - progress, 3), last = Math.max(1, Math.floor(eased * (months.length - 1)));
    for (const line of series) {
      context.beginPath();
      for (let i = 0; i <= last; i++) { const pixelX = x(i), pixelY = y(line.values[i]); if (i === 0) context.moveTo(pixelX, pixelY); else context.lineTo(pixelX, pixelY); }
      context.strokeStyle = line.lead ? "rgba(110, 168, 255, 0.55)" : "rgba(110, 168, 255, 0.22)";
      context.lineWidth = line.lead ? 2 : 1.25; context.lineJoin = "miter"; context.miterLimit = 3; context.stroke();
    }
    if (progress < 1 || still.matches) return;
    // Then a slow blue cursor walks through the ten years, marking each fund and the month it is reading.
    const cycle = 26000, phase = ((now - born - 2600) % cycle) / cycle;
    const i = Math.min(months.length - 1, Math.floor(phase * months.length));
    const cursorX = x(i);
    context.fillStyle = "rgba(110, 168, 255, 0.45)"; context.fillRect(Math.round(cursorX), top - 16, 1, bottom - top + 16);
    for (const line of series) {
      context.beginPath(); context.arc(cursorX, y(line.values[i]), line.lead ? 3.5 : 2.5, 0, Math.PI * 2);
      context.fillStyle = line.lead ? "rgba(110, 168, 255, 0.95)" : "rgba(110, 168, 255, 0.6)"; context.fill();
    }
    const label = typeof monthLabel === "function" ? monthLabel(months[i]) : months[i];
    context.fillStyle = "rgba(110, 168, 255, 0.9)"; context.font = "600 12px 'IBM Plex Sans', Arial, sans-serif";
    context.fillText(label, Math.min(cursorX + 6, right - 60), top - 16);
  }
  function tick(now) {
    frame = 0;
    if (!onScreen || view.hidden) return;
    draw(now);
    if (!still.matches || !series.length) frame = requestAnimationFrame(tick);
  }
  const start = () => { if (!frame) frame = requestAnimationFrame(tick); };
  resize(); start();
  window.addEventListener("resize", () => { resize(); draw(performance.now()); });
  const heroBox = view.querySelector(".hero-centre");
  if (heroBox && window.ResizeObserver) new ResizeObserver(() => { resize(); draw(performance.now()); }).observe(heroBox);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; if (onScreen) start(); }).observe(canvas);
  window.addEventListener("hashchange", () => setTimeout(start, 50));
}

// Starts the headline background once the page has loaded.
function setUpHero() {
  setUpHeroLines();
  // The loading message lives in the corner, outside any animated parent, so it never covers the page.
  const status = document.getElementById("search-status");
  if (status && status.parentElement !== document.body) document.body.append(status);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setUpHero); else setUpHero();

// Behind every page: five thin market lines that drift slowly to the left, each at its own speed.
// Each line is a sum of whole waves across one width, so a copy placed after it joins up and the loop never jumps.
(function pageDrift() {
  if (document.querySelector(".page-drift")) return;
  const WIDTH = 1600, HEIGHT = 300, SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  const layer = document.createElement("div");
  layer.className = "page-drift"; layer.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`); svg.setAttribute("preserveAspectRatio", "none");
  const lines = [
    { y: 150, amp: 46, waves: [[2, 0.0, 1], [5, 1.3, 0.45], [11, 2.1, 0.22], [23, 0.7, 0.1]], speed: 160, cls: "l1" },
    { y: 190, amp: 38, waves: [[3, 0.9, 1], [7, 2.4, 0.4], [13, 0.2, 0.2], [29, 1.1, 0.08]], speed: 210, cls: "l2" },
    { y: 110, amp: 30, waves: [[1, 1.7, 1], [4, 0.4, 0.5], [9, 2.8, 0.25], [19, 1.9, 0.1]], speed: 260, cls: "l3" },
    { y: 225, amp: 26, waves: [[2, 2.6, 1], [6, 1.1, 0.35], [15, 0.5, 0.2], [31, 2.2, 0.08]], speed: 300, cls: "l4" },
    { y: 80, amp: 20, waves: [[3, 0.3, 1], [8, 1.8, 0.4], [17, 2.5, 0.18]], speed: 360, cls: "l5" },
  ];
  for (const line of lines) {
    const points = [];
    for (let x = 0; x <= WIDTH * 2; x += 8) {
      const angle = (x % WIDTH) / WIDTH * Math.PI * 2;
      const y = line.y - line.amp * line.waves.reduce((sum, [waveCount, phase, amplitude]) => sum + amplitude * Math.sin(waveCount * angle + phase), 0) / 1.6;
      points.push(`${x ? "L" : "M"}${x},${y.toFixed(1)}`);
    }
    const path = document.createElementNS(SVG_NAMESPACE, "path");
    path.setAttribute("d", points.join(""));
    path.setAttribute("class", line.cls);
    path.style.animationDuration = `${line.speed}s`;
    svg.append(path);
  }
  layer.append(svg);
  document.body.prepend(layer);
})();
