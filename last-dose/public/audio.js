// เสียงทั้งหมดสังเคราะห์สดด้วย Web Audio ไม่มีไฟล์เสียง
let ctx, master, noiseBuffer, radioNoise, radioTone, started = false;
export let enabled = localStorage.getItem("sound") === "on";

function noise() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  return src;
}
function gainNode(value, to = master) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
}
function filter(type, frequency, to, Q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = frequency; f.Q.value = Q;
  f.connect(to);
  return f;
}

function boot() {
  ctx = new AudioContext();
  master = gainNode(0.55, ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  // เสียงบรรยากาศ: หม้อแปลงไฟกับลมในทางเดิน
  const hum = ctx.createOscillator();
  hum.type = "sawtooth"; hum.frequency.value = 50;
  hum.connect(filter("lowpass", 160, gainNode(0.05)));
  hum.start();
  const wind = noise(), windFilter = filter("bandpass", 260, gainNode(0.07), 2), sway = ctx.createOscillator();
  wind.connect(windFilter); wind.start();
  sway.frequency.value = 0.07;
  sway.connect(gainNode(130, windFilter.frequency)); sway.start();
}

export function resume() {
  if (!enabled) return;
  if (!ctx) boot();
  ctx.resume();
  if (!started) { started = true; groanLater(); }
}
export function setEnabled(on) {
  enabled = on;
  localStorage.setItem("sound", on ? "on" : "off");
  if (on) resume();
  else ctx?.suspend();
}
const live = () => enabled && ctx?.state === "running";

/** เสียงหนึ่งครั้งที่ดังแล้วค่อยเบาลง */
function burst(source, peak, seconds, chain = x => x, at = 0) {
  const t = ctx.currentTime + at, g = gainNode(0.0001);
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  source.connect(chain(g));
  source.start(t); source.stop(t + seconds);
}
function tone(type, from, to, peak, seconds, at = 0, chain) {
  if (!live()) return;
  const o = ctx.createOscillator(), t = ctx.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  burst(o, peak, seconds, chain, at);
}

export const heartbeat = () => { tone("sine", 70, 38, 0.5, 0.16); tone("sine", 60, 34, 0.35, 0.18, 0.2); };
export const key = () => tone("square", 620, 600, 0.05, 0.07);
export const wrong = () => { tone("sawtooth", 130, 90, 0.25, 0.5); };
export const good = () => { tone("triangle", 440, 440, 0.2, 0.25); tone("triangle", 660, 660, 0.2, 0.45, 0.14); };
export function bang() {
  if (!live()) return;
  tone("sine", 95, 32, 0.9, 0.35);
  burst(noise(), 0.5, 0.18, g => filter("lowpass", 420, g));
}
export function clunk() {
  if (!live()) return;
  burst(noise(), 0.4, 0.45, g => filter("bandpass", 900, g, 3));
  tone("square", 80, 40, 0.3, 0.3, 0.4);
}
export function flicker() {
  if (live()) burst(noise(), 0.1, 0.12, g => filter("highpass", 3500, g));
}
export function groan() {
  if (!live()) return;
  const t = ctx.currentTime, base = 62 + Math.random() * 40, seconds = 1.8 + Math.random() * 1.4;
  const o = ctx.createOscillator(), g = gainNode(0.0001), wobble = ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(base, t);
  o.frequency.linearRampToValueAtTime(base * 1.35, t + seconds * 0.35);
  o.frequency.linearRampToValueAtTime(base * 0.75, t + seconds);
  wobble.frequency.value = 7 + Math.random() * 5;
  wobble.connect(gainNode(9, o.frequency));
  for (const [f, q] of [[480, 6], [900, 9]]) o.connect(filter("bandpass", f, g, q));
  g.gain.linearRampToValueAtTime(0.28, t + seconds * 0.3);
  g.gain.linearRampToValueAtTime(0.0001, t + seconds);
  for (const x of [o, wobble]) { x.start(t); x.stop(t + seconds); }
}
function groanLater() {
  setTimeout(() => { groan(); groanLater(); }, 14000 + Math.random() * 26000);
}

/** วิทยุด่าน 1: clarity 0 = เสียงซ่า, 1 = จับสัญญาณได้ */
export function radio(clarity) {
  if (!live()) return;
  if (!radioNoise) {
    radioNoise = gainNode(0); radioTone = gainNode(0);
    const n = noise(); n.connect(filter("bandpass", 1800, radioNoise, 0.7)); n.start();
    const o = ctx.createOscillator(), pulse = ctx.createOscillator();
    o.frequency.value = 570; pulse.type = "square"; pulse.frequency.value = 3.1;
    const gate = gainNode(0.5, radioTone);
    pulse.connect(gainNode(0.5, gate.gain));
    o.connect(gate); o.start(); pulse.start();
  }
  const t = ctx.currentTime;
  radioNoise.gain.setTargetAtTime(0.2 * (1 - clarity), t, 0.08);
  radioTone.gain.setTargetAtTime(clarity > 0.35 ? 0.05 * clarity : 0, t, 0.08);
}
export function radioOff() {
  if (!radioNoise) return;
  for (const g of [radioNoise, radioTone]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
}

export function siren() {
  tone("sawtooth", 320, 620, 0.12, 1.6);
  tone("sawtooth", 620, 320, 0.12, 1.6, 1.6);
}
export function blast() {
  if (!live()) return;
  burst(noise(), 1, 4.5, g => filter("lowpass", 240, g));
  tone("sine", 60, 22, 1, 3.5);
}

let rotor;
/** เสียงใบพัด: power 0 = ดับ, 1 = พร้อมบิน */
export function rotorPower(power) {
  if (!live()) return;
  if (!rotor) {
    const out = gainNode(0), chop = gainNode(0.5, out), lfo = ctx.createOscillator(), n = noise();
    lfo.connect(gainNode(0.5, chop.gain));
    n.connect(filter("lowpass", 380, chop));
    lfo.start(); n.start();
    rotor = { out, lfo };
  }
  rotor.out.gain.setTargetAtTime(power * 0.5, ctx.currentTime, 0.8);
  rotor.lfo.frequency.setTargetAtTime(2 + power * 10, ctx.currentTime, 0.8);
}
