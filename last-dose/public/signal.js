// ด่าน 1: หมุนหาคลื่นเพื่อรับข้อความ แล้วใช้เครื่องถอดรหัส 4 ขั้น
import * as audio from "./audio.js";
import { $, OFFLINE, call, isStill, reveal } from "./main.js";

// ---------- เครื่องรับวิทยุ ----------

const TARGET = 27.0, JUNK = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghkmnpqrstuvwxyz23456789+/=#%&?";
const dial = $("#dial"), receiver = $("#receiver"), canvas = $("#scope"), c = canvas.getContext("2d");
const blob = $("#voice .blob").textContent;
let clarity = 0, locked = false, touched = false;

const garbled = () => [...blob.slice(0, 700)].map(ch => Math.random() < clarity * 0.7 ? ch : JUNK[Math.floor(Math.random() * JUNK.length)]).join("");

function tune() {
  const f = Number(dial.value), off = Math.abs(f - TARGET);
  $("#freq").textContent = f.toFixed(1);
  dial.setAttribute("aria-valuetext", `${f.toFixed(1)} MHz${off < 0.05 ? " รับข้อความได้" : ""}`);
  clarity = off < 0.05 ? 1 : Math.max(0, 0.75 - off * 0.8);
  if (clarity === 1 && !locked) {
    audio.good();
    sessionStorage.setItem("tuned", "1");
    setTimeout(audio.radioOff, 2500);
  }
  locked = clarity === 1;
  receiver.classList.toggle("locked", locked);
  if (!locked) $("#garble").textContent = garbled();
  if (!locked || touched) audio.radio(clarity);
}
dial.addEventListener("input", () => { touched = true; tune(); });
if (sessionStorage.getItem("tuned")) dial.value = TARGET;   // เคยหาเจอแล้ว ไม่ต้องหาใหม่
tune();
setInterval(() => { if (!locked && !isStill()) $("#garble").textContent = garbled(); }, 140);

$("#copy").addEventListener("click", async e => {
  try {
    await navigator.clipboard.writeText(blob);
    e.target.textContent = "คัดลอกแล้ว";
  } catch {                                                 // เปิดผ่าน LAN แบบ http เบราว์เซอร์ไม่ให้ใช้คลิปบอร์ด
    getSelection().selectAllChildren($("#voice .blob"));
    e.target.textContent = "เลือกข้อความให้แล้ว กด Ctrl+C";
  }
});

function scope(t) {
  const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight;
  c.strokeStyle = "rgba(174,187,177,.16)"; c.lineWidth = 1;
  for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  for (let y = h / 2 % 32; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.strokeStyle = locked ? "#ece6d3" : "#e2675a"; c.lineWidth = 2; c.lineJoin = "round"; c.beginPath();
  for (let x = 0; x <= w; x += 3) {
    const talk = Math.sin(x * 0.05 + t / 160) * Math.sin(x * 0.013 - t / 420) * Math.sin(x * 0.21 + t / 90);
    const y = h / 2 + (talk * clarity + (Math.random() - 0.5) * (1 - clarity) * 1.5) * h * 0.42;
    if (x) c.lineTo(x, y); else c.moveTo(x, y);
  }
  c.stroke();
}
let last = 0;
requestAnimationFrame(function frame(t) {
  requestAnimationFrame(frame);
  if (t - last > (isStill() ? 1000 : 45)) { last = t; scope(isStill() ? 0 : t); }
});

// ---------- เครื่องถอดรหัส ----------

function modPow(base, exp, m) {
  let result = 1n;
  for (base %= m; exp > 0n; exp >>= 1n) {
    if (exp & 1n) result = result * base % m;
    base = base * base % m;
  }
  return result;
}

/** ผูกฟอร์มกับงานหนึ่งขั้น: run คืนข้อความผลลัพธ์ หรือโยน Error พร้อมเหตุผล */
function step(id, run) {
  const form = $(id), out = $("output", form), button = $("button", form);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    out.className = out.className.replace(" error", "");
    out.revealing = null;
    button.disabled = true;
    try {
      await run(Object.fromEntries(new FormData(form)), out);
      form.parentElement.classList.add("done");
      audio.good();
    } catch (err) {
      out.className += " error";
      out.textContent = err.message;
      audio.wrong();
    }
    button.disabled = false;
  });
}
function numbers(fields) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => {
    if (!/^\s*\d{1,15}\s*$/.test(v)) throw new Error(`${k} ต้องเป็นเลขฐานสิบ`);
    return [k, Number(v)];
  }));
}

step("#outer", async ({ blob: text }, out) => {
  let plain;
  try {
    plain = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(text.replace(/\s/g, "")), ch => ch.charCodeAt(0)));
  } catch { throw new Error("ข้อความนี้ไม่ใช่ Base64 ที่สมบูรณ์"); }
  if (!plain) throw new Error("วางข้อความที่รับได้ลงในช่องก่อน");
  reveal(out, plain);
});

step("#search", async (fields, out) => {
  const { p, g, A } = numbers(fields);
  if (p < 3 || p >= 94906265) throw new Error("p ต้องอยู่ระหว่าง 3 ถึง 94,906,264");   // g*x ต้องไม่เกิน 2^53
  for (let x = 1 % p, a = 0; a < p;) {
    const stop = Math.min(p, a + 700_000);
    for (; a < stop; a++, x = x * g % p) if (x === A) {
      out.textContent = `a = ${a}`;
      return;
    }
    out.textContent = `กำลังลอง ${a.toLocaleString("en")}`;
    await new Promise(requestAnimationFrame);
  }
  throw new Error("ลองครบแล้วไม่พบ ตรวจ p, g, A อีกครั้ง");
});

step("#shared", async (fields, out) => {
  const { B, a, p } = numbers(fields);
  if (p < 2) throw new Error("p ต้องมากกว่า 1");
  out.textContent = `S = ${modPow(BigInt(B), BigInt(a), BigInt(p))}`;
});

step("#inner", async ({ S }, out) => {
  let r;
  try { r = await call("POST", "/tools/open", JSON.stringify({ S })); } catch { throw new Error(OFFLINE); }
  if (!r.ok) throw new Error(r.data.error);
  reveal(out, r.data.result);
  $("#onward").hidden = false;
});
