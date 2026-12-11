import { useRef, useState } from "react";
import { Link2, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { UploadButton } from "@/components/common";
import { Input } from "@/components/ui/input";
import { fileUrl, uid } from "@/lib/api";
import { useL } from "@/lib/i18n";

const W = 1100, H = 560, CW = 140;
const KINDS = { clue: ["Clue", "Indizio", "#eab308", "#fef3a6"], suspect: ["Suspect", "Sospettato", "#dc2626", "#fecaca"], place: ["Place", "Luogo", "#16a34a", "#bbf7d0"], note: ["Note", "Appunto", "#a3a3a3", "#f5f0e6"], face: ["Identikit", "Identikit", "#c084fc", "#f5f0e6"], image: ["Picture", "Immagine", "#38bdf8", "#f5f0e6"], entity: ["Codex", "Codex", "#fb923c", "#ffedd5"] };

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
  const save = (patch) => put({ board: { ...board, ...patch } });
  const hOf = (c) => (c.img ? 150 : 64);
  const posOf = (c, i) => (drag?.id === c.id ? drag : board.pos?.[c.id] || { x: 20 + (i % 6) * (CW + 30), y: 20 + Math.floor(i / 6) * 170 });
  const at = Object.fromEntries(cards.map((c, i) => [c.id, posOf(c, i)]));
  const centre = (id) => { const c = cards.find((x) => x.id === id); return [at[id].x + CW / 2, at[id].y + hOf(c) / 2]; };
  const point = (e) => { const r = box.current.getBoundingClientRect(); return [e.clientX - r.left + box.current.scrollLeft, e.clientY - r.top + box.current.scrollTop]; };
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
    <div data-testid="clue-board">
      {!shared && <div className="mb-2 text-sm text-slate-200">{L("Clue board (personal)", "Bacheca degli indizi (personale)")}</div>}
      <div className="mb-2 flex flex-wrap gap-3 text-xs text-muted-foreground" data-testid="board-legend">{["clue", "suspect", "place"].map((k) => <span key={k} className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: KINDS[k][2] }} />{L(KINDS[k][0], KINDS[k][1])}</span>)}</div>
      {canEdit && <div className="mb-2 flex flex-wrap items-center gap-2">
        <select className="sel h-8 w-32" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="board-kind">{["clue", "suspect", "place", ...(shared ? ["note"] : [])].map((k) => <option key={k} value={k}>{L(KINDS[k][0], KINDS[k][1])}</option>)}</select>
        <Input className="h-8 w-56" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={L("New card…", "Nuovo cartellino…")} data-testid="board-text" />
        <Button size="sm" variant="secondary" onClick={add} data-testid="board-add"><Plus className="mr-1 h-4 w-4" />{L("Pin it", "Appendi")}</Button>
        {shared && <UploadButton onUploaded={(f, file) => pin({ kind: "image", text: file.name.replace(/\.[^.]+$/, "").slice(0, 80), img: f.url })} testid="board-upload">{L("Picture", "Immagine")}</UploadButton>}
        {shared && faces.length > 0 && <select className="sel h-8 w-40" value="" onChange={(e) => { const f = faces.find((x) => x.id === e.target.value); if (f) pin({ kind: "face", text: f.name, img: f.url }); }} data-testid="board-face"><option value="">{L("Identikit…", "Identikit…")}</option>{faces.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>}
        {shared && entities.length > 0 && <select className="sel h-8 w-44" value="" onChange={(e) => { const x = entities.find((y) => y.id === e.target.value); if (x) pin({ kind: "entity", text: x.name, ref: x.id, ...(x.image?.startsWith("/api/files/") ? { img: x.image } : {}) }); }} data-testid="board-entity"><option value="">{L("Codex entry…", "Voce del Codex…")}</option>{entities.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
        <Button size="sm" variant={linking ? "default" : "outline"} onClick={() => { setLinking(!linking); setFrom(""); }} data-testid="board-link"><Link2 className="mr-1 h-4 w-4" />{linking ? L("Done linking", "Fine collegamenti") : L("Connect with thread", "Collega con il filo")}</Button>
        <span className="text-xs text-muted-foreground">{linking ? (from ? L("Now click the second card (same pair again removes the thread).", "Ora clicca il secondo cartellino: il filo prende il colore del primo (la stessa coppia lo toglie).") : L("Click the first card.", "Clicca il primo cartellino.")) : shared ? L("Drag the cards: everyone sees the changes.", "Trascina i cartellini: tutti vedono le modifiche.") : L("Drag the cards. Notes and identikits are pinned here by themselves.", "Trascina i cartellini. Appunti e identikit compaiono qui da soli.")}</span>
      </div>}
      <div ref={box} className="overflow-auto rounded-md border" style={{ maxHeight: H + 4 }}>
        <div className="relative" style={{ width: W, height: H, background: "radial-gradient(circle at 20% 20%, #5b4326 0, #47341d 60%, #3a2a17 100%)" }} onPointerMove={move} onPointerUp={up} data-testid="board-surface">
          <svg width={W} height={H} className="pointer-events-none absolute inset-0">
            {links.filter((l) => ids.has(l.a) && ids.has(l.b)).map((l) => { const [x1, y1] = centre(l.a), [x2, y2] = centre(l.b); return <line key={l.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={(KINDS[cards.find((c) => c.id === l.a)?.kind] || KINDS.note)[2]} strokeWidth="3" strokeLinecap="round" data-testid={`board-thread-${l.id}`} />; })}
          </svg>
          {links.filter((l) => ids.has(l.a) && ids.has(l.b)).map((l) => { const [x1, y1] = centre(l.a), [x2, y2] = centre(l.b), col = (KINDS[cards.find((c) => c.id === l.a)?.kind] || KINDS.note)[2];
            const setLabel = (v) => { setEditing(""); if ((l.label || "") !== v.trim()) save({ links: links.map((x) => (x.id === l.id ? { ...x, label: v.trim().slice(0, 40) } : x)) }); };
            return (
              <div key={l.id} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: (x1 + x2) / 2, top: (y1 + y2) / 2 }}>
                {editing === l.id ? <input autoFocus defaultValue={l.label || ""} maxLength={40} onBlur={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setLabel(e.target.value)} className="h-6 w-36 rounded border bg-white px-1 text-[11px] text-slate-900" data-testid={`board-label-input-${l.id}`} />
                  : (l.label || canEdit) && <button disabled={!canEdit || linking} onClick={() => setEditing(l.id)} title={L("Write what links these two cards", "Scrivi cosa collega questi due cartellini")} className={`rounded px-1.5 py-0.5 text-[10px] font-medium shadow ${l.label ? "bg-white text-slate-900" : "bg-white/70 text-slate-600"}`} style={{ border: `1.5px solid ${col}` }} data-testid={`board-label-${l.id}`}>{l.label || "✎"}</button>}
              </div>); })}
          {cards.map((c) => { const [, , color, paper] = KINDS[c.kind] || KINDS.clue; return (
            <div key={c.id} onPointerDown={(e) => down(e, c)} onClick={() => click(c)} data-testid={`board-card-${c.id}`}
              className={`absolute select-none rounded-sm p-1.5 text-[12px] leading-tight text-slate-900 shadow-lg ${from === c.id ? "ring-2 ring-red-500" : ""}`} style={{ left: at[c.id].x, top: at[c.id].y, width: CW, minHeight: hOf(c), touchAction: "none", opacity: c.hidden ? 0.6 : 1, background: c.kind === "note" && shared ? "#fef08a" : paper, borderTop: `5px solid ${color}` }}>
              <span className="absolute -top-2 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full border border-black/40" style={{ background: color }} />
              {c.img && <img src={fileUrl(c.img)} alt="" draggable={false} className="gv-icon mb-1 h-24 w-full rounded-sm object-cover" />}
              <div className="text-[9px] font-semibold uppercase tracking-wide opacity-60">{L(KINDS[c.kind][0], KINDS[c.kind][1])}</div>
              <div className="break-words">{c.text}</div>
              {c.note && <div className="mt-0.5 whitespace-pre-wrap text-[10px] opacity-80">{c.note}</div>}
              {c.secret && <div className="mt-0.5 rounded bg-red-900/15 px-1 text-[10px] text-red-800" data-testid={`board-secret-${c.own}`}>{L("Secret", "Segreto")}: {c.secret}</div>}
              {shared && gm && c.own && !linking && <div className="mt-1 flex flex-wrap gap-1" onPointerDown={(e) => e.stopPropagation()}>
                <button className={`rounded px-1 text-[9px] font-semibold ${c.hidden ? "bg-slate-800 text-amber-200" : "bg-black/10"}`} onClick={() => save({ cards: own.map((x) => (x.id === c.own ? { ...x, hidden: !x.hidden } : x)) })} data-testid={`board-hide-${c.own}`}>{c.hidden ? L("Master only · reveal", "Solo Master · rivela") : L("Hide", "Nascondi")}</button>
                {c.img && onShow && <button className="rounded bg-black/10 px-1 text-[9px] font-semibold" onClick={() => onShow(c)} data-testid={`board-show-${c.own}`}>{L("Show to all", "Mostra a tutti")}</button>}</div>}
              {c.kind === "entity" && c.ref && cid && !linking && <Link to={`/c/${cid}/world/${c.ref}`} className="text-[10px] text-orange-700 underline" onPointerDown={(e) => e.stopPropagation()} data-testid={`board-open-${c.own}`}>{L("Open entry", "Apri la voce")}</Link>}
              {canEdit && c.own && !linking && <button className="absolute right-0.5 top-0.5 text-slate-500 hover:text-red-600" onPointerDown={(e) => e.stopPropagation()} onClick={() => save({ cards: own.filter((x) => x.id !== c.own), links: links.filter((l) => l.a !== c.id && l.b !== c.id) })} aria-label="delete" data-testid={`board-del-${c.own}`}><Trash2 className="h-3 w-3" /></button>}
            </div>); })}
          {!cards.length && <p className="absolute inset-0 flex items-center justify-center text-sm text-amber-100/70">{L("The board is empty: pin a clue, a suspect or a place.", "La bacheca è vuota: appendi un indizio, un sospettato o un luogo.")}</p>}
        </div>
      </div>
    </div>
  );
}
