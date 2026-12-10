import { useQuery } from "@tanstack/react-query";
import { PersonalCards } from "@/pages/MyHomebrew";
import { api as hbApi } from "@/lib/api";
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Pencil, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ItemDetail } from "@/components/ItemDetail";
import { DangerButton, Empty, Field, Modal, PageHead, VisToggle } from "@/components/common";
import { useCamp, useList, useMutate } from "@/lib/api";
import { buildCompendium } from "@/lib/compendium";
import { useL } from "@/lib/i18n";

const F = (k, en, it, type = "text", opts) => ({ k, en, it, type, opts });
const KINDS = {
  monster: { n: ["Monster", "Mostro"], steps: [
    { n: ["Identity", "Identità"], fields: [F("name", "Name", "Nome"), F("type", "Size and type", "Taglia e tipo"), F("cr", "Challenge rating", "Grado di sfida")] },
    { n: ["Defenses", "Difese"], fields: [F("ac", "Armor Class", "Classe Armatura", "number"), F("hp", "Hit Points", "Punti Ferita", "number"), F("speed", "Speed", "Velocità")] },
    { n: ["Ability scores", "Caratteristiche"], fields: ["str", "dex", "con", "int", "wis", "cha"].map((a) => F(a, a.toUpperCase(), a.toUpperCase(), "number")) },
    { n: ["Traits & actions", "Tratti e azioni"], fields: [F("traits", "Traits", "Tratti", "area"), F("actions", "Actions", "Azioni", "area"), F("desc", "Description", "Descrizione", "area")] },
  ] },
  magic_item: { n: ["Magic item", "Oggetto magico"], steps: [
    { n: ["Identity", "Identità"], fields: [F("name", "Name", "Nome"), F("category", "Category", "Categoria", "select", ["Wondrous", "Weapon", "Armor", "Potion", "Ring", "Rod", "Scroll", "Staff", "Wand"]), F("rarity", "Rarity", "Rarità", "select", ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact"])] },
    { n: ["Powers", "Poteri"], fields: [F("attunement", "Requires attunement", "Richiede sintonia", "check"), F("desc", "Description and effects", "Descrizione ed effetti", "area")] },
  ] },
  equipment: { n: ["Equipment", "Equipaggiamento"], steps: [
    { n: ["Identity", "Identità"], fields: [F("name", "Name", "Nome"), F("category", "Category", "Categoria", "select", ["Gear", "Weapon", "Armor", "Shield", "Tools", "Ammunition"]), F("cost", "Cost", "Costo")] },
    { n: ["Statistics", "Statistiche"], fields: [F("damage", "Damage", "Danni"), F("properties", "Properties", "Proprietà"), F("ac", "Armor Class", "Classe Armatura"), F("desc", "Description", "Descrizione", "area")] },
  ] },
};
const defaults = (kind) => Object.fromEntries(KINDS[kind].steps.flatMap((s) => s.fields).map((f) => [f.k, f.type === "check" ? false : f.type === "select" ? f.opts[0] : f.type === "number" ? 10 : ""]));

function Creator({ draft, onSave, busy }) {
  const { L, N } = useL();
  const [d, setD] = useState(draft.values);
  const [guided, setGuided] = useState(!draft.id);
  const [step, setStep] = useState(0);
  const steps = KINDS[draft.kind].steps;
  const visible = guided ? [steps[step]] : steps;
  const last = !guided || step === steps.length - 1;
  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));
  const input = (f) => {
    const p = { "data-testid": `hb-field-${f.k}`, value: d[f.k] ?? "", onChange: (e) => set(f.k, f.type === "number" ? Number(e.target.value) : e.target.value) };
    if (f.type === "area") return <Textarea rows={3} {...p} />;
    if (f.type === "select") return <select className="sel" {...p}>{f.opts.map((o) => <option key={o}>{o}</option>)}</select>;
    if (f.type === "check") return <input type="checkbox" className="h-4 w-4 accent-amber-500" checked={!!d[f.k]} onChange={(e) => set(f.k, e.target.checked)} data-testid={`hb-field-${f.k}`} />;
    return <Input type={f.type} {...p} />;
  };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!last) return setStep(step + 1); if (!String(d.name).trim()) return toast.error(L("Name is required", "Il nome è obbligatorio")); onSave(d); }}>
      <div className="flex items-center justify-between">
        <div className="flex overflow-hidden rounded-md border text-xs">
          {[[true, L("Step by step", "Passo passo")], [false, L("Quick form", "Modulo rapido")]].map(([g, label]) => (
            <button type="button" key={label} onClick={() => setGuided(g)} data-testid={`hb-mode-${g ? "guided" : "quick"}`} className={`px-3 py-1.5 ${guided === g ? "bg-amber-500 text-slate-950" : "text-muted-foreground"}`}>{label}</button>
          ))}
        </div>
        {guided && <span className="eyebrow" data-testid="hb-step">{step + 1} / {steps.length}</span>}
      </div>
      {visible.map((s) => (
        <fieldset key={s.n[0]} className="space-y-3">
          <legend className="font-display mb-2 text-amber-200">{N(s.n)}</legend>
          <div className={s.fields.length === 6 ? "grid grid-cols-2 gap-3 sm:grid-cols-3" : "space-y-3"}>
            {s.fields.map((f) => <Field key={f.k} label={L(f.en, f.it)}>{input(f)}</Field>)}
          </div>
        </fieldset>
      ))}
      <div className="flex justify-between">
        {guided && step > 0 ? <Button type="button" variant="outline" onClick={() => setStep(step - 1)} data-testid="hb-prev">{L("Back", "Indietro")}</Button> : <span />}
        <Button type="submit" disabled={busy} data-testid={last ? "hb-save" : "hb-next"}>{last ? L("Save", "Salva") : L("Next", "Avanti")}</Button>
      </div>
    </form>
  );
}

export default function Homebrew() {
  const { cid } = useParams();
  const { L, N } = useL();
  const { data: list = [] } = useList(cid, "homebrew");
  const m = useMutate("homebrew", cid);
  const [draft, setDraft] = useState(null);
  const [view, setView] = useState(null);
  const { gm } = useCamp(cid);
  const { data: table = [] } = useQuery({ queryKey: ["table-homebrew", cid], queryFn: () => hbApi.get(`/campaigns/${cid}/table-homebrew`) });
  const comp = useMemo(() => buildCompendium(list), [list]);
  const find = (h) => [...comp.monsters, ...comp.magic, ...comp.equipment].find((i) => i.id === h.id);
  const save = (d) => {
    const { name, ...data } = d;
    const body = { kind: draft.kind, name: String(name).trim(), data, hidden: !!draft.hidden };
    (draft.id ? m.update.mutateAsync({ ...body, id: draft.id }) : m.create.mutateAsync(body))
      .then(() => { setDraft(null); toast.success(L("Saved", "Salvato")); }).catch(() => toast.error(L("Could not save", "Salvataggio non riuscito")));
  };
  const newButtons = gm && Object.entries(KINDS).map(([k, v]) => (
    <Button key={k} variant={k === "monster" ? "default" : "secondary"} onClick={() => setDraft({ kind: k, values: defaults(k) })} data-testid={`hb-new-${k}`}><Plus className="mr-1 h-4 w-4" />{N(v.n)}</Button>
  ));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow="Homebrew" title={L("Your creations", "Le tue creazioni")} sub={L("They appear in the compendium and search, as tabletop tokens and in character inventories.", "Compaiono nel compendio e nella ricerca, come segnalini al tavolo e negli inventari dei personaggi.")}>{list.length > 0 && newButtons}</PageHead>
      {!list.length && <Empty icon={Sparkles} testid="homebrew-empty" title={L("Nothing forged yet", "Ancora nulla di forgiato")} desc={L("Create a monster, a magic item or a piece of equipment, step by step or with the quick form.", "Crea un mostro, un oggetto magico o un equipaggiamento, passo passo o con il modulo rapido.")}>{newButtons}</Empty>}
      {Object.entries(KINDS).map(([k, v]) => {
        const rows = list.filter((h) => h.kind === k);
        return rows.length > 0 && (
          <section key={k} className="mb-8">
            <h2 className="mb-3 text-lg text-amber-200">{N(v.n)} <span className="font-mono text-sm text-muted-foreground">{rows.length}</span></h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((h) => (
                <div key={h.id} className="panel p-4" data-testid={`hb-card-${h.id}`}>
                  <button className="text-left font-medium hover:text-amber-300" onClick={() => setView(find(h))} data-testid={`hb-view-${h.id}`}>{h.name}</button>
                  <div className="eyebrow mt-1">{find(h)?.sub}</div>
                  {gm && <div className="mt-3 flex flex-wrap gap-2">
                    <VisToggle name="homebrew" cid={cid} doc={h} />
                    <Button size="sm" variant="ghost" onClick={() => setDraft({ kind: k, id: h.id, hidden: h.hidden, values: { ...defaults(k), ...h.data, name: h.name } })} data-testid={`hb-edit-${h.id}`}><Pencil className="h-4 w-4" /></Button>
                    <DangerButton onConfirm={() => m.remove.mutate(h.id)} testid={`hb-delete-${h.id}`}>{L("Delete", "Elimina")}</DangerButton>
                  </div>}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {table.length > 0 && <section className="mb-8" data-testid="hb-master-personal">
        <h2 className="mb-1 text-lg text-amber-200">{L("Master's personal homebrew", "Homebrew personale del master")}</h2>
        <p className="mb-3 text-xs text-muted-foreground">{L("Classes and rules written by the master, visible only at this table.", "Classi e regole scritte dal master, visibili solo a questo tavolo.")}</p>
        <PersonalCards list={table} />
      </section>}
      <Modal open={!!draft} onClose={() => setDraft(null)} testid="hb-dialog" title={draft ? `${draft.id ? L("Edit", "Modifica") : L("New", "Nuovo")}: ${N(KINDS[draft.kind].n)}` : ""}>
        {draft && <Creator key={draft.id || draft.kind} draft={draft} onSave={save} busy={m.create.isPending || m.update.isPending} />}
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={L("Details", "Dettagli")}>{view && <ItemDetail item={view} />}</Modal>
    </div>
  );
}
