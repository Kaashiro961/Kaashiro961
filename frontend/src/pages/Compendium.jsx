import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, FlaskConical, Medal, ScrollText, Search, Shield, Skull, Sparkles, Sword, Tornado, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ItemDetail } from "@/components/ItemDetail";
import { Modal, PageHead } from "@/components/common";
import { useCompendium, SECTIONS } from "@/lib/compendium";
import { useL } from "@/lib/i18n";
import { ABILITIES } from "@/data/rules";
import { fmt, mod } from "@/lib/charcalc";

const META = { spells: [Sparkles, "#60a5fa"], equipment: [Shield, "#cbd5e1"], magic: [FlaskConical, "#c084fc"], monsters: [Skull, "#f87171"], feats: [Medal, "#f4c659"], conditions: [Tornado, "#2dd4bf"], species: [Users, "#34d399"], classes: [Sword, "#f4c659"], backgrounds: [ScrollText, "#fbbf24"], skills: [Medal, "#38bdf8"] };
const QUICK = ["Fireball", "Potion of Healing", "Fire Bolt", "Goblin Warrior", "Bag of Holding"];
const rank = (f) => { const m = f.match(/([\d/]+)$/); if (!m) return -1; const [a, b] = m[1].split("/"); return b ? a / b : Number(a); };

export default function Compendium() {
  const { cid, section } = useParams();
  const { L, N } = useL();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [facet, setFacet] = useState("");
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(120);
  const comp = useCompendium(cid);
  const items = useMemo(() => comp[section] || [], [comp, section]);
  const facets = useMemo(() => [...new Set(items.map((i) => i.facet).filter(Boolean))].sort((a, b) => rank(a) - rank(b)), [items]);
  const t = q.trim().toLowerCase();
  const shown = items.filter((i) => (!facet || i.facet === facet) && (!t || i.n.some((n) => n.toLowerCase().includes(t)) || String(N(i.desc) || "").toLowerCase().includes(t)))
    .sort((a, b) => (a.image ? 0 : 1) - (b.image ? 0 : 1) || N(a.n).localeCompare(N(b.n)));

  const quick = QUICK.map((q) => Object.values(comp).flat().find((i) => i.id === q)).filter(Boolean);
  const index = (
    <div className="mx-auto max-w-3xl">
      <PageHead eyebrow={L("Compatible with 5th Edition (5E) · SRD 5.2.1", "Compatibile con la 5ª Edizione (5E) · SRD 5.2.1")} title={L("Compendium", "Compendio")} sub={L("The rules, always open. Includes your homebrew.", "Le regole, sempre aperte. Include il tuo homebrew.")} />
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
      {section === "monsters" ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="compendium-list">
        {shown.slice(0, limit).map((i) => (
          <button key={i.key} onClick={() => setOpen(i)} data-testid={`compendium-item-${i.id}`} className="monster-card card-hover text-left">
            <div className="flex items-center gap-3 px-3 pt-3">
              <span className="cr-badge" data-testid={`monster-cr-${i.id}`}>{i.cr}</span>
              <div className="min-w-0"><div className="truncate font-display text-base text-amber-200">{N(i.n)}</div><div className="truncate text-xs text-slate-400">{i.kind}{i.homebrew ? " · HB" : ""}</div></div>
            </div>
            <div className="gv-icon-box relative mx-3 mt-3 aspect-square overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-800 to-slate-950">
              {i.image ? <img src={i.image} alt="" loading="lazy" className="gv-icon h-full w-full object-cover" data-testid={`monster-art-${i.id}`} /> : <Skull className="gv-icon absolute inset-0 m-auto h-16 w-16 text-slate-700" />}
              <div className="absolute left-2 top-2 rounded-full bg-slate-950/80 px-2.5 py-2 text-center font-mono leading-tight text-amber-200 backdrop-blur"><div className="text-base font-bold">{i.ac}</div><div className="text-[9px] text-slate-300">CA</div><div className="mt-1 text-base font-bold">{i.hp}</div><div className="text-[9px] text-slate-300">PF</div></div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 px-4 py-3 font-mono text-xs">{[0, 3, 1, 4, 2, 5].map((a) => <div key={a} className="flex items-baseline gap-2"><b className="w-7 text-right text-sm text-amber-300">{fmt(mod(i.abilities[a]))}</b><span className="text-slate-300">{L(ABILITIES[a][1], ABILITIES[a][2]).slice(0, 3).toUpperCase()}</span><span className="ml-auto text-slate-500">{i.abilities[a]}</span></div>)}</div>
          </button>))}
      </div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="compendium-list">
        {shown.slice(0, limit).map((i) => i.image ? (
          <button key={i.key} onClick={() => setOpen(i)} data-testid={`compendium-item-${i.id}`} className="panel card-hover flex gap-3 p-3 text-left">
            <img src={i.image} alt="" loading="lazy" className="gv-icon h-20 w-20 shrink-0 rounded-lg border border-white/10 object-cover" data-testid={`item-art-${i.id}`} />
            <div className="min-w-0"><span className="font-semibold text-amber-100">{N(i.n)}</span><div className="eyebrow mt-1">{i.sub}</div>{N(i.desc) && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{N(i.desc)}</p>}</div>
          </button>) : (
          <button key={i.key} onClick={() => setOpen(i)} data-testid={`compendium-item-${i.id}`} className="panel card-hover p-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold text-amber-100">{N(i.n)}</span>
              {i.homebrew && <span className="chip chip-on">HB</span>}
            </div>
            <div className="eyebrow mt-1">{i.sub}</div>
            {N(i.desc) && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{N(i.desc)}</p>}
          </button>
        ))}
      </div>}
      {shown.length > limit && <div className="mt-6 text-center"><button className="chip normal-case hover:text-amber-300" onClick={() => setLimit(limit + 120)} data-testid="compendium-more">{L("Show more", "Mostra altri")} ({shown.length - limit})</button></div>}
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
