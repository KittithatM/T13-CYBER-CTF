// ด่าน 2: สลักประตูหดเมื่อผ่านแต่ละปัจจัย ใส่ผิดแล้วข้างหลังประตูจะทุบกลับมา และโทรศัพท์แสดง OTP
import * as audio from "./audio.js";
import * as horde from "./horde.js";
import { $, call, isStill } from "./main.js";

const gate = $("#gate"), step = Number(gate.dataset.step);
const before = Number(sessionStorage.getItem("gate") ?? 0), bad = document.body.dataset.flash === "bad";
const fails = bad ? Number(sessionStorage.getItem("fails") ?? 0) + 1 : Number(sessionStorage.getItem("fails") ?? 0);
sessionStorage.setItem("gate", step);
sessionStorage.setItem("fails", fails);
horde.oldPrints(Math.min(4, fails));

// แสดงสถานะเดิมก่อน แล้วค่อยเลื่อนไปสถานะใหม่ให้เห็นสลักขยับ
const show = n => {
  for (let i = 1; i <= 3; i++) gate.classList.toggle(`open${i}`, n >= i);
  gate.classList.toggle("opened", n >= 3);
};
if (step > before && !isStill()) {
  show(before);
  setTimeout(() => {
    for (let i = 1; i <= Math.min(step, 3); i++) gate.classList.add(`open${i}`);
    audio.clunk();
  }, 450);
  if (step >= 3) setTimeout(() => { gate.classList.add("opened"); audio.clunk(); audio.groan(); }, 1500);
} else show(step);
if (bad) gate.classList.add("alarm");

const input = $("[data-keypad]");
if (input) {
  const pad = document.createElement("div");
  pad.className = "keypad";
  for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "ลบ", "0"]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = k;
    b.addEventListener("click", () => {
      audio.key();
      horde.stir(0.04);
      input.value = k === "ลบ" ? input.value.slice(0, -1) : (input.value + k).slice(0, 6);
    });
    pad.append(b);
  }
  input.closest("label").after(pad);
  if (matchMedia("(hover: hover)").matches) input.focus({ preventScroll: true });
}

if ($("#phone")) (async function refresh() {
  let wait = 1000;
  try {
    const { ok, data } = await call("GET", "/phone");
    if (ok) {
      $("#otp").textContent = `${data.code.slice(0, 3)} ${data.code.slice(3)}`;
      $("#left").textContent = `เหลืออีก ${data.left} วินาที`;
      $("#life").style.width = `${data.left / 30 * 100}%`;
      $("#phone").classList.toggle("dying", data.left <= 6);
    }
  } catch { wait = 3000; }
  setTimeout(refresh, wait);
})();
