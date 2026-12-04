import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ItemDetail } from "@/components/ItemDetail";
import { Modal, PageHead } from "@/components/common";
import { useList } from "@/lib/api";
import { buildCompendium, SECTIONS } from "@/lib/compendium";
import { useL } from "@/lib/i18n";

export default function Compendium() {
  const { cid, section = "spells" } = useParams();
  const { L, N } = useL();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [facet, setFacet] = useState("");
  const [open, setOpen] = useState(null);
  const { data: homebrew = [] } = useList(cid, "homebrew");
  const comp = useMemo(() => buildCompendium(homebrew), [homebrew]);
  const items = useMemo(() => comp[section] || [], [comp, section]);
  const facets = useMemo(() => [...new Set(items.map((i) => i.facet).filter(Boolean))], [items]);
  const t = q.trim().toLowerCase();
  const shown = items.filter((i) => (!facet || i.facet === facet) && (!t || i.n.some((n) => n.toLowerCase().includes(t)) || (i.desc || "").toLowerCase().includes(t)))
    .sort((a, b) => N(a.n).localeCompare(N(b.n)));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow="D&D 5e · 2024" title={L("Compendium", "Compendio")} sub={L("Rules summaries plus your own homebrew creations.", "Riassunti delle regole più le tue creazioni homebrew.")} />
      <div className="mb-5 flex flex-wrap gap-2" data-testid="compendium-sections">
        {SECTIONS.map(([k, en, it]) => (
          <button key={k} data-testid={`section-${k}`} onClick={() => { setFacet(""); setQ(""); nav(`/c/${cid}/compendium/${k}`); }}
            className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${k === section ? "border-amber-500/60 bg-amber-500/10 text-amber-300" : "text-muted-foreground hover:text-foreground"}`}>
            {L(en, it)} <span className="ml-1 font-mono text-xs opacity-70">{comp[k].length}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Filter…", "Filtra…")} className="pl-9" data-testid="compendium-filter" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {facets.map((f) => <button key={f} onClick={() => setFacet(facet === f ? "" : f)} data-testid={`facet-${f}`} className={`chip ${facet === f ? "chip-on" : ""}`}>{f}</button>)}
        </div>
        <span className="eyebrow ml-auto" data-testid="compendium-count">{shown.length} {L("entries", "voci")}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="compendium-list">
        {shown.map((i) => (
          <button key={i.key} onClick={() => setOpen(i)} data-testid={`compendium-item-${i.id}`} className="panel card-hover p-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium text-slate-100">{N(i.n)}</span>
              {i.homebrew && <span className="chip chip-on">HB</span>}
            </div>
            <div className="eyebrow mt-1">{i.sub}</div>
            {i.desc && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{i.desc}</p>}
          </button>
        ))}
      </div>
      {!shown.length && <p className="py-16 text-center text-sm text-muted-foreground">{L("Nothing matches the filter.", "Nessuna voce corrisponde al filtro.")}</p>}
      <Modal open={!!open} onClose={() => setOpen(null)} title={L("Details", "Dettagli")} testid="compendium-detail-dialog">{open && <ItemDetail item={open} />}</Modal>
    </div>
  );
}
