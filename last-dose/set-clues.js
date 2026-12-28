// ใส่เบาะแสภาคสนามจริงลงใน config.json
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

import * as game from "./lib/game.js";

const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();

async function ask(label, current) {
  process.stdout.write(`${label}\n  [Enter = คงค่าเดิม: ${current}]\n> `);
  const answer = ((await lines.next()).value ?? "").trim();
  console.log();
  return answer || current;
}
async function askClue(clue, label) {
  const old = clue.value;
  clue.value = await ask(label, old);
  clue.how_to_read = await ask("วิธีอ่านคำตอบ ที่ผู้เล่นจะเห็น", clue.how_to_read);
  if (clue.value !== old) clue.is_placeholder = false;
  return clue.value !== old;
}

const cfg = game.readConfig();
console.log("=== เบาะแสด่าน 2: หมุดริมน้ำ ===\n");
cfg.place_name = await ask("ชื่อสถานที่ ที่ผู้เล่นจะถอดได้จากด่าน 1", cfg.place_name);
if (await askClue(cfg.pin_clue, "เลขจากหมุดจริง 6 หลัก (2 หลัก 3 ชุดต่อกัน)"))
  cfg.door_number = Number(cfg.pin_clue.value) + randomInt(100_000, 1_000_000);   // สุ่ม PIN ใหม่ แล้วคำนวณเลขบนประตู
console.log("=== เบาะแสด่าน 3: เฮลิคอปเตอร์ ===\n");
await askClue(cfg.aircraft_clue, "รหัสบนเครื่องจริง รูปแบบ NNNN-XNN");
cfg.aircraft_clue.value = game.cleanAircraft(cfg.aircraft_clue.value);
rl.close();

try {
  game.validateConfig(cfg);
  writeFileSync(game.CONFIG_PATH, JSON.stringify(cfg, null, 2) + "\n");
  console.log(`บันทึกแล้ว เลขบนประตูคือ ${cfg.door_number} และ PIN คือ ${game.labPin(cfg)}`);
  console.log("ปิดแล้วเปิดเซิร์ฟเวอร์ใหม่เพื่อใช้ค่าใหม่");
} catch (err) {
  console.error(`ยังไม่ได้บันทึก: ${err.message}`);
  process.exitCode = 1;
}
