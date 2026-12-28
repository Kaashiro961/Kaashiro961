import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DangerButton, Modal, UploadButton } from "@/components/common";
import { PdfReader } from "@/components/PdfReader";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

// Manuals can be imported again (PDF, Markdown, TXT or JSON); the AI reading needs the Adventurer or Master plan.
export const MANUAL_IMPORT = true;
const NAMES = { monster: "Mostri", spell: "Incantesimi", class: "Classi", subclass: "Sottoclassi", species: "Specie e culture", background: "Background", skill: "Abilità", rule: "Regole", magic_item: "Oggetti magici", equipment: "Equipaggiamento" };
const ERR = { pdf: "Il file non è un PDF valido.", notext: "Il file non contiene testo leggibile (forse è una scansione).", credits: "I crediti IA vanno ricaricati.", failed: "Lettura IA non riuscita: riprova." };
const ACCEPT = ".pdf,.md,.markdown,.txt,.json,application/pdf,text/markdown,text/plain,application/json";
const FMT = { pdf: "PDF", text: "Testo", json: "JSON" };
const lvLines = (levels = []) => levels.map((x) => [x.level, x.name, x.type || "", x.uses || "", x.text].join(" | ")).join("\n");
const parseLv = (t) => t.split("\n").map((r) => r.split("|").map((x) => x.trim())).filter((r) => r[1]).map(([level, name, type, uses, ...rest]) => ({ level: Number(level) || 1, name, type, uses, text: rest.join(" | ") }));

// Preview editor for one entry found in a manual: name and every field, features one per line.
function ItemEditor({ item, onSave, onClose }) {
  const { L } = useL();
  const [name, setName] = useState(item.name);
  const [data, setData] = useState(() => ({ ...item.data, ...(item.data.levels ? { levels: lvLines(item.data.levels) } : {}) }));
  return (
    <Modal open onClose={onClose} title={`${L("Edit", "Modifica")}: ${item.name}`} wide testid="manual-item-editor">
      <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
        <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} data-testid="manual-item-name" />
        {Object.entries(data).filter(([k]) => !["source", "manual"].includes(k)).map(([k, v]) => (
          <label key={k} className="block text-xs text-muted-foreground">{k === "levels" ? L("Features: level | name | type | uses | text (one per line)", "Privilegi: livello | nome | tipo | usi | testo (uno per riga)") : k}
            {typeof v === "boolean" ? <input type="checkbox" className="ml-2 accent-amber-500" checked={v} onChange={(e) => setData({ ...data, [k]: e.target.checked })} data-testid={`manual-item-field-${k}`} />
              : <Textarea className="mt-1 font-mono text-xs" rows={k === "levels" ? 8 : String(v).length > 80 ? 4 : 1} value={String(v)} onChange={(e) => setData({ ...data, [k]: typeof v === "number" ? Number(e.target.value) || 0 : e.target.value })} data-testid={`manual-item-field-${k}`} />}
          </label>))}
      </div>
      <div className="mt-3 flex justify-end"><Button onClick={() => onSave({ name: name.trim() || item.name, data: { ...data, ...(data.levels != null ? { levels: parseLv(String(data.levels)) } : {}) } })} data-testid="manual-item-save">{L("Apply", "Applica")}</Button></div>
    </Modal>
  );
}
const CATS = ["Regolamento", "Ambientazione", "Avventura", "Homebrew"];
const CAT_COLOR = { Regolamento: "#f59e0b", Ambientazione: "#22c55e", Avventura: "#ef4444", Homebrew: "#a78bfa" };

// The owner's private library of PDF manuals: store, read, bookmark, optionally let the AI turn them into playable homebrew.
export function ManualLibrary({ cid, gm = true, inCampaign = [], onUsed }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", category: CATS[0], description: "", mode: "add" });
  const [review, setReview] = useState(null);
  const [keep, setKeep] = useState(new Set());
  const [edits, setEdits] = useState({});
  const [editing, setEditing] = useState(null);
  const [reading, setReading] = useState(null);
  const [rename, setRename] = useState(null);
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const { data: camps = [] } = useQuery({ queryKey: ["campaigns"], queryFn: () => api.get("/campaigns") });
  const { data: list = [] } = useQuery({ queryKey: ["my-manuals"], queryFn: () => api.get("/my/manuals"), refetchInterval: (x) => ((x.state.data || []).some((m) => m.status === "running") ? 4000 : false) });
  const { data: use0 } = useQuery({ queryKey: ["my-manuals", "usage", list.length], queryFn: () => api.get("/my/manuals-usage") });
  const mb = (n) => `${Math.round((n || 0) / 1048576)} MB`;
  const full = use0 && ((use0.max_count != null && use0.count >= use0.max_count) || use0.used >= use0.limit);
  const reload = () => qc.invalidateQueries({ queryKey: ["my-manuals"] });
  const fail = (e) => { const c = e.response?.data?.detail; if (c === "plan_manual_ai") toast.error(L("Reading a manual with AI needs the Adventurer or Master plan.", "La lettura IA di un manuale richiede il piano Adventurer o Master.")); else if (e.response?.status !== 402) toast.error(c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : typeof c === "string" ? c : L("It did not work", "Operazione non riuscita")); };
  const start = (f, file) => (use0 && file.size > use0.max_file ? toast.error(`${L("Your plan allows files up to", "Il tuo piano ammette file fino a")} ${mb(use0.max_file)}`) : null) || api.post("/my/manuals", { file: f.url, ...form, name: form.name.trim() || file.name.replace(/\.(pdf|md|markdown|txt|json)$/i, "").slice(0, 120) }).then(() => { setForm({ name: "", category: CATS[0], description: "", mode: "add" }); reload(); toast.success(/\.json$/i.test(file.name) ? L("JSON read: review its contents", "JSON letto: rivedi i contenuti") : L("Manual saved in your library", "Manuale salvato nella tua libreria")); }, fail);
  const patch = (m, body) => api.put(`/my/manuals/${m.id}`, body).then((r) => { reload(); setReading((x) => (x?.id === m.id ? { ...x, ...r } : x)); return r; }, fail);
  const open = (m) => api.get(`/my/manuals/${m.id}`).then((x) => { setReview(x); setEdits({}); setKeep(new Set(x.items.map((_, i) => i))); }, fail);
  const confirm = () => api.post(`/my/manuals/${review.id}/keep`, { keep: [...keep], edits }).then(() => { setReview(null); reload(); toast.success(L("Contents saved", "Contenuti salvati")); }, fail);
  const use = (m, to = cid) => api.post(`/my/manuals/${m.id}/use`, { campaign_id: to }).then((r) => { toast.success(`${r.added} ${L("entries added to the campaign", "contenuti aggiunti alla campagna")}`); onUsed?.(); }, fail);
  const toggle = (i) => setKeep((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const kinds = review ? [...new Set(review.items.map((x) => x.kind))] : [];
  const mine = camps.filter((c) => c.role === "master");
  if (!gm || (!MANUAL_IMPORT && !list.length)) return null;
  return (
    <section className="panel mb-8 space-y-3 p-4" data-testid="manual-library">
      <h2 className="font-display text-lg text-amber-200">{L("Your personal manuals", "I tuoi manuali personali")}</h2>
      {use0 && <div data-testid="manual-usage"><div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span data-testid="manual-usage-text">{mb(use0.used)} / {mb(use0.limit)} {L("used", "utilizzati")} · {use0.count}{use0.max_count != null ? `/${use0.max_count}` : ""} {L("files", "file")} · max {mb(use0.max_file)} {L("per file", "per file")}</span>{use0.tier !== "pro" && <Link to="/plan" className="text-amber-300 underline" data-testid="manual-upgrade">{L("More space: upgrade", "Più spazio: cambia piano")}</Link>}</div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className={`h-full ${full ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${Math.min(100, (use0.used / use0.limit) * 100)}%` }} /></div>
        {full && <p className="mt-1 text-xs text-red-300" data-testid="manual-full">{L("Limit of your plan reached: upgrade or delete a manual to upload more.", "Limite del tuo piano raggiunto: cambia piano o elimina un manuale per caricarne altri.")}</p>}</div>}
      <p className="text-xs text-muted-foreground">{L("Private: only you see them. Only upload manuals you own or have the right to use.", "Privati: li vedi solo tu. Carica solo manuali tuoi o che hai il diritto di usare.")}</p>
      {!MANUAL_IMPORT && <p className="text-xs text-amber-200/80" data-testid="manual-import-off">{L("Importing new manuals is paused for now.", "L'importazione di nuovi manuali è sospesa per il momento.")}</p>}
      <div className={`grid gap-2 sm:grid-cols-[1fr_170px] ${!MANUAL_IMPORT ? "hidden" : full ? "pointer-events-none opacity-50" : ""}`}>
        <Input className="h-9" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={L("Title", "Titolo")} data-testid="manual-name" />
        <select className="sel h-9" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} data-testid="manual-category">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
        <Input className="h-9" value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={L("Short description (optional)", "Breve descrizione (facoltativa)")} data-testid="manual-description" />
        <UploadButton big accept={ACCEPT} variant="default" onUploaded={start} testid="manual-upload">{L("Upload PDF, MD, TXT or JSON", "Carica PDF, MD, TXT o JSON")}</UploadButton>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2" data-testid="manual-mode">{[["add", L("Supplement (Add rules)", "Espansione (Aggiungi Regole)"), L("Its classes, species, skills and items join the other active manuals.", "Classi, specie, abilità e oggetti si sommano agli altri manuali attivi.")], ["replace", L("Total Conversion (Replace base rules)", "Conversione totale (Sostituisci Regole Base)"), L("In the campaign, 5E base classes, species, backgrounds and items are hidden: only this manual counts.", "Nella campagna spariscono classi, specie, background e oggetti 5E di base: vale solo questo manuale.")]].map(([v, t, d]) => (
          <button key={v} type="button" onClick={() => setForm({ ...form, mode: v })} data-on={form.mode === v} className={`rounded-md border p-2 text-left transition-colors ${form.mode === v ? "border-amber-400 bg-amber-500/10" : "hover:border-amber-500/40"}`} data-testid={`manual-mode-${v}`}><b className="block text-xs text-amber-200">{t}</b><span className="text-[11px] text-muted-foreground">{d}</span></button>))}</div>
        <p className="text-[11px] text-muted-foreground sm:col-span-2">{L("JSON: an array of { kind, name, data } (kinds: class, subclass, species, background, skill, spell, equipment, magic_item, monster, rule) is read at once, without AI. PDF, Markdown and TXT are read by the AI (Adventurer or Master plan, 1 credit).", "JSON: un array di { kind, name, data } (kind: class, subclass, species, background, skill, spell, equipment, magic_item, monster, rule) viene letto subito, senza IA. PDF, Markdown e TXT li legge l'IA (piano Adventurer o Master, 1 credito).")}</p>
      </div>
      {list.length > 0 && <ul className="space-y-2" data-testid="manual-list">{list.map((m) => { const n = Object.values(m.counts || {}).reduce((a, b) => a + b, 0), here = inCampaign.includes(m.id); return (
        <li key={m.id} className="rounded-md border bg-background/50 p-3 text-sm" data-testid={`manual-${m.id}`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0"><span className="mr-2 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-950" style={{ background: CAT_COLOR[m.category] || CAT_COLOR.Regolamento }}>{m.category || CATS[0]}</span><b className="break-words">{m.name}</b><span className="ml-2 chip normal-case" data-testid={`manual-fmt-${m.id}`}>{FMT[m.fmt] || "PDF"}</span><span className={`ml-1 chip normal-case ${m.mode === "replace" ? "chip-on" : ""}`} data-testid={`manual-modetag-${m.id}`}>{m.mode === "replace" ? L("Replaces base rules", "Sostituisce le regole base") : L("Adds rules", "Aggiunge regole")}</span>
            {m.description && <span className="block text-xs text-slate-300">{m.description}</span>}
            <span className="block text-xs text-muted-foreground" data-testid={`manual-status-${m.id}`}>{mb(m.size)}{m.status === "running" ? ` · ${L("AI reading…", "Lettura IA in corso…")} ${m.total ? `${m.done}/${m.total}` : ""}` : m.status === "stored" ? (m.error ? ` · ${ERR[m.error] || ERR.failed}` : "") : ` · ${n} ${L("playable entries", "contenuti giocabili")}${m.status === "review" ? ` · ${L("to review", "da rivedere")}` : ""}`}</span></span></div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(m.fmt || "pdf") === "pdf" && <Button size="sm" onClick={() => setReading(m)} data-testid={`manual-read-${m.id}`}>{L("Read", "Leggi")}</Button>}
            {mine[0] && <Link className="chip normal-case hover:text-amber-300" to={`/c/${cid || mine[0].id}/tabletop`} data-testid={`manual-tabletop-${m.id}`}>{L("Open in the Tabletop", "Apri nel Tabletop")}</Link>}
            <Button size="sm" variant="secondary" onClick={() => setRename({ ...m })} data-testid={`manual-rename-${m.id}`}>{L("Rename", "Rinomina")}</Button>
            {MANUAL_IMPORT && m.status === "stored" && (me?.tier === "free" ? <Link to="/plan" className="chip normal-case text-amber-300" data-testid={`manual-ai-upgrade-${m.id}`}>{L("AI reading: Adventurer or Master plan", "Lettura IA: piano Adventurer o Master")}</Link> : <Button size="sm" variant="outline" onClick={() => api.post(`/my/manuals/${m.id}/read`).then(reload, fail)} data-testid={`manual-ai-${m.id}`}>{L("Make it playable with AI (1 credit)", "Rendilo giocabile con l'IA (1 credito)")}</Button>)}
            {(m.status === "review" || m.status === "ready") && <Button size="sm" variant={m.status === "review" ? "default" : "secondary"} onClick={() => open(m)} data-testid={`manual-review-${m.id}`}>{m.status === "review" ? L("Choose what to keep", "Scegli cosa tenere") : L("Contents", "Contenuti")}</Button>}
            {cid && m.status === "ready" && <Button size="sm" disabled={here} onClick={() => use(m)} data-testid={`manual-use-${m.id}`}>{here ? L("Already in this campaign", "Già in questa campagna") : L("Add to this campaign", "Aggiungi a questa campagna")}</Button>}
            {!cid && m.status === "ready" && mine.length > 0 && <select className="sel h-8 w-52" value="" onChange={(e) => e.target.value && use(m, e.target.value)} data-testid={`manual-use-in-${m.id}`}><option value="">{L("Add to a campaign…", "Aggiungi a una campagna…")}</option>{mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
            {m.status !== "running" && <DangerButton onConfirm={() => api.del(`/my/manuals/${m.id}`).then(reload, fail)} testid={`manual-delete-${m.id}`}>{L("Delete", "Elimina")}</DangerButton>}
          </div>
          {me?.tier === "pro" && mine.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" data-testid={`manual-share-${m.id}`}><span>{L("Share with the players of:", "Condividi con i giocatori di:")}</span>{mine.map((c) => <label key={c.id} className="flex items-center gap-1"><input type="checkbox" className="accent-amber-500" checked={(m.shared || []).includes(c.id)} onChange={(e) => patch(m, { shared: e.target.checked ? [...(m.shared || []), c.id] : (m.shared || []).filter((x) => x !== c.id) })} data-testid={`manual-share-${m.id}-${c.id}`} />{c.name}</label>)}</div>}
        </li>); })}</ul>}
      <Modal open={!!reading} onClose={() => setReading(null)} title={reading?.name || ""} wide testid="manual-reader-dialog">{reading && <div className="h-[75vh]"><PdfReader manual={reading} onBookmarks={(bookmarks) => patch(reading, { bookmarks })} /></div>}</Modal>
      <Modal open={!!rename} onClose={() => setRename(null)} title={L("Rename manual", "Rinomina manuale")} testid="manual-rename-dialog">{rename && <div className="space-y-3">
        <Input value={rename.name} maxLength={120} onChange={(e) => setRename({ ...rename, name: e.target.value })} data-testid="manual-rename-name" />
        <select className="sel" value={rename.category || CATS[0]} onChange={(e) => setRename({ ...rename, category: e.target.value })} data-testid="manual-rename-category">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
        <Input value={rename.description || ""} maxLength={500} onChange={(e) => setRename({ ...rename, description: e.target.value })} placeholder={L("Short description", "Breve descrizione")} />
        <select className="sel" value={rename.mode || "add"} onChange={(e) => setRename({ ...rename, mode: e.target.value })} data-testid="manual-rename-mode"><option value="add">{L("Supplement (Add rules)", "Espansione (Aggiungi Regole)")}</option><option value="replace">{L("Total Conversion (Replace base rules)", "Conversione totale (Sostituisci Regole Base)")}</option></select>
        <p className="text-[11px] text-muted-foreground">{L("Used when you add it to a campaign; inside a campaign change it in Active manuals.", "Vale quando lo aggiungi a una campagna; dentro la campagna lo cambi in Manuali attivi.")}</p>
        <div className="flex justify-end"><Button disabled={!rename.name.trim()} onClick={() => patch(rename, { name: rename.name.trim(), category: rename.category || CATS[0], description: rename.description || "", mode: rename.mode || "add" }).then(() => setRename(null))} data-testid="manual-rename-save">{L("Save", "Salva")}</Button></div></div>}</Modal>
      <Modal open={!!review} onClose={() => setReview(null)} title={review ? `${review.name}: ${L("what the AI found", "cosa ha trovato l'IA")}` : ""} wide testid="manual-review-dialog">
        {review && <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span data-testid="manual-keep-count">{keep.size}/{review.items.length} {L("selected", "selezionati")}</span>
            <span className="flex gap-2"><button className="chip normal-case" onClick={() => setKeep(new Set(review.items.map((_, i) => i)))} data-testid="manual-keep-all">{L("All", "Tutti")}</button><button className="chip normal-case" onClick={() => setKeep(new Set())} data-testid="manual-keep-none">{L("None", "Nessuno")}</button></span></div>
          <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">{kinds.map((k) => <div key={k}><div className="eyebrow mb-1 text-amber-400/90">{NAMES[k] || k}</div>
            <ul className="space-y-1">{review.items.map((it0, i) => { if (it0.kind !== k) return null; const it = edits[i] ? { ...it0, ...edits[i] } : it0; return <li key={i} className="flex items-start gap-2 rounded-md border bg-background/50 p-2 text-sm"><label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2"><input type="checkbox" className="mt-1 accent-amber-500" checked={keep.has(i)} onChange={() => toggle(i)} data-testid={`manual-item-${i}`} />
              <span className="min-w-0"><b>{it.name}</b>{edits[i] && <span className="ml-2 chip chip-on normal-case">{L("edited", "modificato")}</span>}{it.data.class ? <span className="ml-2 text-xs text-muted-foreground">({it.data.class})</span> : null}{it.data.hide ? <span className="ml-2 chip normal-case">{L("hides a base skill", "nasconde un'abilità base")}</span> : null}<span className="block break-words text-xs text-muted-foreground">{String(it.data.desc || it.data.traits || it.data.actions || it.data.damage || (it.data.levels || []).map((x) => `${x.level}: ${x.name}`).join(", ") || "").slice(0, 220)}</span></span></label>
              <Button size="sm" variant="ghost" className="h-7 shrink-0 px-2 text-xs" onClick={() => setEditing({ i, item: it })} data-testid={`manual-item-edit-${i}`}>{L("Edit", "Modifica")}</Button></li>; })}</ul></div>)}</div>
          {editing && <ItemEditor item={editing.item} onClose={() => setEditing(null)} onSave={(v) => { setEdits((e) => ({ ...e, [editing.i]: v })); setEditing(null); }} />}
          <div className="flex justify-end"><Button onClick={confirm} data-testid="manual-keep-save">{L("Keep the selected ones", "Tieni i selezionati")}</Button></div>
        </div>}
      </Modal>
    </section>
  );
}

// Tabletop side tab: your PDFs and those the Pro master shares, in a floating resizable reader over the map.
export function TableManuals({ cid }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [open, setOpen] = useState(null);
  const { data: list = [] } = useQuery({ queryKey: ["camp-manuals", cid], queryFn: () => api.get(`/campaigns/${cid}/manuals`) });
  const cur = open && list.find((m) => m.id === open);
  return (
    <div className="space-y-2" data-testid="table-manuals">
      {!list.length && <p className="text-sm text-muted-foreground">{L("No manuals yet: upload your PDFs from Personal homebrew on the home page.", "Ancora nessun manuale: carica i tuoi PDF da Homebrew Personale nella pagina iniziale.")}</p>}
      {list.map((m) => <div key={m.id} className="rounded-md border p-2 text-sm"><button className="font-medium hover:text-amber-300" onClick={() => setOpen(m.id)} data-testid={`table-manual-${m.id}`}>{m.name}</button>{!m.mine && <span className="chip ml-2">{L("shared by the master", "condiviso dal master")}</span>}
        {m.bookmarks.length > 0 && <div className="mt-1 flex flex-wrap gap-1 text-xs text-muted-foreground">{m.bookmarks.map((b, i) => <span key={i} className="chip normal-case">{b.label} · p. {b.page}</span>)}</div>}</div>)}
      {cur && <div className="fixed right-4 top-16 z-50 flex h-[70vh] w-[min(560px,92vw)] min-h-64 min-w-72 max-w-[95vw] resize flex-col overflow-hidden rounded-lg border border-amber-500/40 bg-background p-3 shadow-2xl" style={{ resize: "both" }} data-testid="table-manual-window">
        <div className="mb-2 flex items-center justify-between gap-2"><b className="truncate text-sm text-amber-200">{cur.name}</b><Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setOpen(null)} data-testid="table-manual-close">×</Button></div>
        <div className="min-h-0 flex-1"><PdfReader manual={cur} onBookmarks={cur.mine ? (bookmarks) => api.put(`/my/manuals/${cur.id}`, { bookmarks }).then(() => qc.invalidateQueries({ queryKey: ["camp-manuals", cid] })) : null} /></div>
      </div>}
    </div>
  );
}
