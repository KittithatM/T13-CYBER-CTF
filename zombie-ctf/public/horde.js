// ใช้ร่วมกันในโหมดเว็บและโหมด Linux ต้องมี $, mode, stage ประกาศไว้ก่อน
// ---------- ฝูงซอมบี้: เข้าใกล้ขึ้นทุกด่าน และยืนตัวตรงเมื่อได้ยา ----------
const cv = $("#horde"), ctx = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion:reduce)");
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const walkers = Array.from({ length: 34 }, (_, i) => ({ x: rnd(), near: i % 2, size: .85 + rnd() * .3, pace: .5 + rnd() * .8, phase: rnd() * 6.28, lean: .7 + rnd() * .6, from: 1 + (i % 6 >> 1) }));
const towers = Array.from({ length: 26 }, () => ({ w: .03 + rnd() * .04, h: .12 + rnd() * .3, lit: rnd() }));
let sick = 1, zoom = 1, last = 0, W = 0, H = 0;
function person(x, y, h, t, w) {
  const s = sick * w.lean, step = Math.sin(t * w.pace * 2.2 + w.phase), sway = Math.sin(t * w.pace * 1.1 + w.phase) * .03 * s;
  const L = (a, b, c, d, k) => { ctx.lineWidth = h * k; ctx.beginPath(); ctx.moveTo(x + a * h, y - b * h); ctx.lineTo(x + c * h, y - d * h); ctx.stroke(); };
  const sx = .13 * s + sway, sy = .79 - .03 * s;
  L(0, .46, .1 * step, 0, .075); L(0, .46, -.1 * step * (1 - .5 * s) - .05 * s, 0, .075);          // ขา ข้างหนึ่งลาก
  L(0, .48, sx, sy - .04, .16);                                                                         // ลำตัว
  L(sx, sy, sx + .05 + .27 * s, sy - .34 + .3 * s + .03 * step, .055); L(sx, sy, sx - .04 + .27 * s, sy - .34 + .22 * s - .03 * step, .055); // แขน
  ctx.beginPath(); ctx.arc(x + (sx + .07 * s) * h, y - (sy + .12 - .02 * s) * h, h * .078, 0, 7); ctx.fill();
}
function draw(ms) {
  if (mode === "3d") { if (!still.matches) setTimeout(() => requestAnimationFrame(draw), 400); return; }
  const t = still.matches ? 3 : ms / 1000, cured = document.body.classList.contains("cured"), ground = H - 18, u = Math.min(1, W / 900 + .35);
  const dt = Math.min((ms - last) / 1000, 2), ease = (sec) => still.matches ? 1 : 1 - Math.exp(-dt / sec); last = ms;
  sick += ((cured ? 0 : 1) - sick) * ease(1.3);
  const zGoal = [1, 1, 1.22, 1.45][Math.min(stage, 3)]; zoom += (zGoal - zoom) * ease(.8);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = cured ? "#fff1cf" : "#e07a4a"; ctx.beginPath(); ctx.arc(W * .76, H - 165, 96 * u, 0, 7); ctx.fill(); // ดวงจันทร์
  let bx = 0; for (const b of towers) { // เมือง
    const w = b.w * Math.max(W, 700), h = b.h * 250; ctx.fillStyle = "#5c2018"; ctx.fillRect(bx, ground - h, w + 1, h);
    if (b.lit > .72 || cured) { ctx.fillStyle = "#ffc873"; ctx.globalAlpha = still.matches || cured ? .8 : Math.sin(t * 7 * b.lit) > -.9 ? .75 : .15; ctx.fillRect(bx + w * .35, ground - h + 14, 6, 8); ctx.globalAlpha = 1; }
    bx += w;
  }
  ctx.lineCap = "round";
  for (const near of [0, 1]) {
    ctx.fillStyle = ctx.strokeStyle = near ? "#120a09" : "#36130f";
    for (const w of walkers) if (w.near === near && w.from <= stage) {
      const h = (near ? 118 : 74) * w.size * zoom * u, span = W + 160;
      person(((w.x * span + (still.matches ? 0 : t * w.pace * (near ? 9 : 5))) % span) - 80, near ? H + 4 : ground, h, t, w);
    }
    if (!near) { ctx.fillStyle = "#1d0f0d"; ctx.fillRect(0, ground - 2, W, 22); }
  }
  if (!still.matches) requestAnimationFrame(draw);
}
function fit() { const d = Math.min(devicePixelRatio || 1, 2); W = cv.offsetWidth; H = cv.offsetHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); if (still.matches) draw(0); }
addEventListener("resize", fit); fit(); if (!still.matches) requestAnimationFrame(draw);
