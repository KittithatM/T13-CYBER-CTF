// โดสสุดท้าย (The Last Dose): เว็บเซิร์ฟเวอร์ของ CTF (เปิดด้วย run.bat หรือ node server.js)
// ใช้โมดูลที่มากับ Node.js และตัวสร้าง QR ใน lib/vendor ไม่ต้อง npm install
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as game from "./lib/game.js";
import * as story from "./lib/story.js";
import * as views from "./lib/views.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));

// ---------- session: คุกกี้ที่เซ็นด้วย HMAC ผู้เล่นอ่านได้แต่แก้ไม่ได้ ----------

function loadSecret() {
  if (process.env.SECRET_KEY) return process.env.SECRET_KEY;
  const file = join(ROOT, "instance", "secret_key");
  if (!existsSync(file)) {
    mkdirSync(join(ROOT, "instance"), { recursive: true });
    writeFileSync(file, randomBytes(32).toString("hex"));
  }
  return readFileSync(file, "utf8").trim();
}

/** เทียบแบบเวลาคงที่ */
const same = (given, expected) => timingSafeEqual(game.sha256(String(given ?? "").trim()), game.sha256(expected));

const sign = (data, secret) => createHmac("sha256", secret).update(data).digest("base64url");

const sealSession = (session, secret) => {
  const data = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${data}.${sign(data, secret)}`;
};

function openSession(cookieHeader, secret) {
  const raw = /(?:^|;\s*)last_dose=([^;]*)/.exec(cookieHeader || "")?.[1] ?? "";
  const [data, mac] = raw.split(".");
  if (!data || !mac || !same(mac, sign(data, secret))) return {};
  return JSON.parse(Buffer.from(data, "base64url"));
}

// ---------- ไฟล์ใน public/ โหลดเข้าหน่วยความจำตอนเริ่ม จึงเข้าถึงไฟล์อื่นไม่ได้ ----------

const TYPES = { ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

function loadAssets(dir = join(ROOT, "public"), prefix = "/static/") {
  const assets = new Map();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) for (const [k, v] of loadAssets(join(dir, entry.name), `${prefix}${entry.name}/`)) assets.set(k, v);
    else if (TYPES[extname(entry.name)])
      assets.set(prefix + entry.name, { type: TYPES[extname(entry.name)], data: readFileSync(join(dir, entry.name)) });
  }
  return assets;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "ข้อมูลใหญ่เกินไป");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// ---------- แอป ----------

const PAGE_OF = ["/", "/signal", "/gate", "/helipad"];

export function createApp(cfg, { secret = loadSecret(), trustProxy = false, now = () => Math.floor(Date.now() / 1000) } = {}) {
  const intercept = game.buildIntercept(cfg);
  const doorLock = new game.Lockout(), padLock = new game.Lockout();
  const usedOtp = new Map();   // ทีม -> ช่วงเวลาของ OTP ล่าสุดที่ใช้ไปแล้ว
  const assets = loadAssets();
  const photo = [...assets.keys()].find(k => /^\/static\/photos\/helicopter\.(jpg|png|webp)$/.test(k));
  const limit = cfg.time_limit_minutes * 60;
  const lockedText = wait => `ผิดครบ 5 ครั้ง ระบบล็อก รออีก ${Math.floor(wait / 60)} นาที ${wait % 60} วินาที`;

  // ผลลัพธ์ของแต่ละ route
  const page = html => ({ type: "text/html; charset=utf-8", body: html });
  const json = (data, status = 200) => ({ status, type: "application/json; charset=utf-8", body: JSON.stringify(data) });
  const redirect = to => ({ status: 303, headers: { Location: to } });
  const refuse = (error, status = 403) => json({ error }, status);

  const clear = s => { for (const k of Object.keys(s)) delete s[k]; };
  const expired = s => s.started !== undefined && s.finished === undefined && now() - s.started >= limit;
  const say = (s, text, kind = "bad") => { s.flash = { text, kind }; };
  const seedOf = s => game.teamSeed(secret, s.id);
  /** OTP แต่ละรหัสใช้ได้ครั้งเดียว จำไว้ที่เซิร์ฟเวอร์เพราะผู้เล่นย้อนคุกกี้เก่ากลับมาใช้ได้ */
  const acceptOtp = (s, code) => {
    const at = game.matchTotp(seedOf(s), String(code ?? "").replace(/\s/g, ""), now());
    if (at === null || at <= (usedOtp.get(s.id) ?? -1)) return false;
    usedOtp.set(s.id, at);
    return true;
  };
  const me = s => ({ username: cfg.account.username, ...s.profile });

  /** ข้อมูลที่ทุกหน้าใช้ร่วมกัน */
  function common(s, path) {
    const flash = s.flash;
    delete s.flash;
    return {
      path, flash, stage: s.stage ?? 0, team: s.team,
      hintsUsed: Object.values(s.hints ?? {}).reduce((a, b) => a + b, 0),
      hints: n => ({ opened: story.HINTS[n].slice(0, s.hints?.[n] ?? 0), total: story.HINTS[n].length }),
      placeholder: cfg.pin_clue.is_placeholder || cfg.aircraft_clue.is_placeholder,
      time: s.started === undefined ? null
        : { elapsed: Math.min(limit, Math.max(0, (s.finished ?? now()) - s.started)), limit, stopped: s.finished !== undefined || expired(s) },
    };
  }

  // key: "METHOD /path", need: ด่านที่ต้องไปถึงก่อน (กันการข้ามด่าน)
  const routes = {
    "GET /": { run: ({ s }) => page(views.index(common(s, "/"), cfg.time_limit_minutes)) },
    "POST /start": {
      run: ({ s, form }) => {
        clear(s);
        Object.assign(s, { id: randomBytes(9).toString("base64url"), team: form.team?.trim().slice(0, 40) || "ทีมนิรนาม", started: now(), stage: 1 });
        return redirect("/signal");
      },
    },
    "POST /reset": { run: ({ s }) => { clear(s); return redirect("/"); } },
    "GET /lost": { run: ({ s }) => (expired(s) ? page(views.lost(common(s, "/lost"))) : redirect("/")) },
    "POST /hint/:id": {
      need: 1,
      run: ({ s, id }) => {
        const n = Number(id), total = story.HINTS[n]?.length;
        if (!total || s.stage < n) return redirect("/");
        s.hints = { ...s.hints, [n]: Math.min((s.hints?.[n] ?? 0) + 1, total) };
        return redirect(`${PAGE_OF[n]}#hints`);
      },
    },

    // ----- ด่าน 1: ถอดรหัส -----
    "GET /signal": { need: 1, run: ({ s }) => page(views.signal(common(s, "/signal"), intercept.blob)) },
    "POST /tools/open": {
      need: 1,
      run: async ({ s, data }) => {
        const S = String(data.S ?? "").trim();
        if (!/^\d{1,12}$/.test(S)) return refuse("S ต้องเป็นเลขฐานสิบ", 400);
        try {
          const letter = await game.openInner(intercept.inner, S);
          s.stage = Math.max(s.stage, 2);
          return json({ result: letter });
        } catch {
          return refuse("เปิดไม่ออก เลข S ผิด", 400);
        }
      },
    },

    // ----- ด่าน 2: เข้าห้องแล็บ (คนที่ถอดด้วยเครื่องมือนอกเว็บเข้ามาได้เลย เพราะรหัสผ่านอยู่ในจดหมาย) -----
    "GET /gate": {
      need: 1,
      run: ({ s }) => page(views.gate(common(s, "/gate"), { step: s.mfa ?? 0, doorNumber: cfg.door_number,
        // QR ให้เห็นหลังผ่านรหัสผ่านและ PIN แล้วเท่านั้น คนที่รู้แค่รหัสผ่านจึงผูกมือถือตัวเองไม่ได้
        enroll: s.mfa === 2 && game.enrollment(seedOf(s), `${cfg.account.username}-${s.id.slice(0, 4)}`) })),
    },
    "POST /gate": {
      need: 1,
      run: ({ s, form, ip }) => {
        const step = s.mfa ?? 0;
        if (step >= 3) return redirect("/helipad");
        const wait = doorLock.secondsLeft(ip);
        if (wait) {
          say(s, lockedText(wait));
          return redirect("/gate");
        }
        const [ok, wrong] = [
          () => [same(form.username, cfg.account.username) & same(form.password, cfg.account.password), "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"],
          () => [same(form.pin, game.labPin(cfg)), "PIN ไม่ถูกต้อง"],
          () => [acceptOtp(s, form.otp), "OTP ไม่ถูกต้อง หมดเวลา หรือใช้ไปแล้ว"],
        ][step]();
        if (!ok) {
          const left = doorLock.fail(ip);
          say(s, left ? `${wrong} เหลืออีก ${left} ครั้ง` : lockedText(doorLock.secondsLeft(ip)));
          return redirect("/gate");
        }
        s.mfa = step + 1;
        s.stage = Math.max(s.stage, 2);
        if (s.mfa === 3) {
          doorLock.clear(ip);
          Object.assign(s, { stage: 3, profile: { nickname: "ผู้ช่วย", role: "assistant", clearance: 1 } });
        }
        return redirect("/gate");
      },
    },
    // โทรศัพท์ของ ดร.คณิน: ทางสำรองถ้าไม่มีแอป ใช้ seed เดียวกับ QR
    "GET /phone": {
      need: 1,
      run: ({ s }) => (s.mfa === 2
        ? json({ code: game.totp(seedOf(s), now()), left: 30 - now() % 30 })
        : refuse("ยังหยิบโทรศัพท์ไม่ได้")),
    },

    // ----- ด่าน 3: เอาเครื่องขึ้น -----
    "GET /helipad": { need: 3, run: ({ s }) => page(views.helipad(common(s, "/helipad"), { photo, where: cfg.aircraft_clue.how_to_read })) },
    "GET /api": {
      need: 3,
      run: () => json({
        "GET /api/me": "ดูโปรไฟล์ของคุณ",
        "PATCH /api/me": "แก้โปรไฟล์ เช่น {\"nickname\": \"...\"}",
        "GET /api/policy": "ดูกฎสิทธิ์ของลานจอด",
        "POST /api/clearance": "ขอเพิ่มชั้นความลับ {\"level\": 2}",
        "POST /api/clearance/approve": "อนุมัติคำขอที่ค้างอยู่",
        "GET /api/cabinet": "เปิดตู้กุญแจ",
        "POST /api/key": "ขอกุญแจเครื่อง {\"aircraft\": \"NNNN-XNN\"}",
        "POST /api/launch": "สั่งขึ้นบิน",
      }),
    },
    "GET /api/me": {
      need: 3,
      run: ({ s }) => json({ ...me(s), pending_clearance: s.pending ?? null, has_key: Boolean(s.key) }),
    },
    "PATCH /api/me": {
      need: 3,
      run: ({ s, data }) => {
        if ("clearance" in data) return refuse("ชั้นความลับเปลี่ยนได้ผ่านคำขอเท่านั้น");
        if ("nickname" in data && typeof data.nickname !== "string") return refuse("nickname ต้องเป็นข้อความ", 400);
        if ("role" in data && !Object.hasOwn(game.ROLES, String(data.role))) return refuse("ไม่มี role นี้", 400);
        // ช่องโหว่ที่ตั้งใจวางไว้ (mass assignment): ควรรับแค่ nickname แต่รับ role จากผู้ใช้ด้วย
        const { nickname = s.profile.nickname, role = s.profile.role } = data;
        s.profile = { ...s.profile, nickname: nickname.slice(0, 40), role: String(role) };
        return json(me(s));
      },
    },
    "GET /api/policy": {
      need: 3,
      run: () => json({
        roles: Object.fromEntries(Object.entries(game.ROLES).map(([k, r]) => [k, r.permissions])),
        rules: [
          "เปิดตู้กุญแจและสั่งขึ้นบิน: ต้องมีสิทธิ์ตาม role และชั้นความลับ 3",
          "กุญแจให้เฉพาะลำที่จอดอยู่จริง ผู้ขอต้องบอกรหัสบนตัวเครื่องได้",
          "คำขอเพิ่มชั้นความลับต้องมีผู้มีสิทธิ์ clearance:approve อนุมัติ",
        ],
      }),
    },
    "POST /api/clearance": {
      need: 3,
      run: ({ s, data }) => {
        const why = game.denied(s.profile, "clearance:request");
        if (why) return refuse(why);
        if (!Number.isInteger(data.level) || data.level < 1 || data.level > game.MAX_CLEARANCE)
          return refuse(`level ต้องเป็นเลข 1 ถึง ${game.MAX_CLEARANCE}`, 400);
        s.pending = data.level;
        return json({ requested_by: cfg.account.username, level: data.level, status: "รออนุมัติ" });
      },
    },
    "POST /api/clearance/approve": {
      need: 3,
      run: ({ s }) => {
        const why = game.denied(s.profile, "clearance:approve");
        if (why) return refuse(why);
        if (!s.pending) return refuse("ไม่มีคำขอที่ค้างอยู่", 400);
        // ช่องโหว่ที่ตั้งใจวางไว้: ไม่ตรวจว่าผู้อนุมัติเป็นคนเดียวกับผู้ขอ
        s.profile = { ...s.profile, clearance: s.pending };
        delete s.pending;
        return json({ approved_by: cfg.account.username, ...me(s) });
      },
    },
    "GET /api/cabinet": {
      need: 3,
      run: ({ s }) => {
        const why = game.denied(s.profile, "cabinet:open", 3);
        return why ? refuse(why) : json({ keys: "ระบุรหัสเครื่องที่ POST /api/key", log: story.CABINET_LOG });
      },
    },
    "POST /api/key": {
      need: 3,
      run: ({ s, data, ip }) => {
        const why = game.denied(s.profile, "cabinet:open", 3);
        if (why) return refuse(why);
        const wait = padLock.secondsLeft(ip);
        if (wait) return refuse(lockedText(wait), 429);
        // ABAC: คนขอต้องรู้รหัสบนตัวเครื่อง ซึ่งแปลว่าไปอยู่ที่เครื่องจริงมาแล้ว
        if (!same(game.cleanAircraft(data.aircraft), game.cleanAircraft(cfg.aircraft_clue.value))) {
          const left = padLock.fail(ip);
          return refuse(`ABAC: ไม่มีเครื่องรหัสนี้จอดอยู่ ${left ? `เหลืออีก ${left} ครั้ง` : lockedText(padLock.secondsLeft(ip))}`);
        }
        padLock.clear(ip);
        s.key = true;
        return json({ aircraft: game.cleanAircraft(data.aircraft), key: "ได้กุญแจเครื่องแล้ว" });
      },
    },
    "POST /api/launch": {
      need: 3,
      run: ({ s }) => {
        const why = game.denied(s.profile, "aircraft:launch", 3) ?? (s.key ? null : "ABAC: ยังไม่มีกุญแจเครื่อง");
        if (why) return refuse(why);
        s.finished ??= now();
        return json({ launched: true, dose: "BN-27 อยู่บนเครื่อง", next: "/escaped" });
      },
    },
    "GET /escaped": {
      run: ({ s }) => (s.finished === undefined ? redirect("/") : page(views.escaped(common(s, "/escaped"), cfg.flag))),
    },
  };

  const table = Object.entries(routes).map(([key, route]) => {
    const [method, path] = key.split(" ");
    return { method, pattern: new RegExp(`^${path.replace(":id", "([\\w-]+)")}$`), ...route };
  });

  async function dispatch(req, s) {
    const path = new URL(req.url, "http://x").pathname;
    if (req.method === "GET" && assets.has(path)) {
      const a = assets.get(path);
      return { type: a.type, body: a.data, headers: { "Cache-Control": path.endsWith(".woff2") ? "max-age=86400" : "no-cache" }, isAsset: true };
    }
    const hits = table.filter(r => r.pattern.test(path));
    if (!hits.length) throw new HttpError(404, "ไม่มีเส้นทางนี้");
    const route = hits.find(r => r.method === req.method);
    if (!route) throw new HttpError(405, `ใช้ ${req.method} กับเส้นทางนี้ไม่ได้`);

    const isApi = /^\/(api|tools|phone)\b/.test(path);
    if (expired(s) && !["/lost", "/start", "/reset"].includes(path))
      return isApi ? refuse("หมดเวลา ระเบิดลงแล้ว", 410) : redirect("/lost");

    const stage = s.stage ?? 0;
    if (stage < (route.need ?? 0)) {
      if (isApi) return refuse("ยังมาไม่ถึงด่านนี้", 401);
      say(s, "เส้นทางนี้ยังปิดอยู่ ต้องผ่านด่านก่อนหน้าให้ได้ก่อน");
      return redirect(PAGE_OF[stage]);
    }

    const body = req.method === "GET" ? "" : await readBody(req);
    let data = {};
    if (isApi) {
      try { data = JSON.parse(body); } catch { /* ถือว่าไม่ได้ส่งอะไรมา */ }
      if (data === null || typeof data !== "object" || Array.isArray(data)) data = {};
    }
    const forwarded = trustProxy && req.headers["x-forwarded-for"]?.split(",").at(-1).trim();
    return route.run({
      s, data,
      id: route.pattern.exec(path)[1],
      form: Object.fromEntries(new URLSearchParams(body)),
      ip: forwarded || req.socket.remoteAddress,
    });
  }

  return http.createServer(async (req, res) => {
    let s = {}, out;
    try {
      s = openSession(req.headers.cookie, secret);
      out = await dispatch(req, s);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(err);
      const message = status === 500 ? "เซิร์ฟเวอร์มีปัญหา ลองใหม่อีกครั้ง" : err.message;
      out = /^\/(api|tools|phone)\b/.test(req.url) ? json({ error: message }, status) : { ...page(views.error(common(s, ""), message)), status };
    }
    const headers = {
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      ...out.headers,
    };
    if (out.type) headers["Content-Type"] = out.type;
    if (!out.isAsset) headers["Set-Cookie"] = `last_dose=${sealSession(s, secret)}; Path=/; HttpOnly; SameSite=Lax`;
    res.writeHead(out.status ?? 200, headers).end(out.body);
  });
}

// ---------- เปิดเซิร์ฟเวอร์ ----------

const lanAddress = () => Object.values(networkInterfaces()).flat().find(i => i.family === "IPv4" && !i.internal)?.address ?? "127.0.0.1";

function main() {
  let cfg;
  try {
    cfg = game.loadConfig();
  } catch (err) {
    console.error(`\n  config.json: ${err.message}\n`);
    process.exit(1);
  }
  const host = process.env.HOST || "127.0.0.1", port = Number(process.env.PORT || 5027);
  const server = createApp(cfg, { trustProxy: process.env.TRUST_PROXY === "1" });
  server.on("error", err => {
    console.error(err.code === "EADDRINUSE"
      ? `\n  Port ${port} is already in use. LAST DOSE may already be running in another window.\n`
      : err);
    process.exit(1);
  });
  server.listen(port, host, () => {
    console.log(`\n  LAST DOSE  ->  http://${host === "127.0.0.1" ? host : lanAddress()}:${port}\n  (Ctrl+C = stop)\n`);
    if (cfg.pin_clue.is_placeholder || cfg.aircraft_clue.is_placeholder)
      console.log("  [!] PLACEHOLDER CLUES: ยังใช้เบาะแสสมมติอยู่ เปลี่ยนด้วย set_clues.bat\n");
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
