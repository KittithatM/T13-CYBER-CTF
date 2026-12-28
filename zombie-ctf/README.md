# โดสสุดท้าย (The Last Dose) - CPE CTF 2027

ต้นแบบ Node.js 18 ขึ้นไป ไม่ต้อง `npm install` เกมเดียว เลือกเล่นได้ 3 แบบ (เว็บ / Linux / 3D) โจทย์และ Flag ชุดเดียวกัน

| ทำอะไร | วิธี |
|---|---|
| เปิดเกม | ดับเบิลคลิก `start-game.bat` หรือ `node server.js` แล้วเข้า http://127.0.0.1:4027 |
| ให้เครื่องอื่นใน Wi-Fi เล่น | PowerShell: `$env:HOST="0.0.0.0"; node server.js` |
| ทดสอบ | `node --test` |

## 3 ด่าน
1. **ถอดรหัส (Cryptography):** ชั้นนอก Base64 ชั้นใน AES-256-GCM กุญแจมาจาก Diffie-Hellman ที่ใช้ p เล็ก เปิดแล้วได้ชื่อสถานที่และบัญชีสำรอง เครื่องมือถอดอยู่ในเกมครบ (`public/tools.js`) ไม่ต้องใช้โปรแกรมอื่น
2. **เข้าห้องแล็บ (Entity Authentication):** รหัสผ่าน + PIN จากหมุดจริง (ภาคสนาม 1) + OTP (TOTP) เข้าได้แล้วได้ยา
3. **เอาเครื่องขึ้น (Authorization):** RBAC + MLS + ABAC ต้องไปดูเฮลิคอปเตอร์จริง (ภาคสนาม 2) มีช่องโหว่ที่ตั้งใจ 2 จุด คือ แก้ `role` ตัวเองได้ และอนุมัติคำขอของตัวเองได้

ตอนจบมีแบบเดียว: ได้กุญแจแล้วขึ้นบินพร้อมยา ได้ Flag ถ้าครบ 2 ชั่วโมงก่อนจะแพ้ (เวลานับในหน้าเว็บ server ยังไม่ได้ตรวจ)

## API (ใช้เป็นแบบตอนเขียนเวอร์ชัน Rust)
| เส้นทาง | ส่ง |
|---|---|
| `GET /api/signal` | - |
| `POST /api/open` | `s` ได้ `token` ใช้ต่อใน `Authorization: Bearer` |
| `GET /api/state`, `GET /api/phone` | - |
| `POST /api/password` | `username, password` |
| `POST /api/pin`, `POST /api/otp` | `pin` / `otp` |
| `PATCH /api/me` | `nickname` |
| `POST /api/approve`, `POST /api/key`, `POST /api/takeoff` | - |
| `POST /api/aircraft` | `code` |

PIN และรหัสเครื่อง ผิดครบ 5 ครั้งจะล็อก 5 นาที และเพิ่มเท่าตัวทุกรอบ ปลดล็อกได้โดยเปิด server ใหม่ (ทุกคนต้องเริ่มใหม่)

## ก่อนแข่ง
- ให้ 2 คนยืนยัน `pin` และ `aircraft` ที่หน้างาน แก้ใน `config.json` แล้วตั้ง `confirmed_on_site` เป็น `true`
- `config.json` มีเฉลย จึงไม่อยู่ใน git ขอไฟล์จริงจากคนในทีมแล้ววางไว้ข้าง `server.js` ถ้าไม่มี เกมจะใช้ `config.example.json` ซึ่งเป็นค่าสมมติ
- โค้ดบอกวิธีผ่านด่าน 3 ก่อนแข่งควรตั้ง repo เป็น private และให้ผู้เล่นเข้าผ่าน URL เท่านั้น
- `public/photo.jpg` ตัดหางเครื่องออกแล้ว ห้ามเปลี่ยนเป็นรูปที่เห็นคำตอบ
- ห้ามนำช่องโหว่ด่าน 3 ไปใช้กับระบบจริง
