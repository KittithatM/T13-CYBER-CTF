// หน้าแรก ฉากหนีทัน และฉากระเบิดลง
import * as audio from "./audio.js";
import * as horde from "./horde.js";
import { $ } from "./main.js";

const scene = document.body.classList;
if (scene.contains("dawn")) audio.rotorPower(1);
else if (scene.contains("lost")) audio.blast();
else {
  horde.oldPrints(2);
  $(".ward").addEventListener("pointerdown", () => horde.alert(1));   // เคาะกระจก
}
$(".start")?.addEventListener("submit", () => {
  sessionStorage.clear();
  audio.setEnabled($("#want-sound").checked);
});
