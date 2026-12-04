export function rollDice(expr, mode = "normal", rnd = (sides) => 1 + Math.floor(Math.random() * sides)) {
  const clean = String(expr).replace(/\s+/g, "").toLowerCase();
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return null;
  const terms = clean.match(/[+-]?(\d*d\d+|\d+)/g);
  let total = 0, crit = false, fumble = false, usedMode = false;
  const parts = [];
  for (const t of terms) {
    const sign = t.startsWith("-") ? -1 : 1;
    const body = t.replace(/^[+-]/, "");
    if (body.includes("d")) {
      const [nRaw, sRaw] = body.split("d");
      const n = Math.min(Number(nRaw || 1), 100), sides = Number(sRaw);
      if (!n || sides < 2 || sides > 1000) return null;
      const rolls = [];
      for (let i = 0; i < n; i++) {
        let r = rnd(sides), shown = String(r);
        if (sides === 20 && n === 1 && mode !== "normal" && !usedMode) {
          const r2 = rnd(sides);
          shown = `${r}|${r2}`;
          r = mode === "adv" ? Math.max(r, r2) : Math.min(r, r2);
          usedMode = true;
        }
        if (sides === 20 && n === 1) { crit = crit || r === 20; fumble = fumble || r === 1; }
        rolls.push(shown);
        total += sign * r;
      }
      parts.push(`${sign < 0 ? "-" : parts.length ? "+" : ""}${n}d${sides}[${rolls.join(",")}]`);
    } else {
      total += sign * Number(body);
      parts.push(`${sign < 0 ? "-" : "+"}${body}`);
    }
  }
  return { expr: clean, total, detail: parts.join(" "), crit, fumble, mode };
}
