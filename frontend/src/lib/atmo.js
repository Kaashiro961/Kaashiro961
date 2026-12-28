import { useEffect } from "react";

// Visual atmospheres a manual can give the campaigns that use it.
export const ATMOS = {
  classic: { n: ["Classic Fantasy", "Fantasy classico"], icon: "Swords", tint: "#9f1d2a" },
  noir: { n: ["Steam-Noir Investigative", "Steam-Noir investigativo"], icon: "Cog", tint: "#b08d3c" },
  epic: { n: ["Epic Wilderness", "Terre selvagge epiche"], icon: "Mountain", tint: "#2d4a3e", board: ["Journey & Conspiracy Map", "Mappa del Viaggio e delle Cospirazioni"] },
  horror: { n: ["Eldritch / Gothic Horror", "Orrore gotico e cosmico"], icon: "Moon", tint: "#8b0f1a", board: ["Investigation & Sanity Board", "Bacheca d'Indagine e Sanità"] },
};
export const THEMES = ["", "classic", "noir", "epic", "horror"];

export const atmoOf = (camp) => (camp && !camp.atmo_off && ATMOS[camp.atmo?.theme] ? camp.atmo : null);
export const hasBoard = (camp) => camp?.ruleset === "investigator" || (camp?.tier !== "free" && ["noir", "epic", "horror"].includes(camp?.atmo?.theme));
export const boardLabel = (camp, L) => { const b = ATMOS[atmoOf(camp)?.theme]?.board; return b ? L(...b) : L("Clue board", "Bacheca indizi"); };

const hsl = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return `0 0% ${Math.round(l * 100)}%`;
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `${Math.round(((h * 60) + 360) % 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

// Applies the campaign's atmosphere to the whole page while inside it; leaving the campaign restores Grimvault's default look.
export function useAtmosphere(camp) {
  const a = atmoOf(camp), theme = a?.theme || "", accent = a?.accent || "";
  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.dataset.atmo = theme; else delete root.dataset.atmo;
    if (theme && /^#[0-9a-f]{6}$/i.test(accent)) { root.style.setProperty("--primary", hsl(accent)); root.style.setProperty("--ring", hsl(accent)); root.style.setProperty("--accent-foreground", hsl(accent)); root.style.setProperty("--atmo-head", accent); }
    return () => { delete root.dataset.atmo; ["--primary", "--ring", "--accent-foreground", "--atmo-head"].forEach((k) => root.style.removeProperty(k)); };
  }, [theme, accent]);
}
