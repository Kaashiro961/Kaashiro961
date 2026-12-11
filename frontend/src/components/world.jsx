import { useEffect, useRef, useState } from "react";
import { Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, Quote, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, UploadButton } from "@/components/common";
import { ENTITY_TYPES } from "@/data/rules";
import { fileUrl } from "@/lib/api";
import { useL } from "@/lib/i18n";

export function RichEditor({ value, onChange }) {
  const ref = useRef(null);
  const { L } = useL();
  useEffect(() => { ref.current.innerHTML = value || ""; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = useRef(null);
  const keep = () => { const sel = window.getSelection(); if (sel.rangeCount && ref.current.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0); };
  const cmd = (c, arg) => {
    ref.current.focus();
    const sel = window.getSelection();
    if (saved.current) { sel.removeAllRanges(); sel.addRange(saved.current); } else { sel.selectAllChildren(ref.current); sel.collapseToEnd(); }
    document.execCommand(c, false, arg); keep(); onChange(ref.current.innerHTML);
  };
  const tools = [[Bold, "bold"], [Italic, "italic"], [Heading2, "formatBlock", "h2"], [Heading3, "formatBlock", "h3"], [List, "insertUnorderedList"], [Quote, "formatBlock", "blockquote"]];
  return (
    <div className="rounded-md border" data-testid="rich-editor">
      <div className="flex flex-wrap items-center gap-1 border-b p-1.5">
        {tools.map(([Icon, c, arg]) => <Button key={c + (arg || "")} type="button" size="icon" variant="ghost" className="h-8 w-8" onMouseDown={(e) => { e.preventDefault(); cmd(c, arg); }} data-testid={`rich-${arg || c}`}><Icon className="h-4 w-4" /></Button>)}
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" data-testid="rich-link" onMouseDown={(e) => { e.preventDefault(); const u = window.prompt("URL"); if (u && /^https?:\/\//.test(u)) cmd("createLink", u); }}><Link2 className="h-4 w-4" /></Button>
        <UploadButton variant="ghost" testid="rich-image" onUploaded={(f) => cmd("insertImage", f.url)}><ImagePlus className="mr-1 h-4 w-4" />{L("Image", "Immagine")}</UploadButton>
      </div>
      <div ref={ref} contentEditable suppressContentEditableWarning onInput={() => { keep(); onChange(ref.current.innerHTML); }} onKeyUp={keep} onMouseUp={keep} onBlur={keep} data-testid="rich-content" className="prose-gv min-h-[160px] p-3 text-sm outline-none" />
    </div>
  );
}

// What to fill in for each kind of codex entry.
export const TYPE_FIELDS = {
  npc: [["Role / occupation", "Ruolo / occupazione"], ["Species", "Specie"], ["Personality", "Carattere"], ["Where to find them", "Dove si trova"], ["Goal", "Obiettivo"]],
  location: [["Kind of place", "Tipo di luogo"], ["Region", "Regione"], ["Dangers", "Pericoli"], ["Points of interest", "Punti d'interesse"]],
  settlement: [["Population", "Popolazione"], ["Government", "Governo"], ["Region", "Regione"], ["Economy", "Economia"], ["Notable places", "Luoghi notevoli"]],
  country: [["Capital", "Capitale"], ["Government", "Governo"], ["Ruler", "Sovrano"], ["Allies and enemies", "Alleati e nemici"]],
  organization: [["Leader", "Capo"], ["Headquarters", "Sede"], ["Purpose", "Scopo"], ["Symbol", "Simbolo"], ["Members", "Membri"]],
  deity: [["Domains", "Domini"], ["Symbol", "Simbolo"], ["Alignment", "Allineamento"], ["Worshippers", "Fedeli"]],
  religion: [["Deities", "Divinità"], ["Tenets", "Dogmi"], ["Holy places", "Luoghi sacri"], ["Clergy", "Clero"]],
  species: [["Appearance", "Aspetto"], ["Lifespan", "Longevità"], ["Homelands", "Terre d'origine"], ["Culture", "Cultura"]],
  item: [["Kind", "Tipo"], ["Rarity", "Rarità"], ["Properties", "Proprietà"], ["Owner", "Proprietario"], ["Where it is", "Dove si trova"]],
  event: [["Date", "Data"], ["Place", "Luogo"], ["Who was involved", "Protagonisti"], ["Consequences", "Conseguenze"]],
  myth: [["Origin", "Origine"], ["What people believe", "Cosa si crede"], ["The truth", "La verità"]],
  language: [["Spoken by", "Parlata da"], ["Script", "Alfabeto"], ["Common phrases", "Frasi tipiche"]],
  plot: [["Status", "Stato"], ["Quest giver", "Committente"], ["Reward", "Ricompensa"], ["Next step", "Prossimo passo"], ["Complications", "Complicazioni"]],
  note: [],
};
// Section titles of a ready-made article for each kind of entry.
const TYPE_SECTIONS = {
  npc: ["Aspetto", "Carattere e modi", "Storia", "Legami", "Come usarlo in gioco"], location: ["Descrizione", "Atmosfera", "Abitanti e creature", "Pericoli", "Tesori e segreti"],
  settlement: ["Colpo d'occhio", "Quartieri e luoghi", "Chi comanda", "Vita quotidiana", "Voci e problemi"], country: ["Geografia", "Storia", "Governo e leggi", "Cultura", "Rapporti con i vicini"],
  organization: ["Scopo", "Struttura e gradi", "Metodi", "Alleati e nemici", "Come entrarci"], deity: ["Aspetto e simboli", "Dogmi", "Culto e templi", "Miti", "Rapporti con altre divinità"],
  religion: ["Credenze", "Riti e feste", "Gerarchia", "Luoghi sacri", "Eresie e conflitti"], species: ["Aspetto", "Società", "Usi e costumi", "Rapporti con gli altri popoli", "Nomi tipici"],
  item: ["Aspetto", "Poteri", "Storia", "Chi lo cerca"], event: ["Antefatti", "Cosa accadde", "Protagonisti", "Conseguenze"], myth: ["Il racconto", "Varianti", "Cosa c'è di vero"],
  language: ["Chi la parla", "Suono e scrittura", "Parole e frasi"], plot: ["Aggancio", "Obiettivo", "Ostacoli", "Indizi e piste", "Possibili finali"], note: [],
};
const template = (type) => (TYPE_SECTIONS[type] || []).map((h) => `<h2>${h}</h2><p><br></p>`).join("");
const TYPE_HINT = { npc: "Chi è, cosa vuole, come parla.", location: "Cosa si vede, si sente, si rischia.", settlement: "Chi ci vive e chi comanda.", country: "Confini, potere e tensioni.", organization: "Cosa vuole e come agisce.", deity: "Cosa incarna e cosa chiede.", religion: "In cosa crede e come si pratica.", species: "Come sono e dove vivono.", item: "Cosa fa e chi lo vuole.", event: "Cosa accadde e cosa cambiò.", myth: "Cosa si racconta e cosa c'è di vero.", language: "Chi la parla e come suona.", plot: "Cosa c'è in gioco e a che punto siamo.", note: "Appunto libero." };

export function EntityForm({ initial, others, onSave, busy }) {
  const { L } = useL();
  const [e, setE] = useState(() => ({ name: "", type: "npc", summary: "", content: "", image: "", tags: [], links: [], fields: {}, ...initial }));
  const [tags, setTags] = useState((initial?.tags || []).join(", "));
  const set = (p) => setE((x) => ({ ...x, ...p }));
  // New entries start from the article template of their type; it follows the type until the text is edited.
  const [tpl, setTpl] = useState(0);
  useEffect(() => { setE((x) => (!x.id && (!x.content || Object.keys(TYPE_SECTIONS).some((k) => template(k) === x.content)) && x.content !== template(x.type) ? { ...x, content: template(x.type) } : x)); setTpl((n) => n + 1); }, [e.type]); // eslint-disable-line react-hooks/exhaustive-deps
  const setLink = (i, p) => set({ links: e.links.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const submit = (ev) => {
    ev.preventDefault();
    if (!e.name.trim()) return toast.error(L("Name is required", "Il nome è obbligatorio"));
    onSave({ ...e, name: e.name.trim(), tags: tags.split(",").map((t) => t.trim()).filter(Boolean), links: e.links.filter((l) => l.target_id) });
  };
  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={L("Name", "Nome")}><Input autoFocus maxLength={200} value={e.name} onChange={(ev) => set({ name: ev.target.value })} data-testid="entity-name-input" /></Field>
        <Field label={L("Type", "Tipo")}><select className="sel" value={e.type} onChange={(ev) => set({ type: ev.target.value })} data-testid="entity-type-select">{ENTITY_TYPES.map(([k, en, it]) => <option key={k} value={k}>{L(en, it)}</option>)}</select></Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground" data-testid="entity-type-hint">{TYPE_HINT[e.type]}</p>
      {(TYPE_FIELDS[e.type] || []).length > 0 && <div className="grid gap-3 rounded-xl border border-amber-400/20 bg-background/40 p-3 sm:grid-cols-2" data-testid="entity-type-fields">
        {TYPE_FIELDS[e.type].map(([en, it]) => <Field key={en} label={L(en, it)}><Input maxLength={300} value={e.fields?.[en] || ""} onChange={(ev) => set({ fields: { ...e.fields, [en]: ev.target.value } })} data-testid={`entity-field-${en}`} /></Field>)}
      </div>}
      <Field label={L("Secret (master only, players never see it)", "Segreto (solo master, i giocatori non lo vedono mai)")}><Input maxLength={300} value={e.fields?.Secret || ""} onChange={(ev) => set({ fields: { ...e.fields, Secret: ev.target.value } })} data-testid="entity-secret" /></Field>
      <Field label={L("Master's private notes (players never see them)", "Appunti privati del master (i giocatori non li vedono mai)")}><textarea rows={3} maxLength={4000} className="w-full rounded-md border bg-background/60 p-2 text-sm" value={e.fields?.MasterNotes || ""} onChange={(ev) => set({ fields: { ...e.fields, MasterNotes: ev.target.value } })} data-testid="entity-master-notes" /></Field>
      <Field label={L("Summary", "Sommario")}><Input value={e.summary} onChange={(ev) => set({ summary: ev.target.value })} data-testid="entity-summary-input" /></Field>
      <Field label={L("Tags (comma separated)", "Tag (separati da virgola)")}><Input value={tags} onChange={(ev) => setTags(ev.target.value)} data-testid="entity-tags-input" /></Field>
      <div className="flex items-center gap-4 rounded-xl border border-dashed border-amber-400/40 bg-background/40 p-3" data-testid="entity-image-box">
        {e.image ? <img src={fileUrl(e.image)} alt="" className="h-28 w-28 rounded-lg border object-cover object-top" data-testid="entity-image-preview" /> : <div className="flex h-28 w-28 items-center justify-center rounded-lg border bg-background/60 text-muted-foreground"><ImagePlus className="h-8 w-8" /></div>}
        <div className="space-y-2">
          <div className="eyebrow">{L("Picture (portrait, symbol, view of the place)", "Immagine (ritratto, simbolo, veduta del luogo)")}</div>
          <div className="flex gap-2">
            <UploadButton variant="default" onUploaded={(f) => set({ image: f.url })} testid="entity-image-upload">{e.image ? L("Change picture", "Cambia immagine") : L("Upload picture", "Carica immagine")}</UploadButton>
            {e.image && <Button type="button" size="sm" variant="ghost" onClick={() => set({ image: "" })} data-testid="entity-image-remove">{L("Remove", "Rimuovi")}</Button>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="entity-file-box"><UploadButton big accept="image/*,application/pdf" onUploaded={(f, file) => set({ fields: { ...e.fields, file: f.url, file_name: file.name.slice(0, 120) } })} testid="entity-attach">{L("Attach file (PDF or image, up to 100 MB)", "Allega file (PDF o immagine, fino a 100 MB)")}</UploadButton>
        {e.fields?.file && <span className="text-muted-foreground">{e.fields.file_name} <button type="button" className="underline" onClick={() => set({ fields: { ...e.fields, file: "", file_name: "" } })}>{L("remove", "togli")}</button></span>}</div>
      <div><span className="eyebrow">{L("Article (use the Image button to add pictures in the text)", "Articolo (usa il pulsante Immagine per inserire figure nel testo)")}</span><div className="mt-1"><RichEditor key={tpl} value={e.content} onChange={(content) => set({ content })} /></div><div className="mt-1 flex justify-end"><button type="button" className="text-xs text-muted-foreground underline hover:text-amber-300" onClick={() => { if (!e.content || window.confirm(L("Replace the article with the template?", "Sostituire l'articolo con il modello?"))) { set({ content: template(e.type) }); setTpl((n) => n + 1); } }} data-testid="entity-template">{L("Use the template for this type", "Usa il modello per questo tipo")}</button></div></div>
      <div className="space-y-2">
        <div className="flex items-center justify-between"><span className="eyebrow">{L("Relationships", "Relazioni")}</span>
          <Button type="button" size="sm" variant="secondary" disabled={!others.length} onClick={() => set({ links: [...e.links, { target_id: others[0].id, label: "" }] })} data-testid="entity-add-link">+ {L("Link", "Collegamento")}</Button></div>
        {!others.length && <p className="text-xs text-muted-foreground">{L("Create more entries to link them together.", "Crea altre voci per collegarle tra loro.")}</p>}
        {e.links.map((l, i) => (
          <div key={i} className="flex gap-2">
            <select className="sel" value={l.target_id} onChange={(ev) => setLink(i, { target_id: ev.target.value })} data-testid={`entity-link-target-${i}`}>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
            <Input placeholder={L("e.g. ally of, lives in", "es. alleato di, vive a")} value={l.label} onChange={(ev) => setLink(i, { label: ev.target.value })} data-testid={`entity-link-label-${i}`} />
            <label className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground" title={L("Players never see this relationship", "I giocatori non vedono mai questa relazione")}><input type="checkbox" className="accent-amber-500" checked={!!l.hidden} onChange={(ev) => setLink(i, { hidden: ev.target.checked })} data-testid={`entity-link-hidden-${i}`} />{L("Master only", "Solo master")}</label>
            <Button type="button" size="icon" variant="ghost" onClick={() => set({ links: e.links.filter((_, j) => j !== i) })}><X className="h-4 w-4" /></Button>
          </div>))}
      </div>
      <div className="flex items-center justify-between gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-500" checked={!!e.hidden} onChange={(ev) => set({ hidden: ev.target.checked })} data-testid="entity-hidden" />{L("Hidden from players", "Nascosta ai giocatori")}</label><Button type="submit" disabled={busy} data-testid="entity-save-button">{L("Save", "Salva")}</Button></div>
    </form>
  );
}
