// เครื่องมือด่าน 1 ใช้ร่วมกันทุกโหมด คิดจากเลขที่ผู้เล่นกรอกเอง ไม่มีคำตอบอยู่ในไฟล์นี้
const unbase64 = (t) => new TextDecoder().decode(Uint8Array.from(atob(t.trim()), (c) => c.charCodeAt(0)));
function whole(v, name) { const n = Number(String(v ?? "").replace(/[\s,]/g, "")); if (!String(v ?? "").trim() || !Number.isInteger(n) || n < 0) throw new Error(`ใส่ ${name} เป็นตัวเลข`); return n; }
// ไล่หา a ที่ g^a mod p = A ทำได้เพราะ p เล็ก
function findSecret(p, g, A) {
  p = whole(p, "p"); g = whole(g, "g"); A = whole(A, "A");
  if (p < 3 || p > 5e7) throw new Error("p ต้องอยู่ระหว่าง 3 ถึง 50 ล้าน"); if (g < 2 || g >= p) throw new Error("g ต้องมากกว่า 1 และน้อยกว่า p");
  for (let a = 0, v = 1; a < p; a++) { if (v === A) return a; v = v * g % p; }
  throw new Error("หาไม่เจอ ตรวจเลข p, g, A อีกครั้ง");
}
function powmod(b, e, p) {
  b = BigInt(whole(b, "B")); e = BigInt(whole(e, "a")); p = BigInt(whole(p, "p")); if (p < 2n) throw new Error("p ต้องมากกว่า 1");
  let r = 1n; for (b %= p; e; e >>= 1n) { if (e & 1n) r = r * b % p; b = b * b % p; } return String(r);
}
// คำอธิบายตัวแปร Diffie-Hellman ใช้ทั้งโหมดเว็บ 3D และ Linux
const DH_HELP = {
  p: "จำนวนเฉพาะ ใช้เป็นตัวหารเอาเศษ (mod)",
  g: "เลขฐาน ใช้ยกกำลัง",
  A: "เลขที่ฝ่ายแรกส่งให้อีกฝ่าย = g^a mod p",
  B: "เลขที่ฝ่ายที่สองส่งกลับ = g^b mod p",
  a: "เลขลับของฝ่ายแรก ไม่มีใครส่งมา ต้องหาเอง",
  S: "กุญแจร่วม = B^a mod p ใช้เปิดชั้นใน",
};
// เลื่อนตัวอักษรอังกฤษกลับ n ตัว (Caesar) ใช้ถอดรหัสในไดอารีด่าน 3
function shiftBack(text, n) {
  n = whole(n, "จำนวนที่เลื่อน") % 26; if (!String(text ?? "").trim()) throw new Error("ใส่ข้อความที่จะถอด");
  return text.trim().replace(/[a-z]/gi, (c) => { const a = c < "a" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - a - n + 26) % 26 + a); });
}
const teamLabel = (t) => t.startsWith("ทีม") ? t : "ทีม " + t;
