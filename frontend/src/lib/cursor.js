// Custom mouse pointer (Pro): shape + colour + halo, applied through CSS variables read by index.css.
const KEY = "gv-cursor";
export const CURSOR_SHAPES = [["blade", "Blade", "Lama"], ["arrow", "Arrow", "Freccia"], ["sword", "Sword", "Spada"], ["wand", "Wand", "Bacchetta"], ["claw", "Claw", "Artiglio"], ["system", "System pointer", "Puntatore di sistema"]];
export const CURSOR_COLORS = ["#fde68a", "#f87171", "#34d399", "#60a5fa", "#c084fc", "#f1f5f9"];
const BASE = { shape: "blade", color: "#fde68a", halo: true };
export const cursorStyle = () => { try { return { ...BASE, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return BASE; } };
export const setCursorStyle = (patch) => localStorage.setItem(KEY, JSON.stringify({ ...cursorStyle(), ...patch }));

const body = (shape, c) => {
  const k = "stroke='%230b0f15' stroke-width='1.6' stroke-linejoin='round' stroke-linecap='round'";
  if (shape === "arrow") return `%3Cpath d='M3 2v19l5-4.5 3.6 8 3-1.4-3.6-7.8H18z' fill='${c}' ${k}/%3E`;
  if (shape === "sword") return `%3Cpath d='M3 2l4 1 11 11-3 3L4 6z' fill='${c}' ${k}/%3E%3Cpath d='M12 20l8-8' stroke='%230b0f15' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M12 20l8-8' stroke='${c}' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M17 17l6 6' stroke='%230b0f15' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M17 17l6 6' stroke='%23b45309' stroke-width='2.2' stroke-linecap='round'/%3E`;
  if (shape === "wand") return `%3Cpath d='M6 6l17 17' stroke='%230b0f15' stroke-width='5' stroke-linecap='round'/%3E%3Cpath d='M6 6l17 17' stroke='%2378350f' stroke-width='2.6' stroke-linecap='round'/%3E%3Cpath d='M3 2l1.6 3.2L8 6 4.6 7 3 10 1.9 7 .5 6l2-1z' transform='translate(1 0) scale(1.15)' fill='${c}' ${k}/%3E`;
  if (shape === "claw") return `%3Cpath d='M3 2c9 2 15 8 17 17-4-5-8-7-11-7 1 3 3 6 6 9C8 19 4 12 3 2z' fill='${c}' ${k}/%3E`;
  return `%3Cpath d='M3 2l7 22 4-9 9-4z' fill='${c}' stroke='%23b45309' stroke-width='2' stroke-linejoin='round'/%3E%3Ccircle cx='21' cy='21' r='4' fill='%23f59e0b' stroke='%230b0f15' stroke-width='1.5'/%3E`;
};
const svg = (w, inner) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${w}' viewBox='0 0 ${w} ${w}'%3E${inner}%3C/svg%3E")`;
export function cursorCss(style) {
  if (style.shape === "system") return ["auto", "pointer"];
  const c = style.color.replace("#", "%23"), b = body(style.shape, c);
  const plain = `${svg(28, b)} 3 2, auto`;
  return [plain, style.halo ? `${svg(40, `%3Ccircle cx='15' cy='14' r='13' fill='white' fill-opacity='.28' stroke='white' stroke-opacity='.45'/%3E%3Cg transform='translate(12 12)'%3E${b}%3C/g%3E`)} 15 14, pointer` : `${svg(28, b)} 3 2, pointer`];
}
// Free plan always gets the standard blade.
export function applyCursor(pro) {
  const [a, b] = cursorCss(pro ? cursorStyle() : BASE), root = document.documentElement.style;
  root.setProperty("--gv-cur", a); root.setProperty("--gv-cur-hover", b);
}
