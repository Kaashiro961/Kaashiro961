import { useEffect } from "react";

// Visual atmospheres a manual can give the campaigns that use it.
export const ATMOS = {
  classic: { n: ["Classic Fantasy", "Fantasy classico"], icon: "Swords", tint: "#9f1d2a" },
  noir: { n: ["Steam-Noir Investigative", "Steam-Noir investigativo"], icon: "Cog", tint: "#b08d3c" },
  epic: { n: ["Epic Wilderness", "Terre selvagge epiche"], icon: "Mountain", tint: "#2d4a3e", board: ["Journey & Conspiracy Map", "Mappa del Viaggio e delle Cospirazioni"] },
  horror: { n: ["Eldritch / Gothic Horror", "Orrore gotico e cosmico"], icon: "Moon", tint: "#8b0f1a", board: ["Investigation & Sanity Board", "Bacheca d'Indagine e Sanità"] },
};
export const THEMES = ["", "classic", "noir", "epic", "horror"];
export const FONTS = { "": ["Theme default", "Come lo stile"], serif: ["Engraved serif", "Serif inciso"], typewriter: ["Typewriter", "Macchina da scrivere"], gothic: ["Gothic", "Gotico"], fell: ["Old print", "Stampa antica"], clean: ["Clean", "Moderno"] };

export const atmoOf = (camp) => (camp && !camp.atmo_off && ATMOS[camp.atmo?.theme] ? camp.atmo : null);
export const hasBoard = (camp) => camp?.ruleset === "investigator" || (camp?.tier !== "free" && ["noir", "epic", "horror"].includes(camp?.atmo?.theme));
export const boardLabel = (camp, L) => { const b = ATMOS[atmoOf(camp)?.theme]?.board; return b ? L(...b) : L("Clue board", "Bacheca indizi"); };

const hsl = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return `0 0% ${Math.round(l * 100)}%`;
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `${Math.round(((h * 60) + 360) % 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

const HEX = /^#[0-9a-f]{6}$/i;
const VARS = ["--atmo-img", "--primary", "--ring", "--accent-foreground", "--atmo-head", "--background", "--card", "--popover", "--secondary", "--muted", "--foreground"];
const shade = (hex, dl) => { const [h, s, l] = hsl(hex).split(" "); return `${h} ${s} ${Math.max(0, Math.min(100, parseFloat(l) + dl))}%`; };

// Applies the campaign's atmosphere to the whole page while inside it; leaving the campaign restores Grimvault's default look.
export function useAtmosphere(camp) {
  const a = atmoOf(camp), theme = a?.theme || "", accent = a?.accent || "", p = a?.palette || {}, key = JSON.stringify(p);
  useEffect(() => {
    const root = document.documentElement, set = (k, v) => root.style.setProperty(k, v);
    if (theme) { root.dataset.atmo = theme; set("--atmo-img", `url(/atmo/${theme}.webp)`); } else delete root.dataset.atmo;
    if (theme && p.font) root.dataset.atmoFont = p.font; else delete root.dataset.atmoFont;
    if (theme && HEX.test(accent)) { set("--primary", hsl(accent)); set("--ring", hsl(accent)); set("--accent-foreground", hsl(accent)); set("--atmo-head", accent); }
    if (theme && HEX.test(p.bg || "")) { set("--background", hsl(p.bg)); set("--popover", shade(p.bg, 2)); }
    if (theme && HEX.test(p.panel || "")) { set("--card", hsl(p.panel)); set("--secondary", shade(p.panel, 6)); set("--muted", shade(p.panel, 3)); }
    if (theme && HEX.test(p.text || "")) set("--foreground", hsl(p.text));
    return () => { delete root.dataset.atmo; delete root.dataset.atmoFont; VARS.forEach((k) => root.style.removeProperty(k)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, accent, key]);
}
