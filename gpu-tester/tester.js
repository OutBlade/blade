"use strict";
// Plays the GT-1 desk test from its manual: check the 12 V rail, refuse a short, then switch on with a current limit.
// Resistances and currents are examples.
const CARDS = { ok: { ohm: 220, amp: .84 }, short: { ohm: .8 }, over: { ohm: 160, amp: 6.4 }, dead: { ohm: 900, amp: 0 } };
const LIMITS = [.5, 1, 2, 5, 10];
const lcd = $("#lcd"), g = $("#graph").getContext("2d"), say = t => $("#say").textContent = t;
let lim = 2, state = "off", t = 0, amps = 0, wh = [], run = 0;
const card = () => CARDS[document.querySelector("[name=card]:checked").value];
const name = () => document.querySelector("[name=card]:checked").value;

function show(mode, big, cls = "", low = ["", ""]) {
  lcd.className = cls; $("#mode").textContent = mode; $("#big").textContent = big; $("#lim").textContent = `LIMIT ${LIMITS[lim]} A`;
  $("#volt").textContent = low[0]; $("#watt").textContent = low[1]; bar();
  lcd.setAttribute("aria-label", `Screen: ${mode} ${big}. Limit ${LIMITS[lim]} amps. Press to change the limit.`);
}
function bar() {                                             // bar's full scale is the chosen limit; history behind it
  g.clearRect(0, 0, 440, 90); if (state !== "on") return;
  g.fillStyle = "#2d2d30"; g.fillRect(0, 66, 440, 16); g.fillStyle = "#ff920e"; g.fillRect(0, 66, 440 * Math.min(1, amps / LIMITS[lim]), 16);
  g.strokeStyle = "#b4b4b2"; g.lineWidth = 3; g.beginPath(); wh.forEach((a, i) => g.lineTo(i * 5, 54 - 48 * Math.min(1, a / LIMITS[lim]))); g.stroke();
}
function off(text) { clearInterval(run); state = "off"; amps = 0; show("OFF", "0.00 A", "", ["0.00 V", "0.0 W"]); say(text || "The output is off."); }
function stop(mode, big, text) { clearInterval(run); state = "msg"; amps = 0; show(mode, big, "msg bad", ["Output off", ""]); say(text); }

function press() {
  if (state !== "off") return off();
  const c = card(), L = LIMITS[lim]; state = "check"; show("CHECK", "Measuring", "msg"); say("Measuring the card’s 12 V rail. No power yet."); t = 0; wh = []; clearInterval(run);
  run = setInterval(() => {
    t++;
    if (t === 8) {
      if (c.ohm < 10) return stop("REFUSED", `12V SHORT ${c.ohm} Ω`, "Short circuit found. The card never got power, so nothing burned.");
      show("CHECK", `Rail OK ${c.ohm} Ω`, "msg");
    }
    if (t < 17) return;
    state = "on"; const k = t - 17;
    amps = c.amp ? Math.max(0, c.amp * (1 - Math.exp(-k / 2.5)) + (Math.random() - .5) * .03) : 0;
    if (amps > L) return stop("TRIP", `TRIP > ${L} A`, name() === "ok" ? `This card needs about ${c.amp} A to start, so ${L} A is too low. Tap the screen to raise the limit.` : "The card draws too much. GT-1 has already switched it off.");
    wh.push(amps); if (wh.length > 88) wh.shift();
    const v = 12.02 - amps * .006;
    show("ON", `${amps.toFixed(2)} A`, "on", [`${v.toFixed(2)} V`, `${(v * amps).toFixed(1)} W`]);
    if (k === 12) say({ ok: "Steady current. The card starts normally.", over: `The fault stays below ${L} A, so nothing trips and the broken part heats up. That’s why you start at 2 A.`, dead: "No current. The card doesn’t start. Check the riser, the card’s fuse and the power adapter." }[name()]);
  }, 100);
}
$("#key").addEventListener("click", press);
lcd.addEventListener("click", () => { lim = (lim + 1) % LIMITS.length; off(`Limit set to ${LIMITS[lim]} A. Press the red key to test.`); });
document.querySelectorAll("[name=card]").forEach(r => r.addEventListener("change", () => off("New card connected. Press the red key to test.")));
off("Start with 2 A. Most cards need less than that to wake up.");
