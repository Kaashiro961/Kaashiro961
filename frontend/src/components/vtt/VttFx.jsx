import { useEffect, useRef, useState } from "react";

// Colours per damage type: [main, highlight].
export const FX = {
  fire: ["#f97316", "#fde047"], cold: ["#7dd3fc", "#e0f2fe"], lightning: ["#facc15", "#ffffff"], thunder: ["#a5b4fc", "#e0e7ff"],
  acid: ["#84cc16", "#d9f99d"], poison: ["#22c55e", "#bbf7d0"], necrotic: ["#7e22ce", "#c4b5fd"], radiant: ["#fde68a", "#fffbeb"],
  force: ["#e879f9", "#fae8ff"], psychic: ["#f472b6", "#fce7f3"], piercing: ["#e2e8f0", "#94a3b8"], slashing: ["#e2e8f0", "#f87171"],
  bludgeoning: ["#cbd5e1", "#94a3b8"], heal: ["#34d399", "#d1fae5"],
};
const fxOf = (type) => FX[type] || FX.force;

// Ids that appeared after the first render stay "fresh" for `ms`, so every client plays each effect once.
export function useFresh(ids, ms = 2400) {
  const seen = useRef(null), [live, setLive] = useState([]);
  const key = ids.join(",");
  useEffect(() => {
    if (!seen.current) { seen.current = new Set(ids); return; }
    const nw = ids.filter((i) => !seen.current.has(i));
    if (!nw.length) return;
    nw.forEach((i) => seen.current.add(i));
    setLive((l) => [...l, ...nw]);
    setTimeout(() => setLive((l) => l.filter((i) => !nw.includes(i))), ms);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return new Set(live);
}

function Sparks({ r, col }) {
  return Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2, d = r * (1.4 + (i % 3) * 0.35);
    return <circle key={i} className="fx-spark" r={Math.max(2, r * 0.09)} fill={col} style={{ "--dx": `${Math.cos(a) * d}px`, "--dy": `${Math.sin(a) * d}px`, animationDelay: `${(i % 3) * 0.05}s` }} />; });
}

function Special({ type, r, c }) {
  if (type === "lightning") return <polyline className="fx-bolt" points={`${-r * 0.3},${-r * 3} ${r * 0.25},${-r * 1.8} ${-r * 0.2},${-r * 1.4} ${r * 0.3},${-r * 0.3} 0,0`} fill="none" stroke={c[1]} strokeWidth={Math.max(3, r * 0.14)} strokeLinejoin="round" />;
  if (type === "radiant") return <g className="fx-spin">{Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return <line key={i} x1={Math.cos(a) * r * 0.5} y1={Math.sin(a) * r * 0.5} x2={Math.cos(a) * r * 1.7} y2={Math.sin(a) * r * 1.7} stroke={c[1]} strokeWidth={3} strokeLinecap="round" />; })}</g>;
  if (type === "necrotic" || type === "psychic") return <circle className="fx-spin" r={r * 1.1} fill="none" stroke={c[1]} strokeWidth={4} strokeDasharray={`${r * 0.5} ${r * 0.35}`} />;
  if (type === "thunder" || type === "force") return <circle className="fx-ring d2" r={r} fill="none" stroke={c[1]} strokeWidth={3} />;
  if (type === "slashing") return <line className="fx-bolt" x1={-r} y1={-r} x2={r} y2={r} stroke={c[1]} strokeWidth={4} strokeLinecap="round" />;
  if (type === "heal") return <path className="fx-core" d={`M${-r * 0.15} ${-r * 0.6}h${r * 0.3}v${r * 0.45}h${r * 0.45}v${r * 0.3}h${-r * 0.45}v${r * 0.45}h${-r * 0.3}v${-r * 0.45}h${-r * 0.45}v${-r * 0.3}h${r * 0.45}z`} fill={c[1]} />;
  return null;
}

// Spell / damage burst on a token plus the floating number, shown to the whole table.
export function FxLayer({ fx = [], tokens, g }) {
  const fresh = useFresh(fx.map((f) => f.id));
  return fx.filter((f) => fresh.has(f.id)).map((f) => {
    const t = tokens.find((x) => x.id === f.token_id);
    if (!t) return null;
    const size = (t.size || 1) * g, r = size * 0.5, heal = f.n < 0, type = heal ? "heal" : f.type, c = fxOf(type);
    return (
      <g key={f.id} transform={`translate(${t.x + size / 2},${t.y + size / 2})`} pointerEvents="none" data-testid={`vtt-fx-${f.id}`} data-type={type}>
        <circle className="fx-core" r={r} fill={c[0]} fillOpacity="0.55" />
        <circle className="fx-ring" r={r * 0.9} fill="none" stroke={c[0]} strokeWidth={3} />
        <Sparks r={r} col={c[1]} />
        <Special type={type} r={r} c={c} />
        {f.n !== 0 && <text className="fx-num" y={-r - 6} textAnchor="middle" fontSize={Math.max(18, size * 0.42)} fontWeight="800" fill={heal ? "#34d399" : c[0] === "#e2e8f0" || c[0] === "#cbd5e1" ? "#f87171" : c[0]} stroke="#0b0f15" strokeWidth="4" paintOrder="stroke" data-testid={`vtt-fx-num-${f.id}`}>{heal ? `+${-f.n}` : `-${f.n}`}</text>}
      </g>
    );
  });
}

// Coloured flash over a freshly placed spell area.
export function AreaFlash({ a, g, Shape }) {
  const c = fxOf(a.dmg);
  return <g className="fx-area" pointerEvents="none" data-testid={`vtt-area-fx-${a.id}`}><Shape a={{ ...a, color: c[0] }} g={g} /><Shape a={{ ...a, color: c[1], size: a.size * 0.6 }} g={g} /></g>;
}

// Health bar colour: green when full, through yellow at half, to red when critical.
export const hpColor = (pct) => `hsl(${Math.round(Math.max(0, Math.min(1, pct)) * 120)} 80% 45%)`;
