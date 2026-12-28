// รัน: node --test   (ข้อแรกคือเฉลยทั้งเกม)
const test = require("node:test"), assert = require("node:assert"), fs = require("fs");
const { createApp, modpow, unwrap, hotp, shift, loadConfig } = require("./server"), cfg = loadConfig();

const TEAM = "ทีมทดสอบ <b>ชื่อยาว</b> ".repeat(20).trim();
async function start(t) {
  const app = await createApp(cfg); await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`; let token = "";
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, body: body && JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const j = await r.json(); if (j.token) token = j.token; return { status: r.status, ...j };
  };
  return { base, call };
}
// แก้แบบผู้เล่น: ใช้เฉพาะข้อมูลที่เกมให้
async function stage1(call) {
  const { text } = await call("GET", "/api/signal"), m = JSON.parse(Buffer.from(text, "base64"));
  let a = 0, v = 1; while (v !== m.A) { v = (v * m.g) % m.p; a++; }
  const S = modpow(m.B, a, m.p); assert.deepEqual((await unwrap(text, S)).place, cfg.place);
  return call("POST", "/api/open", { s: S, team: TEAM });
}
async function stage2(call) {
  const { note } = await stage1(call); await call("POST", "/api/password", note); await call("POST", "/api/pin", { pin: cfg.pin });
  return call("POST", "/api/otp", { otp: (await call("GET", "/api/phone")).otp });
}

// ถอดรหัสนักบินจากไดอารี เข้าเป็นนักบิน สร้างบัญชีทีม แล้วให้สิทธิ์
async function pilot(call) {
  const { diary } = await call("GET", "/api/state"), [, username, enc] = diary.match(/บัญชี: (\S+)\nรหัสผ่าน: (\S+)/);
  assert.equal((await call("POST", "/api/su", { username, password: shift(enc, -6) })).me.role, "pilot");
}
async function team(call) {
  await pilot(call); await call("POST", "/api/useradd", { username: "bun", password: "test1234" });
  return call("POST", "/api/grant", { username: "bun" });
}
const MINE = { username: "bun", password: "test1234" };

test("OTP ตรงกับค่าทดสอบ RFC 4226", () => assert.equal(hotp(Buffer.from("12345678901234567890"), 1), "287082"));
test("เล่นครบ 3 ด่านได้ FLAG", async (t) => {
  const { call } = await start(t); assert.equal((await stage2(call)).stage, 3);
  assert.equal((await call("GET", "/api/state")).team, TEAM); await team(call); await call("POST", "/api/logout", { all: true });
  assert.equal((await call("POST", "/api/su", MINE)).me.role, "flight_approver"); assert.equal((await call("POST", "/api/approve")).me.clearance, 3); assert.equal((await call("POST", "/api/key")).status, 403);
  assert.equal((await call("POST", "/api/aircraft", { code: ` ${cfg.aircraft.toLowerCase().replace("-", " ")} ` })).status, 200);
  assert.equal((await call("POST", "/api/key")).log.length, 3);
  assert.equal((await call("POST", "/api/takeoff")).flag, cfg.flag);
});
test("ข้ามด่านไม่ได้", async (t) => {
  const { call } = await start(t);
  for (const u of ["/api/state", "/api/phone"]) assert.equal((await call("GET", u)).status, 401);
  assert.equal((await call("POST", "/api/open", { s: 1, team: "a" })).status, 400);
  const { note } = await stage1(call);
  assert.equal((await call("POST", "/api/pin", { pin: cfg.pin })).status, 403);
  await call("POST", "/api/password", note);
  assert.equal((await call("POST", "/api/otp", { otp: (await call("GET", "/api/phone")).otp })).status, 403);
  for (const [m, u] of [["POST", "/api/su"], ["POST", "/api/logout"], ["POST", "/api/useradd"], ["POST", "/api/grant"], ["POST", "/api/approve"], ["POST", "/api/aircraft"], ["POST", "/api/key"], ["POST", "/api/takeoff"]]) assert.equal((await call(m, u, {})).status, 403, u);
});
test("PIN = เลขล็อก - เลขจากหมุด และใส่เลขจากหมุดตรง ๆ ไม่ผ่าน", async (t) => {
  const { call } = await start(t); const { note, lockNo } = await stage1(call); assert.equal(lockNo, undefined);
  const v = await call("POST", "/api/password", note);
  assert.equal(String(v.lockNo - cfg.site_code).padStart(6, "0"), cfg.pin);
  assert.equal((await call("POST", "/api/pin", { pin: cfg.site_code })).status, 400);
  assert.equal((await call("POST", "/api/pin", { pin: cfg.pin })).pinOk, true);
});
test("ด่าน 3: มีแต่นักบินที่สร้างบัญชีและให้สิทธิ์ได้", async (t) => {
  const { call } = await start(t); const v = await stage2(call); assert.ok(!v.diary.includes(cfg.pilot.password));
  for (const u of ["useradd", "grant", "takeoff"]) assert.equal((await call("POST", "/api/" + u, MINE)).status, 403, u);
  assert.equal((await call("PATCH", "/api/me", { role: "flight_approver" })).status, 404);
  assert.equal((await call("POST", "/api/su", { username: cfg.pilot.username, password: "x" })).status, 401);
  assert.deepEqual(v.perms.map((p) => p.can[0]), ["r-", "rw"]);
  await pilot(call);
  for (const username of [cfg.account.username, cfg.pilot.username]) assert.equal((await call("POST", "/api/grant", { username })).status, 403);
  for (const [username, want] of [["Bad Name", 400], ["root", 409], [cfg.pilot.username, 409], ["__proto__", 400], ["bun", 200], ["bun", 409]]) assert.equal((await call("POST", "/api/useradd", { username, password: "test1234" })).status, want, username);
  assert.ok(!JSON.stringify(await call("GET", "/api/state")).includes("test1234"));
});
test("ด่าน 3: ต้อง logout บัญชีผู้ช่วยก่อนขอระดับความลับ", async (t) => {
  const { call } = await start(t); await stage2(call); assert.equal((await call("POST", "/api/approve")).status, 409);
  await team(call); assert.deepEqual((await call("POST", "/api/su", MINE)).sessions, [cfg.account.username, cfg.pilot.username, "bun"]);
  assert.equal((await call("POST", "/api/approve")).status, 409);
  assert.equal((await call("POST", "/api/logout")).me.role, "pilot");
  const out = await call("POST", "/api/logout", { all: true }); assert.equal(out.me.role, "none"); assert.equal((await call("POST", "/api/approve")).status, 403);
  await call("POST", "/api/su", MINE); assert.equal((await call("POST", "/api/approve")).status, 200);
});
test("ต้องใส่ชื่อทีม", async (t) => { const { call } = await start(t); assert.equal((await call("POST", "/api/open", { s: 1, team: "  " })).error, "ใส่ชื่อทีมก่อน"); });
test("PIN ผิด 5 ครั้งแล้วล็อก แม้เริ่มเกมใหม่", async (t) => {
  const { call } = await start(t);
  for (let i = 0; i < 2; i++) {
    const { note } = await stage1(call); await call("POST", "/api/password", note);
    if (!i) for (const want of [401, 401, 401, 401, 429]) assert.equal((await call("POST", "/api/pin", { pin: "000000" })).status, want);
    assert.equal((await call("POST", "/api/pin", { pin: cfg.pin })).status, 429);
  }
});
test("คำตอบไม่หลุดไปหน้าเว็บ และรูปไม่มีข้อมูลแฝง", async (t) => {
  const { base, call } = await start(t); const { text } = await call("GET", "/api/signal");
  const all = await (await fetch(base + "/")).text() + await (await fetch(base + "/linux")).text() + await (await fetch(base + "/tools.js")).text() + await (await fetch(base + "/3d/world.js")).text() + text + Buffer.from(text, "base64");
  for (const s of [cfg.flag, cfg.pin, cfg.site_code, cfg.aircraft, ...cfg.aircraft.split("-"), cfg.place, cfg.account.password, cfg.pilot.password, cfg.pilot.username, String(cfg.dh.a), ...(cfg.secret_words || [])]) assert.ok(!all.includes(s), s);
  for (const u of ["/config.json", "/test.js", "/../config.json", "/%2e%2e/config.json"]) assert.equal((await fetch(base + u)).status, 404);
  for (const f of ["photo.jpg", "site.jpg"]) assert.ok(!fs.readFileSync(__dirname + "/public/" + f).includes("Exif"), f);
});
test("ไฟล์ของทั้งสามโหมดโหลดได้ครบ", async (t) => {
  const { base } = await start(t);
  for (const u of ["/", "/linux", "/horde.js", "/tools.js", "/mode-linux.jpg", "/photo.jpg", "/site.jpg", "/mode-web.jpg", "/mode-3d.jpg", "/3d/world.js", "/3d/three.module.js", "/3d/three.core.js"]) { const r = await fetch(base + u); assert.equal(r.status, 200, u); await r.arrayBuffer(); }
});
