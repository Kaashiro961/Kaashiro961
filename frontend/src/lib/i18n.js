import { createContext, useContext, useMemo, useState } from "react";

const Ctx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem("gv-lang") || "it");
  const value = useMemo(() => {
    const i = lang === "it" ? 1 : 0;
    return {
      lang,
      setLang: (l) => { localStorage.setItem("gv-lang", l); setLangState(l); },
      L: (en, it) => (i ? it : en),
      N: (pair) => (Array.isArray(pair) ? pair[i] ?? pair[0] : pair),
    };
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useL = () => useContext(Ctx);
