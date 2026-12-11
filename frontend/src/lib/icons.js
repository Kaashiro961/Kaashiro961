import { useEffect, useState } from "react";

const KEY = "gv_icons";
export const iconsOn = () => localStorage.getItem(KEY) !== "0";
const apply = () => document.documentElement.classList.toggle("no-icons", !iconsOn());
export const setIcons = (on) => { localStorage.setItem(KEY, on ? "1" : "0"); apply(); window.dispatchEvent(new Event("gv-icons")); };
export function useIcons() {
  const [on, set] = useState(iconsOn());
  useEffect(() => { const f = () => set(iconsOn()); window.addEventListener("gv-icons", f); return () => window.removeEventListener("gv-icons", f); }, []);
  return [on, setIcons];
}
apply();
// A picture that fails to load never shows the broken-image placeholder.
window.addEventListener("error", (e) => { if (e.target?.tagName === "IMG") e.target.style.visibility = "hidden"; }, true);
