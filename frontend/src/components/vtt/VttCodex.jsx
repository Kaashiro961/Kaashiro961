import { useState } from "react";
import { BookUser, GripVertical, Skull, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { fileUrl, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";

export const TOKEN_MIME = "application/x-grimvault-token";
const num = (v, d) => { const n = parseInt(String(v || "").replace(/[^\d-]/g, ""), 10); return Number.isFinite(n) && n >= 0 ? n : d; };

// Token data for a Character / NPC of the World Codex (HP and AC come from its sheet fields).
export const codexToken = (e) => { const f = e.fields || {}, hp = num(f.HP, 10); return { name: e.name, kind: "custom", ref: "", entity: e.id, image: e.image || "", hp: f.Deceased ? 0 : hp, hp_max: hp, ac: num(f.AC, 10), side: "neutral", color: "#d97706" }; };

export function CodexList({ cid, onPick }) {
  const { L } = useL();
  const { data: entities = [] } = useList(cid, "entities");
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const npcs = entities.filter((e) => e.type === "npc" && (!t || e.name.toLowerCase().includes(t)));
  return (
    <div className="space-y-2" data-testid="codex-list">
      <Input className="h-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Search the Codex…", "Cerca nel Codex…")} data-testid="codex-search" />
      {!npcs.length && <p className="text-xs text-muted-foreground" data-testid="codex-empty">{L("No Characters / NPCs in the World Codex yet.", "Nessun Personaggio / PNG nel Codex del mondo.")}</p>}
      <div className="max-h-80 space-y-1 overflow-y-auto">{npcs.map((e) => { const tk = codexToken(e); return (
        <button key={e.id} draggable onDragStart={(ev) => { ev.dataTransfer.setData(TOKEN_MIME, JSON.stringify(tk)); ev.dataTransfer.effectAllowed = "copy"; }} onClick={() => onPick(tk)} data-testid={`codex-npc-${e.id}`}
          className="flex w-full cursor-grab items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-left text-sm transition-colors hover:border-amber-500/40 hover:bg-accent active:cursor-grabbing">
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          {e.image ? <img src={fileUrl(e.image)} alt="" className={`h-8 w-8 shrink-0 rounded-full border object-cover object-top ${e.fields?.Deceased ? "grayscale" : ""}`} /> : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-amber-600/30 text-xs font-bold">{e.name.slice(0, 2).toUpperCase()}</span>}
          <span className="min-w-0 flex-1 truncate">{e.name}{e.fields?.Deceased && <Skull className="ml-1 inline h-3 w-3 text-slate-400" />}</span>
          <span className="eyebrow shrink-0">{L("AC", "CA")} {tk.ac} · {L("HP", "PF")} {tk.hp_max}</span>
        </button>); })}</div>
    </div>
  );
}

export function CodexDrawer({ cid, onPick, onClose }) {
  const { L } = useL();
  return (
    <div className="absolute left-3 top-12 z-30 w-80 rounded-lg border border-amber-500/30 bg-card/95 p-3 shadow-2xl backdrop-blur-md" data-testid="codex-drawer">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-amber-200"><BookUser className="h-4 w-4" />{L("Codex Characters & NPCs", "Personaggi & PNG dal Codex")}</span>
        <button onClick={onClose} aria-label="close" data-testid="codex-drawer-close"><X className="h-4 w-4 text-muted-foreground hover:text-foreground" /></button>
      </div>
      <p className="mb-2 text-[11px] text-muted-foreground">{L("Drag onto the map, or click to place it.", "Trascina sulla mappa, o clicca per piazzarlo.")}</p>
      <CodexList cid={cid} onPick={onPick} />
    </div>
  );
}
