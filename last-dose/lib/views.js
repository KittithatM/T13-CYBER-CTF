// หน้าเว็บทั้งหมด เขียนเป็น template literal ที่ escape ค่าให้อัตโนมัติ (บทพูดอยู่ใน story.js)
import * as story from "./story.js";

class Raw {
  constructor(text) { this.text = text; }
}
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const render = v =>
  v instanceof Raw ? v.text
    : Array.isArray(v) ? v.map(render).join("")
      : v === null || v === undefined || v === false ? ""
        : String(v).replace(/[&<>"']/g, ch => ESC[ch]);
const html = (parts, ...values) => new Raw(parts.reduce((out, part, i) => out + render(values[i - 1]) + part));

const ICON = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' fill='%23a3211c'/><path d='M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7z' fill='%23ece6d3'/></svg>";
const STAGES = [["/signal", "ถอดรหัส"], ["/gate", "ห้องแล็บ"], ["/helipad", "ลานจอด"]];

function layout(c, { title, cls = "", scripts = [] }, main) {
  const t = c.time;
  return html`<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title ? `${title} | โดสสุดท้าย` : "โดสสุดท้าย"}</title>
<link rel="stylesheet" href="/static/style.css">
<link rel="icon" href="${new Raw(ICON)}">
${["main", ...scripts].map(s => html`<script type="module" src="/static/${s}.js"></script>`)}
</head>
<body class="${cls}" data-flash="${c.flash?.kind}"${t && html` data-elapsed="${t.elapsed}" data-limit="${t.limit}" data-stopped="${Number(t.stopped)}"`}>
<canvas id="wall" aria-hidden="true"></canvas>
<div id="dark" aria-hidden="true"></div>
<canvas id="veins" aria-hidden="true"></canvas>
${t && html`<header class="status">
  <a class="mark" href="/">โดสสุดท้าย</a>
  <div class="infection">
    <div class="infection-text"><span>ระเบิดลงในอีก <b id="clock" class="mono"></b></span><span>เชื้อลามแล้ว <b id="level">0%</b></span></div>
    <div class="track"><div id="fill"></div></div>
  </div>
  <nav aria-label="ด่าน">${STAGES.map(([path, name], n) => c.stage > n || n === 1
    ? html`<a href="${path}"${c.path === path && html` aria-current="page"`}>${name}</a>`
    : html`<span>${name}</span>`)}</nav>
</header>`}
<main>
${c.flash && html`<p class="notice ${c.flash.kind}" role="status">${c.flash.text}</p>`}
${main}
</main>
<footer>
  <button class="link" id="sound" aria-pressed="false">เสียง: ปิด</button>
  <button class="link" id="motion" aria-pressed="true">ภาพเคลื่อนไหว: เปิด</button>
  ${t && html`<form method="post" action="/reset" id="reset"><button class="link">เริ่มเกมใหม่</button></form>`}
  ${c.placeholder && html`<span class="warn">โหมดทดสอบ: ยังใช้เบาะแสสมมติ</span>`}
  <span>${story.DISCLAIMER}</span>
</footer>
</body>
</html>`.text;
}

const graffiti = (text, style) => html`<p class="graffiti" style="${style}" aria-hidden="true">${text}</p>`;

function hints(c, n) {
  const { opened, total } = c.hints(n);
  return html`<section class="hints" id="hints">
  <h2>คำใบ้เมื่อติด</h2>
  ${opened.length > 0 && html`<ol>${opened.map(h => html`<li>${h}</li>`)}</ol>`}
  ${opened.length < total && html`<form method="post" action="/hint/${n}"><button class="quiet">เปิดคำใบ้ข้อ ${opened.length + 1} จาก ${total}</button></form>`}
</section>`;
}

const ward = (count, mood) => html`<div class="ward"><canvas data-horde="${count}"${mood && html` data-mood="${mood}"`}></canvas><div class="prints"></div></div>`;

const helicopter = html`<svg class="heli" viewBox="0 0 640 260" aria-hidden="true">
  <g fill="#121917">
    <path d="M96 120q14-46 82-50l128-4q34 0 48 34l16 14 196 6v18l-190 12q-18 40-66 44H160q-58-4-68-40-4-18 4-34z"/>
    <path d="M548 112l30-62h26l-14 62 12 28h-40z"/>
    <path d="M214 74h92l-14-22h-64z"/><rect x="254" y="26" width="10" height="30"/>
    <path d="M150 226h196v8H140q-16 0-22-14l8-3q5 9 24 9z"/><path d="M188 192l-10 36h8l12-36zM300 192l10 36h-8l-12-36z"/>
  </g>
  <path class="cockpit" d="M108 122q14-36 60-40l12 48h-74z"/><path class="cockpit" d="M196 84h50v46h-42zM260 84h48l10 46h-58z"/>
  <ellipse class="rotor" cx="259" cy="26" rx="236" ry="5"/>
  <g class="tail"><path d="M588 34v60" stroke="#121917" stroke-width="7"/></g>
</svg>`;

export function index(c, minutes) {
  return layout(c, { cls: "home", scripts: ["home"] }, html`
<section class="hero">
  ${ward(9)}
  <h1>โดส<br>สุดท้าย</h1>
  <div class="paper taped">
    <p class="doc-head">คำสั่งปิดพื้นที่ มทส.</p>
    ${story.opening(minutes).map(p => html`<p>${p}</p>`)}
    ${c.stage ? html`<p><a class="button" href="${["/", "/signal", "/gate", "/helipad"][c.stage]}">กลับไปที่ภารกิจของ ${c.team}</a></p>`
    : html`<form method="post" action="/start" class="start">
      <label for="team">ชื่อทีมกู้ยา</label>
      <input id="team" name="team" maxlength="40" autocomplete="off" required>
      <label class="check"><input type="checkbox" id="want-sound" checked> เปิดเสียงประกอบ</label>
      <button>เข้าเขตกักกัน</button>
    </form>`}
    <p class="fiction">${story.DISCLAIMER}</p>
  </div>
</section>
<section class="brief">
  <p><b>ต้องเดินจริง</b> คำตอบสองจุดอยู่บนของจริงในพื้นที่สาธารณะของ มทส. อ่านจากพื้นและนอกราวกั้น ห้ามปีนหรือจับ</p>
  <p><b>ต้องมี</b> คอมพิวเตอร์หนึ่งเครื่อง และคนที่พร้อมออกไปข้างนอก</p>
  <p><b>ชนะเมื่อ</b> ขึ้นเฮลิคอปเตอร์พร้อมยาก่อนครบ ${minutes} นาที ถ้าไม่ทัน ระเบิดลง</p>
</section>
${graffiti("อย่าปล่อยให้ไฟดับ", "right:3%;bottom:1%;--r:-5deg")}`);
}

export function signal(c, blob) {
  return layout(c, { title: "ถอดรหัส", scripts: ["signal"] }, html`
<section class="title">
  <h1>ถอดรหัส</h1>
  <p class="lead">ข้อความสุดท้ายจากห้องแล็บถึงทีมแพทย์ยังวนอยู่ในอากาศ มันบอกว่ายาอยู่ที่ไหน แต่ถูกเข้ารหัสไว้สองชั้น</p>
</section>
<section class="receiver" id="receiver">
  <div class="scope"><canvas id="scope" aria-hidden="true"></canvas><output id="freq" for="dial">24.3</output></div>
  <div class="tuning">
    <label for="dial">หมุนหาคลื่น ช่องฉุกเฉินของห้องแล็บคือ 27.0 MHz</label>
    <input type="range" id="dial" min="24" max="30" step="0.1" value="24.3">
    <div class="scale" aria-hidden="true">${[24, 25, 26, 27, 28, 29, 30].map(n => html`<span>${n}</span>`)}</div>
  </div>
  <div class="speech">
    <div id="voice"><pre class="blob" tabindex="0">${blob}</pre><button type="button" class="quiet" id="copy">คัดลอกข้อความ</button></div>
    <p id="garble" class="blob" aria-hidden="true"></p>
  </div>
</section>
<section class="machine">
  <h2>เครื่องถอดรหัส</h2>
  <p class="lead">ใช้เครื่องนี้หรือ CyberChef ก็ได้</p>
  <ol class="steps">
    <li><form id="outer"><h3>ถอดชั้นนอก</h3>
      <label>ข้อความ Base64<textarea name="blob" rows="3" class="mono" spellcheck="false"></textarea></label>
      <button class="quiet">ถอด Base64</button><output></output></form></li>
    <li><form id="search"><h3>หาเลขลับ a</h3><p>ลองทุกค่าจนกว่า g<sup>a</sup> mod p จะเท่ากับ A</p>
      <div class="fields"><label>p<input name="p" inputmode="numeric" class="mono" autocomplete="off" required></label><label>g<input name="g" inputmode="numeric" class="mono" autocomplete="off" required></label><label>A<input name="A" inputmode="numeric" class="mono" autocomplete="off" required></label></div>
      <button class="quiet">ไล่หา</button><output class="counter"></output></form></li>
    <li><form id="shared"><h3>คำนวณกุญแจร่วม S</h3><p>S = B<sup>a</sup> mod p</p>
      <div class="fields"><label>B<input name="B" inputmode="numeric" class="mono" autocomplete="off" required></label><label>a<input name="a" inputmode="numeric" class="mono" autocomplete="off" required></label><label>p<input name="p" inputmode="numeric" class="mono" autocomplete="off" required></label></div>
      <button class="quiet">คำนวณ</button><output class="counter"></output></form></li>
    <li><form id="inner"><h3>เปิดชั้นใน</h3><p>กุญแจ AES-256-GCM มาจาก PBKDF2-SHA256 ของ S</p>
      <label>S<input name="S" inputmode="numeric" class="mono" autocomplete="off" required></label>
      <button>เปิดจดหมาย</button><output></output></form></li>
  </ol>
  <p id="onward"${c.stage < 2 && html` hidden`}><a class="button" href="/gate">ไปที่ประตูห้องแล็บ</a></p>
</section>
${hints(c, 1)}
${graffiti("เลขของเขาสั้นเกินไป", "right:0;top:20px;--r:-4deg")}
${graffiti("ได้ยินไหม", "right:6%;bottom:90px;--r:6deg")}`);
}

const FACTORS = [["รหัสผ่าน", "สิ่งที่รู้"], ["PIN", "สิ่งที่รู้"], ["OTP", "สิ่งที่มี"]];

export function gate(c, { step, doorNumber, enroll }) {
  const digits = (name, label) => html`<label>${label}<input name="${name}" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" class="mono big" data-keypad required></label>`;
  const form = [
    html`<label>ชื่อผู้ใช้<input name="username" autocomplete="off" spellcheck="false" autocapitalize="none" class="mono" required></label>
    <label>รหัสผ่าน<input name="password" type="password" autocomplete="off" class="mono" required></label>`,
    html`<p>PIN = เลขบนประตู ลบด้วยเลข 6 หลักจากสถานที่ในจดหมาย</p>${digits("pin", "PIN 6 หลัก")}`,
    digits("otp", "OTP 6 หลักจากแอปบนมือถือ"),
  ][step];
  return layout(c, { title: "เข้าห้องแล็บ", scripts: ["gate"] }, html`
<section class="title">
  <h1>เข้าห้องแล็บ</h1>
  <p class="lead">ยาอยู่หลังประตูบานนี้ รู้รหัสอย่างเดียวเข้าไม่ได้ ต้องมีโทรศัพท์ที่ผูกไว้ด้วย</p>
</section>
<div class="cols gate" id="gate" data-step="${step}">
<section class="doorway">
  <div class="beyond"><i class="dose"></i></div>
  <div class="leaf left"><div class="port"><canvas data-horde="3" data-close></canvas><div class="prints"></div></div></div>
  <div class="leaf right"><div class="port"><canvas data-horde="3" data-close data-seed="8"></canvas><div class="prints"></div></div></div>
  ${[1, 2, 3].map(n => html`<div class="bolt b${n}"></div>`)}
  <p class="plate"><small>เลขบนประตู</small>${doorNumber}</p>
  <div class="beacon"></div>
</section>
<section class="panel">
  <ol class="factors">${FACTORS.map(([name, kind], n) => html`<li class="${step > n ? "done" : step === n ? "now" : ""}">${name}<small>${kind}</small></li>`)}</ol>
  ${step < 3 ? html`<form method="post" action="/gate">${form}<button>ยืนยัน</button></form><p class="fine">ผิดครบ 5 ครั้ง ล็อก 5 นาที</p>`
    : html`<p class="found">${story.DOSE_FOUND}</p>
  <p class="alert-line">${story.DOOR_ALERT}</p>
  <p>บัญชีนี้มีสิทธิ์แค่ผู้ช่วย ยังสั่งเฮลิคอปเตอร์ไม่ได้</p>
  <p><a class="button" href="/helipad">ถือยาไปที่ลานจอด</a></p>`}
</section>
</div>
${enroll && html`<section class="enroll">
  <div class="qr">${new Raw(enroll.svg)}</div>
  <div>
    <h2>ผูกมือถือของคุณ</h2>
    <p>เปิดแอป Authenticator เช่น Google Authenticator แล้วสแกน QR นี้ จากนั้นกรอกเลข 6 หลักที่แอปแสดง</p>
    <p>เปิดเกมบนมือถืออยู่ <a href="${enroll.uri}">กดเพิ่มลงแอปได้เลย</a> หรือกรอกคีย์นี้เอง</p>
    <p class="mono seed">${enroll.seed.match(/.{4}/g).join(" ")}</p>
  </div>
</section>
<details class="spare"><summary>ไม่มีแอป ใช้โทรศัพท์ของ ดร.คณิน แทน</summary>
<div class="phone-row">
  <div class="phone" id="phone"><small>โทรศัพท์ของ ดร.คณิน</small><strong class="mono" id="otp">------</strong><div class="life"><i id="life"></i></div><small id="left"></small></div>
  <p class="lead">รหัสบนโทรศัพท์เปลี่ยนทุก 30 วินาที</p>
</div></details>`}
${hints(c, 2)}
${graffiti("อย่าทำเสียงดัง", "right:4%;top:16px;--r:-7deg")}`);
}

export function helipad(c, { photo, where }) {
  return layout(c, { title: "เอาเครื่องขึ้น", scripts: ["helipad"] }, html`
<section class="title">
  <h1>เอาเครื่องขึ้น</h1>
  <p class="lead">เฮลิคอปเตอร์จอดอยู่ลำเดียว ไฟสามดวงต้องเขียวครบ เครื่องถึงจะขึ้นได้ และรั้วจะทนได้อีกไม่นาน</p>
</section>
<section class="pad" id="pad">
  <div class="ward"><canvas data-horde="11"></canvas></div><div class="fence"></div>${helicopter}
  <ul class="lamps"><li id="lamp-role"><b>role</b><span></span></li><li id="lamp-clearance"><b>ชั้นความลับ</b><span></span></li><li id="lamp-key"><b>รหัสเครื่อง</b><span></span></li></ul>
</section>
<div class="cols vault">
<section>
  <div class="badge" id="badge" aria-live="polite">
    <small>บัตรผ่านของคุณ</small><strong id="role"></strong>
    <dl><dt>username</dt><dd id="user"></dd><dt>nickname</dt><dd id="nickname"></dd><dt>clearance</dt><dd id="clearance"></dd><dt>คำขอค้าง</dt><dd id="pending"></dd></dl>
  </div>
  <div class="paper crooked spot">
    <p class="doc-head">รหัสของเครื่องลำนี้</p>
    ${photo && html`<img src="${photo}" alt="เฮลิคอปเตอร์ที่จอดอยู่ใน มทส.">`}
    <p>ไปดูที่เฮลิคอปเตอร์จริงใน มทส. ${where}</p>
    <p>รูปแบบ <span class="mono">NNNN-XNN</span> ผิดครบ 5 ครั้ง ล็อก 5 นาที</p>
  </div>
</section>
<section class="console">
  <h2>วิทยุสั่งการลานจอด</h2>
  <form id="api">
    <div class="request">
      <select name="method" aria-label="method"><option>GET</option><option>POST</option><option>PATCH</option></select>
      <input name="path" value="/api" aria-label="path" class="mono" autocomplete="off" spellcheck="false" autocapitalize="none">
      <button>ส่ง</button>
    </div>
    <label>JSON<textarea name="body" rows="3" class="mono" spellcheck="false" autocapitalize="none" placeholder='{"key": "value"}'></textarea></label>
  </form>
  <div class="screen"><pre id="response" tabindex="0" aria-live="polite">เริ่มที่ GET /api เพื่อดูคำสั่งทั้งหมด</pre><b id="stamp" aria-hidden="true">ปฏิเสธ</b></div>
  <p id="ready" hidden><button type="button" id="launch">ขึ้นบิน</button></p>
</section>
</div>
${hints(c, 3)}
${graffiti("ขอเอง อนุมัติเอง", "right:2%;top:20px;--r:-5deg")}`);
}

export function escaped(c, flag) {
  const { elapsed } = c.time;
  return layout(c, { title: story.ENDING.title, cls: "final dawn", scripts: ["home"] }, html`
<section class="hero decide">
  ${ward(12, "cured")}${helicopter}
  <div class="verdict"><h1>${story.ENDING.title}</h1><p class="lead">${story.ENDING.text}</p></div>
</section>
<section class="paper certificate">
  <p class="doc-head">รายชื่อผู้รอดชีวิต</p>
  <p class="team">${c.team}</p>
  <p class="flag mono">${flag}</p>
  <dl class="data">
    <dt>เวลาที่ใช้</dt><dd>${Math.floor(elapsed / 60)} นาที ${elapsed % 60} วินาที</dd>
    <dt>คำใบ้ที่ใช้</dt><dd>${c.hintsUsed}</dd>
  </dl>
</section>`);
}

export const lost = c => layout(c, { title: story.LOST.title, cls: "final lost", scripts: ["home"] }, html`
<section class="hero decide">
  ${ward(12, "ash")}
  <div class="verdict"><h1>${story.LOST.title}</h1><p class="lead">${story.LOST.text}</p>
  <form method="post" action="/reset"><button>เริ่มเกมใหม่</button></form></div>
</section>
<div class="blast" aria-hidden="true"></div>`);

export const error = (c, message) => layout(c, { title: "ทางตัน" }, html`
<section class="title"><h1>ทางตัน</h1><p class="lead">${message}</p><p><a class="button" href="/">กลับไปที่จุดเริ่มต้น</a></p></section>`);
