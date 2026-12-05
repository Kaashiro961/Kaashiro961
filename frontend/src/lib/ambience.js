// Synthesised ambience and sound effects (Web Audio), shared by everyone at the table.
export const AMBIENCES = [
  ["rain", "Rain", "Pioggia"], ["storm", "Storm", "Temporale"], ["wind", "Wind", "Vento"], ["fire", "Campfire", "Falò"], ["sea", "Sea", "Mare"],
  ["cave", "Cave", "Caverna"], ["night", "Night", "Notte"], ["tavern", "Tavern", "Taverna"], ["battle", "War drums", "Tamburi di guerra"],
  ["tension", "Tension", "Tensione"], ["train", "Steam train", "Treno a vapore"], ["clock", "Clockwork", "Orologeria"],
];
export const EFFECTS = [
  ["sword", "Sword", "Spada"], ["arrow", "Arrow", "Freccia"], ["gunshot", "Gunshot", "Sparo"], ["explosion", "Explosion", "Esplosione"], ["thunder", "Thunder", "Tuono"],
  ["magic", "Magic", "Magia"], ["heal", "Healing", "Cura"], ["bell", "Bell", "Campana"], ["horn", "Horn", "Corno"], ["whistle", "Whistle", "Fischietto"],
  ["door", "Door", "Porta"], ["coins", "Coins", "Monete"], ["heartbeat", "Heartbeat", "Battito"], ["wolf", "Wolf", "Lupo"], ["steam", "Steam", "Vapore"],
];

const VOL = "gv-audio-vol";
let ctx = null, out = null, noiseBuf = null, track = null, trackUrl = "";
const running = new Map();
export const localVolume = () => { const v = Number(localStorage.getItem(VOL)); return Number.isFinite(v) && localStorage.getItem(VOL) !== null ? v : 0.7; };
export const audioOn = () => !!ctx && ctx.state === "running";

export async function enableAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createGain(); out.gain.value = localVolume(); out.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  return audioOn();
}
export function setLocalVolume(v) { localStorage.setItem(VOL, String(v)); if (out) out.gain.value = v; if (track) track.volume = v; }

const noise = (dest, type, freq, q = 0.7) => { const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(); src.buffer = noiseBuf; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; src.connect(f).connect(dest); src.start(); return { src, f }; };
const lfo = (param, rate, depth) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start(); return o; };
function blip(dest, type, f1, f2, dur, vol, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function burst(dest, type, freq, dur, vol, delay = 0) {
  const t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest); src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
}
const every = (min, max, fn) => { let on = true, id; const tick = () => { if (!on) return; fn(); id = setTimeout(tick, (min + Math.random() * (max - min)) * 1000); }; id = setTimeout(tick, min * 500); return () => { on = false; clearTimeout(id); }; };
const thunder = (dest, vol = 0.9) => { burst(dest, "lowpass", 160, 2.8, vol); burst(dest, "lowpass", 90, 3.5, vol * 0.7, 0.25); };

const BUILD = {
  rain: (g) => { g.gain.value = 0.22; noise(g, "bandpass", 1400, 0.4); noise(g, "highpass", 5000); return []; },
  storm: (g) => { g.gain.value = 0.3; noise(g, "bandpass", 1100, 0.3); noise(g, "lowpass", 220); return [every(7, 18, () => thunder(g))]; },
  wind: (g) => { g.gain.value = 0.3; const n = noise(g, "bandpass", 500, 1.4); lfo(n.f.frequency, 0.13, 260); lfo(g.gain, 0.09, 0.12); return []; },
  fire: (g) => { g.gain.value = 0.35; noise(g, "lowpass", 380); return [every(0.05, 0.4, () => burst(g, "highpass", 2500 + Math.random() * 3000, 0.04, 0.35))]; },
  sea: (g) => { g.gain.value = 0.25; noise(g, "lowpass", 700); lfo(g.gain, 0.11, 0.2); return []; },
  cave: (g) => { g.gain.value = 0.4; const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 52; og.gain.value = 0.25; o.connect(og).connect(g); o.start(); noise(g, "lowpass", 120); return [every(0.8, 4, () => blip(g, "sine", 1500 + Math.random() * 600, 700, 0.18, 0.3))]; },
  night: (g) => { g.gain.value = 0.25; noise(g, "lowpass", 300); return [every(0.5, 1.6, () => { for (let i = 0; i < 5; i++) blip(g, "sine", 4300, 4250, 0.035, 0.12, i * 0.06); }), every(6, 15, () => blip(g, "sine", 620, 480, 0.5, 0.1))]; },
  tavern: (g) => { g.gain.value = 0.3; const n = noise(g, "bandpass", 480, 1.1); lfo(n.f.frequency, 2.3, 140); lfo(g.gain, 0.6, 0.08); noise(g, "lowpass", 260);
    return [every(1, 4, () => blip(g, "sine", 2400 + Math.random() * 900, 2200, 0.12, 0.12)), every(2, 7, () => burst(g, "lowpass", 300, 0.12, 0.5))]; },
  battle: (g) => { g.gain.value = 0.5; let i = 0; const id = setInterval(() => { blip(g, "sine", i % 4 === 0 ? 95 : 75, 38, 0.35, i % 4 === 0 ? 0.9 : 0.5); burst(g, "lowpass", 200, 0.15, 0.3); i++; }, 480); return [() => clearInterval(id)]; },
  tension: (g) => { g.gain.value = 0.16; const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 240; f.connect(g); [55, 58.3, 82.4].forEach((hz) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz; o.connect(f); o.start(); }); lfo(f.frequency, 0.07, 120); return []; },
  train: (g) => { g.gain.value = 0.4; noise(g, "lowpass", 90); let i = 0; const id = setInterval(() => { burst(g, "bandpass", i % 4 === 0 ? 420 : 300, 0.13, i % 4 === 0 ? 0.8 : 0.45); i++; }, 190); return [() => clearInterval(id), every(12, 25, () => { blip(g, "square", 640, 630, 1.1, 0.12); blip(g, "square", 810, 800, 1.1, 0.1); })]; },
  clock: (g) => { g.gain.value = 0.4; let i = 0; const id = setInterval(() => { burst(g, "highpass", i % 2 ? 3200 : 2400, 0.03, 0.5); i++; }, 500); return [() => clearInterval(id), every(3, 9, () => blip(g, "triangle", 180, 120, 0.2, 0.2))]; },
};

function start(key) {
  const g = ctx.createGain(), fade = ctx.createGain();
  fade.gain.setValueAtTime(0.0001, ctx.currentTime); fade.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.5);
  g.connect(fade).connect(out);
  const stops = BUILD[key](g);
  return () => { stops.forEach((s) => s()); fade.gain.cancelScheduledValues(ctx.currentTime); fade.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => fade.disconnect(), 2500); };
}
export function setAmbience(keys = []) {
  if (!audioOn()) return;
  const want = new Set(keys.filter((k) => BUILD[k]));
  running.forEach((stop, k) => { if (!want.has(k)) { stop(); running.delete(k); } });
  want.forEach((k) => { if (!running.has(k)) running.set(k, start(k)); });
}

const FX = {
  sword: (d) => { burst(d, "highpass", 3000, 0.25, 0.4); blip(d, "triangle", 2200, 900, 0.4, 0.25); },
  arrow: (d) => { burst(d, "bandpass", 1800, 0.22, 0.5); blip(d, "sine", 900, 300, 0.2, 0.1); burst(d, "lowpass", 300, 0.1, 0.6, 0.25); },
  gunshot: (d) => { burst(d, "highpass", 1200, 0.12, 1); burst(d, "lowpass", 400, 0.5, 0.8); blip(d, "sine", 160, 40, 0.3, 0.6); },
  explosion: (d) => { burst(d, "lowpass", 300, 1.8, 1); blip(d, "sine", 110, 28, 1.2, 0.8); burst(d, "bandpass", 900, 0.5, 0.4, 0.05); },
  thunder: (d) => thunder(d),
  magic: (d) => { blip(d, "sine", 400, 1800, 0.8, 0.25); blip(d, "triangle", 800, 2600, 0.8, 0.1); },
  heal: (d) => [523, 659, 784, 1047].forEach((f, i) => blip(d, "sine", f, f, 0.5, 0.18, i * 0.12)),
  bell: (d) => { blip(d, "sine", 660, 655, 2.2, 0.25); blip(d, "sine", 1320, 1310, 1.4, 0.1); },
  horn: (d) => blip(d, "sawtooth", 175, 165, 1.6, 0.2),
  whistle: (d) => { blip(d, "sine", 2700, 2900, 0.7, 0.2); blip(d, "sine", 2760, 2950, 0.7, 0.12); },
  door: (d) => { blip(d, "square", 95, 45, 0.5, 0.2); burst(d, "lowpass", 400, 0.3, 0.5); },
  coins: (d) => [0, 0.07, 0.13, 0.22, 0.3].forEach((t) => blip(d, "sine", 3000 + Math.random() * 2500, 2800, 0.09, 0.15, t)),
  heartbeat: (d) => [0, 0.28, 1, 1.28].forEach((t) => blip(d, "sine", 70, 38, 0.2, 0.9, t)),
  wolf: (d) => { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(300, t); o.frequency.linearRampToValueAtTime(620, t + 0.7); o.frequency.linearRampToValueAtTime(560, t + 1.6); o.frequency.linearRampToValueAtTime(330, t + 2.2); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25, t + 0.4); g.gain.linearRampToValueAtTime(0.0001, t + 2.3); o.connect(g).connect(d); o.start(t); o.stop(t + 2.4); },
  steam: (d) => burst(d, "highpass", 3500, 1.4, 0.5),
};
export function playEffect(kind) { if (audioOn() && FX[kind]) FX[kind](out); }

export function playTrack(url) {
  if (url === trackUrl && track) return;
  if (track) { track.pause(); track = null; }
  trackUrl = url || "";
  if (!url || !audioOn()) { trackUrl = ""; return; }
  track = new Audio(url); track.loop = true; track.volume = localVolume();
  track.play().catch(() => { trackUrl = ""; });
}
export function stopAll() { setAmbience([]); playTrack(""); }
