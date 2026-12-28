// เงาผู้ติดเชื้อหลังกระจกฝ้า วาดสดบน canvas ทุกตัวหันตามเมาส์ และเข้ามาใกล้เมื่อมีเสียงดัง
import * as audio from "./audio.js";

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join()})`;
const hordes = [];

function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

class Horde {
  constructor(canvas) {
    const d = canvas.dataset, rnd = random(Number(d.seed || 5) * 7919);
    this.canvas = canvas;
    this.close = "close" in d;
    this.mood = d.mood;          // undefined | cured (หายป่วย) | ash (หลังระเบิดลง)
    this.noise = 0;              // 0..1 ความตื่นตัวจากเสียง
    this.cure = 0;               // 0..1 หายป่วย
    this.visible = true;
    this.look = null;
    const n = Number(d.horde);
    this.people = Array.from({ length: n }, (_, i) => ({
      x: (i + rnd() * 0.7) / n * 1.2 - 0.1,
      depth: this.close ? 0.75 + rnd() * 0.25 : 0.25 + (i % 3) * 0.3 + rnd() * 0.12,
      dir: rnd() < 0.5 ? -1 : 1, pace: 0.6 + rnd() * 0.5, phase: rnd() * 9,
      lean: 0.18 + rnd() * 0.3, tilt: (rnd() - 0.5) * 1.1, reach: rnd() < 0.55 ? 0.7 + rnd() * 0.5 : 0.1,
      limp: 0.25 + rnd() * 0.5, build: 0.85 + rnd() * 0.35, coat: rnd() < 0.4, hair: rnd(), blink: rnd() * 5,
    })).sort((a, b) => a.depth - b.depth);
    new ResizeObserver(() => { this.resize(); this.draw(0); }).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    this.resize();
  }

  resize() {
    // ความละเอียดครึ่งเดียวพอ เพราะภาพถูกเบลอเป็นกระจกฝ้าอยู่แล้ว
    this.w = this.canvas.width = Math.max(1, Math.round(this.canvas.clientWidth * 0.6));
    this.h = this.canvas.height = Math.max(1, Math.round(this.canvas.clientHeight * 0.6));
  }

  draw(dt) {
    const c = this.canvas.getContext("2d"), { w, h } = this;
    this.noise = Math.max(0, this.noise - dt * 0.09);
    if (this.mood === "cured") this.cure = Math.min(1, this.cure + dt * 0.16);
    const dark = this.mood === "ash", k = this.cure;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, dark ? "#3a1a0e" : mix([196, 209, 180], [255, 214, 150], k));
    sky.addColorStop(1, dark ? "#c4571f" : mix([72, 94, 80], [226, 142, 96], k));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    if (!dark) {
      const glow = c.createRadialGradient(w * 0.5, h * (0.1 + 0.4 * k), 0, w * 0.5, h * 0.3, w * 0.55);
      glow.addColorStop(0, "rgba(255,250,220,.7)"); glow.addColorStop(1, "rgba(255,250,220,0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    }
    if (!dark) for (const p of this.people) this.person(c, p, dt);
    else for (const p of this.people) {                    // เถ้าถ่านปลิวขึ้น
      p.blink += dt;
      for (let i = 0; i < 6; i++) {
        const y = 1 - ((p.blink * p.pace * 0.09 + i / 6 + p.x) % 1);
        c.fillStyle = `rgba(255,${150 + i * 15},80,${y * 0.9})`;
        c.fillRect((p.x + Math.sin(p.blink + i * 2) * 0.03 + i * 0.05) % 1 * w, y * h, 2 + i % 3, 2 + i % 3);
      }
    }
  }

  person(c, p, dt) {
    const { w, h, noise, cure } = this;
    const depth = Math.min(1, p.depth + noise * 0.35);
    const s = h * (this.close ? 1.35 * p.build : Math.min(1.1, (0.62 + depth * 0.5) * p.build));
    // เดินไปหาแสงไฟฉายของผู้เล่นเมื่ออยู่ใกล้ ไม่อย่างนั้นก็เดินวนไปเรื่อย ๆ
    if (this.look !== null && Math.abs(this.look - p.x) > 0.06 && Math.abs(this.look - p.x) < 0.45) p.dir = Math.sign(this.look - p.x);
    const speed = p.pace * (0.016 + noise * 0.05) * (this.close ? 0.7 : 1);
    p.phase += dt * p.pace * (2.1 + noise * 3.5);
    p.x += p.dir * speed * dt * (1 + 0.8 * Math.sin(p.phase));
    if (p.x > 1.12) p.dir = -1;
    if (p.x < -0.12) p.dir = 1;

    const sick = 1 - cure, d = p.dir;
    const x = p.x * w, ground = h * (this.close ? 1.5 : 1.02 + depth * 0.12);
    const bob = Math.abs(Math.sin(p.phase)) * s * 0.018;
    const lean = d * (p.lean * sick + 0.03) + Math.sin(p.phase * 0.5) * 0.06 * sick;
    const hip = [x, ground - s * 0.47 + bob];
    const at = ([px, py], angle, len) => [px + Math.sin(angle) * len, py - Math.cos(angle) * len];
    const neck = at(hip, lean, s * 0.33);

    c.strokeStyle = c.fillStyle = mix([98, 118, 100], mixTo(cure), depth);
    c.lineCap = c.lineJoin = "round";
    const limb = (from, a1, l1, a2, l2, thick) => {
      const joint = at(from, a1, l1), end = at(joint, a2, l2);
      c.lineWidth = thick; c.beginPath(); c.moveTo(...from); c.lineTo(...joint); c.stroke();
      c.lineWidth = thick * 0.72; c.beginPath(); c.moveTo(...joint); c.lineTo(...end); c.stroke();
      return end;
    };
    // ขา: ข้างหนึ่งก้าว อีกข้างลาก
    for (const side of [0, 1]) {
      const swing = Math.sin(p.phase + side * Math.PI) * 0.42 * (side ? lerp(1, p.limp, sick) : 1);
      const thigh = Math.PI - d * swing, knee = Math.max(0, -swing) * 0.9 + 0.08;
      const foot = limb(hip, thigh, s * 0.23, thigh + d * knee, s * 0.23, s * 0.075);
      c.lineWidth = s * 0.045; c.beginPath(); c.moveTo(...foot); c.lineTo(foot[0] + d * s * 0.06, foot[1] + s * 0.005); c.stroke();
    }
    // ลำตัว ชายเสื้อขาด
    const nx = Math.cos(lean), ny = Math.sin(lean), hem = p.coat ? s * 0.17 : s * 0.03;
    c.beginPath();
    c.moveTo(neck[0] - nx * s * 0.1, neck[1] - ny * s * 0.1 + s * 0.03);
    c.quadraticCurveTo(neck[0], neck[1] - s * 0.03, neck[0] + nx * s * 0.1, neck[1] + ny * s * 0.1 + s * 0.03);
    c.lineTo(hip[0] + s * 0.08, hip[1]);
    for (let i = 0; i <= 6; i++) c.lineTo(hip[0] + s * (0.085 - i * 0.0285), hip[1] + hem + (i % 2) * s * 0.035 * sick * (0.6 + p.hair));
    c.lineTo(hip[0] - s * 0.08, hip[1]);
    c.fill();
    // แขน: ยื่นไปข้างหน้าหรือห้อย
    for (const side of [-1, 1]) {
      const shoulder = [neck[0] + nx * side * s * 0.085, neck[1] + s * 0.045];
      const swing = Math.sin(p.phase * 0.9 + side) * 0.14;
      const up = Math.PI - d * lerp(0.1 + side * swing * 2, p.reach * (1 + noise * 0.6) + swing, sick);
      const hand = limb(shoulder, up, s * 0.16, up - d * lerp(0.15, 0.35 + swing, sick), s * 0.15, s * 0.05);
      c.lineWidth = s * 0.012;
      for (let f = -1; f <= 1; f++) {
        const tip = at(hand, up - d * 0.4 + f * 0.4, s * 0.05);
        c.beginPath(); c.moveTo(...hand); c.lineTo(...tip); c.stroke();
      }
    }
    // หัวเอียง
    const tilt = lean + p.tilt * sick + Math.sin(p.phase * 0.7) * 0.12 * sick;
    c.lineWidth = s * 0.055; c.beginPath(); c.moveTo(neck[0], neck[1] + s * 0.02);
    const head = at(neck, tilt, s * 0.085);
    c.lineTo(...head); c.stroke();
    c.save();
    c.translate(...head); c.rotate(tilt);
    c.beginPath(); c.ellipse(0, 0, s * 0.052, s * 0.068, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(d * s * 0.018, s * (0.045 + 0.018 * sick), s * 0.032, s * 0.03, 0, 0, 7); c.fill(); // กรามค้าง
    if (p.hair > 0.55) { c.beginPath(); c.ellipse(-d * s * 0.03, s * 0.02, s * 0.045, s * 0.1, 0, 0, 7); c.fill(); }
    c.restore();
  }
}
const mixTo = cure => [18, 24, 21].map((v, i) => Math.round(lerp(v, [74, 40, 30][i], cure)));

/** รอยมือเลือดหนึ่งรอยบนกระจก */
function handprint(box, instant) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  const add = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  };
  svg.setAttribute("viewBox", "0 0 100 190");
  add("ellipse", { cx: 50, cy: 74, rx: 21, ry: 23 });
  for (const [x, y, r, ry] of [[24, 62, -58, 15], [33, 34, -16, 19], [47, 27, -4, 21], [61, 30, 8, 20], [74, 41, 22, 16]])
    add("ellipse", { cx: x, cy: y, rx: 6.5, ry, transform: `rotate(${r} ${x} ${y})` });
  for (const [x, len] of [[38, 40 + Math.random() * 50], [52, 20 + Math.random() * 40], [63, 50 + Math.random() * 40]])
    add("path", { class: "drip", d: `M${x} 84v${len}`, pathLength: 1 });
  svg.style.cssText = `left:${8 + Math.random() * 74}%;top:${10 + Math.random() * 45}%;--turn:${(Math.random() - 0.5) * 60}deg`;
  svg.classList.toggle("instant", Boolean(instant));
  box.append(svg);
  while (box.children.length > 7) box.firstChild.remove();
}

/** มีเสียงดัง: ทุกตัวเข้ามาใกล้ แล้วทุบกระจก */
export function alert(times = 1) {
  for (const h of hordes) h.noise = Math.min(1, h.noise + 0.5);
  const boxes = document.querySelectorAll(".prints");
  if (!boxes.length) return;
  for (let i = 0; i < times; i++) setTimeout(() => {
    audio.bang();
    const box = boxes[Math.floor(Math.random() * boxes.length)];
    handprint(box);
    if (!document.body.classList.contains("still"))
      box.parentElement.animate([{ transform: "translate(4px,-3px)" }, { transform: "translate(-3px,2px)" }, { transform: "none" }], 180);
  }, 350 + i * 420);
}
export function oldPrints(n) {
  for (const box of document.querySelectorAll(".prints")) for (let i = 0; i < n; i++) handprint(box, true);
}
export const stir = amount => { for (const h of hordes) h.noise = Math.min(1, h.noise + amount); };

export function start(isStill) {
  for (const canvas of document.querySelectorAll("canvas[data-horde]")) hordes.push(new Horde(canvas));
  if (!hordes.length) return;
  addEventListener("pointermove", e => {
    for (const h of hordes) {
      const r = h.canvas.getBoundingClientRect();
      h.look = e.clientY > r.top - 150 && e.clientY < r.bottom + 150 ? (e.clientX - r.left) / r.width : null;
    }
  }, { passive: true });
  let last = performance.now(), wasStill = false;
  requestAnimationFrame(function frame(t) {
    requestAnimationFrame(frame);
    if (t - last < 32) return;   // ราว 30 เฟรมต่อวินาทีพอ
    const dt = Math.min(0.1, (t - last) / 1000), still = isStill();
    last = t;
    if (still && wasStill) return;
    for (const h of hordes) if (h.visible || still) {
      if (still && h.mood === "cured") h.cure = 1;
      h.draw(still ? 0 : dt);
    }
    wasStill = still;
  });
}
