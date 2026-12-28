// ตรรกะของเกมที่ไม่ขึ้นกับเว็บ: โหลดค่า, คริปโต, OTP และกฎสิทธิ์
import { createCipheriv, createDecipheriv, createHash, createHmac, pbkdf2, pbkdf2Sync } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { kaninLetter } from "./story.js";
import qrcode from "./vendor/qrcode.mjs";

const at = name => fileURLToPath(new URL(`../${name}`, import.meta.url));
export const CONFIG_PATH = process.env.CTF_CONFIG || at("config.json");

// ---------- ค่าตั้งต้น ----------

/** config.json มีคำตอบจริงและไม่ขึ้น GitHub ถ้าไม่มีไฟล์นี้จะใช้ค่าตัวอย่างแทน (ตัด BOM เผื่อบันทึกด้วย Notepad) */
export const readConfig = (path = existsSync(CONFIG_PATH) ? CONFIG_PATH : at("config.example.json")) =>
  JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));

export const cleanAircraft = text => String(text ?? "").replace(/\s+/g, "").toUpperCase();
export const labPin = cfg => String(cfg.door_number - Number(cfg.pin_clue.value));

export function validateConfig(cfg) {
  if (!/^[0-9]{6}$/.test(cfg.pin_clue.value)) throw new Error("เลขจากหมุดต้องเป็นเลขอารบิก 6 หลักพอดี (2 หลัก 3 ชุดต่อกัน)");
  if (!/^[1-9][0-9]{5}$/.test(labPin(cfg))) throw new Error("door_number ลบเลขจากหมุดแล้วต้องได้ PIN 6 หลัก (รัน set_clues เพื่อสุ่มให้ใหม่)");
  if (!/^[0-9]{4}-[A-Z][0-9]{2}$/.test(cleanAircraft(cfg.aircraft_clue.value))) throw new Error("รหัสเฮลิคอปเตอร์ต้องเป็นรูปแบบ NNNN-XNN เช่น 1234-A56");
  if (cfg.crypto.p >= 94906265) throw new Error("p ใหญ่เกินไปสำหรับเครื่องไล่หาในเบราว์เซอร์");
}

export function loadConfig(path) {
  const cfg = readConfig(path);
  validateConfig(cfg);
  return cfg;
}

// ---------- ด่าน 1: Base64( Diffie-Hellman + PBKDF2-SHA256 + AES-256-GCM ) ----------

const ITERATIONS = 100_000;

/** base^exp mod m แบบ square-and-multiply */
export function modPow(base, exp, m) {
  let result = 1n;
  for (base %= m; exp > 0n; exp >>= 1n) {
    if (exp & 1n) result = result * base % m;
    base = base * base % m;
  }
  return result;
}

/** ข้อความที่ดักได้: คืนทั้งก้อน Base64 (ชั้นนอก) และข้อมูลชั้นในที่ใช้ตอนเปิด */
export function buildIntercept(cfg) {
  const [p, g, a, b] = [cfg.crypto.p, cfg.crypto.g, cfg.crypto.kanin_private, cfg.crypto.medic_private].map(BigInt);
  const A = modPow(g, a, p), B = modPow(g, b, p), S = modPow(B, a, p);
  const salt = Buffer.from(cfg.crypto.salt, "hex");
  const key = pbkdf2Sync(String(S), salt, ITERATIONS, 32, "sha256");
  const plaintext = Buffer.from(kaninLetter(cfg));
  // IV คงที่ต่อเนื้อหาหนึ่งชุด เพื่อให้ข้อความเหมือนเดิมทุกครั้งที่เปิดเซิร์ฟเวอร์
  const iv = createHmac("sha256", key).update(plaintext).digest().subarray(0, 12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(plaintext), c.final()]);
  const inner = {
    p: Number(p), g: Number(g), A: Number(A), B: Number(B),
    key: `PBKDF2-SHA256(S, salt, ${ITERATIONS})`,
    salt: salt.toString("hex"),
    cipher: "AES-256-GCM",
    iv: iv.toString("hex"), tag: c.getAuthTag().toString("hex"), data: data.toString("hex"),
  };
  return { inner, blob: Buffer.from(JSON.stringify(inner, null, 1)).toString("base64") };
}

const derive = promisify(pbkdf2);
/** เปิดชั้นในด้วยเลข S ถ้า S ผิด GCM จะตรวจพบและโยน error */
export async function openInner(inner, S) {
  const hex = k => Buffer.from(inner[k], "hex");
  const d = createDecipheriv("aes-256-gcm", await derive(String(S), hex("salt"), ITERATIONS, 32, "sha256"), hex("iv"));
  d.setAuthTag(hex("tag"));
  return Buffer.concat([d.update(hex("data")), d.final()]).toString("utf8");
}

// ---------- ด่าน 2: password + PIN + TOTP ----------

export function base32Decode(text) {
  const clean = text.replace(/[\s=]/g, "").toUpperCase();
  if (!clean || /[^A-Z2-7]/.test(clean)) throw new Error("ไม่ใช่ Base32");
  const bits = [...clean].map(ch => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) || []).map(byte => parseInt(byte, 2)));
}

/** RFC 6238 (HMAC-SHA1) */
export function totp(seed, unixTime, step = 30, digits = 6) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(unixTime / step)));
  const mac = createHmac("sha1", base32Decode(seed)).update(counter).digest();
  const number = mac.readUInt32BE(mac.at(-1) & 0x0f) & 0x7fffffff;
  return String(number % 10 ** digits).padStart(digits, "0");
}

export const base32Encode = bytes =>
  [...bytes].map(b => b.toString(2).padStart(8, "0")).join("").match(/.{1,5}/g)
    .map(bits => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(bits.padEnd(5, "0"), 2)]).join("");

/** seed ของแต่ละทีม คำนวณจากกุญแจลับของเซิร์ฟเวอร์ จึงไม่ต้องเก็บไว้ในคุกกี้ */
export const teamSeed = (secret, id) => base32Encode(createHmac("sha256", secret).update(`totp:${id}`).digest().subarray(0, 20));

/** คืนเลขช่วงเวลาที่รหัสตรง (ช่วงนี้ หรือช่วงก่อนและหลังเผื่อนาฬิกามือถือไม่ตรง) หรือ null ถ้าไม่ตรง */
export function matchTotp(seed, code, unixTime, step = 30) {
  const current = Math.floor(unixTime / step);
  return [current, current - 1, current + 1].find(n => totp(seed, n * step, step) === code) ?? null;
}

/** ลิงก์มาตรฐานที่แอป Authenticator อ่านได้ ทั้งแบบกดและแบบสแกน */
export function enrollment(seed, account) {
  const uri = `otpauth://totp/The%20Last%20Dose:${encodeURIComponent(account)}?secret=${seed}&issuer=The%20Last%20Dose`;
  const qr = qrcode(0, "M");
  qr.addData(uri);
  qr.make();
  return { seed, uri, svg: qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true, alt: "QR สำหรับแอป Authenticator" }) };
}

/** ผิดครบ max ครั้ง ล็อก lockMs กันการไล่เดา */
export class Lockout {
  #state = new Map();
  constructor(max = 5, lockMs = 5 * 60_000) {
    this.max = max;
    this.lockMs = lockMs;
  }
  secondsLeft(who) {
    const s = this.#state.get(who);
    if (!s?.until) return 0;
    if (s.until > Date.now()) return Math.ceil((s.until - Date.now()) / 1000);
    this.#state.delete(who);
    return 0;
  }
  /** คืนจำนวนครั้งที่เหลือก่อนถูกล็อก */
  fail(who) {
    const s = this.#state.get(who) ?? { fails: 0 };
    s.fails += 1;
    if (s.fails >= this.max) s.until = Date.now() + this.lockMs;
    this.#state.set(who, s);
    return Math.max(0, this.max - s.fails);
  }
  clear(who) { this.#state.delete(who); }
}

// ---------- ด่าน 3: RBAC + MLS + ABAC ----------

export const ROLES = {
  assistant: { title: "ผู้ช่วยห้องแล็บ", permissions: ["profile:edit", "clearance:request"] },
  flight_officer: { title: "เจ้าหน้าที่การบิน", permissions: ["profile:edit", "clearance:request", "clearance:approve", "cabinet:open", "aircraft:launch"] },
};
export const MAX_CLEARANCE = 3;

/** คืนเหตุผลที่ปฏิเสธ หรือ null ถ้าผ่าน: RBAC ก่อน แล้วค่อย MLS */
export function denied(profile, permission, clearance = 1) {
  if (!ROLES[profile.role].permissions.includes(permission)) return `RBAC: role ${profile.role} ไม่มีสิทธิ์ ${permission}`;
  if (profile.clearance < clearance) return `MLS: ต้องมีชั้นความลับ ${clearance} แต่คุณมี ${profile.clearance}`;
  return null;
}

export const sha256 = text => createHash("sha256").update(text).digest();
