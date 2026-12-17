"use strict";
const CONTACT = "uuwwd@student.kit.edu";
const $ = s => document.querySelector(s);

// ---------- waiting list: opens a ready-written email, nothing is stored on the site ----------
$("#form").addEventListener("submit", e => {
  e.preventDefault();
  const d = new FormData(e.target), lines = ["Please add me to the BLADE waiting list.", ""];
  const add = (label, v) => v && lines.push(`${label}: ${v}`);
  add("Product", d.getAll("product").join(", ")); add("I would use it for", d.get("use")); add("Would buy at the planned price", d.get("price"));
  const a = document.createElement("a"); a.href = `mailto:${CONTACT}`; a.textContent = CONTACT;
  $("#result").replaceChildren("Now press send in your email app. Nothing opened? Write to ", a, ".");
  location.href = `mailto:${CONTACT}?subject=${encodeURIComponent("BLADE waiting list")}&body=${encodeURIComponent(lines.join("\r\n"))}`;
});
