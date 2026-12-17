"use strict";
// Stand-in layout for this demo. The real microphone positions are deliberately not on this site.
const MICS = [[15.61, -0.71], [-11.6, 0.25], [4.78, 6.09], [-14.94, -4.09], [-15.06, 6.44], [7.12, -9.53], [17.74, 9.67], [-12.6, -10.09], [1.04, -9.16], [-2.19, 7.12], [12.52, 4.32], [-6.8, -5.62], [9.8, -2.07], [10.93, -6.7], [-7.21, 8.01], [8.81, 9.16], [7.04, 1.76], [-17.3, 2.11], [-6.37, 3.45], [16.53, -8.61], [18.4, 2.96], [-18.01, 10.23], [3.98, -5.5], [-17.35, -8.11]];

// ---------- leak finder ----------
// How an array sees one point source: power against the difference in direction, at 38 kHz
const K = 2 * Math.PI * 38000 / 343000, R = 100, W = 2 * R + 1, PSF = new Float32Array(W * W);
for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
  let c = 0, s = 0;
  for (const [x, y] of MICS) { const p = K * (x * i + y * j) / R; c += Math.cos(p); s += Math.sin(p); }
  PSF[(j + R) * W + i + R] = (c * c + s * s) / MICS.length ** 2;
}
const psf = (u, v) => { const i = Math.round(u * R), j = Math.round(v * R); return Math.abs(i) > R || Math.abs(j) > R ? 0 : PSF[(j + R) * W + i + R]; };

// Leak positions inside each picture (0 to 1) and loudness, from render/leaks_*.json
const SCENES = {
  wide: { ratio: 2000 / 1125, leaks: [[.819, .509, 1], [.6059, .4674, .5], [.2303, .3047, .5], [.7353, .1033, .17]] },
  tall: { ratio: 900 / 1600, leaks: [[.8187, .5008, 1], [.1429, .4591, .5], [.5521, .0949, .17]] }
};
const stage = $("#stage"), view = $("#view"), cv = $("#screen"), ctx = cv.getContext("2d"), hud = $("#hud"), marks = $("#marks");
const GW = 78, GH = 46, NW = 10, NH = 7, NOISE = .2, MAXN = 20, calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
cv.width = GW; cv.height = GH;
const img = ctx.createImageData(GW, GH), val = new Float32Array(GW * GH), avg = new Float32Array(NW * NH);
let box, fw, fh, scene, all = [], leaks = [], px = 0, py = 0, tx = 0, ty = 0, n = 0, last = 0, t0 = 0, seen = true, manual = false, found = 0;

function layout() {
  box = stage.getBoundingClientRect(); fw = view.offsetWidth; fh = view.offsetHeight;
  const key = matchMedia("(max-aspect-ratio:4/5)").matches ? "tall" : "wide", S = SCENES[key];
  if (key !== scene) { scene = key; found = 0; marks.innerHTML = ""; all = S.leaks.map(([u, v, a]) => ({ u, v, a })); }
  const w = Math.max(box.width, box.height * S.ratio), h = w / S.ratio;              // same maths as object-fit: cover, kept to the right
  for (const l of all) { l.x = box.width - w + l.u * w; l.y = (box.height - h) * .3 + l.v * h; if (l.dot) place(l); }
  leaks = all.filter(l => l.x > 24 && l.x < box.width - 24 && l.y > 24);            // only count leaks that are on screen
  found = leaks.filter(l => l.dot).length;
  if (!manual) aim(leaks[0].x, leaks[0].y);
  score();
}
const place = l => l.dot.style.transform = `translate(${l.x}px,${l.y}px)`;
const aim = (x, y) => { tx = Math.max(0, Math.min(box.width, x)); ty = Math.max(0, Math.min(box.height, y)); };
const score = () => $("#score").textContent = !found ? `${leaks.length} leaks are hidden in this picture.` : found < leaks.length ? `${found} of ${leaks.length} found. Hold still for the quiet ones.` : `All ${found} found.`;
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const RAMP = [[10, 2, 30], [96, 16, 110], [212, 44, 66], [255, 146, 14], [255, 248, 190]];

function frame(now) {
  requestAnimationFrame(frame);
  if (!seen || now - last < 40) return;
  last = now; t0 ||= now;
  if (!manual && !calm) { const s = (now - t0) / 1000; aim(leaks[0].x - fw * .18 + fw * .3 * Math.sin(s / 2.4), leaks[0].y + fh * .16 * Math.sin(s / 1.7)); }
  const ox = px, oy = py; px += (tx - px) * .35; py += (ty - py) * .35;
  if (Math.hypot(px - ox, py - oy) > fw * .03) n = 0;                                // moved too fast: start listening again
  n = Math.min(MAXN, n + 1);
  for (let k = 0; k < avg.length; k++) avg[k] += (gauss() - avg[k]) / n;
  view.style.transform = `translate(${px - fw / 2}px,${py - fh / 2}px)`;

  const rad = 46 * Math.PI / 180 / fw, limit = 3 * NOISE / Math.sqrt(n);
  let peak = limit * 1.5;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = px + (i / (GW - 1) - .5) * fw, y = py + (j / (GH - 1) - .5) * fh, a = i / GW * (NW - 1), b = j / GH * (NH - 1), p = a | 0, q = b | 0, f = a - p, g = b - q, o = q * NW + p;
    let v = NOISE * ((avg[o] * (1 - f) + avg[o + 1] * f) * (1 - g) + (avg[o + NW] * (1 - f) + avg[o + NW + 1] * f) * g);
    for (const l of leaks) v += l.a * psf((x - l.x) * rad, (y - l.y) * rad);
    val[j * GW + i] = v; if (v > peak) peak = v;
  }
  for (let k = 0; k < val.length; k++) {
    const t = Math.max(0, Math.min(1, (val[k] - limit * .6) / (peak - limit * .6))), r = t * 3.999, c = r | 0, f = r - c;
    for (let z = 0; z < 3; z++) img.data[k * 4 + z] = RAMP[c][z] + (RAMP[c + 1][z] - RAMP[c][z]) * f;
    img.data[k * 4 + 3] = 255 * Math.min(1, t * 1.6);
  }
  ctx.putImageData(img, 0, 0);
  hud.textContent = n < MAXN ? `Listening ${(n * .05).toFixed(2)} s` : "Listening 1.00 s";

  if (manual) for (const l of leaks) if (!l.dot && Math.abs(l.x - px) < fw * .4 && Math.abs(l.y - py) < fh * .42 && l.a > limit * 1.15 && n > 5) {
    found++; l.dot = document.createElement("i"); marks.append(l.dot); place(l); score();
  }
}
const take = e => { manual = true; box = stage.getBoundingClientRect(); aim(e.clientX - box.left, e.clientY - box.top); };
stage.addEventListener("pointermove", take); stage.addEventListener("pointerdown", take);
view.addEventListener("keydown", e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (d) { e.preventDefault(); manual = true; aim(tx + d[0] * 28, ty + d[1] * 28); }
});
new IntersectionObserver(([e]) => seen = e.isIntersecting).observe(stage);
addEventListener("resize", layout); layout(); px = tx; py = ty; requestAnimationFrame(frame);

