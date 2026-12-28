// ด่าน 3: สั่งงานลานจอดผ่าน API ไฟเขียวครบ 3 ดวงแล้วเครื่องพร้อมขึ้น
import * as audio from "./audio.js";
import * as horde from "./horde.js";
import { $, OFFLINE, call, isStill } from "./main.js";

const pad = $("#pad"), screen = $(".screen");
let before;

/** เล่น animation ใน CSS ซ้ำได้ทุกครั้งที่เรียก */
function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

async function refresh() {
  const { ok, data: me } = await call("GET", "/api/me");
  if (!ok) return;
  $("#role").textContent = me.role;
  $("#user").textContent = me.username;
  $("#nickname").textContent = me.nickname;
  $("#clearance").textContent = `${me.clearance} จาก 3`;
  $("#pending").textContent = me.pending_clearance ? `ขอเป็นชั้น ${me.pending_clearance}` : "ไม่มี";
  if (before && before.role !== me.role) { replay($("#badge"), "swap"); audio.clunk(); }

  const lamps = { role: [me.role === "flight_officer", me.role], clearance: [me.clearance >= 3, `ชั้น ${me.clearance}`], key: [me.has_key, me.has_key ? "ได้กุญแจแล้ว" : "ยังไม่มีกุญแจ"] };
  let green = 0;
  for (const [name, [on, text]] of Object.entries(lamps)) {
    const el = $(`#lamp-${name}`);
    el.classList.toggle("on", on);
    $("span", el).textContent = text;
    green += on;
  }
  // ใบพัดหมุนเร็วขึ้นตามจำนวนไฟเขียว และเสียงเครื่องดึงผู้ติดเชื้อเข้ามา
  pad.dataset.power = green;
  audio.rotorPower(green / 3);
  if (before && green > before.green) {
    horde.stir(0.5);
    pad.scrollIntoView({ block: "center", behavior: isStill() ? "auto" : "smooth" });
  }
  $("#ready").hidden = green < 3;
  before = { role: me.role, green };
}

async function send(method, path, payload) {
  const out = $("#response");
  try {
    const r = await call(method, path, payload);
    out.textContent = `${method} ${path}  ->  ${r.status}\n\n${JSON.stringify(r.data, null, 2)}`;
    screen.classList.remove("denied");
    if (r.status === 403 || r.status === 429) { replay(screen, "denied"); audio.wrong(); }
    if (r.data.launched) return liftOff(r.data.next);
    if (r.status === 410) { location.href = "/lost"; return; }
    await refresh();
  } catch { out.textContent = OFFLINE; }
}

function liftOff(next) {
  pad.scrollIntoView({ block: "center", behavior: isStill() ? "auto" : "smooth" });
  pad.classList.add("away");
  setTimeout(() => { location.href = next; }, isStill() ? 0 : 4200);
}

$("#api").addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.target), method = f.get("method"), path = f.get("path").trim();
  if (!/^\/api(\/|$)/.test(path)) { $("#response").textContent = "path ต้องขึ้นต้นด้วย /api"; return; }
  send(method, path, method === "GET" ? undefined : f.get("body"));
});
$("#launch").addEventListener("click", () => send("POST", "/api/launch", "{}"));
refresh().catch(() => { $("#response").textContent = OFFLINE; });
