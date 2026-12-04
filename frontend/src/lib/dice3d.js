import { rollDice } from "@/lib/dice";

const KEY = "gv-dice";
const SIDES = [4, 6, 8, 10, 12, 20, 100];
export const DICE_THEMES = [["default", "Classic", "Classico", true], ["smooth", "Smooth", "Liscio", true], ["rock", "Stone", "Pietra", true], ["rust", "Rust", "Ruggine", true], ["gemstone", "Gemstone", "Gemma", true], ["wooden", "Wood", "Legno", false]];
export const DICE_COLORS = ["#f59e0b", "#dc2626", "#059669", "#2563eb", "#7c3aed", "#e2e8f0", "#1f2937"];
export const diceStyle = () => { try { return { on: true, theme: "default", color: "#f59e0b", ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { on: true, theme: "default", color: "#f59e0b" }; } };
export const setDiceStyle = (patch) => localStorage.setItem(KEY, JSON.stringify({ ...diceStyle(), ...patch }));

let ready = null, hideTimer = null;
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
function getBox() {
  if (!ready) {
    ready = (async () => {
      const { default: DiceBox } = await import("@3d-dice/dice-box");
      const s = diceStyle();
      const box = new DiceBox({ container: "#dice-layer", assetPath: "/assets/dice-box/", theme: s.theme, themeColor: s.color, scale: 7, settleTimeout: 4000 });
      await box.init();
      return box;
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

export async function roll3d(expr, mode = "normal") {
  const plan = [];
  if (!rollDice(expr, mode, (sides) => { plan.push(sides); return 1; })) return null;
  const s = diceStyle();
  if (!s.on || !plan.length || plan.length > 30 || plan.some((x) => !SIDES.includes(x))) return rollDice(expr, mode);
  try {
    const box = await within(getBox(), 15000), el = document.getElementById("dice-layer");
    clearTimeout(hideTimer);
    el.style.opacity = 1;
    const counts = {};
    plan.forEach((x) => { counts[x] = (counts[x] || 0) + 1; });
    const groups = await within(box.roll(Object.entries(counts).map(([sides, n]) => `${n}d${sides}`), { theme: s.theme, themeColor: s.color }), 15000);
    const q = {};
    const num = (v) => Number(String(v).replace(/\D/g, ""));
    groups.forEach((g) => {
      const sides = num(g.sides), rolls = g.rolls || [];
      if (sides === 100 && rolls.length !== g.qty) { if (g.qty === 1) q[100] = [...(q[100] || []), g.value]; return; }
      rolls.forEach((r) => { (q[sides] = q[sides] || []).push(r.value); });
    });
    hideTimer = setTimeout(() => { box.clear(); el.style.opacity = 0; }, 2600);
    return rollDice(expr, mode, (sides) => { const v = q[sides]?.shift(); return v >= 1 && v <= sides ? v : 1 + Math.floor(Math.random() * sides); });
  } catch (e) {
    console.warn("3D dice unavailable", e);
    return rollDice(expr, mode);
  }
}
