// โหมด 3D ของโดสสุดท้าย: เดินสำรวจ 3 พื้นที่ แล้วเปิดแผงโจทย์ชุดเดียวกับโหมดเว็บ
// ไฟล์นี้ไม่มีคำตอบ ประตูในฉากเป็นแค่ภาพ การตรวจจริงอยู่ที่ server ทั้งหมด
import * as T from "./three.module.js";

const STATIONS = {
  clip:   { name: "คลิปของ ดร.บุญ", x: -5.5, z: 11.6, show: ["#clip1"] },
  radio:  { name: "วิทยุดักสัญญาณ", x: 6, z: 7, show: ["#sig"] },
  decode: { name: "เครื่องถอดรหัส", x: 5.5, z: -16.6, show: ["#sig", "#calc", "#d1"] },
  marker: { name: "หมุดในกรง (ภาคสนาม 1)", x: -9, z: -29, show: ["#field2"] },
  pass:   { name: "เครื่องตรวจรหัสผ่าน", x: -4, z: -41.6, show: ["#f2", "#d1"] },
  pin:    { name: "แป้น PIN และ OTP", x: 3, z: -42.8, show: ["#f3", "#f4", "#phone"] },
  fridge: { name: "ตู้เย็นหมายเลข 27", x: 0, z: -69.6, show: ["#clip3", "#diary"] },
  cmd:    { name: "คอมพิวเตอร์ห้องแล็บ", x: 0, z: -58, show: ["#acct", "#locks", "#mk", "#appr", "#perms", "#rot"] },
  heli:   { name: "เฮลิคอปเตอร์ (ภาคสนาม 2)", x: -11.5, z: -4.5, show: ["#air", "#locks", "#decide"] },
};
const TASK = { clip: "ดูคลิปจาก ดร.บุญ", radio: "ไปที่วิทยุ", decode: "ถอดข้อความที่เครื่องถอดรหัส", marker: "หาหมุดในกรงริมน้ำ", pass: "ใส่รหัสผ่านหน้าห้องแล็บ", pin: "ใส่ PIN และ OTP",
  fridge: "หยิบยาในตู้เย็น", cmd: "เพิ่มสิทธิ์ที่คอมพิวเตอร์", heli: "วิ่งกลับไปที่เฮลิคอปเตอร์" };
const ZONES = [{ x: 17, z0: -19, z1: 19, start: [0, 16] }, { x: 13, z0: -43, z1: -21, start: [0, -21.5] }, { x: 9.4, z0: -71, z1: -45, start: [0, -46] }];
const HOMES = [[[-13, 13], [13, 1], [-8, -13], [12, -11], [-15, 2], [1.5, -7]], [[9, -27], [-10, -37], [7, -36], [1, -30]], [[7, -52], [-7, -60], [7, -66]]];

export function createWorld(ui) { // ui: { state, takeDose, openPanel, isPanelOpen, toast }
  const $ = (id) => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const canvas = $("w3"), ren = new T.WebGLRenderer({ canvas, antialias: true });
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap;
  ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.7;
  const NIGHT = new T.Color("#2b1511"), DAWN = new T.Color("#e8b48c"), INSIDE = new T.Color("#0c1214");
  const scene = new T.Scene(); scene.background = NIGHT.clone(); scene.fog = new T.Fog(NIGHT.clone(), 6, 48);
  const cam = new T.PerspectiveCamera(70, 1, .08, 140); cam.rotation.order = "YXZ"; scene.add(cam);

  // ---------- แสง ----------
  const hemi = new T.HemisphereLight("#d98a68", "#2a1510", .55), moon = new T.DirectionalLight("#ff9a6a", .7); moon.position.set(20, 18, -40);
  const torch = new T.SpotLight("#fff0d2", 34, 34, .47, .55, 1.25); torch.position.set(.22, -.2, 0); torch.target.position.set(0, 0, -6);
  torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.camera.near = .4; torch.shadow.bias = -.002;
  cam.add(torch, torch.target); scene.add(hemi, moon);
  const blinkers = [];
  const lamp = (x, y, z, c, power, reach, blink) => { const l = new T.PointLight(c, power, reach, 1.8); l.position.set(x, y, z); scene.add(l); if (blink) blinkers.push({ l, power, blink }); return l; };

  // ---------- เครื่องมือสร้างฉาก ----------
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function texture(base, paint, rx, ry) {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() > .5 ? "rgba(0,0,0,.10)" : "rgba(255,240,220,.05)"; const s = 1 + rnd() * 5; g.fillRect(rnd() * 256, rnd() * 256, s, s); }
    paint?.(g); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const mats = {}, M = (c) => mats[c] || (mats[c] = new T.MeshStandardMaterial({ color: c, roughness: .85 }));
  const glow = (c) => new T.MeshBasicMaterial({ color: c }), tex = (t, rough = .9) => new T.MeshStandardMaterial({ map: t, roughness: rough });
  const cube = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 14), ball = new T.SphereGeometry(1, 18, 14);
  const solids = [];
  const add = (geo, m, x, y, z, sx, sy, sz, p = scene) => { const o = new T.Mesh(geo, typeof m === "string" ? M(m) : m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = o.receiveShadow = !o.material.isMeshBasicMaterial; p.add(o); return o; };
  const box = (m, x, y, z, w, h, d, p) => add(cube, m, x, y, z, w, h, d, p);
  const solid = (x, z, w, d) => { const s = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, on: true }; solids.push(s); return s; };
  const wall = (m, x, z, w, d, h, y = 0) => { solid(x, z, w, d); return box(m, x, y + h / 2, z, w, h, d); };
  function label(text, x, y, z, size = 1, c = "#f2b90c") {
    const k = document.createElement("canvas"), g = k.getContext("2d"), font = '600 44px Kanit,"Leelawadee UI",Tahoma,sans-serif';
    g.font = font; k.width = g.measureText(text).width + 48; k.height = 84; g.font = font; g.fillStyle = "rgba(20,11,10,.86)"; g.fillRect(0, 0, k.width, 84); g.fillStyle = c; g.textBaseline = "middle"; g.fillText(text, 24, 45);
    const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, fog: false, toneMapped: false })); s.position.set(x, y, z); s.scale.set(k.width / 84 * .34 * size, .34 * size, 1); scene.add(s); return s;
  }
  function screen(w, h, x, y, z, paint, p = scene) { // จอที่มีภาพวาด
    const k = document.createElement("canvas"); k.width = 384; k.height = Math.round(384 * h / w); paint(k.getContext("2d"), k.width, k.height);
    const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, y, z); p.add(m); return m;
  }
  const textScreen = (bg, fg, lines) => (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; const s = Math.min(34, h / (lines.length + 1)); g.font = `600 ${s * .8}px Consolas,"Leelawadee UI",monospace`; lines.forEach((l, i) => g.fillText(l, 22, s * (i + 1.25))); };

  // ---------- พื้นที่ 1: ถนนในมหาวิทยาลัย ----------
  const asphalt = texture("#4a3f3b", (g) => { g.strokeStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.moveTo(20, 0); g.lineTo(60, 90); g.lineTo(40, 170); g.lineTo(110, 256); g.stroke(); }, 14, 22);
  const ground = new T.Mesh(new T.PlaneGeometry(90, 140), tex(asphalt)); ground.rotation.x = -Math.PI / 2; ground.position.z = -30; ground.receiveShadow = true; scene.add(ground);
  for (let z = 14; z > -19; z -= 5) box("#b59a55", 0, .012, z, .16, .02, 2.2);
  const brick = tex(texture("#6b4336", (g) => { g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 3; for (let y = 0; y < 256; y += 32) { g.strokeRect(-2, y, 260, 32); for (let x = (y / 32 % 2) * 32; x < 256; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } }, 10, 1));
  wall(brick, -18.4, 0, .8, 41, 2.6); wall(brick, 18.4, 0, .8, 41, 2.6); wall(brick, 0, 20.4, 37, .8, 2.6);
  // ตึกมืดรอบถนน หน้าต่างบางบานยังติดไฟ
  const windowMat = [glow("#ffb765"), glow("#3a2320")], windows = [];
  for (const [x, z, w, h, side] of [[-26, 8, 14, 12, 1], [-26, -10, 14, 16, 1], [26, 10, 14, 15, -1], [26, -9, 14, 10, -1], [-25, -32, 12, 13, 1], [25, -32, 12, 17, -1]]) {
    box("#4b2b25", x, h / 2, z, w, h, 15);
    for (let y = 3.4; y < h - 1; y += 2.6) for (let k = -5.4; k < 6; k += 2.7) windows.push(box(windowMat[rnd() > .84 ? 0 : 1], x + side * (w / 2 + .03), y, z + k, .05, 1.3, 1.5));
  }
  const moonDisc = new T.Mesh(new T.CircleGeometry(9, 40), new T.MeshBasicMaterial({ color: "#e98556", fog: false })); moonDisc.position.set(26, 30, -100); moonDisc.lookAt(0, 0, 0); scene.add(moonDisc);
  const limb = (p, m, a, b, r) => { const v = new T.Vector3(...b).sub(new T.Vector3(...a)), o = add(cyl, m, 0, 0, 0, r, v.length(), r, p); o.position.set(...a).addScaledVector(v, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); };
  for (const [x, z] of [[-15, 9], [15.5, 14], [15, -5], [-16, -15], [-12, 17], [11, -30], [-12, -24]]) { // ต้นไม้แห้ง
    const g = new T.Group(); g.position.set(x, 0, z); scene.add(g); solid(x, z, .7, .7);
    limb(g, "#33221d", [0, 0, 0], [.2, 3, 0], .24);
    for (let i = 0; i < 7; i++) { const a = rnd() * 6.28, y = 1.9 + rnd(), l = 1.2 + rnd() * 1.3, e = [Math.cos(a) * l, y + 1.4 + rnd(), Math.sin(a) * l]; limb(g, "#33221d", [.15, y, 0], e, .07); limb(g, "#33221d", e, [e[0] * 1.5, e[1] + .3 + rnd(), e[2] * 1.4 + .3], .035); }
  }
  function car(x, z, turn, c, van) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turn; scene.add(g); const r = van ? 2.5 : 2.2, s = Math.abs(Math.sin(turn)), k = Math.abs(Math.cos(turn)); solid(x, z, 1.9 * k + 2 * r * s, 1.9 * s + 2 * r * k);
    box(c, 0, .72, 0, 1.9, .7, r * 2, g); van ? box(c, 0, 1.6, -.4, 1.86, 1.2, 4, g) : box("#1d2226", 0, 1.3, .2, 1.6, .55, 2.2, g);
    if (van) { box("#1d2226", 0, 1.65, 1.63, 1.7, .7, .1, g); box("#a92a20", 0, 1.2, -.4, 1.9, .22, 3.9, g); }
    for (const a of [-.95, .95]) for (const b of [-1.4, 1.4]) add(cyl, "#141010", a, .36, b, .36, .24, .36, g).rotation.z = Math.PI / 2;
    return g;
  }
  car(-6.8, 7.4, .12, "#c9c2b2", true); car(9.5, -3, 1.2, "#7c2f26"); car(-3.8, -14.6, 2.6, "#54606a");
  lamp(-6.8, 3, 6, "#ff4a2e", 26, 13, "siren");
  // จอคลิป วิทยุ เครื่องถอดรหัส
  const S = STATIONS;
  box("#241a18", -5.5, 1.45, 10.35, 2.6, 1.7, .14); for (const a of [-1.1, 1.1]) box("#241a18", -5.5 + a, .4, 10.35, .1, .9, .1); solid(-5.5, 10.4, 2.6, .5);
  screen(2.4, 1.5, -5.5, 1.45, 10.43, (g, w, h) => { g.fillStyle = "#1a2f33"; g.fillRect(0, 0, w, h); g.fillStyle = "#0c1719"; g.beginPath(); g.arc(w / 2, h * .42, 40, 0, 7); g.fill(); g.fillRect(w / 2 - 72, h * .62, 144, h); g.fillStyle = "#ff5a43"; g.beginPath(); g.arc(28, 30, 9, 0, 7); g.fill(); g.font = '600 24px Consolas,"Leelawadee UI"'; g.fillStyle = "#e8f3ef"; g.fillText("REC 03:10", 46, 38); g.fillText("ดร.บุญ", 24, h - 20); for (let y = 0; y < h; y += 4) { g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(0, y, w, 2); } });
  function desk(x, z, w = 2.2, turn = 0) { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turn; scene.add(g); box("#5a4a3e", 0, .86, 0, w, .08, 1, g); for (const a of [-1, 1]) for (const b of [-.4, .4]) box("#3a2f29", a * (w / 2 - .1), .42, b, .08, .84, .08, g); solid(x, z, w, 1); return g; }
  { const g = desk(6, 6); box("#4c5a44", -.2, 1.16, 0, 1, .5, .45, g); screen(.42, .24, -.4, 1.2, .24, textScreen("#16241b", "#8be0a0", ["27.0"]), g); for (const a of [.02, .18]) add(cyl, "#c9b27a", a, 1.14, .24, .05, .05, .05, g).rotation.x = Math.PI / 2; limb(g, "#8d8d8d", [.25, 1.4, 0], [.55, 2.7, -.1], .014); }
  { const g = desk(5.5, -17.6, 2.4); box("#2a3436", 0, 1.34, -.1, 1.3, .86, .1, g); screen(1.2, .75, 0, 1.34, -.04, textScreen("#08201d", "#58d3bf", ["DIFFIE-HELLMAN", "p, g, A, B", "S = ?", "AES-256-GCM: LOCKED"]), g); box("#1c2324", 0, .93, .25, .9, .04, .3, g); }
  // จุดภาคสนาม: เป็นฉากประกอบเท่านั้น ห้ามใส่ข้อความหรือจำนวนที่ตรงกับของจริง
  function fieldSign(x, z, n) { for (const a of [-1.1, 1.1]) box("#3a2f29", x + a, .9, z - .8, .12, 1.8, .12); const m = tex(texture("#f2b90c", (g) => { g.fillStyle = "#231917"; for (let i = -256; i < 256; i += 64) { g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 32, 256); g.lineTo(i + 288, 0); g.lineTo(i + 256, 0); g.fill(); } }, 3, .4)); box(m, x, 1.72, z - .8, 2.6, .2, .1); box("#231917", x, 1.15, z - .8, 2.6, .95, .08);
    screen(2.4, .85, x, 1.15, z - .75, (g, w, h) => { g.fillStyle = "#231917"; g.fillRect(0, 0, w, h); g.fillStyle = "#f2b90c"; g.textAlign = "center"; g.font = '600 46px Kanit,"Leelawadee UI",Tahoma'; g.fillText("จุดภาคสนาม " + n, w / 2, 62); g.font = '30px Kanit,"Leelawadee UI",Tahoma'; g.fillText("ต้องไปดูของจริงใน มทส.", w / 2, 108); }); solid(x, z - .8, 2.6, .2); }
  fieldSign(-9, -29, 1); fieldSign(-11.5, -4.5, 2);
  // เฮลิคอปเตอร์จอดนิ่ง หัวหันไปทางซ้าย
  const heli = new T.Group(); heli.position.set(-11.4, 0, -9.4); scene.add(heli); solid(-13.2, -9.4, 5, 2.2); solid(-8.2, -9.4, 5.4, .7);
  { const W = "#cfd0c8", R = "#b3301c", D = "#1d2226", g = heli;
    add(ball, W, -2, 1.45, 0, 2, .85, .9, g); add(ball, D, -2.75, 1.62, 0, 1.12, .62, .86, g); box(R, -2, 1.12, 0, 2.6, .16, 1.76, g); box(R, -1.2, 2.2, 0, 1.7, .5, .9, g); add(ball, W, -.35, 2.1, 0, .6, .4, .45, g);
    limb(g, W, [-.8, 1.6, 0], [5.6, 1.95, 0], .24); limb(g, R, [-.4, 1.86, 0], [5.4, 2.16, 0], .07);
    const fin = box(R, 5.75, 2.55, 0, .7, 1.7, .1, g); fin.rotation.z = -.42; const low = box(W, 5.7, 1.45, 0, .5, .9, .08, g); low.rotation.z = .3; box(W, 4.7, 1.95, 0, .5, .06, 1.7, g);
    for (const z of [-.85, .85]) { limb(g, D, [-3.6, .1, z], [-.4, .1, z], .05); limb(g, D, [-3.6, .1, z], [-3.95, .28, z], .05); for (const x of [-2.9, -1.1]) limb(g, D, [x, .1, z], [x, .85, z * .6], .045); }
    limb(g, D, [-1.5, 2.3, 0], [-1.5, 2.95, 0], .09); for (let i = 0; i < 3; i++) { const a = .5 + i * 2.094, e = [-1.5 + Math.cos(a) * 4.4, 2.62, Math.sin(a) * 4.4]; limb(g, D, [-1.5, 2.95, 0], e, .06); }
    limb(g, D, [5.3, 1.55, .16], [5.3, 2.4, .16], .035); }
  // หมุดหลักฐานในกรงริมน้ำ
  { const x = -5.4, z = -28.6; box("#7e817c", x, .05, z, 2.6, .1, 2.6); box("#a3a49c", x, .45, z, .9, .75, .9); add(cyl, "#d8dad4", x, .84, z, .07, .03, .07); solid(x, z, 2.2, 2.2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box("#e6e4dc", x + a, .6, z + b, .08, 1.1, .08);
    for (const y of [.62, 1.12]) for (const a of [-1, 1]) { box("#c03320", x, y, z + a, 1.2, .08, .085); box("#c03320", x + a, y, z, .085, .08, 1.2); box("#e6e4dc", x, y, z + a, 2, .07, .07); box("#e6e4dc", x + a, y, z, .07, .07, 2); } }
  const water = new T.Mesh(new T.CircleGeometry(3.2, 40), new T.MeshStandardMaterial({ color: "#2b4a55", roughness: .12, metalness: .55 })); water.rotation.x = -Math.PI / 2; water.scale.set(.75, 1, 1); water.position.set(-11.4, .02, -27.6); scene.add(water);
  lamp(-11.5, 3.2, -4, "#ffd38a", 14, 11); limb(scene, "#2a201d", [-13.6, 0, -5.3], [-13.6, 3.5, -5.3], .06); add(ball, glow("#ffe2ad"), -13.6, 3.55, -5.3, .15, .15, .15);
  lamp(5.5, 2.4, -16, "#58d3bf", 7, 8);

  // ---------- ประตูรั้ว + พื้นที่ 2: ลานหน้าห้องทดลอง ----------
  const bar = "#6d6a66";
  for (const s of [-1, 1]) { for (let x = 2.4; x < 18; x += .55) add(cyl, bar, s * x, 1.4, -20, .035, 2.8, .035); box(bar, s * 10.2, 2.6, -20, 15.7, .08, .08); box(bar, s * 10.2, .3, -20, 15.7, .08, .08); solid(s * 10.2, -20, 15.8, .4); box(brick, s * 2.3, 1.6, -20, .7, 3.2, .7); }
  const leaves = [-1, 1].map((s) => { const g = new T.Group(); g.position.set(s * 1.95, 0, -20); scene.add(g); for (let i = 0; i < 5; i++) add(cyl, "#8a8078", -s * (.1 + i * .42), 1.3, 0, .035, 2.4, .035, g); for (const y of [.25, 1.3, 2.4]) box("#8a8078", -s * .95, y, 0, 1.9, .08, .06, g); return g; });
  const gate = { solid: solid(0, -20, 4, .5), t: 0, open: false }, door = { solid: solid(0, -44, 3, .7), t: 0, open: false };
  wall(brick, -14.4, -32, .8, 24, 2.8); wall(brick, 14.4, -32, .8, 24, 2.8);
  for (const [x, z] of [[5, -26], [6.6, -26.4], [-4, -33], [8.5, -38]]) { box("#8c8577", x, .5, z, 1.4, 1, .5); solid(x, z, 1.4, .5); }
  car(-10.5, -35, .3, "#3e4a44");
  const plaster = tex(texture("#9fa69c", (g) => { g.fillStyle = "rgba(90,40,25,.25)"; for (let i = 0; i < 6; i++) g.fillRect(rnd() * 256, 0, 6 + rnd() * 12, 80 + rnd() * 170); }, 4, 1));
  for (const s of [-1, 1]) { wall(plaster, s * 8, -44, 13, .6, 4.4); }
  box(plaster, 0, 3.7, -44, 3, 1.4, .6);
  const slab = box("#5f7374", 0, 1.5, -44, 3, 3, .22); box("#f2b90c", .38, 0, .6, .03, .25, .3, slab);
  label("ห้องทดลอง BN-27", 0, 3.7, -43.4, 2, "#ece5d3");
  { box("#29312f", -4, .7, -42.6, .8, 1.4, .5); solid(-4, -42.6, .8, .5); screen(.66, .44, -4, 1.15, -42.33, textScreen("#08201d", "#58d3bf", ["USER", "PASSWORD ****"])); }
  screen(.5, .72, 3, 1.5, -43.67, (g, w, h) => { g.fillStyle = "#1b2322"; g.fillRect(0, 0, w, h); g.fillStyle = "#08201d"; g.fillRect(40, 30, w - 80, 90); g.fillStyle = "#58d3bf"; g.font = "700 60px Consolas"; g.textAlign = "center"; g.fillText("------", w / 2, 96); for (let i = 0; i < 12; i++) { g.fillStyle = "#ece5d3"; g.fillRect(56 + i % 3 * 98, 160 + (i / 3 | 0) * 92, 76, 70); g.fillStyle = "#231917"; g.font = "700 46px Consolas"; g.fillText("123456789*0#"[i], 94 + i % 3 * 98, 210 + (i / 3 | 0) * 92); } });
  lamp(0, 3.6, -42, "#ffd9a0", 20, 13, "flicker"); lamp(-9, 3, -28.5, "#ffd38a", 12, 10);
  const doorLight = lamp(1.9, 2.8, -43, "#ff3b25", 4, 5);

  // ---------- พื้นที่ 3: ในห้องทดลอง ----------
  const tile = new T.Mesh(new T.PlaneGeometry(20, 28), tex(texture("#8b9693", (g) => { g.strokeStyle = "rgba(20,30,30,.5)"; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128); g.strokeRect(128, 0, 128, 128); g.strokeRect(0, 128, 128, 128); }, 7, 10), .35)); tile.rotation.x = -Math.PI / 2; tile.position.set(0, .015, -58.2); tile.receiveShadow = true; scene.add(tile);
  wall(plaster, -10.3, -58, .6, 28.6, 4.4); wall(plaster, 10.3, -58, .6, 28.6, 4.4); wall(plaster, 0, -72.3, 21, .6, 4.4); box("#474f4d", 0, 4.45, -58, 21, .2, 29);
  for (const [x, z] of [[8.6, -48.5], [8.6, -57], [-8.6, -65.5], [-8.6, -55.5]]) { // ชั้นขวดยา
    solid(x, z, 1.1, 3.4); for (const y of [.1, .9, 1.7, 2.5]) box("#6f7a78", x, y, z, 1, .06, 3.4); for (const a of [-1.65, 1.65]) for (const b of [-.45, .45]) box("#4b5553", x + b, 1.3, z + a, .06, 2.6, .06);
    for (const y of [.13, .93, 1.73]) for (let i = 0; i < 6; i++) if (rnd() > .25) add(cyl, ["#8a3a2b", "#2f6f66", "#b98f3a", "#b9c2b8"][rnd() * 4 | 0], x - .2 + rnd() * .4, y + .17, z - 1.3 + i * .5, .09, .3, .09);
  }
  screen(2.6, 1.4, -9.96, 1.9, -50, textScreen("#2a0907", "#ff8a75", ["แจ้งเตือน", "dr.bun", "เข้าระบบไม่ได้ 17 ครั้ง"])).rotation.y = Math.PI / 2;
  { const g = desk(0, -59, 3); box("#1c2324", 0, 1.36, -.15, 1.5, .92, .08, g); screen(1.4, .82, 0, 1.36, -.1, textScreen("#0a1513", "#9fe7d7", ["role: assistant", "clearance: 1", "aircraft: ?", "> _"]), g); box("#1c2324", 0, .93, .22, 1, .04, .32, g); }
  // ตู้เย็นหมายเลข 27
  box("#b9c6c6", 0, 1.35, -71.3, 2.2, 2.7, 1.3); solid(0, -71.2, 2.2, 1.5);
  const fridgeGlow = box(glow("#0a2824"), 0, 1.35, -70.63, 1.8, 2.3, .03), fridgeDoor = new T.Group(); fridgeDoor.position.set(-1.1, 1.35, -70.6); scene.add(fridgeDoor); box("#d5dede", 1.1, 0, .07, 2.2, 2.7, .12, fridgeDoor); box("#4b5553", 1.95, 0, .2, .07, .9, .1, fridgeDoor);
  screen(.9, .5, 1.05, .65, .14, (g, w, h) => { g.fillStyle = "#d5dede"; g.fillRect(0, 0, w, h); g.fillStyle = "#9c2219"; g.font = "700 180px Consolas"; g.textAlign = "center"; g.fillText("27", w / 2, 170); }, fridgeDoor);
  const vial = add(cyl, new T.MeshBasicMaterial({ color: "#7ff5df", toneMapped: false }), 0, 1.5, -70.5, .1, .45, .1); vial.visible = false; box("#b9c6c6", 0, 1.22, -70.5, 1.7, .05, .3);
  const fridgeLight = lamp(0, 1.8, -69.5, "#58d3bf", 3, 9); lamp(0, 4, -52, "#dff5ef", 16, 14, "flicker"); lamp(-3, 4, -63, "#dff5ef", 10, 13); lamp(-8.6, 2, -50, "#ff5a3c", 5, 6, "siren");
  const cured = { people: 0, light: 0, on: false }; let fridgeOpen = false, fridgeT = 0;

  // ป้ายชื่อและลำแสงบอกเป้าหมาย
  for (const [id, s] of Object.entries(S)) { s.id = id; s.tag = label(s.name, s.x, id === "fridge" ? 3.05 : 2.45, s.z - .6, .72); }
  const beam = new T.Mesh(new T.CylinderGeometry(.35, .35, 9, 20, 1, true), new T.MeshBasicMaterial({ color: "#58d3bf", transparent: true, opacity: .16, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false })); scene.add(beam);
  const ring = new T.Mesh(new T.RingGeometry(.6, .72, 40), new T.MeshBasicMaterial({ color: "#58d3bf", transparent: true, opacity: .8, fog: false })); ring.rotation.x = -Math.PI / 2; scene.add(ring);

  // ---------- ซอมบี้ ----------
  const capsule = new T.CapsuleGeometry(1, 1.2, 4, 10), SICK = new T.Color("#66754f"), SKIN = ["#c98f68", "#a9714c", "#e0ac84"];
  const zombies = HOMES.flatMap((list, zone) => list.map(([x, z], i) => {
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(.94 + rnd() * .14); scene.add(g);
    const skin = new T.MeshStandardMaterial({ color: SICK.clone(), roughness: .8 }), eye = new T.MeshBasicMaterial({ color: "#ffd15c", toneMapped: false });
    const shirt = zone === 2 ? "#cfd2c6" : ["#5f5a4c", "#3f5566", "#7b3b30", "#5d6b43"][(i + zone) % 4], pants = ["#2b2f38", "#40352c"][i % 2];
    const part = (p, geo, m, x, y, z, a, b, c) => add(geo, m, x, y, z, a, b, c, p);
    const pivot = (p, x, y, z = 0) => { const v = new T.Group(); v.position.set(x, y, z); p.add(v); return v; };
    const legs = [-.13, .13].map((x) => { const l = pivot(g, x, .88), k = pivot(l, 0, -.42); part(l, capsule, pants, 0, -.2, 0, .1, .15, .1); part(k, capsule, pants, 0, -.18, 0, .08, .14, .08); part(k, cube, "#1c1513", 0, -.42, .06, .15, .09, .28); return { l, k }; });
    const torso = pivot(g, 0, .86); part(torso, capsule, shirt, 0, .3, 0, .17, .19, .115); part(torso, capsule, shirt, 0, .53, 0, .085, .165, .09).rotation.z = Math.PI / 2; const wounds = [part(torso, cube, "#5e1a13", .05, .3, .105, .13, .2, .03)];
    if (zone === 2) part(torso, cube, shirt, 0, -.05, 0, .37, .42, .25);
    const head = pivot(torso, 0, .74, .03); part(head, ball, skin, 0, .12, 0, .125, .155, .14); part(head, cube, skin, 0, -.01, .05, .14, .08, .13); part(head, ball, "#231a17", 0, .18, -.035, .135, .13, .14);
    part(head, cube, "#2c0d0a", 0, .005, .118, .08, .035, .01);
    for (const a of [-.05, .05]) { wounds.push(part(head, ball, "#1b1210", a, .13, .115, .033, .03, .03)); part(head, ball, eye, a, .13, .142, .014, .014, .01); }
    const arms = [-.255, .255].map((x) => { const a = pivot(torso, x, .55), k = pivot(a, 0, -.3); part(a, capsule, shirt, 0, -.13, 0, .07, .12, .07); part(k, capsule, skin, 0, -.13, 0, .05, .11, .05); part(k, cube, skin, 0, -.32, .01, .08, .12, .05); return { a, k }; });
    return { g, wounds, legs, torso, head, arms, skin, eye, human: new T.Color(SKIN[i % 3]), zone, home: [x, z], goal: [x, z], wait: rnd() * 3, face: rnd() * 6, phase: rnd() * 6, drag: .5 + rnd() * .5, stun: 0, pace: 0 };
  }));

  // ---------- เสียงสังเคราะห์ ----------
  let ac, master, muted = false, beatT = 0, groanT = 6;
  function audio() {
    if (ac) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); master = ac.createGain(); master.gain.value = muted ? 0 : .7; master.connect(ac.destination);
    const f = ac.createBiquadFilter(); f.frequency.value = 160; const g = ac.createGain(); g.gain.value = .05; f.connect(g).connect(master); for (const n of [41, 41.6, 61.8]) { const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = n; o.connect(f); o.start(); }
  }
  function tone(from, to, sec, vol, type = "sine") { if (!ac || muted) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + sec); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + sec); o.connect(g).connect(master); o.start(); o.stop(t + sec); }

  // ---------- ผู้เล่น ----------
  const me = { x: 0, z: 16, yaw: 0, pitch: 0, bob: 0, safe: 3 }, keys = new Set(), stick = { x: 0, y: 0 }, seen = new Set();
  let running = false, raf = 0, last = 0, clock = 0, near = null, target = null, hud = "";
  function push(p, r, extra) { for (const s of extra ? [...solids, extra] : solids) { if (!s.on) continue; const cx = Math.max(s.x0, Math.min(p.x, s.x1)), cz = Math.max(s.z0, Math.min(p.z, s.z1)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) continue;
    if (d > 1e-5) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { const e = [[p.x - s.x0, -1, 0], [s.x1 - p.x, 1, 0], [p.z - s.z0, 0, -1], [s.z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += e[1] * (e[0] + r); p.z += e[2] * (e[0] + r); } } }
  const zoneOf = (z) => z > -20 ? 0 : z > -44 ? 1 : 2;
  function place(zone) { const [x, z] = ZONES[zone].start; Object.assign(me, { x, z, yaw: 0, pitch: 0, safe: 3 }); for (const m of zombies) if (m.zone === zone) { m.g.position.set(m.home[0], 0, m.home[1]); m.stun = 2; } }
  const look = (dx, dy, k) => { me.yaw -= dx * k; me.pitch = Math.max(-1.1, Math.min(1.1, me.pitch - dy * k)); };
  const locked = () => document.pointerLockElement === canvas;
  const grab = () => { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* ลากเมาส์แทนได้ */ } };
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (!locked()) try { canvas.setPointerCapture(e.pointerId); } catch { /* เมาส์กำลังถูกล็อก */ } if (e.pointerType === "mouse" && !locked()) grab(); });
  canvas.addEventListener("pointermove", (e) => { if (locked()) return look(e.movementX, e.movementY, .0023); if (drag?.id === e.pointerId) { look(e.clientX - drag.x, e.clientY - drag.y, .0055); drag.x = e.clientX; drag.y = e.clientY; } });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => drag = null);
  addEventListener("keydown", (e) => { if (!running || ui.isPanelOpen() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === "KeyE" && !e.repeat) { e.preventDefault(); use(); } else if (e.code === "KeyF" && !e.repeat) { e.preventDefault(); if (locked()) document.exitPointerLock(); $("file").click(); } else keys.add(e.code); });
  addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
  const pad = $("stick"), knob = pad.firstElementChild;
  const steer = (e) => { const r = pad.getBoundingClientRect(), k = r.width / 2; let x = (e.clientX - r.left - k) / k, y = (e.clientY - r.top - k) / k; const d = Math.max(1, Math.hypot(x, y)); stick.x = x / d; stick.y = y / d; knob.style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`; };
  pad.addEventListener("pointerdown", (e) => { pad.setPointerCapture(e.pointerId); steer(e); }); pad.addEventListener("pointermove", (e) => { if (pad.hasPointerCapture(e.pointerId)) steer(e); });
  for (const n of ["pointerup", "pointercancel"]) pad.addEventListener(n, () => { stick.x = stick.y = 0; knob.style.transform = ""; });
  $("act").onclick = () => use();
  $("mute").onclick = () => { muted = !muted; if (master) master.gain.value = muted ? 0 : .7; $("mute").textContent = muted ? "เปิดเสียง" : "ปิดเสียง"; $("mute").blur(); };

  function use(id = near) {
    if (!id) return; const s = S[id], st = ui.state(); keys.clear(); stick.x = stick.y = 0;
    if (id === "heli" && st.open < 3) return ui.toast("เครื่องล็อกอยู่ ต้องหายาให้ได้ก่อน");
    if (id === "fridge") ui.takeDose();
    seen.add(id); tone(420, 640, .12, .12, "triangle"); if (locked()) document.exitPointerLock(); ui.openPanel(s.name, s.show);
  }
  function goal() { const s = ui.state(); if (s.open >= 4) return null; const pick = (list, end) => list.find((k) => !seen.has(k)) || end;
    return s.open === 1 ? pick(["clip", "radio"], "decode") : s.open === 2 ? pick(["marker"], s.pass ? "pin" : "pass") : !s.dose ? "fridge" : !s.rights ? "cmd" : "heli"; }
  function caught() { place(zoneOf(me.z)); tone(140, 45, .8, .5, "sawtooth"); $("hurt").classList.remove("on"); void $("hurt").offsetWidth; $("hurt").classList.add("on"); ui.toast("ซอมบี้จับได้ คุณถอยมาตั้งหลักที่จุดเริ่ม ความคืบหน้ายังอยู่ครบ"); }

  function moveZombie(m, dt) {
    const p = m.g.position, dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz), same = zoneOf(me.z) === m.zone, sick = 1 - cured.people; let speed = 0, tx = m.goal[0], tz = m.goal[1], hunt = false;
    if (!cured.on) {
      const lit = same && d < 11 && (-Math.sin(me.yaw) * -dx + -Math.cos(me.yaw) * -dz) / (d || 1) > .93; m.stun = lit ? .35 : Math.max(0, m.stun - dt);
      hunt = same && d < 8.5 && me.safe <= 0;
      if (hunt) { tx = me.x; tz = me.z; speed = 1.9; } else if ((m.wait -= dt) < 0) { speed = .7; if (Math.hypot(tx - p.x, tz - p.z) < .4 || m.wait < -9) { m.wait = 1 + rnd() * 4; m.goal = [m.home[0] + (rnd() - .5) * 6, m.home[1] + (rnd() - .5) * 6]; } }
      if (m.stun > 0) speed = 0;
      if (hunt && d < .85 && m.stun <= 0) return caught();
    } else { tx = me.x; tz = me.z; }
    const want = Math.atan2(tx - p.x, tz - p.z); if (speed || cured.on || m.stun > 0) m.face += Math.atan2(Math.sin((m.stun > 0 ? Math.atan2(dx, dz) : want) - m.face), Math.cos((m.stun > 0 ? Math.atan2(dx, dz) : want) - m.face)) * Math.min(1, dt * 3);
    if (speed) { p.x += Math.sin(m.face) * speed * dt; p.z += Math.cos(m.face) * speed * dt; const Z = ZONES[m.zone]; p.x = Math.max(-Z.x, Math.min(Z.x, p.x)); p.z = Math.max(Z.z0, Math.min(Z.z1, p.z)); push(p, .32); }
    m.pace += (speed - m.pace) * Math.min(1, dt * 6); m.phase += dt * (1.2 + m.pace * 2.6); m.g.rotation.y = m.face;
    const w = Math.sin(m.phase), step = Math.min(1, m.pace) * .55, cover = m.stun > 0 && !cured.on ? 1 : 0; m.cover = (m.cover || 0) + (cover - (m.cover || 0)) * Math.min(1, dt * 7);
    m.legs[0].l.rotation.x = w * step; m.legs[1].l.rotation.x = -w * step * m.drag; m.legs[0].k.rotation.x = Math.max(0, -w) * step + .12 * sick; m.legs[1].k.rotation.x = Math.max(0, w) * step + .22 * sick;
    m.torso.rotation.set(.34 * sick - .2 * m.cover, 0, w * .07 * sick + .06 * sick * m.drag); m.head.rotation.set(-.12 * sick, w * .1 * sick, .38 * sick * m.drag);
    m.arms.forEach((a, i) => { a.a.rotation.set(-(1.35 + w * .1 * (i ? 1 : -1)) * sick - .12 * m.cover * sick, (i ? -1 : 1) * .28 * m.cover * sick, (i ? 1 : -1) * .1); a.k.rotation.x = -(.2 + .35 * m.cover) * sick - .06; });
    m.skin.color.copy(SICK).lerp(m.human, cured.people); for (const w of m.wounds) w.visible = sick > .4; m.eye.color.set(sick > .4 ? "#ffd15c" : "#1b1210");
    return d;
  }

  const fogNow = new T.Color();
  function step(dt) {
    clock += dt; me.safe -= dt; const st = ui.state(), zone = zoneOf(me.z);
    gate.open = st.open >= 2; door.open = st.open >= 3; gate.solid.on = !gate.open; door.solid.on = !door.open;
    gate.t += ((gate.open ? 1 : 0) - gate.t) * Math.min(1, dt * 1.6); door.t += ((door.open ? 1 : 0) - door.t) * Math.min(1, dt * 1.4);
    leaves[0].rotation.y = gate.t * 1.45; leaves[1].rotation.y = -gate.t * 1.45; slab.position.x = door.t * 2.95; doorLight.color.set(door.open ? "#58d3bf" : "#ff3b25");
    if (st.dose && !fridgeOpen) { fridgeOpen = true; tone(300, 900, .9, .25, "triangle"); } fridgeT += ((fridgeOpen ? 1 : 0) - fridgeT) * Math.min(1, dt * 1.5);
    fridgeDoor.rotation.y = -fridgeT * 1.9; vial.visible = fridgeT > .1; fridgeLight.intensity = 3 + fridgeT * 22; fridgeGlow.material.color.set("#0a2824").lerp(new T.Color("#2c8f80"), fridgeT);
    // เดิน
    const K = (...c) => c.some((x) => keys.has(x)) ? 1 : 0; me.yaw += (K("ArrowLeft") - K("ArrowRight")) * 2 * dt;
    let f = K("KeyW", "ArrowUp") - K("KeyS", "ArrowDown") - stick.y, r = K("KeyD") - K("KeyA") + stick.x; const n = Math.hypot(f, r), sp = K("ShiftLeft", "ShiftRight") || Math.hypot(stick.x, stick.y) > .92 ? 5.2 : 3.4;
    if (n > .08) { const k = sp * dt / Math.max(1, n), s = Math.sin(me.yaw), c = Math.cos(me.yaw); me.x += (-s * f + c * r) * k; me.z += (-c * f - s * r) * k; push(me, .42); push(me, .42); me.bob += sp * dt * 2.1; }
    cam.position.set(me.x, 1.62 + (calm ? 0 : Math.sin(me.bob) * .035), me.z); cam.rotation.set(me.pitch, me.yaw, 0);
    // ซอมบี้
    let closest = 99; for (const m of zombies) { const d = moveZombie(m, dt); if (d < closest && m.zone === zoneOf(me.z)) closest = d; }
    if (!cured.on) { if (closest < 9 && (beatT -= dt) < 0) { tone(62, 38, .16, .55); beatT = .32 + closest * .09; } if ((groanT -= dt) < 0) { groanT = 5 + rnd() * 8; if (closest < 16) tone(95 + rnd() * 30, 58, 1.3, .06, "sawtooth"); } }
    // แสงและหมอก
    for (const b of blinkers) b.l.intensity = calm ? b.power * .7 : b.blink === "siren" ? b.power * (Math.sin(clock * 5) > 0 ? 1 : .12) : b.power * (Math.sin(clock * 13) * Math.sin(clock * 3.1) > .72 ? .25 : 1);
    cured.light += ((cured.on ? 1 : 0) - cured.light) * Math.min(1, dt * .8); cured.people += ((cured.on ? 1 : 0) - cured.people) * Math.min(1, dt * .7);
    fogNow.copy(zone === 2 ? INSIDE : NIGHT).lerp(DAWN, cured.light); scene.fog.color.lerp(fogNow, Math.min(1, dt * 3)); scene.background.copy(scene.fog.color); scene.fog.far = 48 + cured.light * 60;
    hemi.intensity = (zone === 2 ? .3 : .55) + cured.light * 2.2; hemi.color.set("#d98a68").lerp(new T.Color("#fff3dc"), cured.light); moon.intensity = .7 + cured.light * 2.4; moon.color.set("#ff9a6a").lerp(new T.Color("#ffe3b8"), cured.light); torch.intensity = 34 * (1 - cured.light);
    // สิ่งที่อยู่ใกล้และเป้าหมาย
    near = null; let best = 2.6; for (const s of Object.values(S)) { const d = Math.hypot(s.x - me.x, s.z - me.z); s.tag.visible = d > 1.7 && d < 13 && zoneOf(s.z) === zone && !cured.on; if (d < best && !cured.on) { best = d; near = s.id; } }
    target = goal(); beam.visible = ring.visible = !!target; if (target) { const s = S[target]; beam.position.set(s.x, 4.5, s.z); ring.position.set(s.x, .04, s.z); beam.material.opacity = (calm ? .16 : .13 + Math.sin(clock * 2.4) * .05) * Math.min(1, Math.hypot(s.x - me.x, s.z - me.z) / 5); }
    drawHud();
  }
  function drawHud() {
    let text = "ผู้ติดเชื้อกลับเป็นคนแล้ว", turn = 0, dist = ""; if (target) { const s = S[target], dx = s.x - me.x, dz = s.z - me.z; text = TASK[target]; dist = Math.round(Math.hypot(dx, dz)) + " ม."; turn = Math.round((me.yaw - Math.atan2(-dx, -dz)) * 57.3 / 5) * 5; }
    const k = [text, dist, turn, near].join("|"); if (k === hud) return; hud = k;
    $("task").textContent = text; $("dist").textContent = dist; $("arrow").hidden = !target; $("arrow").style.transform = `rotate(${turn}deg)`;
    $("act").hidden = !near; if (near) $("actname").textContent = S[near].name;
  }
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; ren.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 82 : 70; cam.updateProjectionMatrix(); }
  addEventListener("resize", () => running && size());
  function frame(ms) { if (!running) return; raf = requestAnimationFrame(frame); const dt = Math.min((ms - last) / 1000, .05); last = ms; if (ui.isPanelOpen()) return; step(dt); ren.render(scene, cam); }

  return {
    start() { if (running) return; running = true; audio(); ac?.resume(); size(); const o = ui.state().open; if (o >= 4) this.win(true); else { const z = Math.min(o, 3) - 1; if (zoneOf(me.z) !== z || !raf) place(z); } last = performance.now(); raf = requestAnimationFrame(frame); canvas.focus(); },
    stop() { running = false; cancelAnimationFrame(raf); keys.clear(); if (locked()) document.exitPointerLock(); ac?.suspend(); },
    closed() { keys.clear(); if (running) { canvas.focus(); if (matchMedia("(pointer:fine)").matches) grab(); } },
    unlocked() { tone(180, 70, 1.1, .3, "sawtooth"); },
    win(now) { cured.on = true; if (now) cured.light = cured.people = 1; Object.assign(me, { x: 0, z: 9, yaw: 0, pitch: .02 }); zombies.forEach((m, i) => { const a = (i - 6) * .19; m.g.position.set(Math.sin(a) * (5.5 + i % 3 * 1.3), 0, 9 - Math.cos(a) * (5.5 + i % 3 * 1.3)); m.pace = 0; m.face = Math.atan2(me.x - m.g.position.x, me.z - m.g.position.z); }); },
    // ใช้ตรวจงานจาก console เท่านั้น เดินทะลุประตูได้แต่ server ยังตรวจทุกคำตอบ
    debug: { me, use, step, zombies, render: () => ren.render(scene, cam), info: ren.info },
  };
}
