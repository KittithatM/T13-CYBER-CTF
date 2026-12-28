// node --test tests/game.test.js
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, test } from "node:test";

import * as game from "../lib/game.js";
import { createApp } from "../server.js";
import { solve } from "../solution/solve.js";

const cfg = game.loadConfig(), { account } = cfg, quiet = () => {};
const PIN_CLUE = cfg.pin_clue.value, AIRCRAFT = cfg.aircraft_clue.value, PIN = game.labPin(cfg);
const S = String(game.modPow(BigInt(game.buildIntercept(cfg).inner.B), BigInt(cfg.crypto.kanin_private), BigInt(cfg.crypto.p)));

const servers = [];
after(() => servers.forEach(s => s.close()));

/** ผู้เล่นหนึ่งคนบนเซิร์ฟเวอร์ของตัวเอง ที่เลื่อนเวลาได้ */
async function player() {
  const clock = { now: 1_800_000_000 };
  const server = createApp(cfg, { secret: "test", now: () => clock.now });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = "";
  const send = async (method, path, body, type) => {
    const res = await fetch(base + path, { method, body, redirect: "manual", headers: { cookie, ...(type && { "Content-Type": type }) } });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return { status: res.status, text: await res.text(), to: res.headers.get("location") };
  };
  const p = {
    base, clock, send,
    get: path => send("GET", path),
    form: (path, data = {}) => send("POST", path, new URLSearchParams(data).toString(), "application/x-www-form-urlencoded"),
    api: async (method, path, data) => {
      const r = await send(method, path, data && JSON.stringify(data), "application/json");
      return { ...JSON.parse(r.text), status: r.status };
    },
    get cookie() { return cookie; },
    set cookie(v) { cookie = v; },
    seed: () => game.teamSeed("test", JSON.parse(Buffer.from(cookie.split("=")[1].split(".")[0], "base64url")).id),
    otp: (shift = 0) => game.totp(p.seed(), clock.now + shift),
  };
  p.start = () => p.form("/start", { team: "t" });
  p.login = () => p.form("/gate", { username: account.username, password: account.password });
  p.toPad = async () => { await p.start(); await p.login(); await p.form("/gate", { pin: PIN }); await p.form("/gate", { otp: p.otp() }); };
  p.toKey = async () => {
    await p.toPad();
    await p.api("PATCH", "/api/me", { role: "flight_officer" });
    await p.api("POST", "/api/clearance", { level: 3 });
    await p.api("POST", "/api/clearance/approve");
  };
  return p;
}

test("เล่นจบได้ด้วยเบาะแสที่ถูกต้อง และเบาะแสผิดไม่ผ่าน", async () => {
  const { base } = await player();
  assert.equal(await solve(base, PIN_CLUE, AIRCRAFT, quiet), cfg.flag);
  await assert.rejects(solve(base, String(Number(PIN_CLUE) + 1), AIRCRAFT, quiet), /ด่าน 2/);
  await assert.rejects(solve(base, PIN_CLUE, "0000-Z00", quiet), /ด่าน 3/);
});

test("ด่าน 1: เลข S ผิดเปิดไม่ออก เลขถูกได้จดหมาย", async () => {
  const p = await player();
  await p.start();
  assert.equal((await p.api("POST", "/tools/open", { S: String(Number(S) + 1) })).status, 400);
  const { result } = await p.api("POST", "/tools/open", { S });
  assert.ok(result.includes(cfg.place_name) && result.includes(account.password));
  assert.ok(!result.includes(PIN) && !result.includes(PIN_CLUE));
});

test("TOTP ตรงกับตัวอย่างใน RFC 6238", () => {
  const seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  for (const [t, code] of [[59, "94287082"], [1111111109, "07081804"], [2000000000, "69279037"]])
    assert.equal(game.totp(seed, t, 30, 8), code);
});

test("ข้ามด่านและปลอมคุกกี้ไม่ได้", async () => {
  const p = await player();
  for (const path of ["/signal", "/gate", "/helipad", "/escaped"]) assert.equal((await p.get(path)).to, "/", path);
  await p.start();
  assert.equal((await p.get("/helipad")).status, 303);
  assert.equal((await p.get("/api/me")).status, 401);
  assert.equal((await p.get("/phone")).status, 403, "ยังไม่ใส่รหัสผ่าน ดู OTP ไม่ได้");
  const mac = p.cookie.split(".")[1];
  const fake = Buffer.from(JSON.stringify({ started: p.clock.now, finished: 1, stage: 3 })).toString("base64url");
  for (const c of [`last_dose=${fake}.${mac}`, `last_dose=${fake}`, "last_dose=.", "last_dose=%%%.x"]) {
    p.cookie = c;
    assert.equal((await p.get("/escaped")).status, 303, c);
  }
});

test("คำตอบไม่หลุดไปถึงผู้เล่น", async () => {
  const p = await player();
  await p.toPad();
  let seen = "";
  for (const path of ["/", "/signal", "/gate", "/helipad", "/api", "/api/me", "/api/policy"]) seen += (await p.get(path)).text;
  await p.start();
  await p.login();
  seen += (await p.get("/gate")).text;
  for (const f of readdirSync(new URL("../public/", import.meta.url)).filter(f => /\.(js|css)$/.test(f)))
    seen += readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
  seen += Buffer.from(p.cookie.split("=")[1].split(".")[0], "base64url");
  for (const secret of [PIN_CLUE, PIN, AIRCRAFT, account.password, p.seed(), cfg.flag, cfg.place_name, String(cfg.crypto.kanin_private)])
    assert.ok(!seen.includes(secret), secret);
  for (const path of ["/config.json", "/static/../config.json", "/static/%2e%2e/config.json", "/static/..%2fconfig.json", "/solution/solve.js"])
    assert.equal((await p.get(path)).status, 404, path);
});

test("ด่าน 2: OTP หมดอายุใช้ไม่ได้", async () => {
  const p = await player();
  await p.start();
  await p.login();
  await p.form("/gate", { pin: PIN });
  const old = JSON.parse((await p.get("/phone")).text).code;
  p.clock.now += 60;
  await p.form("/gate", { otp: old });
  assert.equal((await p.get("/helipad")).status, 303);
  await p.form("/gate", { otp: p.otp() });
  assert.equal((await p.get("/helipad")).status, 200);
});

test("ด่าน 2: QR ให้หลังผ่านรหัสผ่านและ PIN และรหัสจาก QR ใช้ผ่านประตูได้", async () => {
  const p = await player(), q = await player();
  await p.start();
  await p.login();
  assert.doesNotMatch((await p.get("/gate")).text, /otpauth:/, "มีแค่รหัสผ่าน ผูกมือถือไม่ได้");
  assert.equal((await p.get("/phone")).status, 403);
  await p.form("/gate", { pin: PIN });
  const { text } = await p.get("/gate");
  assert.match(text, /<svg/);
  const seed = /otpauth:[^"]*secret=([A-Z2-7]{32})&amp;issuer/.exec(text)[1];
  await q.start();
  assert.notEqual(seed, q.seed(), "แต่ละทีมได้ seed ของตัวเอง");
  await p.form("/gate", { otp: game.totp(seed, p.clock.now - 30) });
  assert.equal((await p.get("/helipad")).status, 200, "นาฬิกามือถือช้า 30 วินาทียังใช้ได้");
});

test("ด่าน 2: OTP เดิมใช้ซ้ำไม่ได้ แม้ย้อนคุกกี้กลับ", async () => {
  const p = await player();
  await p.start();
  await p.login();
  await p.form("/gate", { pin: PIN });
  const before = p.cookie, otp = p.otp();
  await p.form("/gate", { otp });
  p.cookie = before;
  await p.form("/gate", { otp });
  assert.equal((await p.get("/helipad")).status, 303);
  p.clock.now += 30;
  await p.form("/gate", { otp: p.otp() });
  assert.equal((await p.get("/helipad")).status, 200);
});

test("ด่าน 2: ผิด 5 ครั้งล็อก แม้เริ่มเกมใหม่", async () => {
  const p = await player();
  await p.start();
  await p.login();
  for (let i = 0; i < 5; i++) await p.form("/gate", { pin: "000000" });
  await p.start();
  await p.login();
  const { text } = await p.get("/gate");
  assert.match(text, /ระบบล็อก/);
  assert.match(text, /name="username"/);
});

test("ด่าน 3: ต้องครบ role ชั้นความลับ และรหัสเครื่อง", async () => {
  const p = await player();
  await p.toPad();
  const status = async (...args) => (await p.api(...args)).status;
  assert.equal(await status("GET", "/api/cabinet"), 403);
  assert.equal(await status("POST", "/api/clearance", { level: 3 }), 200);
  assert.equal(await status("POST", "/api/clearance/approve"), 403, "ผู้ช่วยอนุมัติไม่ได้");
  assert.equal(await status("PATCH", "/api/me", { clearance: 3 }), 403);
  assert.equal((await p.api("PATCH", "/api/me", { nickname: "x" })).role, "assistant");
  assert.equal((await p.api("PATCH", "/api/me", { role: "flight_officer" })).clearance, 1);
  assert.equal(await status("POST", "/api/key", { aircraft: AIRCRAFT }), 403, "ชั้นความลับไม่พอ");
  assert.equal(await status("POST", "/api/clearance/approve"), 200);
  assert.equal(await status("GET", "/api/cabinet"), 200);
  assert.equal(await status("POST", "/api/launch"), 403, "ยังไม่มีกุญแจ");
  assert.equal(await status("POST", "/api/key", { aircraft: ` ${AIRCRAFT.toLowerCase()} ` }), 200);
  await p.api("PATCH", "/api/me", { role: "assistant" });
  assert.equal(await status("POST", "/api/launch"), 403, "role ไม่ใช่แล้ว");
  await p.api("PATCH", "/api/me", { role: "flight_officer" });
  assert.equal(await status("POST", "/api/launch"), 200);
  assert.ok((await p.get("/escaped")).text.includes(cfg.flag));
});

test("ด่าน 3: เดารหัสเครื่องผิด 5 ครั้งถูกล็อก", async () => {
  const p = await player();
  await p.toKey();
  for (let i = 0; i < 5; i++) await p.api("POST", "/api/key", { aircraft: "0000-Z00" });
  assert.equal((await p.api("POST", "/api/key", { aircraft: AIRCRAFT })).status, 429);
});

test("ครบเวลาแล้วแพ้ ขึ้นบินทันแล้วไม่แพ้", async () => {
  const p = await player(), limit = cfg.time_limit_minutes * 60;
  await p.toKey();
  p.clock.now += limit;
  assert.equal((await p.get("/helipad")).to, "/lost");
  assert.equal((await p.api("POST", "/api/key", { aircraft: AIRCRAFT })).status, 410);
  assert.equal((await p.get("/lost")).status, 200);
  assert.equal((await p.form("/reset")).to, "/");
  const q = await player();
  await q.toKey();
  await q.api("POST", "/api/key", { aircraft: AIRCRAFT });
  await q.api("POST", "/api/launch");
  q.clock.now += limit;
  assert.equal((await q.get("/escaped")).status, 200);
});

test("ข้อมูลแปลก ๆ ไม่ทำให้เซิร์ฟเวอร์ล้ม", async () => {
  const p = await player();
  await p.toKey();
  for (const body of ["[]", "null", "{", '{"role":[]}', '{"role":"constructor"}', '{"nickname":5}', '{"level":"3"}', '{"aircraft":{}}', '{"S":"-1"}'])
    for (const [method, path] of [["PATCH", "/api/me"], ["POST", "/api/clearance"], ["POST", "/api/key"], ["POST", "/tools/open"]])
      assert.ok((await p.send(method, path, body, "application/json")).status < 500, `${path} ${body}`);
  assert.equal((await p.send("POST", "/tools/open", "x".repeat(70_000), "application/json")).status, 413);
  assert.equal((await p.send("DELETE", "/api/me")).status, 405);
  await p.form("/start", { team: "<script>alert(1)</script>" });
  assert.doesNotMatch((await p.get("/")).text, /<script>alert/);
});

test("ค่าที่ใส่ผิดถูกปฏิเสธ และไฟล์ตัวอย่างใช้ได้", () => {
  game.loadConfig(new URL("../config.example.json", import.meta.url));
  for (const [k, v] of [["pin_clue", "12345"], ["pin_clue", "๑๒๓๔๕๖"], ["aircraft_clue", "123-A56"]]) {
    const broken = structuredClone(cfg);
    broken[k].value = v;
    assert.throws(() => game.validateConfig(broken));
  }
  assert.throws(() => game.validateConfig({ ...cfg, door_number: 1 }));
});
