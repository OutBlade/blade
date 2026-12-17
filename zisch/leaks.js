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

// Leak positions inside each photo (0 to 1) and loudness, placed on real flanges
const SCENES = {
  wide: { ratio: 2000 / 1248, leaks: [[.685, .52, 1], [.58, .34, .5], [.375, .34, .5], [.805, .36, .17]] },
  tall: { ratio: 843 / 1498, leaks: [[.516, .46, 1], [.16, .34, .5], [.8, .36, .17]] }
};
const stage = $("#stage"), view = $("#view"), cv = $("#screen"), ctx = cv.getContext("2d"), marks = $("#marks"), tags = $("#tags");
const GW = 112, GH = 70, NW = 14, NH = 9, FOV = 63, LOUD = 52, dB = v => LOUD + 10 * Math.log10(v), NOISE = .2, MAXN = 20, calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
cv.width = GW; cv.height = GH;
const img = ctx.createImageData(GW, GH), val = new Float32Array(GW * GH), avg = new Float32Array(NW * NH);
let box, fw, fh, scene, all = [], leaks = [], px = 0, py = 0, tx = 0, ty = 0, n = 0, last = 0, read = 0, t0 = 0, seen = true, manual = false, found = 0;

function layout() {
  box = stage.getBoundingClientRect(); fw = view.offsetWidth; fh = view.offsetHeight;
  const key = matchMedia("(max-aspect-ratio:4/5)").matches ? "tall" : "wide", S = SCENES[key];
  if (key !== scene) { scene = key; found = 0; marks.innerHTML = ""; tags.innerHTML = ""; all = S.leaks.map(([u, v, a]) => { const tag = tags.appendChild(document.createElement("b")); tag.hidden = true; return { u, v, a, tag }; }); }
  const w = Math.max(box.width, box.height * S.ratio), h = w / S.ratio;              // same maths as object-fit: cover, kept to the right
  for (const l of all) { l.x = box.width - w + l.u * w; l.y = (box.height - h) * .3 + l.v * h; if (l.dot) place(l); }
  leaks = all.filter(l => l.x > 24 && l.x < box.width - 24 && l.y > 24);            // only count leaks that are on screen
  found = leaks.filter(l => l.dot).length;
  if (!manual) aim(leaks[0].x, leaks[0].y);
  score();
}
const place = l => l.dot.style.transform = `translate(${l.x}px,${l.y}px)`;
const keep = (p, size, room) => Math.max(size / 2 + 10, Math.min(room - size / 2 - 10, p));   // the view never leaves the picture
const aim = (x, y) => { tx = keep(x, fw, box.width); ty = Math.max(fh / 2 + 84, keep(y, fh, box.height)); };
const score = () => $("#score").textContent = !found ? `${leaks.length} leaks are hidden in this picture.` : found < leaks.length ? `${found} of ${leaks.length} found. Hold still for the quiet ones.` : `All ${found} found. The loudest is ${LOUD} dB.`;
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const RAMP = [[10, 2, 30], [96, 16, 110], [212, 44, 66], [255, 146, 14], [255, 248, 190]];

function frame(now) {
  requestAnimationFrame(frame);
  if (!seen || now - last < 40) return;
  last = now; t0 ||= now;
  if (!manual && !calm) { const s = (now - t0) / 1000; aim(leaks[0].x - fw * .1 + fw * .22 * Math.sin(s / 3), leaks[0].y - fh * .08 + fh * .12 * Math.sin(s / 2.1)); }
  const ox = px, oy = py; px += (tx - px) * .35; py += (ty - py) * .35;
  if (Math.hypot(px - ox, py - oy) > fw * .03) n = 0;                                // moved too fast: start listening again
  n = Math.min(MAXN, n + 1);
  for (let k = 0; k < avg.length; k++) avg[k] += (gauss() - avg[k]) / n;
  view.style.transform = `translate(${px - fw / 2}px,${py - fh / 2}px)`;

  const rad = FOV * Math.PI / 180 / fw, limit = 3 * NOISE / Math.sqrt(n);
  let peak = limit * 1.5;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = px + (i / (GW - 1) - .5) * fw, y = py + (j / (GH - 1) - .5) * fh, a = i / GW * (NW - 1), b = j / GH * (NH - 1), p = a | 0, q = b | 0, f = a - p, g = b - q, o = q * NW + p;
    let v = NOISE * ((avg[o] * (1 - f) + avg[o + 1] * f) * (1 - g) + (avg[o + NW] * (1 - f) + avg[o + NW + 1] * f) * g);
    for (const l of leaks) v += l.a * psf((x - l.x) * rad, (y - l.y) * rad);
    val[j * GW + i] = v; if (v > peak) peak = v;
  }
  const low = Math.max(limit * .9, peak * .13), span = Math.log(peak / low);          // colours follow dB, like the scale on the right
  for (let k = 0; k < val.length; k++) {
    const t = val[k] <= low ? 0 : Math.min(1, Math.log(val[k] / low) / span), r = t * 3.999, c = r | 0, f = r - c;
    for (let z = 0; z < 3; z++) img.data[k * 4 + z] = RAMP[c][z] + (RAMP[c + 1][z] - RAMP[c][z]) * f;
    img.data[k * 4 + 3] = 255 * Math.min(1, t * 1.6);
  }
  ctx.putImageData(img, 0, 0);
  const here = leaks.filter(l => {
    const x = l.x - px + fw / 2, y = l.y - py + fh / 2, on = x > 8 && x < fw - 8 && y > 46 && y < fh - 30 && l.a > limit * 1.15 && n > 2;
    if (on && l.tag.hidden) read = 0;
    l.tag.hidden = !on; l.dot?.classList.toggle("seen", on);
    if (on) { l.tag.style.transform = `translate(${x}px,${y}px)`; l.tag.classList.toggle("flip", x > fw - 130); }
    return on;
  });
  if (now - read > 200) {                                                            // numbers change five times a second, so they stay readable
    read = now;
    for (const l of here) l.tag.textContent = `${dB(l.a * (1 + gauss() * .05 / Math.sqrt(n))).toFixed(1)} dB`;
    const top = here.sort((a, b) => b.a - a.a)[0];
    $("#peak").textContent = top ? `Peak ${top.tag.textContent}` : n < 6 ? "Listening" : "No leak in view";
    $("#floor").textContent = `Noise ${dB(NOISE / Math.sqrt(n)).toFixed(0)} dB`;
    $("#time").textContent = `Listening ${(n * .05).toFixed(1)} s`;
    $("#hi").textContent = dB(peak).toFixed(0); $("#lo").textContent = dB(low).toFixed(0);
  }

  if (manual) for (const l of leaks) if (!l.dot && here.includes(l) && n > 5) {
    found++; l.dot = document.createElement("i"); l.dot.dataset.db = `${dB(l.a).toFixed(0)} dB`; marks.append(l.dot); place(l); score();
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

