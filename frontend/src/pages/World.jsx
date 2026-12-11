import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpen, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, Modal, PageHead } from "@/components/common";
import { EntityForm } from "@/components/world";
import { ENTITY_TYPES } from "@/data/rules";
import { fileUrl, useCamp, useList, useMutate } from "@/lib/api";
import { useL } from "@/lib/i18n";

export default function World() {
  const { cid } = useParams();
  const { L } = useL();
  const nav = useNavigate();
  const { data: list = [], isLoading } = useList(cid, "entities");
  const m = useMutate("entities", cid);
  const { gm } = useCamp(cid);
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const typeName = Object.fromEntries(ENTITY_TYPES.map(([k, en, it]) => [k, L(en, it)]));
  const t = q.trim().toLowerCase();
  const shown = list.filter((e) => (!type || e.type === type) && (!t || `${e.name} ${e.summary} ${e.tags.join(" ")}`.toLowerCase().includes(t)));
  const add = gm && <Button onClick={() => setCreating(true)} data-testid="new-entity-button"><Plus className="mr-1 h-4 w-4" />{L("New entry", "Nuova voce")}</Button>;
  const create = (body) => m.create.mutateAsync(body).then((e) => { setCreating(false); nav(e.id); }).catch(() => toast.error(L("Could not save", "Salvataggio non riuscito")));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Worldbuilding", "Worldbuilding")} title={L("World codex", "Codex del mondo")} sub={L("Articles for everything in your setting, linked to one another.", "Articoli per ogni elemento della tua ambientazione, collegati tra loro.")}>{list.length > 0 && add}</PageHead>
      {!isLoading && !list.length ? (
        <Empty icon={BookOpen} testid="world-empty" title={L("The codex is still blank", "Il Codex è ancora intonso")} desc={gm ? L("Add entries for people, places, gods, factions or legends to shape your world.", "Aggiungi voci per persone, luoghi, divinità, fazioni o leggende per dare forma al tuo mondo.") : L("The master has not revealed anything yet.", "Il master non ha ancora rivelato nulla.")}>{add}</Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <aside className="space-y-1" data-testid="entity-types">
            <button onClick={() => setType("")} data-testid="type-all" className={`flex w-full justify-between rounded-md px-3 py-1.5 text-sm ${!type ? "bg-amber-500/10 text-amber-300" : "text-muted-foreground hover:bg-accent"}`}><span>{L("Everything", "Tutto")}</span><span className="font-mono text-xs">{list.length}</span></button>
            {ENTITY_TYPES.map(([k]) => { const n = list.filter((e) => e.type === k).length; return (
              <button key={k} onClick={() => setType(k)} data-testid={`type-${k}`} className={`flex w-full justify-between rounded-md px-3 py-1.5 text-sm ${type === k ? "bg-amber-500/10 text-amber-300" : "text-muted-foreground hover:bg-accent"} ${n ? "" : "opacity-50"}`}><span>{typeName[k]}</span><span className="font-mono text-xs">{n}</span></button>); })}
          </aside>
          <div>
            <div className="relative mb-4 max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Filter entries…", "Filtra le voci…")} data-testid="entity-filter" /></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="entity-list">
              {shown.map((e) => (
                <Link key={e.id} to={e.id} className="panel card-hover overflow-hidden" data-testid={`entity-card-${e.id}`}>
                  {e.image && <img src={fileUrl(e.image)} alt="" className="gv-icon h-40 w-full object-cover object-top" />}
                  <div className="p-4">
                    <div className="eyebrow text-amber-500/80">{typeName[e.type] || e.type}{e.hidden && <span className="chip ml-2">{L("Hidden", "Nascosto")}</span>}</div>
                    <h3 className="mt-1 font-display text-lg text-amber-100">{e.name}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{e.summary}</p>
                    <div className="mt-2 flex flex-wrap gap-1">{e.tags.slice(0, 4).map((tg) => <span key={tg} className="chip">{tg}</span>)}</div>
                  </div>
                </Link>))}
            </div>
            {!shown.length && <p className="py-12 text-center text-sm text-muted-foreground">{L("No entries match.", "Nessuna voce corrisponde.")}</p>}
          </div>
        </div>
      )}
      <Modal wide open={creating} onClose={() => setCreating(false)} title={L("New entry", "Nuova voce")} testid="entity-dialog">
        {creating && <EntityForm initial={{ type: type || "npc" }} others={list} onSave={create} busy={m.create.isPending} />}
      </Modal>
    </div>
  );
}
