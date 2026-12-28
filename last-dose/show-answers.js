// พิมพ์เฉลยทุกด่านตามค่าใน config.json ตอนนี้ (สำหรับทีมเท่านั้น)
import * as game from "./lib/game.js";

const cfg = game.loadConfig(), { p, g, kanin_private: a } = cfg.crypto, { inner } = game.buildIntercept(cfg);
const S = game.modPow(BigInt(inner.B), BigInt(a), BigInt(p));
console.log(`
ด่าน 1: ถอดรหัส
  ถอด Base64 ได้   p = ${p}, g = ${g}, A = ${inner.A}, B = ${inner.B}
  เลขลับ a         ${a}
  S = B^a mod p    ${S}
  ได้              ${cfg.place_name}
                   ${cfg.account.username} / ${cfg.account.password}

ด่าน 2: เข้าห้องแล็บ
  เลขบนประตู       ${cfg.door_number}
  เลขจากหมุด       ${cfg.pin_clue.value}${cfg.pin_clue.is_placeholder ? "  (ค่าสมมติ)" : ""}
  PIN              ${cfg.door_number} - ${cfg.pin_clue.value} = ${game.labPin(cfg)}
  OTP              สแกน QR บนหน้าเว็บด้วยแอป Authenticator

ด่าน 3: เอาเครื่องขึ้น
  PATCH /api/me                  {"role": "flight_officer"}
  POST  /api/clearance           {"level": 3}
  POST  /api/clearance/approve
  GET   /api/cabinet             (อ่านบันทึกคืนเกิดเหตุ)
  POST  /api/key                 {"aircraft": "${cfg.aircraft_clue.value}"}${cfg.aircraft_clue.is_placeholder ? "  (ค่าสมมติ)" : ""}
  POST  /api/launch

Flag  ${cfg.flag}
`);
