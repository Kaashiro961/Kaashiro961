import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal, UploadButton } from "@/components/common";
import { ManualLibrary } from "@/components/ManualLibrary";
import { LegalFooter } from "@/components/LegalFooter";
import { api, fileUrl } from "@/lib/api";
import { useL } from "@/lib/i18n";

const KIND = { class: ["Class", "Classe"], rule: ["Rule", "Regola"] };
const FIELDS = { class: [["hd", "Hit die", "Dado vita", "d8"], ["prim", "Primary abilities", "Caratteristiche primarie", ""], ["saves", "Saving throws", "Tiri salvezza", ""], ["train", "Armor, weapons, tools", "Armature, armi, strumenti", ""]], rule: [] };

// Read-only cards, also used inside a campaign to show the master's personal homebrew to the table.
export function PersonalCards({ list, onEdit, onDelete }) {
  const { L } = useL();
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="my-hb-list">{list.map((h) => (
      <article key={h.id} className="panel p-4" data-testid={`my-hb-${h.id}`}>
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="eyebrow">{L(...KIND[h.kind])}</div><h3 className="break-words font-display text-lg text-amber-100">{h.name}</h3></div>
          {onEdit && <div className="flex shrink-0 gap-1"><button className="p-2 text-muted-foreground hover:text-amber-300" onClick={() => onEdit(h)} aria-label="edit" data-testid={`my-hb-edit-${h.id}`}><Pencil className="h-4 w-4" /></button><button className="p-2 text-muted-foreground hover:text-red-400" onClick={() => onDelete(h)} aria-label="delete" data-testid={`my-hb-del-${h.id}`}><Trash2 className="h-4 w-4" /></button></div>}</div>
        {h.kind === "class" && <p className="mt-1 text-xs text-muted-foreground">{[h.data.hd, h.data.prim, h.data.saves, h.data.train].filter(Boolean).join(" · ")}</p>}
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-300">{h.data.text}</p>
        <div className="mt-2 flex flex-wrap gap-3 text-xs">{/^https?:\/\//.test(h.data.link || "") && <a className="underline hover:text-amber-300" href={h.data.link} target="_blank" rel="noreferrer noopener" data-testid={`my-hb-link-${h.id}`}>{L("Open link", "Apri il link")}</a>}
          {h.data.file && <a className="underline hover:text-amber-300" href={fileUrl(h.data.file)} target="_blank" rel="noreferrer" data-testid={`my-hb-file-${h.id}`}>{h.data.file_name || L("Attached file", "File allegato")}</a>}</div>
      </article>))}</div>
  );
}

export default function MyHomebrew() {
  const { L } = useL();
  const qc = useQueryClient();
  const { data: list = [] } = useQuery({ queryKey: ["my-homebrew"], queryFn: () => api.get("/my/homebrew") });
  const [draft, setDraft] = useState(null);
  const done = () => { qc.invalidateQueries({ queryKey: ["my-homebrew"] }); setDraft(null); };
  const save = () => (draft.id ? api.put(`/my/homebrew/${draft.id}`, draft) : api.post("/my/homebrew", draft)).then(() => { done(); toast.success(L("Saved", "Salvato")); }, () => toast.error(L("Could not save", "Salvataggio non riuscito")));
  const set = (k, v) => setDraft({ ...draft, data: { ...draft.data, [k]: v } });
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10" data-testid="my-homebrew-page">
      <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300">← {L("Campaigns", "Campagne")}</Link>
      <h1 className="mt-4 font-display text-3xl text-amber-100 sm:text-4xl">{L("Personal homebrew", "Homebrew Personale")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{L("Classes and rules you write. Only you see them, plus the players of the campaigns you run.", "Classi e regole scritte da te. Le vedi solo tu, più i giocatori delle campagne in cui sei master.")}</p>
      <div className="my-5 flex flex-wrap gap-2">{Object.keys(KIND).map((k) => <Button key={k} variant={k === "class" ? "default" : "secondary"} className="min-h-10" onClick={() => setDraft({ kind: k, name: "", data: { text: "" } })} data-testid={`my-hb-new-${k}`}><Plus className="mr-1 h-4 w-4" />{L(...KIND[k])}</Button>)}</div>
      {!list.length && <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="my-hb-empty">{L("Nothing yet: create your first class or rule.", "Ancora nulla: crea la tua prima classe o regola.")}</p>}
      <div className="mt-8"><ManualLibrary /></div>
      <PersonalCards list={list} onEdit={(h) => setDraft({ ...h })} onDelete={(h) => api.del(`/my/homebrew/${h.id}`).then(done, () => toast.error(L("Could not delete", "Eliminazione non riuscita")))} />
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft ? `${draft.id ? L("Edit", "Modifica") : L("New", "Nuova")}: ${L(...KIND[draft.kind])}` : ""} testid="my-hb-dialog">
        {draft && <div className="space-y-3">
          <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={L("Name", "Nome")} maxLength={80} data-testid="my-hb-name" />
          {FIELDS[draft.kind].length > 0 && <div className="grid gap-3 sm:grid-cols-2">{FIELDS[draft.kind].map(([k, en, it, ph]) => <Input key={k} value={draft.data[k] || ""} onChange={(e) => set(k, e.target.value)} placeholder={`${L(en, it)}${ph ? ` (${ph})` : ""}`} maxLength={200} data-testid={`my-hb-${k}`} />)}</div>}
          <Textarea rows={10} value={draft.data.text || ""} onChange={(e) => set("text", e.target.value)} placeholder={draft.kind === "class" ? L("Features level by level, subclasses, notes…", "Privilegi livello per livello, sottoclassi, note…") : L("Text of the rule…", "Testo della regola…")} data-testid="my-hb-text" />
          <Input value={draft.data.link || ""} onChange={(e) => set("link", e.target.value)} placeholder={L("Link (https://…) to a page or document", "Link (https://…) a una pagina o a un documento")} maxLength={500} data-testid="my-hb-link" />
          <div className="flex flex-wrap items-center gap-2 text-xs"><UploadButton big accept="image/*,application/pdf" onUploaded={(f, file) => setDraft((d) => ({ ...d, data: { ...d.data, file: f.url, file_name: file.name.slice(0, 120) } }))} testid="my-hb-upload">{L("Attach file (PDF or image, up to 100 MB)", "Allega file (PDF o immagine, fino a 100 MB)")}</UploadButton>
            {draft.data.file && <span className="text-muted-foreground">{draft.data.file_name} <button className="underline" onClick={() => setDraft({ ...draft, data: { ...draft.data, file: "", file_name: "" } })}>{L("remove", "togli")}</button></span>}</div>
          <div className="flex justify-end"><Button className="min-h-10" disabled={!draft.name.trim()} onClick={save} data-testid="my-hb-save">{L("Save", "Salva")}</Button></div>
        </div>}
      </Modal>
      <LegalFooter />
    </div>
  );
}
