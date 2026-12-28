// ส่วนที่ทุกหน้าใช้ร่วมกัน: ผนัง, ไฟฉาย, เส้นเลือด, การติดเชื้อ, เสียง และกล่องเครื่องมือ
import * as audio from "./audio.js";
import * as horde from "./horde.js";

export const $ = (s, el = document) => el.querySelector(s);
const body = document.body;

// ---------- เปิด/ปิดภาพเคลื่อนไหวและเสียง ----------

const systemStill = matchMedia("(prefers-reduced-motion: reduce)");
let motion = localStorage.getItem("motion") ?? (systemStill.matches ? "off" : "on");
export const isStill = () => motion === "off";

function showSettings() {
  body.classList.toggle("still", isStill());
  $("#sound").textContent = `เสียง: ${audio.enabled ? "เปิด" : "ปิด"}`;
  $("#sound").setAttribute("aria-pressed", audio.enabled);
  $("#motion").textContent = `ภาพเคลื่อนไหว: ${isStill() ? "ปิด" : "เปิด"}`;
  $("#motion").setAttribute("aria-pressed", !isStill());
}
$("#sound").addEventListener("click", () => { audio.setEnabled(!audio.enabled); showSettings(); });
$("#motion").addEventListener("click", () => {
  motion = isStill() ? "on" : "off";
  localStorage.setItem("motion", motion);
  showSettings();
});
showSettings();
audio.resume();
for (const type of ["pointerdown", "keydown"]) addEventListener(type, audio.resume, { passive: true });

// ---------- ผนังกระเบื้องโรงพยาบาล ----------

function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const range = (rnd, a, b) => a + rnd() * (b - a);

function drawWall() {
  const canvas = $("#wall"), w = canvas.width = innerWidth, h = canvas.height = innerHeight;
  const c = canvas.getContext("2d"), rnd = random(2702), size = 84;
  c.fillStyle = "#141b19";
  c.fillRect(0, 0, w, h);
  for (let y = 0, row = 0; y < h; y += size, row++) for (let x = 0; x < w; x += size) {
    const light = 25 + rnd() * 5;
    if (rnd() < 0.035) {                                   // กระเบื้องหลุด เห็นปูน
      c.fillStyle = `hsl(35 9% ${15 + rnd() * 5}%)`;
      c.fillRect(x + 1, y + 1, size - 2, size - 2);
      continue;
    }
    c.fillStyle = `hsl(${range(rnd, 158, 172)} 15% ${row % 7 === 3 ? light - 8 : light}%)`;
    c.fillRect(x + 1.5, y + 1.5, size - 3, size - 3);
    c.fillStyle = "rgba(255,255,255,.045)";
    c.fillRect(x + 1.5, y + 1.5, size - 3, 3);
    if (rnd() < 0.1) {                                     // รอยร้าว
      c.strokeStyle = "rgba(8,12,11,.75)"; c.lineWidth = 1.3; c.beginPath();
      let px = x + rnd() * size, py = y + 2, angle = range(rnd, 0.3, 2.8);
      c.moveTo(px, py);
      for (let i = 0; i < 7; i++) { angle += range(rnd, -0.5, 0.5); px += Math.cos(angle) * 13; py += Math.abs(Math.sin(angle)) * 13; c.lineTo(px, py); }
      c.stroke();
    }
  }
  for (let i = 0; i < w / 55; i++) {                       // คราบน้ำและเลือดไหลย้อย
    const x = rnd() * w, y = rnd() * h * 0.5, len = range(rnd, 80, 420), blood = rnd() < 0.3, wide = range(rnd, 3, blood ? 9 : 26);
    const g = c.createLinearGradient(0, y, 0, y + len), rgb = blood ? "84,14,16" : "12,16,12";
    g.addColorStop(0, `rgba(${rgb},${blood ? 0.8 : 0.4})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x, y, wide, len);
  }
}
drawWall();

// ---------- ไฟฉาย: แสงตามเมาส์ เผยข้อความที่ขีดไว้บนผนัง ----------

const torch = { x: innerWidth * 0.5, y: innerHeight * 0.35, tx: innerWidth * 0.62, ty: innerHeight * 0.3, active: false };
addEventListener("pointermove", e => { torch.tx = e.clientX; torch.ty = e.clientY; torch.active = true; }, { passive: true });
document.addEventListener("pointerleave", () => { torch.active = false; });
function moveTorch(t) {
  if (!torch.active && !isStill()) {                      // ไม่มีเมาส์ (เช่น มือถือ): ไฟส่ายเอง
    torch.tx = innerWidth * (0.5 + 0.42 * Math.sin(t / 3700));
    torch.ty = innerHeight * (0.45 + 0.38 * Math.sin(t / 2500 + 1));
  }
  torch.x += (torch.tx - torch.x) * 0.14;
  torch.y += (torch.ty - torch.y) * 0.14;
  const dark = $("#dark");
  dark.style.setProperty("--x", `${torch.x.toFixed(1)}px`);
  dark.style.setProperty("--y", `${torch.y.toFixed(1)}px`);
}
requestAnimationFrame(function loop(t) { moveTorch(t); requestAnimationFrame(loop); });

// ไฟเพดานกะพริบเป็นครั้งคราว (ช้ากว่า 3 ครั้งต่อวินาที เพื่อความปลอดภัยของผู้ไวต่อแสง)
(function flickerLater() {
  setTimeout(() => {
    if (!isStill() && !body.classList.contains("final")) {
      body.classList.add("flicker");
      audio.flicker();
      setTimeout(() => body.classList.remove("flicker"), 900);
    }
    flickerLater();
  }, 9000 + Math.random() * 14000);
})();

// ---------- การติดเชื้อ + เส้นเลือดที่ลามเข้ามาจากขอบจอ ----------

const info = body.dataset, playing = "elapsed" in info, loadedAt = performance.now();
const cured = body.classList.contains("dawn"), clean = cured || body.classList.contains("lost");
let segments = [], drawn = -1;
let shown = Number(sessionStorage.getItem("infection") ?? 0);   // ค่าที่กำลังแสดง ไล่ตามค่าจริงให้เห็นการลาม

function infection() {
  if (!playing) return { level: 0.4, seconds: 0 };
  const seconds = Number(info.elapsed) + (info.stopped === "1" ? 0 : (performance.now() - loadedAt) / 1000);
  return { level: Math.min(1, seconds / Number(info.limit)), seconds };
}

function growVeins() {
  const w = innerWidth, h = innerHeight, rnd = random(27), reach = Math.max(120, Math.min(w, h) * 0.42);
  segments = [];
  const branch = (x, y, angle, width, birth, travelled) => {
    while (travelled < reach && width > 0.5) {
      const step = range(rnd, 7, 16);
      angle += range(rnd, -0.38, 0.38);
      const nx = x + Math.cos(angle) * step, ny = y + Math.sin(angle) * step;
      travelled += step;
      segments.push([x, y, nx, ny, width, birth + travelled / reach * 0.75]);
      x = nx; y = ny; width *= 0.965;
      if (rnd() < 0.14) branch(x, y, angle + (rnd() < 0.5 ? -1 : 1) * range(rnd, 0.5, 1.1), width * 0.7, birth, travelled);
    }
  };
  for (let i = 0; i < (w + h) / 75; i++) {
    let t = rnd() * 2 * (w + h), from;
    if (t < w) from = [t, 0, Math.PI / 2];
    else if ((t -= w) < w) from = [t, h, -Math.PI / 2];
    else if ((t -= w) < h) from = [0, t, 0];
    else from = [w, t - h, Math.PI];
    branch(...from, range(rnd, 3, 7), rnd() * 0.35, 0);
  }
  drawn = -1;
}

function drawVeins(level) {
  const canvas = $("#veins"), dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  c.lineCap = "round";
  c.strokeStyle = "rgba(120, 20, 32, 0.55)";
  for (const [x, y, nx, ny, width, birth] of segments) {
    if (birth > level) continue;
    c.lineWidth = width * Math.min(1, 0.4 + (level - birth) * 3);
    c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
  }
}

function spread() {
  const goal = clean ? 0 : infection().level;
  shown = isStill() ? goal : shown + Math.sign(goal - shown) * Math.min(Math.abs(goal - shown), 0.006);
  if (Math.abs(shown - drawn) > 0.004 || (shown === goal && drawn !== goal && Math.abs(goal - drawn) > 0.002)) { drawVeins(shown); drawn = shown; }
}
function tick() {
  if (!playing) return;
  const { level: raw, seconds } = infection(), level = cured ? 0 : raw;
  // หมดเวลา: ให้เซิร์ฟเวอร์ตัดสินแล้วพาไปฉากระเบิด
  if (info.stopped !== "1" && seconds > Number(info.limit) + 0.5) { location.href = "/lost"; return; }
  sessionStorage.setItem("infection", level);
  $("#level").textContent = `${Math.floor(level * 100)}%`;
  $("#fill").style.width = `${level * 100}%`;
  const left = Math.max(0, Number(info.limit) - Math.floor(seconds)), pad = n => String(n).padStart(2, "0");
  $("#clock").textContent = `${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`;
  const last = info.stopped !== "1" && left <= 600;
  if (last && left % 30 === 0) audio.siren();
  body.classList.toggle("urgent", last);
  body.classList.toggle("sick", level >= 0.6 && info.stopped !== "1");
}
growVeins(); spread(); tick();
setInterval(spread, 50);
setInterval(tick, 1000);
let resizing;
addEventListener("resize", () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => { drawWall(); growVeins(); spread(); }, 120);
});

// หัวใจ: ยิ่งติดเชื้อยิ่งเร็ว ทั้งเสียงและจังหวะเต้นของเส้นเลือด
(function beat() {
  const { level } = infection();
  if (!clean) {
    if (playing) audio.heartbeat();
    if (!isStill()) $("#veins").animate([{ opacity: 0.72 }, { opacity: 1, offset: 0.12 }, { opacity: 0.8, offset: 0.3 }, { opacity: 0.95, offset: 0.4 }, { opacity: 0.72 }], 800);
  }
  setTimeout(beat, 60000 / (52 + level * 75));
})();

// ภาพหลอน: หัวเรื่องเปลี่ยนเป็นความคิดของเชื้อชั่วพริบตา
const THOUGHTS = ["หิว", "หิวเหลือเกิน", "อย่ารักษาเรา", "มาอยู่ด้วยกัน"];
(function hallucinate() {
  setTimeout(() => {
    const h1 = $("h1");
    if (playing && h1 && !isStill() && info.stopped !== "1" && infection().level > 0.35) {
      h1.dataset.thought = THOUGHTS[Math.floor(Math.random() * THOUGHTS.length)];
      audio.groan();
      setTimeout(() => delete h1.dataset.thought, 420);
    }
    hallucinate();
  }, 11000 + Math.random() * 12000);
})();

// ---------- ผู้ติดเชื้อหลังกระจก ----------

horde.start(isStill);
if (info.flash === "bad") { audio.wrong(); horde.alert(2); }
if (info.flash === "good") audio.good();
addEventListener("keydown", e => {                        // เสียงพิมพ์ดึงความสนใจทีละนิด
  if (e.target.matches("input, textarea")) { audio.key(); horde.stir(0.05); }
});

// ---------- เรียกเซิร์ฟเวอร์ ----------

export const OFFLINE = "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจว่ายังเปิดอยู่แล้วลองใหม่";
export async function call(method, path, payload) {
  const opts = { method, headers: {} };
  if (payload !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = payload; }
  const res = await fetch(path, opts), text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { error: `เซิร์ฟเวอร์ไม่รับคำสั่งนี้ (${res.status})` }; }
  return { ok: res.ok, status: res.status, data };
}

/** ข้อความค่อย ๆ ถอดรหัสจากอักขระมั่วเป็นของจริง */
export function reveal(el, text) {
  if (isStill()) { el.textContent = text; return; }
  const start = performance.now(), junk = "0123456789abcdef";
  const run = (el.revealing = {});
  (function frame() {
    if (el.revealing !== run) return;
    const n = Math.floor((performance.now() - start) / 1500 * text.length);
    el.textContent = text.slice(0, n) + text.slice(n, n + 160).replace(/\S/g, () => junk[Math.floor(Math.random() * 16)]);
    if (n < text.length) requestAnimationFrame(frame);
    else el.textContent = text;
  })();
}

// เริ่มใหม่ต้องกดสองครั้ง กันพลาด
$("#reset")?.addEventListener("submit", e => {
  const b = $("button", e.target);
  if (b.dataset.sure) { sessionStorage.clear(); return; }
  e.preventDefault();
  b.dataset.sure = "1";
  b.textContent = "กดอีกครั้งเพื่อล้างความคืบหน้าทั้งหมด";
});
