// เฉลยอัตโนมัติ: เล่นทั้ง 3 ด่านผ่าน HTTP เหมือนผู้เล่นจริง
//
//   node solution/solve.js <เลขจากหมุด 6 หลัก> <รหัสเฮลิคอปเตอร์> [http://127.0.0.1:5027]
//
// สคริปต์นี้ไม่อ่าน config.json ถ้าเบาะแสผิดจะผ่านไม่ได้ และถอดด่าน 1 เองทั้งหมดโดยไม่พึ่งเครื่องบนเว็บ
import { createDecipheriv, pbkdf2Sync } from "node:crypto";
import { pathToFileURL } from "node:url";

function modPow(base, exp, m) {
  let result = 1n;
  for (base %= m; exp > 0n; exp >>= 1n) {
    if (exp & 1n) result = result * base % m;
    base = base * base % m;
  }
  return result;
}

/** ลองทุกค่า a จนกว่า g^a mod p = A (ทำได้เพราะ p มีแค่หลักสิบล้าน) */
export function bruteForce(p, g, A) {
  for (let a = 0, x = 1; a < p; a++, x = x * g % p) if (x === A) return a;
  throw new Error("ไม่พบ a");
}

export function decrypt(blob) {
  const m = JSON.parse(Buffer.from(blob, "base64")), hex = k => Buffer.from(m[k], "hex");
  const a = bruteForce(m.p, m.g, m.A), S = modPow(BigInt(m.B), BigInt(a), BigInt(m.p));
  const d = createDecipheriv("aes-256-gcm", pbkdf2Sync(String(S), hex("salt"), 100_000, 32, "sha256"), hex("iv"));
  d.setAuthTag(hex("tag"));
  return { a, S, letter: Buffer.concat([d.update(hex("data")), d.final()]).toString() };
}

export async function solve(base, pinClue, aircraft, log = console.log) {
  let cookie = "";
  async function request(method, path, body, type) {
    const res = await fetch(base + path, { method, body, redirect: "manual", headers: { cookie, ...(type && { "Content-Type": type }) } });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const next = res.headers.get("location");
    return next ? request("GET", next) : res.text();
  }
  const form = (path, data) => request("POST", path, new URLSearchParams(data).toString(), "application/x-www-form-urlencoded");
  const api = async (method, path, data) => {
    const out = JSON.parse(await request(method, path, data && JSON.stringify(data), "application/json"));
    log(`  ${method} ${path} ${data ? JSON.stringify(data) : ""}\n    ${JSON.stringify(out)}`);
    return out;
  };

  const signal = await form("/start", { team: "solver" });
  const { a, S, letter } = decrypt(/<pre class="blob"[^>]*>([^<]+)</.exec(signal)[1]);
  log(`\n[ด่าน 1] a = ${a}, S = ${S}\n\n${letter}`);
  const field = k => new RegExp(`${k}\\s*: (\\S+)`).exec(letter)[1];

  log("[ด่าน 2]");
  let page = await form("/gate", { username: field("username"), password: field("password") });
  const door = Number(/<\/small>(\d+)<\/p>/.exec(page)[1]), pin = door - Number(pinClue);
  log(`  PIN = ${door} - ${pinClue} = ${pin}`);
  page = await form("/gate", { pin });
  if (!page.includes('name="otp"')) throw new Error("ด่าน 2 ไม่ผ่าน: เลขจากหมุดไม่ถูกต้อง หรือประตูถูกล็อกอยู่");
  const { code } = await api("GET", "/phone");
  page = await form("/gate", { otp: code });
  if (!page.includes('href="/helipad">ถือยา')) throw new Error("ด่าน 2 ไม่ผ่าน: OTP หมดเวลาพอดี ลองใหม่");

  log("\n[ด่าน 3]");
  await api("PATCH", "/api/me", { role: "flight_officer" });
  await api("POST", "/api/clearance", { level: 3 });
  await api("POST", "/api/clearance/approve");
  await api("GET", "/api/cabinet");
  const { error } = await api("POST", "/api/key", { aircraft });
  if (error) throw new Error(`ด่าน 3 ไม่ผ่าน: ${error}`);
  const { next } = await api("POST", "/api/launch");
  const flag = /CURE\{.*?\}/.exec(await request("GET", next))[0];
  log(`\nFlag  ${flag}`);
  return flag;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [pinClue, aircraft, base = "http://127.0.0.1:5027"] = process.argv.slice(2);
  if (!aircraft) {
    console.error("วิธีใช้: node solution/solve.js <เลขจากหมุด 6 หลัก> <รหัสเฮลิคอปเตอร์> [URL]");
    process.exit(1);
  }
  await solve(base, pinClue, aircraft).catch(err => { console.error(err.message); process.exitCode = 1; });
}
