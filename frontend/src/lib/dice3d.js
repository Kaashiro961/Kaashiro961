import { rollDice } from "@/lib/dice";
import { uid } from "@/lib/api";

const KEY = "gv-dice";
const SIDES = [4, 6, 8, 10, 12, 20, 100];
// key, en, it, texture, material
export const DICE_THEMES = [
  ["default", "Classic", "Classico", "none", "plastic"], ["marble", "Marble", "Marmo", "marble", "plastic"], ["wood", "Wood", "Legno", "wood", "wood"],
  ["metal", "Steel", "Acciaio", "metal", "metal"], ["bronze", "Bronze", "Bronzo", "bronze01", "metal"], ["ice", "Ice", "Ghiaccio", "ice", "glass"],
  ["fire", "Fire", "Fuoco", "fire", "plastic"], ["stars", "Stars", "Stelle", "stars", "plastic"], ["dragon", "Dragon", "Drago", "dragon", "plastic"],
  ["skulls", "Skulls", "Teschi", "skulls", "plastic"], ["glass", "Stained glass", "Vetrata", "stainedglass", "glass"],
];
export const DICE_COLORS = ["#f59e0b", "#dc2626", "#059669", "#2563eb", "#7c3aed", "#e2e8f0", "#1f2937"];
const BASE = { on: true, theme: "default", color: "#f59e0b" };
let proDice = false;
// Free plan: classic amber dice only (the 3D on/off switch stays).
export const setDicePro = (v) => { proDice = v; };
export const diceStyle = () => {
  try { const s = { ...BASE, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; if (!proDice) return { ...BASE, on: s.on }; return DICE_THEMES.some((t) => t[0] === s.theme) ? s : { ...s, theme: "default" }; } catch { return BASE; }
};
export const setDiceStyle = (patch) => { let old = {}; try { old = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { old = {}; } localStorage.setItem(KEY, JSON.stringify({ ...BASE, ...old, ...patch })); };

const played = new Set();
let ready = null, hideTimer = null, queue = Promise.resolve(), current = "";
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
function colorset(style) {
  const t = DICE_THEMES.find((x) => x[0] === style?.theme) || DICE_THEMES[0];
  const color = /^#[0-9a-f]{6}$/i.test(style?.color || "") ? style.color : BASE.color;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return { name: `${t[0]}-${color}-${style?.fg || ""}-${style?.outline ? 1 : 0}`, background: color, foreground: /^#[0-9a-f]{6}$/i.test(style?.fg || "") ? style.fg : r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#111827" : "#ffffff", outline: style?.outline ? "#000000" : "none", texture: t[3], material: t[4] };
}
function getBox() {
  if (!ready) {
    ready = (async () => {
      const { default: DiceBox } = await import("@3d-dice/dice-box-threejs");
      const box = new DiceBox("#dice-layer", { assetPath: "/assets/dice/", sounds: !!diceStyle().sound, shadows: true, baseScale: { s: 70, l: 115 }[diceStyle().size] || 90, strength: 1.2, theme_customColorset: colorset(diceStyle()) });
      await box.initialize();
      return box;
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

async function play(dice, style) {
  const groups = {}, order = [];
  const add = (sides, v) => { if (!groups[sides]) { groups[sides] = []; order.push(sides); } groups[sides].push(v); };
  dice.slice(0, 30).forEach(([sides, v]) => {
    if (!SIDES.includes(sides)) return;
    if (sides === 100) { add(100, (Math.floor(v / 10) * 10) % 100 || 100); add(10, v % 10 || 10); } else add(sides, v);
  });
  if (!order.length) return;
  const box = await within(getBox(), 15000), el = document.getElementById("dice-layer"), cs = colorset(style);
  clearTimeout(hideTimer);
  if (current !== cs.name) { await box.updateConfig({ theme_customColorset: cs }); current = cs.name; }
  el.style.opacity = 1;
  await within(box.roll(`${order.map((s) => `${groups[s].length}d${s}`).join("+")}@${order.flatMap((s) => groups[s]).join(",")}`), 9000).catch(() => {});
  hideTimer = setTimeout(() => { box.clearDice(); el.style.opacity = 0; }, 2400);
}
const animate = (dice, style) => { queue = queue.then(() => play(dice, style)).catch((e) => console.warn("3D dice unavailable", e)); return queue; };

// Test characters: the dice are not rolled, whoever plays them types the result of each die.
const pickers = new Set();
let askDice = null;
export const setPickRolls = (key, on) => { if (on) pickers.add(key); else pickers.delete(key); };
export const registerDicePicker = (fn) => { askDice = fn; };
export const pickingRolls = () => pickers.size > 0 && !!askDice;

export async function roll3d(expr, mode = "normal") {
  const dice = [];
  let chosen = null;
  if (pickingRolls()) {
    const sides = [];
    if (!rollDice(expr, mode, (n) => { sides.push(n); return 1; })) return null;
    chosen = await askDice(expr, sides);
    if (!chosen) return null;
  }
  let i = 0;
  const r = rollDice(expr, mode, (sides) => { const v = chosen ? Math.max(1, Math.min(sides, Number(chosen[i++]) || 1)) : 1 + Math.floor(Math.random() * sides); dice.push([sides, v]); return v; });
  if (!r) return null;
  if (chosen) r.picked = true;
  const s = diceStyle();
  Object.assign(r, { dice, rid: uid(), style: { theme: s.theme, color: s.color, fg: s.fg || "", outline: !!s.outline } });
  played.add(r.rid);
  if (s.on) await animate(dice, s);
  return r;
}

// Replays somebody else's roll with their dice style; own rolls are skipped.
export function replayRoll(roll) {
  if (!roll?.rid || played.has(roll.rid) || !Array.isArray(roll.dice) || !diceStyle().on) return;
  played.add(roll.rid);
  animate(roll.dice, roll.style);
}
