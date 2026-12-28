// โดสสุดท้าย ฉบับ 3 ด่าน - CPE CTF 2027
// ใช้เฉพาะโมดูลที่มากับ Node.js ไม่ต้อง npm install คำตอบทุกข้อตรวจที่นี่ ไม่ส่งไปหน้าเว็บ
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const pbkdf2 = require("util").promisify(crypto.pbkdf2);

const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));
const code = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new ApiError(status, message); };

// ---------- ด่าน 1: ชั้นนอก Base64, ชั้นใน AES-256-GCM ที่กุญแจมาจาก Diffie-Hellman ----------
function modpow(base, exp, mod) {
  let r = 1n, b = BigInt(base) % BigInt(mod), e = BigInt(exp); const m = BigInt(mod);
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return Number(r);
}
const ROUNDS = 200000;
const aesKey = (S, salt) => pbkdf2(String(S), salt, ROUNDS, 32, "sha256");
async function wrap(cfg) {
  const { p, g, a, b } = cfg.dh, A = modpow(g, a, p), B = modpow(g, b, p);
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", await aesKey(modpow(B, a, p), salt), iv);
  const plain = JSON.stringify({ place: cfg.place, message: "PIN ห้องแล็บฝากไว้กับหมุดในกรงแดงขาว - คณิน", ...cfg.account });
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]).toString("base64");
  return Buffer.from(JSON.stringify({ todo: "find S = g^(ab) mod p", p, g, A, B, cipher: "AES-256-GCM",
    key: `PBKDF2-SHA256(S, salt, ${ROUNDS}, 32)`, salt: salt.toString("hex"), iv: iv.toString("hex"), tag: c.getAuthTag().toString("hex"), data }, null, 1)).toString("base64");
}
async function unwrap(text, S) {
  const m = JSON.parse(Buffer.from(text, "base64").toString("utf8"));
  const d = crypto.createDecipheriv("aes-256-gcm", await aesKey(S, Buffer.from(m.salt, "hex")), Buffer.from(m.iv, "hex"));
  d.setAuthTag(Buffer.from(m.tag, "hex"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(m.data, "base64")), d.final()]).toString("utf8"));
}

// ---------- ด่าน 2: TOTP (RFC 6238) ----------
function hotp(secret, counter) {
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", secret).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
const step = () => Math.floor(Date.now() / 30000);

// ---------- ด่าน 3 ----------
const NEED = { role: "flight_approver", clearance: 3 };
const LOG = ["01:55 ขอขึ้นบินฉุกเฉิน ผู้โดยสารคนเดียว: dr.boon", "02:05 dr.boon ปิดระบบกักเชื้อ", "02:20 ดร.คณิน ยกเลิกเที่ยวบินและล็อกยา"];

const ASSETS = { "/": ["index.html", "text/html; charset=utf-8"], "/linux": ["linux.html", "text/html; charset=utf-8"], "/horde.js": ["horde.js", "text/javascript; charset=utf-8"], "/tools.js": ["tools.js", "text/javascript; charset=utf-8"],
  "/mode-linux.jpg": ["mode-linux.jpg", "image/jpeg"], "/photo.jpg": ["photo.jpg", "image/jpeg"],
  "/mode-web.jpg": ["mode-web.jpg", "image/jpeg"], "/mode-3d.jpg": ["mode-3d.jpg", "image/jpeg"],
  ...Object.fromEntries(["world", "three.module", "three.core"].map((n) => [`/3d/${n}.js`, [`3d/${n}.js`, "text/javascript; charset=utf-8"]])) };

async function createApp(cfg) {
  const signal = await wrap(cfg), games = new Map(), hits = new Map(), locks = new Map();

  function limit(key, max) { // ต่อนาที
    const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < 60000);
    if (list.length >= max) fail(429, "ลองบ่อยเกินไป รอ 1 นาที");
    hits.set(key, [...list, now]);
  }
  // คำตอบภาคสนาม: ผิดครบ 5 ครั้งล็อก 5 นาที แล้วเพิ่มเท่าตัวทุกรอบ กันการไล่เดาแทนการไปดูจริง
  function guess(key, ok, message) {
    const l = locks.get(key) || { wrong: 0, until: 0 }, now = Date.now();
    if (l.until > now) fail(429, `ล็อกอยู่ รออีก ${Math.ceil((l.until - now) / 60000)} นาที`);
    if (ok) return;
    l.wrong++; locks.set(key, l);
    if (l.wrong % 5 === 0) { l.until = now + 300000 * 2 ** (l.wrong / 5 - 1); fail(429, `ผิดครบ 5 ครั้ง ล็อก ${(l.until - now) / 60000} นาที`); }
    fail(401, `${message} เหลืออีก ${5 - (l.wrong % 5)} ครั้ง`);
  }
  function game(req, stage = 2) {
    const g = games.get((req.headers.authorization || "").replace(/^Bearer /, ""));
    if (!g) fail(401, "ยังไม่ผ่านด่าน 1");
    if (g.stage < stage) fail(403, "ยังไม่ผ่านด่านก่อนหน้า");
    return g;
  }
  const checks = (g) => [
    { id: "role", ok: g.me.role === NEED.role, now: g.me.role, need: NEED.role },
    { id: "clearance", ok: g.me.clearance >= NEED.clearance, now: String(g.me.clearance), need: String(NEED.clearance) },
    { id: "aircraft", ok: g.atAircraft, now: g.atAircraft ? "ยืนยันแล้ว" : "ยังไม่ยืนยัน", need: "อยู่ที่เครื่องจริง" },
  ];
  // ส่งเฉพาะสิ่งที่ผู้เล่นปลดล็อกแล้ว
  const view = (g) => ({
    stage: g.stage, note: g.note, passwordOk: g.passwordOk, pinOk: g.pinOk,
    ...(g.stage >= 3 && { me: g.me, checks: checks(g), canApprove: g.me.role === NEED.role }),
    ...(g.key && { log: LOG }), ...(g.escaped && { flag: cfg.flag }),
  });

  const routes = {
    "GET /api/signal": () => ({ text: signal, confirmed: cfg.confirmed_on_site }),
    "POST /api/open": async (req, b, ip) => {
      limit("open" + ip, 10);
      let note; try { note = await unwrap(signal, String(b.s ?? "").trim()); } catch { fail(400, "เปิดไม่ออก S ยังไม่ถูก"); }
      const token = crypto.randomBytes(24).toString("base64url");
      const g = { stage: 2, note, secret: crypto.randomBytes(20), usedOtp: 0, passwordOk: false, pinOk: false, atAircraft: false, key: false, escaped: false,
        me: { username: cfg.account.username, nickname: "kanin", role: "assistant", clearance: 1 } };
      games.set(token, g); return { token, ...view(g) };
    },
    "GET /api/state": (req) => view(game(req)),

    "POST /api/password": (req, b, ip) => {
      const g = game(req); limit("pw" + ip, 10);
      const u = same(b.username ?? "", cfg.account.username), p = same(b.password ?? "", cfg.account.password);
      if (!u || !p) fail(401, "ชื่อหรือรหัสผ่านไม่ถูก");
      g.passwordOk = true; return view(g);
    },
    "POST /api/pin": (req, b, ip) => {
      const g = game(req); if (!g.passwordOk) fail(403, "ใส่รหัสผ่านก่อน");
      guess("pin" + ip, same(b.pin ?? "", cfg.pin), "PIN ไม่ถูก"); g.pinOk = true; return view(g);
    },
    "GET /api/phone": (req) => ({ otp: hotp(game(req).secret, step()), left: 30 - Math.floor(Date.now() / 1000) % 30 }),
    "POST /api/otp": (req, b, ip) => {
      const g = game(req); if (!g.pinOk) fail(403, "ใส่ PIN ก่อน"); limit("otp" + ip, 5);
      const hit = [step(), step() - 1].find((c) => c > g.usedOtp && same(hotp(g.secret, c), b.otp ?? ""));
      if (!hit) fail(401, "OTP ไม่ถูกหรือหมดเวลา");
      g.usedOtp = hit; g.stage = Math.max(g.stage, 3); return view(g);
    },

    "PATCH /api/me": (req, b) => {
      const g = game(req, 3);
      // ช่องโหว่ที่ตั้งใจ 1 (Mass assignment): ลืมกัน role วิธีแก้จริงคือรับเฉพาะ nickname
      for (const k of Object.keys(b)) if (!["nickname", "role"].includes(k)) fail(403, `แก้ ${k} เองไม่ได้ ต้องให้ ${NEED.role} อนุมัติ`);
      if ("role" in b && !["assistant", NEED.role].includes(b.role)) fail(400, "ไม่มีตำแหน่งนี้");
      if ("nickname" in b) g.me.nickname = String(b.nickname).slice(0, 30);
      if ("role" in b) g.me.role = b.role;
      return view(g);
    },
    "POST /api/approve": (req) => {
      const g = game(req, 3); if (g.me.role !== NEED.role) fail(403, `เฉพาะ ${NEED.role} ที่อนุมัติได้`);
      // ช่องโหว่ที่ตั้งใจ 2 (ไม่มี Separation of duty): อนุมัติคำขอของตัวเองได้
      g.me.clearance = NEED.clearance; return view(g);
    },
    "POST /api/aircraft": (req, b, ip) => {
      const g = game(req, 3); guess("air" + ip, same(code(b.code), code(cfg.aircraft)), "รหัสเครื่องไม่ถูก"); g.atAircraft = true; return view(g);
    },
    "POST /api/key": (req) => {
      const g = game(req, 3); if (!checks(g).every((c) => c.ok)) fail(403, "ปฏิเสธ: ยังปลดล็อกไม่ครบ");
      g.key = true; return view(g);
    },
    "POST /api/takeoff": (req) => {
      const g = game(req, 3); if (!g.key) fail(403, "ยังไม่มีกุญแจเครื่อง");
      g.escaped = true; return view(g);
    },
  };

  async function readBody(req) {
    let s = ""; for await (const c of req) { s += c; if (s.length > 5000) fail(413, "ข้อมูลใหญ่เกินไป"); }
    if (!s) return {};
    let v; try { v = JSON.parse(s); } catch { fail(400, "JSON ไม่ถูกรูปแบบ"); }
    if (!v || typeof v !== "object" || Array.isArray(v)) fail(400, "ต้องเป็น JSON object");
    return v;
  }
  return http.createServer(async (req, res) => {
    const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
    try {
      const url = req.url.split("?")[0];
      if (req.method === "GET" && Object.hasOwn(ASSETS, url)) {
        const [name, type] = ASSETS[url], data = fs.readFileSync(path.join(__dirname, "public", name));
        res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" }); return res.end(data);
      }
      const k = `${req.method} ${url}`; if (!Object.hasOwn(routes, k)) fail(404, "ไม่พบเส้นทางนี้");
      send(200, await routes[k](req, await readBody(req), req.socket.remoteAddress));
    } catch (e) {
      if (!(e instanceof ApiError)) console.error(e);
      send(e.status || 500, { error: e.status ? e.message : "เซิร์ฟเวอร์ผิดพลาด" });
    }
  });
}
module.exports = { createApp, modpow, unwrap, hotp, loadConfig };

// config.json มีเฉลย ไม่อยู่ใน git ถ้าไม่มีจะใช้ค่าตัวอย่างแทน
function loadConfig() {
  const real = path.join(__dirname, "config.json"), has = fs.existsSync(real);
  if (!has) console.log("ไม่พบ config.json กำลังใช้ค่าตัวอย่างจาก config.example.json");
  return JSON.parse(fs.readFileSync(has ? real : path.join(__dirname, "config.example.json"), "utf8"));
}
if (require.main === module) {
  const cfg = loadConfig();
  const port = Number(process.env.PORT) || 4027, host = process.env.HOST || "127.0.0.1";
  createApp(cfg).then((app) => app.listen(port, host, () => {
    console.log(`โดสสุดท้าย: http://${host}:${port}`);
    if (!cfg.confirmed_on_site) console.log("เตือน: PIN และรหัสเครื่องยังไม่ได้ยืนยันหน้างาน");
  }));
}
