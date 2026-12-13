import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DangerButton, Modal, UploadButton } from "@/components/common";
import { PdfReader } from "@/components/PdfReader";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

// Importing manuals is switched off for now: manuals already in the library stay readable.
export const MANUAL_IMPORT = false;
const NAMES = { monster: "Mostri", spell: "Incantesimi", class: "Classi", subclass: "Sottoclassi", species: "Specie", rule: "Regole", magic_item: "Oggetti magici", equipment: "Equipaggiamento" };
const ERR = { pdf: "Il file non è un PDF valido.", notext: "Il PDF non contiene testo leggibile (è una scansione).", credits: "I crediti IA vanno ricaricati.", failed: "Lettura IA non riuscita: riprova." };
const CATS = ["Regolamento", "Ambientazione", "Avventura", "Homebrew"];
const CAT_COLOR = { Regolamento: "#f59e0b", Ambientazione: "#22c55e", Avventura: "#ef4444", Homebrew: "#a78bfa" };

// The owner's private library of PDF manuals: store, read, bookmark, optionally let the AI turn them into playable homebrew.
export function ManualLibrary({ cid, gm = true, inCampaign = [], onUsed }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", category: CATS[0], description: "" });
  const [review, setReview] = useState(null);
  const [keep, setKeep] = useState(new Set());
  const [reading, setReading] = useState(null);
  const [rename, setRename] = useState(null);
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const { data: camps = [] } = useQuery({ queryKey: ["campaigns"], queryFn: () => api.get("/campaigns") });
  const { data: list = [] } = useQuery({ queryKey: ["my-manuals"], queryFn: () => api.get("/my/manuals"), refetchInterval: (x) => ((x.state.data || []).some((m) => m.status === "running") ? 4000 : false) });
  const { data: use0 } = useQuery({ queryKey: ["my-manuals", "usage", list.length], queryFn: () => api.get("/my/manuals-usage") });
  const mb = (n) => `${Math.round((n || 0) / 1048576)} MB`;
  const full = use0 && ((use0.max_count != null && use0.count >= use0.max_count) || use0.used >= use0.limit);
  const reload = () => qc.invalidateQueries({ queryKey: ["my-manuals"] });
  const fail = (e) => { const c = e.response?.data?.detail; if (e.response?.status !== 402) toast.error(c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : typeof c === "string" ? c : L("It did not work", "Operazione non riuscita")); };
  const start = (f, file) => (use0 && file.size > use0.max_file ? toast.error(`${L("Your plan allows files up to", "Il tuo piano ammette file fino a")} ${mb(use0.max_file)}`) : null) || api.post("/my/manuals", { file: f.url, ...form, name: form.name.trim() || file.name.replace(/\.pdf$/i, "").slice(0, 120) }).then(() => { setForm({ name: "", category: CATS[0], description: "" }); reload(); toast.success(L("Manual saved in your library", "Manuale salvato nella tua libreria")); }, fail);
  const patch = (m, body) => api.put(`/my/manuals/${m.id}`, body).then((r) => { reload(); setReading((x) => (x?.id === m.id ? { ...x, ...r } : x)); return r; }, fail);
  const open = (m) => api.get(`/my/manuals/${m.id}`).then((x) => { setReview(x); setKeep(new Set(x.items.map((_, i) => i))); }, fail);
  const confirm = () => api.post(`/my/manuals/${review.id}/keep`, { keep: [...keep] }).then(() => { setReview(null); reload(); toast.success(L("Contents saved", "Contenuti salvati")); }, fail);
  const use = (m, to = cid) => api.post(`/my/manuals/${m.id}/use`, { campaign_id: to }).then((r) => { toast.success(`${r.added} ${L("entries added to the campaign", "contenuti aggiunti alla campagna")}`); onUsed?.(); }, fail);
  const toggle = (i) => setKeep((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const kinds = review ? [...new Set(review.items.map((x) => x.kind))] : [];
  const mine = camps.filter((c) => c.role === "master");
  if (!gm || (!MANUAL_IMPORT && !list.length)) return null;
  return (
    <section className="panel mb-8 space-y-3 p-4" data-testid="manual-library">
      <h2 className="font-display text-lg text-amber-200">{L("Your personal PDF manuals", "I tuoi manuali PDF personali")}</h2>
      {use0 && <div data-testid="manual-usage"><div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span data-testid="manual-usage-text">{mb(use0.used)} / {mb(use0.limit)} {L("used", "utilizzati")} · {use0.count}{use0.max_count != null ? `/${use0.max_count}` : ""} {L("files", "file")} · max {mb(use0.max_file)} {L("per file", "per file")}</span>{use0.tier !== "pro" && <Link to="/plan" className="text-amber-300 underline" data-testid="manual-upgrade">{L("More space: upgrade", "Più spazio: cambia piano")}</Link>}</div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className={`h-full ${full ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${Math.min(100, (use0.used / use0.limit) * 100)}%` }} /></div>
        {full && <p className="mt-1 text-xs text-red-300" data-testid="manual-full">{L("Limit of your plan reached: upgrade or delete a manual to upload more.", "Limite del tuo piano raggiunto: cambia piano o elimina un manuale per caricarne altri.")}</p>}</div>}
      <p className="text-xs text-muted-foreground">{L("Private: only you see them. Only upload manuals you own or have the right to use.", "Privati: li vedi solo tu. Carica solo manuali tuoi o che hai il diritto di usare.")}</p>
      {!MANUAL_IMPORT && <p className="text-xs text-amber-200/80" data-testid="manual-import-off">{L("Importing new manuals is paused for now.", "L'importazione di nuovi manuali è sospesa per il momento.")}</p>}
      <div className={`grid gap-2 sm:grid-cols-[1fr_170px] ${!MANUAL_IMPORT ? "hidden" : full ? "pointer-events-none opacity-50" : ""}`}>
        <Input className="h-9" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={L("Title", "Titolo")} data-testid="manual-name" />
        <select className="sel h-9" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} data-testid="manual-category">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
        <Input className="h-9" value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={L("Short description (optional)", "Breve descrizione (facoltativa)")} data-testid="manual-description" />
        <UploadButton big accept="application/pdf" variant="default" onUploaded={start} testid="manual-upload">{L("Upload PDF", "Carica PDF")}</UploadButton>
      </div>
      {list.length > 0 && <ul className="space-y-2" data-testid="manual-list">{list.map((m) => { const n = Object.values(m.counts || {}).reduce((a, b) => a + b, 0), here = inCampaign.includes(m.id); return (
        <li key={m.id} className="rounded-md border bg-background/50 p-3 text-sm" data-testid={`manual-${m.id}`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0"><span className="mr-2 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-950" style={{ background: CAT_COLOR[m.category] || CAT_COLOR.Regolamento }}>{m.category || CATS[0]}</span><b className="break-words">{m.name}</b>
            {m.description && <span className="block text-xs text-slate-300">{m.description}</span>}
            <span className="block text-xs text-muted-foreground" data-testid={`manual-status-${m.id}`}>{mb(m.size)}{m.status === "running" ? ` · ${L("AI reading…", "Lettura IA in corso…")} ${m.total ? `${m.done}/${m.total}` : ""}` : m.status === "stored" ? (m.error ? ` · ${ERR[m.error] || ERR.failed}` : "") : ` · ${n} ${L("playable entries", "contenuti giocabili")}${m.status === "review" ? ` · ${L("to review", "da rivedere")}` : ""}`}</span></span></div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setReading(m)} data-testid={`manual-read-${m.id}`}>{L("Read", "Leggi")}</Button>
            {mine[0] && <Link className="chip normal-case hover:text-amber-300" to={`/c/${cid || mine[0].id}/tabletop`} data-testid={`manual-tabletop-${m.id}`}>{L("Open in the Tabletop", "Apri nel Tabletop")}</Link>}
            <Button size="sm" variant="secondary" onClick={() => setRename({ ...m })} data-testid={`manual-rename-${m.id}`}>{L("Rename", "Rinomina")}</Button>
            {MANUAL_IMPORT && m.status === "stored" && <Button size="sm" variant="outline" onClick={() => api.post(`/my/manuals/${m.id}/read`).then(reload, fail)} data-testid={`manual-ai-${m.id}`}>{L("Make it playable with AI (1 credit)", "Rendilo giocabile con l'IA (1 credito)")}</Button>}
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
        <div className="flex justify-end"><Button disabled={!rename.name.trim()} onClick={() => patch(rename, { name: rename.name.trim(), category: rename.category || CATS[0], description: rename.description || "" }).then(() => setRename(null))} data-testid="manual-rename-save">{L("Save", "Salva")}</Button></div></div>}</Modal>
      <Modal open={!!review} onClose={() => setReview(null)} title={review ? `${review.name}: ${L("what the AI found", "cosa ha trovato l'IA")}` : ""} wide testid="manual-review-dialog">
        {review && <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span data-testid="manual-keep-count">{keep.size}/{review.items.length} {L("selected", "selezionati")}</span>
            <span className="flex gap-2"><button className="chip normal-case" onClick={() => setKeep(new Set(review.items.map((_, i) => i)))} data-testid="manual-keep-all">{L("All", "Tutti")}</button><button className="chip normal-case" onClick={() => setKeep(new Set())} data-testid="manual-keep-none">{L("None", "Nessuno")}</button></span></div>
          <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">{kinds.map((k) => <div key={k}><div className="eyebrow mb-1 text-amber-400/90">{NAMES[k] || k}</div>
            <ul className="space-y-1">{review.items.map((it, i) => it.kind === k && <li key={i}><label className="flex cursor-pointer items-start gap-2 rounded-md border bg-background/50 p-2 text-sm"><input type="checkbox" className="mt-1 accent-amber-500" checked={keep.has(i)} onChange={() => toggle(i)} data-testid={`manual-item-${i}`} />
              <span className="min-w-0"><b>{it.name}</b>{it.data.class ? <span className="ml-2 text-xs text-muted-foreground">({it.data.class})</span> : null}<span className="block break-words text-xs text-muted-foreground">{String(it.data.desc || it.data.traits || it.data.actions || (it.data.levels || []).map((x) => `${x.level}: ${x.name}`).join(", ") || "").slice(0, 220)}</span></span></label></li>)}</ul></div>)}</div>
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
