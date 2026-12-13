import { ActiveBooks } from "@/components/ActiveBooks";
import { useEffect as useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UploadButton } from "@/components/common";
import { fileUrl } from "@/lib/api";
import { MANUAL_IMPORT, ManualLibrary } from "@/components/ManualLibrary";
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
  spell: { n: ["Spell", "Incantesimo"], steps: [
    { n: ["Identity", "Identità"], fields: [F("name", "Name", "Nome"), F("level", "Level (0 = cantrip)", "Livello (0 = trucchetto)"), F("school", "School", "Scuola")] },
    { n: ["Casting", "Lancio"], fields: [F("cast", "Casting time", "Tempo di lancio"), F("range", "Range", "Gittata"), F("duration", "Duration", "Durata"), F("comp", "Components", "Componenti"), F("desc", "Description", "Descrizione", "area")] },
  ] },
  class: { n: ["Class", "Classe"], steps: [
    { n: ["Identity", "Identità"], fields: [F("name", "Name", "Nome"), F("hd", "Hit die", "Dado vita"), F("prim", "Primary abilities", "Caratteristiche primarie"), F("saves", "Saving throws", "Tiri salvezza"), F("train", "Armor, weapons, tools", "Armature, armi, strumenti"), F("caster", "Spellcasting", "Incantatore", "select", ["Nessuno", "Completo", "Mezzo"]), F("abil", "Spellcasting ability", "Caratteristica da incantatore", "select", ["int", "wis", "cha"])] },
    { n: ["Features", "Privilegi"], fields: [F("desc", "Features level by level", "Privilegi livello per livello", "area")] },
  ] },
  subclass: { n: ["Subclass", "Sottoclasse"], steps: [{ n: ["Subclass", "Sottoclasse"], fields: [F("name", "Name", "Nome"), F("class", "Class it belongs to (exact name)", "Classe di appartenenza (nome esatto)"), F("desc", "Features level by level", "Privilegi livello per livello", "area")] }] },
  species: { n: ["Species", "Specie"], steps: [{ n: ["Traits", "Tratti"], fields: [F("name", "Name", "Nome"), F("size", "Size", "Taglia"), F("speed", "Speed", "Velocità"), F("desc", "Traits", "Tratti", "area")] }] },
  rule: { n: ["Rule", "Regola"], steps: [{ n: ["Rule", "Regola"], fields: [F("name", "Name", "Nome"), F("desc", "Text", "Testo", "area")] }] },
};
const NUM = (d) => ({ ...d, ...Object.fromEntries(["ac", "hp", "str", "dex", "con", "int", "wis", "cha"].filter((k) => k in d && typeof d[k] !== "number" && String(d[k]).trim() !== "" && !Number.isNaN(Number(d[k]))).map((k) => [k, Number(d[k])])) });

// The master's PDF manual, read by the AI: monsters, spells, classes, species, rules and items land in this campaign.
function ManualImport({ cid, onDone }) {
  const [name, setName] = useState("");
  const { L } = useL();
  const [st, setSt] = useState(null);
  const poll = async () => { for (;;) { const s = await hbApi.get(`/campaigns/${cid}/homebrew/import`); setSt(s); if (s.status !== "running") { onDone(); return s; } await new Promise((r) => setTimeout(r, 4000)); } };
  useEffect(() => { hbApi.get(`/campaigns/${cid}/homebrew/import`).then((s) => { setSt(s); if (s.status === "running") poll(); }, () => {}); }, [cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async (f) => {
    try { await hbApi.post(`/campaigns/${cid}/homebrew/import`, { file: f.url, name: name.trim() || "Manuale" }); setName(""); setSt({ status: "running", done: 0, total: 0 }); const s = await poll(); if (s.status === "done") toast.success(L("Manual imported", "Manuale importato")); }
    catch (e) { const c = e.response?.data?.detail; if (e.response?.status !== 402) toast.error(c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : typeof c === "string" ? c : L("Import failed", "Importazione non riuscita")); }
  };
  const NAMES = { monster: "mostri", spell: "incantesimi", class: "classi", species: "specie", rule: "regole", magic_item: "oggetti magici", equipment: "equipaggiamento" };
  const ERR = { pdf: "Il file non è un PDF valido.", notext: "Il PDF non contiene testo leggibile (è una scansione di immagini).", credits: "I crediti IA (Universal Key) vanno ricaricati.", failed: "Importazione non riuscita: riprova." };
  const running = st?.status === "running";
  return (
    <section className={`panel mb-8 space-y-2 p-4 ${MANUAL_IMPORT || running ? "" : "hidden"}`} data-testid="hb-import">
      <h2 className="font-display text-lg text-amber-200">{L("Add your manual as PDF", "Aggiungi il tuo manuale in PDF")}</h2>
      <p className="text-sm text-muted-foreground">{L("Upload a PDF (up to 100 MB): the AI reads it and adds its rules, classes, species, monsters and spells to this campaign. Pro, 1 AI credit per manual; about the first 300,000 characters of text are read. Only upload manuals you own or have the right to use.", "Carica un PDF (fino a 100 MB): l'IA lo legge e aggiunge a questa campagna le sue regole, classi, specie, mostri e incantesimi. Pro, 1 credito IA per manuale; vengono letti circa i primi 300.000 caratteri di testo. Carica solo manuali tuoi o che hai il diritto di usare.")}</p>
      {running ? <p className="text-sm text-amber-200" data-testid="hb-import-progress">{L("Reading the manual…", "Sto leggendo il manuale…")} {st.total ? `${st.done}/${st.total}` : ""} — {L("you can leave this page, it continues by itself.", "puoi uscire dalla pagina, continua da solo.")}</p>
        : <div className="flex flex-wrap items-center gap-2"><Input className="h-9 max-w-xs" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={L("Name of the manual", "Nome del manuale")} data-testid="hb-import-name" /><UploadButton big accept="application/pdf" variant="default" onUploaded={start} testid="hb-import-upload">{L("Upload PDF manual", "Carica manuale PDF")}</UploadButton></div>}
      {st?.status === "done" && <p className="text-sm text-emerald-300" data-testid="hb-import-result">{L("Last import", "Ultima importazione")}: {Object.entries(st.added || {}).map(([k, n]) => `${n} ${NAMES[k] || k}`).join(", ") || L("nothing found", "nessun contenuto trovato")}{st.cut ? ` · ${L("manual too long: only the first part was read", "manuale troppo lungo: letta solo la prima parte")}` : ""}</p>}
      {st?.status === "error" && <p className="text-sm text-red-300" data-testid="hb-import-error">{ERR[st.error] || ERR.failed}{Object.keys(st.added || {}).length ? ` (${L("part of the content was added", "una parte dei contenuti è stata aggiunta")})` : ""}</p>}
    </section>
  );
}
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
      {last && <div className="flex flex-wrap items-center gap-2 text-xs"><UploadButton big accept="image/*,application/pdf" onUploaded={(f, file) => setD((p) => ({ ...p, file: f.url, file_name: file.name.slice(0, 120) }))} testid="hb-attach">{L("Attach file (PDF or image, up to 100 MB)", "Allega file (PDF o immagine, fino a 100 MB)")}</UploadButton>
        {d.file && <span className="text-muted-foreground">{d.file_name} <button type="button" className="underline" onClick={() => setD((p) => ({ ...p, file: "", file_name: "" }))}>{L("remove", "togli")}</button></span>}</div>}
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
  const qc2 = useQueryClient();
  const [only, setOnly] = useState("");
  const manuals = list.filter((h) => h.kind === "manual");
  const off = useCamp(cid).camp?.books_off || [];
  const find = (h) => [...comp.monsters, ...comp.magic, ...comp.equipment, ...comp.spells, ...comp.classes, ...comp.species, ...comp.rules].find((i) => i.id === h.id || i.id === `hbc-${h.id}` || i.id === `hbs-${h.id}`);
  const save = (d) => {
    const { name, ...data } = d;
    const body = { kind: draft.kind, name: String(name).trim(), data: NUM(data), hidden: !!draft.hidden };
    (draft.id ? m.update.mutateAsync({ ...body, id: draft.id }) : m.create.mutateAsync(body))
      .then(() => { setDraft(null); toast.success(L("Saved", "Salvato")); }).catch(() => toast.error(L("Could not save", "Salvataggio non riuscito")));
  };
  const newButtons = gm && Object.entries(KINDS).map(([k, v]) => (
    <Button key={k} size="sm" variant={k === "monster" ? "default" : "secondary"} onClick={() => setDraft({ kind: k, values: defaults(k) })} data-testid={`hb-new-${k}`}><Plus className="mr-1 h-4 w-4" />{N(v.n)}</Button>
  ));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow="Homebrew" title={L("Your creations", "Le tue creazioni")} sub={L("They appear in the compendium and search, as tabletop tokens and in character inventories.", "Compaiono nel compendio e nella ricerca, come segnalini al tavolo e negli inventari dei personaggi.")} />
      {list.length > 0 && <div className="mb-6 flex flex-wrap gap-2" data-testid="hb-new-bar">{newButtons}</div>}
      <ActiveBooks cid={cid} />
      <ManualLibrary cid={cid} gm={gm} inCampaign={manuals.map((x) => x.data?.library).filter(Boolean)} onUsed={() => qc2.invalidateQueries({ queryKey: ["homebrew"] })} />
      {!list.filter((h) => h.kind !== "manual").length && <div className="mb-8"><Empty icon={Sparkles} testid="homebrew-empty" title={L("Nothing forged yet", "Ancora nulla di forgiato")} desc={L("Create a monster, a magic item or a piece of equipment, step by step or with the quick form.", "Crea mostri, oggetti, incantesimi, classi, specie o regole, passo passo o con il modulo rapido. Oppure carica il tuo manuale in PDF qui sopra.")}>{newButtons}</Empty></div>}
      {manuals.length > 0 && <section className="mb-8" data-testid="hb-manuals">
        <h2 className="mb-3 text-lg text-amber-200">{L("Manuals", "Manuali")} <span className="font-mono text-sm text-muted-foreground">{manuals.length}</span></h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{manuals.map((mn) => { const n = list.filter((h) => h.data?.manual === mn.id).length; return (
          <div key={mn.id} className={`panel p-4 ${only === mn.id ? "border-amber-400" : ""}`} data-testid={`hb-manual-${mn.id}`}>
            <div className="font-medium">{mn.name}</div><div className="eyebrow mt-1">{n} {L("entries", "contenuti")}{mn.data?.pages ? ` · ${mn.data.pages} ${L("pages", "pagine")}` : ""}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant={only === mn.id ? "default" : "secondary"} onClick={() => setOnly(only === mn.id ? "" : mn.id)} data-testid={`hb-manual-filter-${mn.id}`}>{only === mn.id ? L("Show everything", "Mostra tutto") : L("Show its contents", "Mostra i contenuti")}</Button>
              {mn.data?.file && <a className="chip normal-case hover:text-amber-300" href={fileUrl(mn.data.file)} target="_blank" rel="noreferrer">PDF</a>}
              {gm && <DangerButton onConfirm={() => hbApi.del(`/campaigns/${cid}/homebrew/manual/${mn.id}`).then(() => { setOnly(""); qc2.invalidateQueries({ queryKey: ["homebrew"] }); })} testid={`hb-manual-delete-${mn.id}`}>{L("Delete manual and contents", "Elimina manuale e contenuti")}</DangerButton>}
            </div>
          </div>); })}</div>
        <p className="mt-2 text-xs text-muted-foreground">{L("Classes and species of a manual can be picked when creating a character; its spells when choosing spells and levelling up; monsters as tokens; items in inventories.", "Le classi e le specie di un manuale si scelgono nella creazione del personaggio; gli incantesimi nella scelta degli incantesimi e nella salita di livello; i mostri come segnalini; gli oggetti negli inventari.")}</p>
      </section>}
      {Object.entries(KINDS).map(([k, v]) => {
        const rows = list.filter((h) => h.kind === k && (!only || h.data?.manual === only));
        return rows.length > 0 && (
          <section key={k} className="mb-8">
            <h2 className="mb-3 text-lg text-amber-200">{N(v.n)} <span className="font-mono text-sm text-muted-foreground">{rows.length}</span></h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((h) => (
                <div key={h.id} className="panel p-4" data-testid={`hb-card-${h.id}`}>
                  <button className="text-left font-medium hover:text-amber-300" onClick={() => setView(find(h))} data-testid={`hb-view-${h.id}`}>{h.name}</button>
                  <div className="eyebrow mt-1">{find(h)?.sub}</div>
                  {h.data?.manual && <span className={`chip mt-1 ${off.includes(h.data.manual) ? "line-through opacity-60" : ""}`}>{manuals.find((x) => x.id === h.data.manual)?.name || L("Manual", "Manuale")}</span>}
                  {h.data?.file && <a className="mt-1 block text-xs underline hover:text-amber-300" href={fileUrl(h.data.file)} target="_blank" rel="noreferrer" data-testid={`hb-file-${h.id}`}>{h.data.file_name || L("Attached file", "File allegato")}</a>}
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
