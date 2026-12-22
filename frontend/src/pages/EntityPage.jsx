import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DOMPurify from "dompurify";
import { ArrowLeft, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DangerButton, Modal, VisToggle } from "@/components/common";
import { EntityForm, TYPE_FIELDS } from "@/components/world";
import { ENTITY_TYPES } from "@/data/rules";
import { fileUrl, useCamp, useList, useMutate } from "@/lib/api";
import { useL } from "@/lib/i18n";

export default function EntityPage() {
  const { cid, eid } = useParams();
  const { L } = useL();
  const nav = useNavigate();
  const { data: list = [], isLoading } = useList(cid, "entities");
  const { data: events = [] } = useList(cid, "events");
  const m = useMutate("entities", cid);
  const [editing, setEditing] = useState(false);
  const { gm } = useCamp(cid);
  const e = list.find((x) => x.id === eid);
  if (isLoading) return null;
  if (!e) return <p className="text-muted-foreground" data-testid="entity-missing">{L("Entry not found.", "Voce non trovata.")}</p>;
  const byId = Object.fromEntries(list.map((x) => [x.id, x]));
  const typeName = Object.fromEntries(ENTITY_TYPES.map(([k, en, it]) => [k, L(en, it)]));
  const out = e.links.filter((l) => byId[l.target_id]);
  const back = list.flatMap((x) => x.links.filter((l) => l.target_id === eid).map((l) => ({ from: x, label: l.label, hidden: l.hidden })));
  const facts = (TYPE_FIELDS[e.type] || []).filter(([en]) => e.fields?.[en]);
  const related = events.filter((ev) => ev.entity_id === eid);
  const Rel = ({ to, label, arrow, secret }) => <Link to={`/c/${cid}/world/${to.id}`} className="block rounded-md border bg-background/50 px-3 py-2 text-sm hover:border-amber-500/50" data-testid={`relation-${to.id}`}><span className="text-xs text-muted-foreground">{arrow} {label || L("linked", "collegato")}{(secret || to.hidden) && <span className="chip ml-2">{L("Hidden", "Nascosto")}</span>}</span><div className="text-amber-200">{to.name}</div></Link>;

  return (
    <div className="mx-auto max-w-6xl" data-testid="entity-page">
      <Link to={`/c/${cid}/world`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-amber-400"><ArrowLeft className="h-4 w-4" />{L("Codex", "Codex")}</Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow text-amber-500/80">{typeName[e.type] || e.type}</div>
          <h1 className="text-4xl text-amber-50" data-testid="entity-title">{e.name}{e.type === "npc" && e.fields?.Deceased && <span className="chip ml-3 align-middle text-slate-300" data-testid="entity-deceased-badge">{L("Deceased", "Morto")}</span>}</h1>
          {e.summary && <p className="mt-2 max-w-2xl text-muted-foreground">{e.summary}</p>}
          <div className="mt-3 flex flex-wrap gap-1">{e.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>
        </div>
        {gm && <div className="flex flex-wrap gap-2">
          <VisToggle name="entities" cid={cid} doc={e} />
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)} data-testid="entity-edit"><Pencil className="mr-1 h-4 w-4" />{L("Edit", "Modifica")}</Button>
          <DangerButton testid="entity-delete" onConfirm={() => m.remove.mutateAsync(eid).then(() => nav(`/c/${cid}/world`))}>{L("Delete", "Elimina")}</DangerButton>
        </div>}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <article className="panel p-6">
          {e.content ? <div className="prose-gv" data-testid="entity-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(e.content) }} />
            : <p className="text-sm text-muted-foreground">{L("No article yet.", "Ancora nessun articolo.")}</p>}
        </article>
        <aside className="space-y-5">
          {e.image && <a href={fileUrl(e.image)} target="_blank" rel="noreferrer"><img src={fileUrl(e.image)} alt={e.name} data-testid="entity-image" className="panel max-h-[28rem] w-full object-contain" /></a>}
          {e.fields?.Secret && <section className="panel border-red-500/40 p-4" data-testid="entity-secret-box"><h3 className="eyebrow mb-1 text-red-300">{L("Secret · master only", "Segreto · solo master")}</h3><p className="break-words text-sm text-slate-200">{e.fields.Secret}</p></section>}
          {e.fields?.file && <a className="panel block p-4 text-sm underline hover:text-amber-300" href={fileUrl(e.fields.file)} target="_blank" rel="noreferrer" data-testid="entity-file">{e.fields.file_name || L("Attached file", "File allegato")}</a>}
          {e.fields?.MasterNotes && <section className="panel border-red-500/40 p-4" data-testid="entity-master-notes-box"><h3 className="eyebrow mb-1 text-red-300">{L("Master's notes · private", "Appunti del master · privati")}</h3><p className="whitespace-pre-wrap break-words text-sm text-slate-200">{e.fields.MasterNotes}</p></section>}
          {facts.length > 0 && <section className="panel p-4" data-testid="entity-facts"><dl className="space-y-2 text-sm">{facts.map(([en, it]) => <div key={en}><dt className="eyebrow">{L(en, it)}</dt><dd className="break-words text-slate-200">{e.fields[en]}</dd></div>)}</dl></section>}
          <section className="panel p-4"><h3 className="eyebrow mb-3 text-amber-400/90">{L("Relationships", "Relazioni")}</h3>
            <div className="space-y-2" data-testid="entity-relations">
              {out.map((l, i) => <Rel key={`o${i}`} to={byId[l.target_id]} label={l.label} secret={l.hidden} arrow="→" />)}
              {back.map((l, i) => <Rel key={`b${i}`} to={l.from} label={l.label} secret={l.hidden} arrow="←" />)}
              {!out.length && !back.length && <p className="text-sm text-muted-foreground">—</p>}
            </div></section>
          {related.length > 0 && <section className="panel p-4"><h3 className="eyebrow mb-3 text-amber-400/90">{L("Timeline", "Cronologia")}</h3>
            <ul className="space-y-1 text-sm">{related.map((ev) => <li key={ev.id}><span className="font-mono text-amber-400">{ev.year}</span> {ev.name}</li>)}</ul></section>}
        </aside>
      </div>
      <Modal wide open={editing} onClose={() => setEditing(false)} title={L("Edit entry", "Modifica voce")} testid="entity-dialog">
        {editing && <EntityForm initial={e} others={list.filter((x) => x.id !== eid)} busy={m.update.isPending}
          onSave={(body) => m.update.mutateAsync(body).then(() => setEditing(false)).catch(() => toast.error(L("Could not save", "Salvataggio non riuscito")))} />}
      </Modal>
    </div>
  );
}
