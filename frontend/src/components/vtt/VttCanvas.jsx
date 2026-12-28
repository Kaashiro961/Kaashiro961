import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { fileUrl, uid } from "@/lib/api";
import { castGeometry, isAlly, litCells, sightOf, tokenLight, tokenVision, viewersOf } from "@/lib/cast";
import { Weather } from "@/components/vtt/Weather";
import { PinMarker } from "@/components/vtt/VttPins";
import { AreaFlash, FxLayer, hpColor, useFresh } from "@/components/vtt/VttFx";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Square cells as one SVG path, merging horizontal runs.
const cellsPath = (cells, g) => {
  const rows = {};
  cells.forEach((c) => { const [x, y] = c.split(",").map(Number); (rows[y] = rows[y] || []).push(x); });
  return Object.entries(rows).map(([y, xs]) => { xs.sort((a, b) => a - b); let d = "", st = xs[0], pv = xs[0]; for (let i = 1; i <= xs.length; i++) { if (xs[i] === pv + 1) { pv = xs[i]; continue; } d += `M${st * g} ${y * g}h${(pv - st + 1) * g}v${g}h${-(pv - st + 1) * g}z`; st = pv = xs[i]; } return d; }).join("");
};
// Outline of a set of cells (what the players see now, drawn for the GM).
const edgesPath = (set, g) => { let d = ""; set.forEach((c) => { const [x, y] = c.split(",").map(Number); if (!set.has(`${x},${y - 1}`)) d += `M${x * g} ${y * g}h${g}`; if (!set.has(`${x},${y + 1}`)) d += `M${x * g} ${(y + 1) * g}h${g}`; if (!set.has(`${x - 1},${y}`)) d += `M${x * g} ${y * g}v${g}`; if (!set.has(`${x + 1},${y}`)) d += `M${(x + 1) * g} ${y * g}v${g}`; }); return d; };
const segDist = (px, py, w) => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, l = dx * dx + dy * dy, t = l ? clamp(((px - w.x1) * dx + (py - w.y1) * dy) / l, 0, 1) : 0; return Math.hypot(px - w.x1 - t * dx, py - w.y1 - t * dy); };

function AreaShape({ a, g, ghost }) {
  const L = a.size * g, common = { fill: a.color, fillOpacity: ghost ? 0.2 : 0.28, stroke: a.color, strokeWidth: 2, strokeDasharray: ghost ? "8 5" : undefined };
  if (a.shape === "circle") return <circle r={L} {...common} />;
  if (a.shape === "square") return <rect x={0} y={0} width={L} height={L} {...common} />;
  if (a.shape === "cone") return <path d={`M0,0 L${L},${-L / 2} L${L},${L / 2} Z`} {...common} />;
  return <rect x={0} y={-g / 2} width={L} height={g} {...common} />;
}

export function VttCanvas({ artOf, charArt, downOf, showHp, s, update, tool, opts, gm, selected, setSelected, canDrag, onPlaced, pings = [], onPing, cast, onCastPoint, moveCheck, active, aim, onAimToken, onDropToken, mine, onPinPlace, onPin }) {
  const svg = useRef(null);
  const [view, setView] = useState({ x: 24, y: 24, k: 1 });
  const [drag, setDrag] = useState(null);
  const [cur, setCur] = useState(null);
  const freshAreas = useFresh(s.areas.map((a) => a.id));
  const g = s.map.grid, W = s.map.cols * g, H = s.map.rows * g;
  const seeing = s.fog_enabled && s.vision && s.vision !== "off";
  const viewers = useMemo(() => viewersOf(s, gm ? null : mine), [s, gm, mine]);
  const sight = useMemo(() => (seeing ? sightOf(s, viewers) : null), [s, seeing, viewers]);
  const fog = useMemo(() => { if (!s.fog_enabled) return []; if (!sight) return s.fog; return s.fog.filter((c) => !sight.seen.has(c)); }, [s, sight]);
  const fogSet = new Set(fog);
  // Explored but out of sight: map stays visible, dimmed; creatures there are hidden.
  const memory = useMemo(() => { if (!sight || gm) return []; const out = []; for (let y = 0; y < s.map.rows; y++) for (let x = 0; x < s.map.cols; x++) { const c = `${x},${y}`; if (!sight.seen.has(c) && !fogSet.has(c)) out.push(c); } return out; }, [sight, gm, fog, s.map.rows, s.map.cols]); // eslint-disable-line react-hooks/exhaustive-deps
  const unlit = useMemo(() => { if (sight || !s.fog_enabled || !s.dark?.length) return []; const lit = litCells(s); return s.dark.filter((c) => !lit.has(c) && !fogSet.has(c)); }, [s, fog, sight]); // eslint-disable-line react-hooks/exhaustive-deps
  const unlitSet = new Set(unlit);
  const layer = opts.fogLayer === "fog" ? "fog" : "dark";
  const snapG = (v) => Math.round(v / g) * g;
  const pt = (e) => { const r = svg.current.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k]; };
  const cellOf = (x, y) => `${Math.floor(x / g)},${Math.floor(y / g)}`;
  const ping = (e) => { const [x, y] = pt(e); onPing?.(Math.round(x), Math.round(y)); };
  const paintFog = (x, y, hide) => {
    const b = Math.floor((opts.brush || 1) / 2), cx = Math.floor(x / g), cy = Math.floor(y / g), cells = [];
    for (let j = cy - b; j <= cy + b; j++) for (let i = cx - b; i <= cx + b; i++) if (i >= 0 && j >= 0 && i < s.map.cols && j < s.map.rows) cells.push(`${i},${j}`);
    if (!cells.length) return;
    update((p) => { const have = new Set(p[layer] || []); if (cells.every((c) => have.has(c) === hide)) return {}; cells.forEach((c) => (hide ? have.add(c) : have.delete(c))); return { [layer]: [...have] }; });
  };

  const down = (e) => {
    if (e.button === 1) { e.preventDefault(); return ping(e); }
    const [x, y] = pt(e);
    if (cast && e.button === 0) return onCastPoint?.([Math.round(x), Math.round(y)]);
    svg.current.setPointerCapture(e.pointerId);
    if (e.button === 2 || tool === "pan" || tool === "select" || tool === "erase") { if (tool === "select") setSelected(null); return setDrag({ kind: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }); }
    if (tool === "measure") return setDrag({ kind: "measure", x1: x, y1: y, x2: x, y2: y });
    if (tool === "draw") return setDrag({ kind: "draw", pts: [[x, y]] });
    if (tool === "fog") { const hide = opts.fogLayer === "lit" ? false : opts.fogMode ? opts.fogMode === "cover" : !new Set(s[layer] || []).has(cellOf(x, y)); paintFog(x, y, hide); return setDrag({ kind: "fog", hide }); }
    if (tool === "pin") { onPinPlace?.(Math.floor(x / g) * g, Math.floor(y / g) * g); return undefined; }
    if (tool === "wall") {
      if (opts.wallKind === "erase") { const w = (s.walls || []).filter((q) => segDist(x, y, q) < g / 3).sort((a, b) => segDist(x, y, a) - segDist(x, y, b))[0]; if (w) update((p) => ({ walls: (p.walls || []).filter((q) => q.id !== w.id) })); return undefined; }
      return setDrag({ kind: "wall", x1: snapG(x), y1: snapG(y), x2: snapG(x), y2: snapG(y) });
    }
    if (tool === "area") {
      const a = { id: uid(), shape: opts.shape, size: opts.size, color: opts.color, label: opts.label || "", rot: 0, x: Math.round(x / g) * g, y: Math.round(y / g) * g };
      update((p) => ({ areas: [...p.areas, a] })); setSelected({ kind: "area", id: a.id }); onPlaced?.();
    }
    return undefined;
  };
  const grab = (e, kind, item) => {
    if (aim) { if (kind === "token" && e.button === 0 && item.id !== aim.tokenId) { e.stopPropagation(); onAimToken(item); } return; }
    if (cast || tool !== "select" || e.button !== 0 || (canDrag && !canDrag(kind, item))) return;
    e.stopPropagation();
    svg.current.setPointerCapture(e.pointerId);
    const [x, y] = pt(e);
    setSelected({ kind, id: item.id });
    setDrag({ kind, id: item.id, ox: x - item.x, oy: y - item.y, x: item.x, y: item.y });
  };
  const move = (e) => {
    const [x, y] = pt(e);
    if (cast && !cast.pin && !drag) setCur([Math.round(x), Math.round(y)]);
    if (!drag) return;
    if (drag.kind === "pan") setView((v) => ({ ...v, x: drag.vx + e.clientX - drag.sx, y: drag.vy + e.clientY - drag.sy }));
    else if (drag.kind === "measure") setDrag({ ...drag, x2: x, y2: y });
    else if (drag.kind === "draw") setDrag({ ...drag, pts: [...drag.pts, [Math.round(x), Math.round(y)]] });
    else if (drag.kind === "fog") paintFog(x, y, drag.hide);
    else if (drag.kind === "wall") setDrag({ ...drag, x2: clamp(snapG(x), 0, W), y2: clamp(snapG(y), 0, H) });
    else setDrag({ ...drag, x: x - drag.ox, y: y - drag.oy });
  };
  const up = () => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (d.kind === "draw" && d.pts.length > 1) update((p) => ({ drawings: [...p.drawings, { id: uid(), color: opts.color, width: opts.width, points: d.pts.map((q) => q.join(",")).join(" ") }] }));
    if (d.kind === "wall" && (d.x1 !== d.x2 || d.y1 !== d.y2)) update((p) => ({ walls: [...(p.walls || []), { id: uid(), x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, door: opts.wallKind === "door", open: false }] }));
    const snap = (v, step) => Math.round(v / step) * step;
    if (d.kind === "token") {
      const t = s.tokens.find((x) => x.id === d.id), size = (t?.size || 1) * g;
      const nx = clamp(snap(d.x, g), 0, Math.max(0, W - size)), ny = clamp(snap(d.y, g), 0, Math.max(0, H - size));
      if (!t || (nx === t.x && ny === t.y)) return;
      const res = moveCheck?.(t, nx, ny);
      if (typeof res === "string") { toast.error(res); return; }
      update((p) => ({ tokens: p.tokens.map((x) => (x.id === d.id ? { ...x, x: nx, y: ny } : x)), ...(res || {}) }));
    }
    if (d.kind === "prop") update((p) => ({ props: p.props.map((t) => (t.id === d.id ? { ...t, x: d.x, y: d.y } : t)) }));
    if (d.kind === "area") update((p) => ({ areas: p.areas.map((t) => (t.id === d.id ? { ...t, x: snap(d.x, g / 2), y: snap(d.y, g / 2) } : t)) }));
  };
  const wheel = (e) => {
    const r = svg.current.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    setView((v) => { const k = clamp(v.k * (e.deltaY < 0 ? 1.1 : 0.9), 0.2, 4); return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k }; });
  };
  const at = (kind, item) => (drag && drag.kind === kind && drag.id === item.id ? [drag.x, drag.y] : [item.x, item.y]);
  const isSel = (kind, id) => selected?.kind === kind && selected.id === id;
  const cursor = cast ? "crosshair" : { pan: "grab", select: "default", erase: "not-allowed" }[tool] || "crosshair";
  const dist = drag?.kind === "measure" ? Math.round((Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) / g) * 2) / 2 : 0;
  const geo = cast ? castGeometry(s, cast, cast.pin || cur) : null;
  const castColor = geo?.out ? "#ef4444" : opts.color;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#070a10]" data-testid="vtt-canvas-wrap"
      onDragOver={(e) => { if (onDropToken && e.dataTransfer.types.includes("application/x-grimvault-token")) e.preventDefault(); }}
      onDrop={(e) => { const raw = e.dataTransfer.getData("application/x-grimvault-token"); if (!raw || !onDropToken) return; e.preventDefault(); const [x, y] = pt(e); onDropToken(JSON.parse(raw), clamp(Math.floor(x / g) * g, 0, W - g), clamp(Math.floor(y / g) * g, 0, H - g)); }}>
      <svg ref={svg} className="h-full w-full touch-none select-none" style={{ cursor }} data-testid="vtt-canvas"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel} onDoubleClick={(e) => !cast && ping(e)}
        onMouseDown={(e) => e.button === 1 && e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
        <defs>
          <pattern id="vtt-fog-gm" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#05070b" fillOpacity="0.6" /><rect width="3" height="12" fill="#f59e0b" fillOpacity="0.22" /></pattern>
          <pattern id="vtt-dark-gm" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="10" height="10" fill="#0b1020" fillOpacity="0.45" /><rect width="2" height="10" fill="#818cf8" fillOpacity="0.28" /></pattern>
          <radialGradient id="vtt-light"><stop offset="0" stopColor="#fbbf24" stopOpacity="0.22" /><stop offset="1" stopColor="#fbbf24" stopOpacity="0" /></radialGradient>
          <filter id="vtt-pin-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
          <pattern id="vtt-grid" width={g} height={g} patternUnits="userSpaceOnUse"><path d={`M${g} 0H0V${g}`} fill="none" stroke={s.map.gridColor} strokeOpacity="0.45" strokeWidth="1" /></pattern>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          <rect width={W} height={H} fill={s.map.bg} data-testid="vtt-map-bg" />
          {s.map.image && <image href={fileUrl(s.map.image)} width={W} height={H} preserveAspectRatio="none" data-testid="vtt-map-image" />}
          {s.props.map((p) => { const [x, y] = at("prop", p); return (
            <image key={p.id} href={fileUrl(p.image)} x={x} y={y} width={p.w} height={p.h} preserveAspectRatio="none" data-testid={`vtt-prop-${p.id}`}
              onPointerDown={(e) => grab(e, "prop", p)} style={{ outline: isSel("prop", p.id) ? "2px solid #f59e0b" : "none", cursor: tool === "select" ? "move" : undefined }} />); })}
          {s.map.showGrid && <rect width={W} height={H} fill="url(#vtt-grid)" pointerEvents="none" />}
          {s.drawings.map((d) => <polyline key={d.id} points={d.points} fill="none" stroke={d.color} strokeWidth={d.width} strokeLinecap="round" strokeLinejoin="round" data-testid={`vtt-drawing-${d.id}`}
            pointerEvents={tool === "erase" ? "stroke" : "none"} onPointerDown={(e) => { e.stopPropagation(); update((p) => ({ drawings: p.drawings.filter((x) => x.id !== d.id) })); }} />)}
          {drag?.kind === "draw" && <polyline points={drag.pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={opts.color} strokeWidth={opts.width} strokeLinecap="round" />}
          {s.areas.map((a) => { const [x, y] = at("area", a); return (
            <g key={a.id} transform={`translate(${x},${y}) rotate(${a.rot || 0})`} onPointerDown={(e) => grab(e, "area", a)} data-testid={`vtt-area-${a.id}`} style={{ cursor: tool === "select" ? "move" : undefined }} strokeDasharray={isSel("area", a.id) ? "6 4" : undefined}>
              <AreaShape a={a} g={g} />{a.dmg && freshAreas.has(a.id) && <AreaFlash a={a} g={g} Shape={AreaShape} />}{a.label && <text x={6} y={-8} transform={`rotate(${-(a.rot || 0)})`} fontSize="14" fontWeight="600" fill="#fde68a" stroke="#0b0f15" strokeWidth="3" paintOrder="stroke" pointerEvents="none">{a.label}</text>}</g>); })}
          {gm && seeing && s.tokens.map((t) => { const v = tokenVision(t), size = (t.size || 1) * g, [x, y] = at("token", t); return v > 0 && !t.hidden && <circle key={t.id} cx={x + size / 2} cy={y + size / 2} r={v * g + size / 2} fill="none" stroke="#7dd3fc" strokeOpacity="0.35" strokeDasharray="6 8" pointerEvents="none" data-testid={`vtt-vision-${t.id}`} />; })}
          {s.tokens.map((t) => { const v = tokenLight(t), size = (t.size || 1) * g, [x, y] = at("token", t); return v > 0 && (gm || !t.hidden) && <circle key={`l-${t.id}`} cx={x + size / 2} cy={y + size / 2} r={v * g + size / 2} fill="url(#vtt-light)" pointerEvents="none" data-testid={`vtt-light-${t.id}`} />; })}
          {aim && (() => { const a = s.tokens.find((t) => t.id === aim.tokenId); if (!a) return null; const sz = (a.size || 1) * g, cx = a.x + sz / 2, cy = a.y + sz / 2; return (
            <g pointerEvents="none" data-testid="aim-range">
              <rect x={cx - sz / 2 - aim.long * g} y={cy - sz / 2 - aim.long * g} width={sz + 2 * aim.long * g} height={sz + 2 * aim.long * g} rx="10" fill="#ef4444" fillOpacity="0.07" stroke="#ef4444" strokeOpacity="0.8" strokeWidth="2" strokeDasharray="10 6" />
              {aim.norm < aim.long && <rect x={cx - sz / 2 - aim.norm * g} y={cy - sz / 2 - aim.norm * g} width={sz + 2 * aim.norm * g} height={sz + 2 * aim.norm * g} rx="10" fill="none" stroke="#fca5a5" strokeOpacity="0.7" strokeWidth="1.5" />}
            </g>); })()}
          {(s.pins || []).filter((p) => gm || !p.secret).map((p) => <PinMarker key={p.id} p={p} g={g} gm={gm} solved={Object.values(s.pin_rolls?.[p.id] || {}).some((r) => r.ok)} onOpen={(q) => onPin?.(q)} />)}
          {s.tokens.map((t) => {
            const [x, y] = at("token", t), size = (t.size || 1) * g, r = size / 2 - 3;
            if (!gm && (t.hidden || fogSet.has(cellOf(x + 1, y + 1)) || (!isAlly(t) && (sight ? !sight.seen.has(cellOf(x + 1, y + 1)) : unlitSet.has(cellOf(x + 1, y + 1)))))) return null;
            return (
              <g key={t.id} transform={`translate(${x},${y})`} opacity={t.hidden ? 0.45 : 1} onPointerDown={(e) => grab(e, "token", t)} data-testid={`vtt-token-${t.id}`} style={{ cursor: aim ? "crosshair" : tool === "select" && !cast ? "grab" : undefined }}>
                {aim && t.id !== aim.tokenId && aim.ok(t) && <circle cx={size / 2} cy={size / 2} r={size / 2 + 3} fill="none" stroke="#ef4444" strokeWidth="3" data-testid={`aim-ok-${t.id}`}><animate attributeName="stroke-opacity" values="1;0.35;1" dur="1.2s" repeatCount="indefinite" /></circle>}
                <clipPath id={`clip-${t.id}`}><circle cx={size / 2} cy={size / 2} r={r} /></clipPath>
                {active === t.id && <circle className="turn-ring" cx={size / 2} cy={size / 2} r={r + 6} fill="none" stroke="#fbbf24" strokeWidth="4" pointerEvents="none" data-testid="vtt-turn-ring" />}
                <circle cx={size / 2} cy={size / 2} r={r} fill={t.color} stroke={isSel("token", t.id) ? "#fbbf24" : "#0b0f15"} strokeWidth={isSel("token", t.id) ? 4 : 2} />
                {(charArt?.(t) || t.image || artOf?.(t)) ? <image href={fileUrl(charArt?.(t) || t.image || artOf(t))} width={size} height={size} clipPath={`url(#clip-${t.id})`} preserveAspectRatio="xMidYMid slice" />
                  : <text x={size / 2} y={size / 2 + 6} textAnchor="middle" fontSize={size / 2.6} fontWeight="700" fill="#0b0f15">{t.name.slice(0, 2).toUpperCase()}</text>}
                {t.hp_max > 0 && (showHp ? showHp(t) : true) && <><rect x={4} y={-7} width={size - 8} height={5} rx={2} fill="#1e293b" /><rect x={4} y={-7} width={(size - 8) * clamp(t.hp / t.hp_max, 0, 1)} height={5} rx={2} fill={hpColor(t.hp / t.hp_max)} /></>}
                {t.conditions?.length > 0 && <g><circle cx={size - 6} cy={6} r={9} fill="#7c3aed" stroke="#0b0f15" /><text x={size - 6} y={10} textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">{t.conditions.length}</text><title>{t.conditions.join(", ")}</title></g>}
                {downOf?.(t) === "down" && <g pointerEvents="none" data-testid={`vtt-down-${t.id}`}><circle cx={size / 2} cy={size / 2} r={r} fill="#7f1d1d" fillOpacity="0.55" /><path d={`M${size * 0.3} ${size * 0.3}L${size * 0.7} ${size * 0.7}M${size * 0.7} ${size * 0.3}L${size * 0.3} ${size * 0.7}`} stroke="#ef4444" strokeWidth={size / 9} strokeLinecap="round" /><title>A terra</title></g>}
                {downOf?.(t) === "dead" && <g pointerEvents="none" data-testid={`vtt-dead-${t.id}`}><circle cx={size / 2} cy={size / 2} r={r} fill="#020617" fillOpacity="0.75" />
                  <g transform={`translate(${size / 2},${size / 2}) scale(${size / 50})`} fill="#e2e8f0"><path d="M0 -15c-9 0-14 6-14 13 0 5 2 8 5 10v5h18v-5c3-2 5-5 5-10 0-7-5-13-14-13z" /><circle cx="-5.5" cy="-2" r="3.6" fill="#020617" /><circle cx="5.5" cy="-2" r="3.6" fill="#020617" /><path d="M0 3l-2 4h4z" fill="#020617" /><path d="M-4 9v4M0 9v4M4 9v4" stroke="#020617" strokeWidth="1.3" /></g><title>Morto</title></g>}
                {t.wards?.some((w) => w.mark) && <g pointerEvents="none" data-testid={`vtt-marked-${t.id}`}><circle cx={6} cy={6} r={9} fill="#b91c1c" stroke="#0b0f15" /><circle cx={6} cy={6} r={4} fill="none" stroke="#fff" strokeWidth="1.5" /><path d="M6 -1v4M6 9v4M-1 6h4M9 6h4" stroke="#fff" strokeWidth="1.5" /><title>Marchio del Cacciatore</title></g>}
                <text x={size / 2} y={size + 13} textAnchor="middle" fontSize="12" fill="#f8fafc" stroke="#0b0f15" strokeWidth="3" paintOrder="stroke">{t.name.length > 14 ? `${t.name.slice(0, 13)}…` : t.name}</text>
              </g>);
          })}
          <FxLayer fx={s.fx} tokens={s.tokens} g={g} />
          {unlit.length > 0 && <path d={cellsPath(unlit, g)} fill={gm ? "url(#vtt-dark-gm)" : "#05070b"} fillOpacity={gm ? 1 : 0.66} pointerEvents="none" data-testid="vtt-dark" data-cells={unlit.length} />}
          {sight && gm && s.dark?.length > 0 && <path d={cellsPath(s.dark, g)} fill="url(#vtt-dark-gm)" pointerEvents="none" data-testid="vtt-dark" data-cells={s.dark.length} />}
          {sight && !gm && sight.dv.size > 0 && <path d={cellsPath(sight.dv, g)} fill="#7c7c7c" style={{ mixBlendMode: "saturation" }} pointerEvents="none" data-testid="vtt-darkvision" data-cells={sight.dv.size} />}
          {sight && !gm && (sight.dv.size > 0 || sight.dim.size > 0) && <path d={cellsPath([...sight.dv, ...sight.dim], g)} fill="#05070b" fillOpacity="0.28" pointerEvents="none" data-testid="vtt-dim" />}
          {memory.length > 0 && <path d={cellsPath(memory, g)} fill={s.vision === "live" ? "#09090b" : "rgb(10,12,18)"} fillOpacity={s.vision === "live" ? 1 : 0.65} pointerEvents="none" data-testid="vtt-memory" data-cells={memory.length} />}
          {fog.length > 0 && <path d={cellsPath(fog, g)} fill={gm ? "url(#vtt-fog-gm)" : "#09090b"} stroke={gm ? "none" : "#09090b"} strokeWidth={4} strokeLinejoin="round" pointerEvents="none" data-testid="vtt-fog" data-cells={fog.length} />}
          {sight && gm && sight.seen.size > 0 && <path d={edgesPath(sight.seen, g)} fill="none" stroke="#7dd3fc" strokeOpacity="0.7" strokeWidth={2 / view.k} strokeDasharray="6 5" pointerEvents="none" data-testid="vtt-party-sight" data-cells={sight.seen.size} />}
          {gm && (s.walls || []).map((w) => { const open = w.door && w.open, mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, eraser = tool === "wall" && opts.wallKind === "erase"; return (
            <g key={w.id} data-testid={`vtt-wall-${w.id}`} data-door={w.door ? (open ? "open" : "closed") : "no"}>
              <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke={w.door ? (open ? "#4ade80" : "#c2410c") : "#f59e0b"} strokeWidth={w.door ? 6 : 4} strokeDasharray={open ? "7 6" : undefined} strokeLinecap="round" pointerEvents="none" />
              {eraser && <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke="#ef4444" strokeOpacity="0.35" strokeWidth="10" pointerEvents="none" />}
              {w.door && <rect x={mx - 8} y={my - 8} width="16" height="16" rx="3" fill={open ? "#14532d" : "#7c2d12"} stroke="#fde68a" strokeWidth="1.5" style={{ cursor: "pointer" }} data-testid={`vtt-door-${w.id}`}
                onPointerDown={(e) => { if (eraser) return; e.stopPropagation(); update((p) => ({ walls: (p.walls || []).map((q) => (q.id === w.id ? { ...q, open: !q.open } : q)) })); }}><title>{open ? "Chiudi porta / Close door" : "Apri porta / Open door"}</title></rect>}
            </g>); })}
          {drag?.kind === "wall" && <line x1={drag.x1} y1={drag.y1} x2={drag.x2} y2={drag.y2} stroke={opts.wallKind === "door" ? "#c2410c" : "#f59e0b"} strokeWidth={5} strokeDasharray="8 5" strokeLinecap="round" pointerEvents="none" data-testid="vtt-wall-preview" />}
          {geo && <g pointerEvents="none" data-testid="vtt-cast-preview" data-out={geo.out ? "1" : "0"}>
            {geo.origin && geo.rangePx > 0 && <circle cx={geo.origin[0]} cy={geo.origin[1]} r={geo.rangePx + g / 2} fill="#38bdf8" fillOpacity="0.05" stroke="#38bdf8" strokeWidth={2 / view.k} strokeDasharray="10 8" data-testid="vtt-cast-range" />}
            {geo.area && <g transform={`translate(${geo.area.x},${geo.area.y}) rotate(${geo.area.rot || 0})`} data-testid="vtt-cast-area"><AreaShape a={{ ...geo.area, color: castColor }} g={g} ghost={!cast.pin} /></g>}
            {geo.target && <g stroke={castColor} strokeWidth={2 / view.k} fill="none"><circle cx={geo.target[0]} cy={geo.target[1]} r={g / 3} /><path d={`M${geo.target[0] - g / 2} ${geo.target[1]}h${g}M${geo.target[0]} ${geo.target[1] - g / 2}v${g}`} /></g>}
          </g>}
          {drag?.kind === "measure" && <g pointerEvents="none"><line x1={drag.x1} y1={drag.y1} x2={drag.x2} y2={drag.y2} stroke="#fbbf24" strokeWidth={3 / view.k} strokeDasharray="8 6" />
            <text x={drag.x2 + 10} y={drag.y2 - 10} fontSize={16 / view.k} fill="#fde68a" stroke="#0b0f15" strokeWidth={4 / view.k} paintOrder="stroke" data-testid="vtt-measure">{(dist * 1.5).toFixed(1)} m · {dist * 5} ft</text></g>}
          {pings.map((p) => <g key={p.id} pointerEvents="none" data-testid="vtt-ping"><circle cx={p.x} cy={p.y} r={6} fill="#f59e0b" /><circle className="ping-ring" cx={p.x} cy={p.y} fill="none" stroke="#f59e0b" strokeWidth="3" />
            {p.who && <text x={p.x + 12} y={p.y - 10} fontSize={13 / view.k} fill="#fde68a" stroke="#0b0f15" strokeWidth={3 / view.k} paintOrder="stroke">{p.who}</text>}</g>)}
        </g>
      </svg>
      {s.weather !== "none" && <Weather kind={s.weather} level={s.weather_level || 2} />}
      <div className="absolute bottom-3 right-3 flex gap-1 rounded-md border bg-card/90 p-1 font-mono text-xs">
        <button className="px-2" onClick={() => setView((v) => ({ ...v, k: clamp(v.k * 0.85, 0.2, 4) }))} data-testid="vtt-zoom-out">−</button>
        <span className="px-1" data-testid="vtt-zoom">{Math.round(view.k * 100)}%</span>
        <button className="px-2" onClick={() => setView((v) => ({ ...v, k: clamp(v.k * 1.15, 0.2, 4) }))} data-testid="vtt-zoom-in">+</button>
        <button className="px-2" onClick={() => setView({ x: 24, y: 24, k: 1 })} data-testid="vtt-zoom-reset">⟲</button>
      </div>
    </div>
  );
}
