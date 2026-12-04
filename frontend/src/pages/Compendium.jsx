import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, FlaskConical, Medal, ScrollText, Search, Shield, Skull, Sparkles, Sword, Tornado, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ItemDetail } from "@/components/ItemDetail";
import { Modal, PageHead } from "@/components/common";
import { useCompendium, SECTIONS } from "@/lib/compendium";
import { useL } from "@/lib/i18n";

const META = { spells: [Sparkles, "#60a5fa"], equipment: [Shield, "#cbd5e1"], magic: [FlaskConical, "#c084fc"], monsters: [Skull, "#f87171"], feats: [Medal, "#f4c659"], conditions: [Tornado, "#2dd4bf"], species: [Users, "#34d399"], classes: [Sword, "#f4c659"], backgrounds: [ScrollText, "#fbbf24"] };
const QUICK = ["Fireball", "Potion of Healing", "Fire Bolt", "Goblin Warrior", "Bag of Holding"];
const rank = (f) => { const m = f.match(/([\d/]+)$/); if (!m) return -1; const [a, b] = m[1].split("/"); return b ? a / b : Number(a); };

export default function Compendium() {
  const { cid, section } = useParams();
  const { L, N } = useL();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [facet, setFacet] = useState("");
  const [open, setOpen] = useState(null);
  const comp = useCompendium(cid);
  const items = useMemo(() => comp[section] || [], [comp, section]);
  const facets = useMemo(() => [...new Set(items.map((i) => i.facet).filter(Boolean))].sort((a, b) => rank(a) - rank(b)), [items]);
  const t = q.trim().toLowerCase();
  const shown = items.filter((i) => (!facet || i.facet === facet) && (!t || i.n.some((n) => n.toLowerCase().includes(t)) || String(N(i.desc) || "").toLowerCase().includes(t)))
    .sort((a, b) => N(a.n).localeCompare(N(b.n)));

  const quick = QUICK.map((q) => Object.values(comp).flat().find((i) => i.id === q)).filter(Boolean);
  const index = (
    <div className="mx-auto max-w-3xl">
      <PageHead eyebrow="D&D 5e · 2024" title={L("Compendium", "Compendio")} sub={L("The rules, always open. Includes your homebrew.", "Le regole, sempre aperte. Include il tuo homebrew.")} />
      <div className="mb-6 flex flex-wrap justify-center gap-2">{quick.map((i) => <button key={i.key} onClick={() => setOpen(i)} data-testid={`quick-${i.id}`} className="rounded-full border bg-white/5 px-4 py-1.5 text-sm font-medium transition-colors hover:border-amber-400/60 hover:text-amber-200">{N(i.n)}</button>)}</div>
      <div className="panel divide-y overflow-hidden" data-testid="compendium-sections">
        {SECTIONS.map(([k, en, it]) => { const [Icon, color] = META[k]; return (
          <Link key={k} to={k} data-testid={`section-${k}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/5">
            <span className="medal" style={{ "--m": color }}><Icon className="h-5 w-5" /></span>
            <span className="font-display text-xl">{L(en, it)}</span><span className="count" data-testid={`section-count-${k}`}>{comp[k].length}</span>
            <ChevronRight className="ml-auto h-5 w-5 text-slate-300" />
          </Link>); })}
      </div>
    </div>
  );
  const list = section && (
    <div className="mx-auto max-w-6xl">
      <Link to={`/c/${cid}/compendium`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-amber-300" data-testid="compendium-back"><ArrowLeft className="h-4 w-4" />{L("Compendium", "Compendio")}</Link>
      <div className="mb-5 flex flex-wrap gap-2">
        {SECTIONS.map(([k, en, it]) => (
          <button key={k} data-testid={`section-${k}`} onClick={() => { setFacet(""); setQ(""); nav(`/c/${cid}/compendium/${k}`); }}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${k === section ? "border-amber-400/70 bg-amber-400/15 text-amber-200" : "text-muted-foreground hover:text-foreground"}`}>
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
              <span className="font-semibold text-amber-100">{N(i.n)}</span>
              {i.homebrew && <span className="chip chip-on">HB</span>}
            </div>
            <div className="eyebrow mt-1">{i.sub}</div>
            {N(i.desc) && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{N(i.desc)}</p>}
          </button>
        ))}
      </div>
      {!shown.length && <p className="py-16 text-center text-sm text-muted-foreground">{L("Nothing matches the filter.", "Nessuna voce corrisponde al filtro.")}</p>}
    </div>
  );
  return (
    <>
      {section ? list : index}
      <Modal open={!!open} onClose={() => setOpen(null)} title={L("Details", "Dettagli")} testid="compendium-detail-dialog">{open && <ItemDetail item={open} />}</Modal>
    </>
  );
}
