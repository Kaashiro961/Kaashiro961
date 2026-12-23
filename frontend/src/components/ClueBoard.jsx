import { useEffect, useRef, useState } from "react";
import { Expand, Link2, Minimize2, Minus, Plus, Scan, Skull, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { UploadButton } from "@/components/common";
import { Input } from "@/components/ui/input";
import { fileUrl, uid } from "@/lib/api";
import { useL } from "@/lib/i18n";

const CW = 140;
const SIZES = { compact: [900, 480, "Compact", "Compatta"], standard: [1100, 560, "Standard", "Standard"], large: [1600, 900, "Large", "Grande"], xl: [2400, 1400, "Extra-large", "Extra-grande"] };
const KINDS = { clue: ["Clue", "Indizio", "#15803d", "#ecfdf5"], suspect: ["Person", "Persona", "#b91c1c", "#fef2f2"], place: ["Place", "Luogo", "#d97706", "#fffbeb"], note: ["Note", "Appunto", "#a3a3a3", "#f5f0e6"], face: ["Identikit", "Identikit", "#b91c1c", "#fef2f2"], image: ["Picture", "Immagine", "#38bdf8", "#f5f0e6"], entity: ["Codex", "Codex", "#fb923c", "#ffedd5"] };
const DEAD = ["Deceased", "Morto", "#4b5563", "#e5e7eb"];
const ENTITY_KIND = { npc: "suspect", location: "place", settlement: "place", country: "place", item: "clue", event: "clue" };
const LEGEND = [["suspect", "People", "Persone"], ["place", "Places", "Luoghi"], ["clue", "Clues", "Indizi"]];

// Cork board: notes, identikits and free cards, joined by red threads. Stored in extra.notebook.board.
export function ClueBoard({ nb, put, canEdit, shared, faces = [], entities = [], cid, gm, onShow }) {
  const { L } = useL();
  const board = nb.board || {}, links = board.links || [], own = board.cards || [];
  const cards = [...(nb.notes || []).map((n) => ({ id: `n:${n.id}`, kind: "note", text: n.title || n.text?.slice(0, 40) || L("Untitled note", "Appunto senza titolo") })),
    ...(nb.faces || []).map((f) => ({ id: `f:${f.id}`, kind: "face", text: f.name, img: f.url })), ...own.map((c) => ({ ...c, id: `c:${c.id}`, own: c.id }))];
  const ids = new Set(cards.map((c) => c.id));
  const [drag, setDrag] = useState(null);
  const [linking, setLinking] = useState(false);
  const [from, setFrom] = useState("");
  const [text, setText] = useState("");
  const [kind, setKind] = useState("clue");
  const [editing, setEditing] = useState("");
  const box = useRef(null), moved = useRef(false);
  const [W, H] = SIZES[board.size] || SIZES.standard;
  const [z, setZ] = useState(1), [full, setFull] = useState(false);
  useEffect(() => { if (!full) return undefined; const k = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); setFull(false); } }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [full]);
  const zoom = (f) => setZ((v) => Math.min(2, Math.max(0.25, Math.round(v * f * 100) / 100)));
  // Colour by category: people red, places amber, clues green; a deceased person (card or Codex entry) turns grey.
  const look = (c) => {
    const ent = c.ref ? entities.find((x) => x.id === c.ref) : null, cat = c.kind === "entity" ? ENTITY_KIND[ent?.type || c.etype] || "entity" : c.kind;
    const person = cat === "suspect" || cat === "face", codexDead = person && (!!ent?.fields?.Deceased || !!c.codex_dead), dead = person && (!!c.dead || codexDead);
    const k = dead ? DEAD : KINDS[cat] || KINDS.clue;
    return { label: L(KINDS[cat]?.[0] || "Clue", KINDS[cat]?.[1] || "Indizio"), color: k[2], paper: k[3], person, dead, codexDead };
  };
  const looks = Object.fromEntries(cards.map((c) => [c.id, look(c)]));
  const save = (patch) => put({ board: { ...board, ...patch } });
  const hOf = (c) => (c.img ? 150 : 64);
  const posOf = (c, i) => (drag?.id === c.id ? drag : board.pos?.[c.id] || { x: 20 + (i % 6) * (CW + 30), y: 20 + Math.floor(i / 6) * 170 });
  const at = Object.fromEntries(cards.map((c, i) => [c.id, posOf(c, i)]));
  const centre = (id) => { const c = cards.find((x) => x.id === id); return [at[id].x + CW / 2, at[id].y + hOf(c) / 2]; };
  const point = (e) => { const r = box.current.getBoundingClientRect(); return [(e.clientX - r.left + box.current.scrollLeft) / z, (e.clientY - r.top + box.current.scrollTop) / z]; };
  // Zoom and scroll so every card fits in the visible area.
  const fit = () => {
    const el = box.current; if (!el || !cards.length) return;
    const xs = cards.map((c) => at[c.id].x), ys = cards.map((c) => at[c.id].y), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs) + CW, y1 = Math.max(...cards.map((c) => at[c.id].y + hOf(c)));
    const nz = Math.min(1.5, Math.max(0.25, Math.min(el.clientWidth / (x1 - x0 + 40), el.clientHeight / (y1 - y0 + 40))));
    setZ(nz); setTimeout(() => el.scrollTo({ left: Math.max(0, (x0 - 20) * nz), top: Math.max(0, (y0 - 20) * nz), behavior: "smooth" }), 30);
  };
  const down = (e, c) => {
    if (!canEdit || linking) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [px, py] = point(e); moved.current = false;
    setDrag({ id: c.id, x: at[c.id].x, y: at[c.id].y, dx: px - at[c.id].x, dy: py - at[c.id].y });
  };
  const move = (e) => { if (!drag) return; const [px, py] = point(e); moved.current = true; setDrag({ ...drag, x: Math.max(0, Math.min(W - CW, px - drag.dx)), y: Math.max(0, Math.min(H - 60, py - drag.dy)) }); };
  const up = () => { if (!drag) return; if (moved.current) save({ pos: { ...(board.pos || {}), [drag.id]: { x: Math.round(drag.x), y: Math.round(drag.y) } } }); setDrag(null); };
  const click = (c) => {
    if (!linking) return;
    if (!from) return setFrom(c.id);
    if (from !== c.id) { const has = links.find((l) => (l.a === from && l.b === c.id) || (l.a === c.id && l.b === from)); save({ links: has ? links.filter((l) => l !== has) : [...links, { id: uid(), a: from, b: c.id }] }); }
    setFrom("");
  };
  const pin = (card) => save({ cards: [...own, { id: uid(), ...card }] });
  const add = () => { if (!text.trim()) return; save({ cards: [...own, { id: uid(), kind, text: text.trim().slice(0, 80) }] }); setText(""); };
  return (
    <div data-testid="clue-board" data-full={full ? "yes" : "no"} className={full ? "fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[#0a141e] p-3 sm:p-5" : ""}>
      {full && <Button size="sm" className="fixed right-4 top-4 z-[81] shadow-xl" onClick={() => setFull(false)} data-testid="board-exit-full"><Minimize2 className="mr-1 h-4 w-4" />{L("Exit fullscreen", "Esci / Riduci")}</Button>}
      {!shared && <div className="mb-2 text-sm text-slate-200">{L("Clue board (personal)", "Bacheca degli indizi (personale)")}</div>}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground" data-testid="board-legend">{LEGEND.map(([k, en, it]) => <span key={k} className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: KINDS[k][2] }} />{L(en, it)}</span>)}<span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: DEAD[2] }} />{L(DEAD[0], DEAD[1])}</span></div>
        <div className={`flex items-center gap-2 ${full ? "pr-36" : ""}`}>
          {canEdit && <select className="sel h-8 w-40" value={board.size || "standard"} onChange={(e) => save({ size: e.target.value })} title={L("Board size", "Dimensione bacheca")} data-testid="board-size">{Object.entries(SIZES).map(([k, [w, h, en, it]]) => <option key={k} value={k}>{L(en, it)} · {w}×{h}</option>)}</select>}
          {!full && <Button size="sm" variant="outline" onClick={() => setFull(true)} data-testid="board-fullscreen"><Expand className="mr-1 h-4 w-4" />{L("Expand / Fullscreen", "Ingrandisci / Schermo intero")}</Button>}
        </div>
      </div>
      {canEdit && <div className="mb-2 flex flex-wrap items-center gap-2">
        <select className="sel h-8 w-32" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="board-kind">{["clue", "suspect", "place", ...(shared ? ["note"] : [])].map((k) => <option key={k} value={k}>{L(KINDS[k][0], KINDS[k][1])}</option>)}</select>
        <Input className="h-8 w-56" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={L("New card…", "Nuovo cartellino…")} data-testid="board-text" />
        <Button size="sm" variant="secondary" onClick={add} data-testid="board-add"><Plus className="mr-1 h-4 w-4" />{L("Pin it", "Appendi")}</Button>
        {shared && <UploadButton onUploaded={(f, file) => pin({ kind: "image", text: file.name.replace(/\.[^.]+$/, "").slice(0, 80), img: f.url })} testid="board-upload">{L("Picture", "Immagine")}</UploadButton>}
        {shared && faces.length > 0 && <select className="sel h-8 w-40" value="" onChange={(e) => { const f = faces.find((x) => x.id === e.target.value); if (f) pin({ kind: "face", text: f.name, img: f.url }); }} data-testid="board-face"><option value="">{L("Identikit…", "Identikit…")}</option>{faces.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>}
        {shared && entities.length > 0 && <select className="sel h-8 w-44" value="" onChange={(e) => { const x = entities.find((y) => y.id === e.target.value); if (x) pin({ kind: "entity", etype: x.type, text: x.name, ref: x.id, ...(x.image?.startsWith("/api/files/") ? { img: x.image } : {}) }); }} data-testid="board-entity"><option value="">{L("Codex entry…", "Voce del Codex…")}</option>{entities.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
        <Button size="sm" variant={linking ? "default" : "outline"} onClick={() => { setLinking(!linking); setFrom(""); }} data-testid="board-link"><Link2 className="mr-1 h-4 w-4" />{linking ? L("Done linking", "Fine collegamenti") : L("Connect with thread", "Collega con il filo")}</Button>
        <span className="text-xs text-muted-foreground">{linking ? (from ? L("Now click the second card (same pair again removes the thread).", "Ora clicca il secondo cartellino: il filo prende il colore del primo (la stessa coppia lo toglie).") : L("Click the first card.", "Clicca il primo cartellino.")) : shared ? L("Drag the cards: everyone sees the changes.", "Trascina i cartellini: tutti vedono le modifiche.") : L("Drag the cards. Notes and identikits are pinned here by themselves.", "Trascina i cartellini. Appunti e identikit compaiono qui da soli.")}</span>
      </div>}
      <div className={`relative ${full ? "min-h-0 flex-1" : ""}`}>
      <div ref={box} className="h-full overflow-auto rounded-md border" style={full ? {} : { maxHeight: Math.min(H * z, 640) + 4 }} data-testid="board-viewport">
        <div style={{ width: W * z, height: H * z }}>
        <div className="relative" style={{ width: W, height: H, transform: `scale(${z})`, transformOrigin: "0 0", background: "radial-gradient(circle at 20% 20%, #5b4326 0, #47341d 60%, #3a2a17 100%)" }} onPointerMove={move} onPointerUp={up} data-testid="board-surface" data-size={board.size || "standard"}>
          <svg width={W} height={H} className="pointer-events-none absolute inset-0">
            {links.filter((l) => ids.has(l.a) && ids.has(l.b)).map((l) => { const [x1, y1] = centre(l.a), [x2, y2] = centre(l.b); return <line key={l.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={looks[l.a]?.color || KINDS.note[2]} strokeWidth="3" strokeLinecap="round" data-testid={`board-thread-${l.id}`} />; })}
          </svg>
          {links.filter((l) => ids.has(l.a) && ids.has(l.b)).map((l) => { const [x1, y1] = centre(l.a), [x2, y2] = centre(l.b), col = looks[l.a]?.color || KINDS.note[2];
            const setLabel = (v) => { setEditing(""); if ((l.label || "") !== v.trim()) save({ links: links.map((x) => (x.id === l.id ? { ...x, label: v.trim().slice(0, 40) } : x)) }); };
            return (
              <div key={l.id} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: (x1 + x2) / 2, top: (y1 + y2) / 2 }}>
                {editing === l.id ? <input autoFocus defaultValue={l.label || ""} maxLength={40} onBlur={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setLabel(e.target.value)} className="h-6 w-36 rounded border bg-white px-1 text-[11px] text-slate-900" data-testid={`board-label-input-${l.id}`} />
                  : (l.label || canEdit) && <button disabled={!canEdit || linking} onClick={() => setEditing(l.id)} title={L("Write what links these two cards", "Scrivi cosa collega questi due cartellini")} className={`rounded px-1.5 py-0.5 text-[10px] font-medium shadow ${l.label ? "bg-white text-slate-900" : "bg-white/70 text-slate-600"}`} style={{ border: `1.5px solid ${col}` }} data-testid={`board-label-${l.id}`}>{l.label || "✎"}</button>}
              </div>); })}
          {cards.map((c) => { const { color, paper, label, person, dead, codexDead } = looks[c.id]; return (
            <div key={c.id} onPointerDown={(e) => down(e, c)} onClick={() => click(c)} data-testid={`board-card-${c.id}`} data-color={color} data-dead={dead ? "yes" : "no"}
              className={`absolute select-none overflow-hidden rounded-sm text-[12px] leading-tight text-slate-900 shadow-lg transition-[background-color,border-color] duration-300 ${from === c.id ? "ring-2 ring-red-500" : ""}`} style={{ left: at[c.id].x, top: at[c.id].y, width: CW, minHeight: hOf(c), touchAction: "none", opacity: c.hidden ? 0.6 : 1, background: c.kind === "note" && shared ? "#fef08a" : paper, border: `2px solid ${color}` }}>
              <div className="flex items-center justify-between gap-1 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white" style={{ background: color }} data-testid={`board-head-${c.id}`}>
                <span className="truncate">{label}</span>
                {dead && <span className="flex shrink-0 items-center gap-0.5 rounded bg-black/30 px-1 text-[8px]" data-testid={`board-dead-badge-${c.id}`}><Skull className="h-2.5 w-2.5" />{L("Deceased", "Morto")}</span>}
              </div>
              <div className="p-1.5">
              {c.img && <img src={fileUrl(c.img)} alt="" draggable={false} className={`gv-icon mb-1 h-24 w-full rounded-sm object-cover ${dead ? "grayscale" : ""}`} />}
              <div className={`break-words ${dead ? "text-slate-600 line-through decoration-slate-400" : ""}`}>{c.text}</div>
              {c.note && <div className="mt-0.5 whitespace-pre-wrap text-[10px] opacity-80">{c.note}</div>}
              {c.secret && <div className="mt-0.5 rounded bg-red-900/15 px-1 text-[10px] text-red-800" data-testid={`board-secret-${c.own}`}>{L("Secret", "Segreto")}: {c.secret}</div>}
              {shared && gm && c.own && !linking && <div className="mt-1 flex flex-wrap gap-1" onPointerDown={(e) => e.stopPropagation()}>
                <button className={`rounded px-1 text-[9px] font-semibold ${c.hidden ? "bg-slate-800 text-amber-200" : "bg-black/10"}`} onClick={() => save({ cards: own.map((x) => (x.id === c.own ? { ...x, hidden: !x.hidden } : x)) })} data-testid={`board-hide-${c.own}`}>{c.hidden ? L("Master only · reveal", "Solo Master · rivela") : L("Hide", "Nascondi")}</button>
                {c.img && onShow && <button className="rounded bg-black/10 px-1 text-[9px] font-semibold" onClick={() => onShow(c)} data-testid={`board-show-${c.own}`}>{L("Show to all", "Mostra a tutti")}</button>}</div>}
              {c.kind === "entity" && c.ref && cid && !linking && <Link to={`/c/${cid}/world/${c.ref}`} className="text-[10px] text-orange-700 underline" onPointerDown={(e) => e.stopPropagation()} data-testid={`board-open-${c.own}`}>{L("Open entry", "Apri la voce")}</Link>}
              {person && canEdit && c.own && !linking && <button disabled={codexDead} onPointerDown={(e) => e.stopPropagation()} onClick={() => save({ cards: own.map((x) => (x.id === c.own ? { ...x, dead: !x.dead } : x)) })} title={codexDead ? L("Marked dead in the World Codex", "Segnato come morto nel Codex del mondo") : ""} className={`mt-1 flex items-center gap-1 rounded px-1 text-[9px] font-semibold transition-colors ${dead ? "bg-slate-700 text-slate-100" : "bg-black/10 hover:bg-black/20"} disabled:opacity-70`} data-testid={`board-dead-${c.own}`}><Skull className="h-2.5 w-2.5" />{codexDead ? L("Deceased (Codex)", "Morto (Codex)") : dead ? L("Deceased · undo", "Morto · annulla") : L("Mark deceased", "Segna come morto")}</button>}
              </div>
              {canEdit && c.own && !linking && <button className="absolute right-0.5 top-0.5 text-slate-500 hover:text-red-600" onPointerDown={(e) => e.stopPropagation()} onClick={() => save({ cards: own.filter((x) => x.id !== c.own), links: links.filter((l) => l.a !== c.id && l.b !== c.id) })} aria-label="delete" data-testid={`board-del-${c.own}`}><Trash2 className="h-3 w-3" /></button>}
            </div>); })}
          {!cards.length && <p className="absolute inset-0 flex items-center justify-center text-sm text-amber-100/70">{L("The board is empty: pin a clue, a suspect or a place.", "La bacheca è vuota: appendi un indizio, una persona o un luogo.")}</p>}
        </div>
        </div>
      </div>
      <div className="absolute bottom-3 right-5 flex items-center gap-1 rounded-full border border-amber-500/30 bg-[#0f1e2d]/90 p-1 shadow-xl backdrop-blur" data-testid="board-zoom">
        <button onClick={() => zoom(1 / 1.2)} className="rounded-full p-1.5 text-amber-100 hover:bg-amber-500/20" aria-label="zoom out" data-testid="board-zoom-out"><Minus className="h-4 w-4" /></button>
        <span className="w-11 text-center text-xs text-muted-foreground" data-testid="board-zoom-level">{Math.round(z * 100)}%</span>
        <button onClick={() => zoom(1.2)} className="rounded-full p-1.5 text-amber-100 hover:bg-amber-500/20" aria-label="zoom in" data-testid="board-zoom-in"><Plus className="h-4 w-4" /></button>
        <button onClick={fit} className="flex items-center gap-1 rounded-full px-2 py-1 text-xs text-amber-100 hover:bg-amber-500/20" data-testid="board-fit"><Scan className="h-3.5 w-3.5" />{L("Fit all", "Centra tutto")}</button>
      </div>
      </div>
    </div>
  );
}
