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
  const cmd = (c, arg) => { ref.current.focus(); document.execCommand(c, false, arg); onChange(ref.current.innerHTML); };
  const tools = [[Bold, "bold"], [Italic, "italic"], [Heading2, "formatBlock", "h2"], [Heading3, "formatBlock", "h3"], [List, "insertUnorderedList"], [Quote, "formatBlock", "blockquote"]];
  return (
    <div className="rounded-md border" data-testid="rich-editor">
      <div className="flex flex-wrap items-center gap-1 border-b p-1.5">
        {tools.map(([Icon, c, arg]) => <Button key={c + (arg || "")} type="button" size="icon" variant="ghost" className="h-8 w-8" onMouseDown={(e) => { e.preventDefault(); cmd(c, arg); }} data-testid={`rich-${arg || c}`}><Icon className="h-4 w-4" /></Button>)}
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" data-testid="rich-link" onMouseDown={(e) => { e.preventDefault(); const u = window.prompt("URL"); if (u && /^https?:\/\//.test(u)) cmd("createLink", u); }}><Link2 className="h-4 w-4" /></Button>
        <UploadButton variant="ghost" testid="rich-image" onUploaded={(f) => cmd("insertImage", f.url)}><ImagePlus className="mr-1 h-4 w-4" />{L("Image", "Immagine")}</UploadButton>
      </div>
      <div ref={ref} contentEditable suppressContentEditableWarning onInput={() => onChange(ref.current.innerHTML)} data-testid="rich-content" className="prose-gv min-h-[160px] p-3 text-sm outline-none" />
    </div>
  );
}

export function EntityForm({ initial, others, onSave, busy }) {
  const { L } = useL();
  const [e, setE] = useState(() => ({ name: "", type: "npc", summary: "", content: "", image: "", tags: [], links: [], fields: {}, ...initial }));
  const [tags, setTags] = useState((initial?.tags || []).join(", "));
  const set = (p) => setE((x) => ({ ...x, ...p }));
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
      <Field label={L("Summary", "Sommario")}><Input value={e.summary} onChange={(ev) => set({ summary: ev.target.value })} data-testid="entity-summary-input" /></Field>
      <Field label={L("Tags (comma separated)", "Tag (separati da virgola)")}><Input value={tags} onChange={(ev) => setTags(ev.target.value)} data-testid="entity-tags-input" /></Field>
      <div className="flex items-center gap-3">
        {e.image && <img src={fileUrl(e.image)} alt="" className="h-16 w-24 rounded border object-cover" />}
        <UploadButton onUploaded={(f) => set({ image: f.url })} testid="entity-image-upload">{L("Cover image", "Immagine di copertina")}</UploadButton>
        {e.image && <Button type="button" size="sm" variant="ghost" onClick={() => set({ image: "" })}>{L("Remove", "Rimuovi")}</Button>}
      </div>
      <div><span className="eyebrow">{L("Article", "Articolo")}</span><div className="mt-1"><RichEditor value={e.content} onChange={(content) => set({ content })} /></div></div>
      <div className="space-y-2">
        <div className="flex items-center justify-between"><span className="eyebrow">{L("Relationships", "Relazioni")}</span>
          <Button type="button" size="sm" variant="secondary" disabled={!others.length} onClick={() => set({ links: [...e.links, { target_id: others[0].id, label: "" }] })} data-testid="entity-add-link">+ {L("Link", "Collegamento")}</Button></div>
        {!others.length && <p className="text-xs text-muted-foreground">{L("Create more entries to link them together.", "Crea altre voci per collegarle tra loro.")}</p>}
        {e.links.map((l, i) => (
          <div key={i} className="flex gap-2">
            <select className="sel" value={l.target_id} onChange={(ev) => setLink(i, { target_id: ev.target.value })} data-testid={`entity-link-target-${i}`}>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
            <Input placeholder={L("e.g. ally of, lives in", "es. alleato di, vive a")} value={l.label} onChange={(ev) => setLink(i, { label: ev.target.value })} data-testid={`entity-link-label-${i}`} />
            <Button type="button" size="icon" variant="ghost" onClick={() => set({ links: e.links.filter((_, j) => j !== i) })}><X className="h-4 w-4" /></Button>
          </div>))}
      </div>
      <div className="flex justify-end"><Button type="submit" disabled={busy} data-testid="entity-save-button">{L("Save", "Salva")}</Button></div>
    </form>
  );
}
