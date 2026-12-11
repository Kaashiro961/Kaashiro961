import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DangerButton, Modal, UploadButton } from "@/components/common";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

const NAMES = { monster: "Mostri", spell: "Incantesimi", class: "Classi", subclass: "Sottoclassi", species: "Specie", rule: "Regole", magic_item: "Oggetti magici", equipment: "Equipaggiamento" };
const ERR = { pdf: "Il file non è un PDF valido.", notext: "Il PDF non contiene testo leggibile (è una scansione di immagini).", credits: "I crediti IA vanno ricaricati.", failed: "Importazione non riuscita: riprova." };

// The owner's library of PDF manuals: upload once, review what the AI found, reuse in any of your campaigns.
export function ManualLibrary({ cid, gm = true, inCampaign = [], onUsed }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [review, setReview] = useState(null);
  const [keep, setKeep] = useState(new Set());
  const { data: list = [] } = useQuery({ queryKey: ["my-manuals"], queryFn: () => api.get("/my/manuals"), refetchInterval: (q) => ((q.state.data || []).some((m) => m.status === "running") ? 4000 : false) });
  const { data: use0 } = useQuery({ queryKey: ["my-manuals", "usage", list.length], queryFn: () => api.get("/my/manuals-usage") });
  const mb = (n) => `${Math.round((n || 0) / 1048576)} MB`;
  const full = use0 && ((use0.max_count != null && use0.count >= use0.max_count) || use0.used >= use0.limit);
  const reload = () => qc.invalidateQueries({ queryKey: ["my-manuals"] });
  const fail = (e) => { const c = e.response?.data?.detail; if (e.response?.status !== 402) toast.error(c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : typeof c === "string" ? c : L("It did not work", "Operazione non riuscita")); };
  const start = (f, file) => (use0 && file.size > use0.max_file ? toast.error(`${L("Your plan allows files up to", "Il tuo piano ammette file fino a")} ${mb(use0.max_file)}`) : null) || api.post("/my/manuals", { file: f.url, name: name.trim() || "Manuale", campaign_id: cid || "" }).then(() => { setName(""); reload(); toast.success(L("Reading the manual: it continues by itself.", "Sto leggendo il manuale: continua da solo.")); }, fail);
  const open = (m) => api.get(`/my/manuals/${m.id}`).then((full) => { setReview(full); setKeep(new Set(full.items.map((_, i) => i))); }, fail);
  const confirm = () => api.post(`/my/manuals/${review.id}/keep`, { keep: [...keep] }).then(() => { setReview(null); reload(); toast.success(L("Manual saved in your library", "Manuale salvato nella tua libreria")); }, fail);
  const use = (m) => api.post(`/my/manuals/${m.id}/use`, { campaign_id: cid }).then((r) => { toast.success(`${r.added} ${L("entries added to the campaign", "contenuti aggiunti alla campagna")}`); onUsed?.(); }, fail);
  const toggle = (i) => setKeep((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const kinds = review ? [...new Set(review.items.map((x) => x.kind))] : [];
  if (!gm) return null;
  return (
    <section className="panel mb-8 space-y-3 p-4" data-testid="manual-library">
      <h2 className="font-display text-lg text-amber-200">{L("Your PDF manuals", "I tuoi manuali in PDF")}</h2>
      <p className="text-sm text-muted-foreground">{L("Upload a PDF (up to 100 MB): the AI reads it, you choose what to keep, then you can use it in every campaign you run without uploading it again. 1 AI credit per manual; about the first 300,000 characters are read. Only upload manuals you own or have the right to use.", "Carica un PDF (fino a 100 MB): l'IA lo legge, tu scegli cosa tenere, poi lo usi in ogni campagna in cui sei master senza ricaricarlo. 1 credito IA per manuale; vengono letti circa i primi 300.000 caratteri. Carica solo manuali tuoi o che hai il diritto di usare.")}</p>
      {use0 && <div data-testid="manual-usage"><div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span data-testid="manual-usage-text">{mb(use0.used)} / {mb(use0.limit)} {L("used", "utilizzati")} · {use0.count}{use0.max_count != null ? `/${use0.max_count}` : ""} {L("manuals", "manuali")} · {L("max", "max")} {mb(use0.max_file)} {L("per file", "per file")}</span>{use0.tier !== "pro" && <a href="/piano" className="text-amber-300 underline" data-testid="manual-upgrade">{L("More space: upgrade", "Più spazio: cambia piano")}</a>}</div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className={`h-full ${full ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${Math.min(100, (use0.used / use0.limit) * 100)}%` }} /></div>
        {full && <p className="mt-1 text-xs text-red-300" data-testid="manual-full">{L("Limit of your plan reached: upgrade to upload more manuals.", "Limite del tuo piano raggiunto: cambia piano per caricare altri manuali.")}</p>}</div>}
      <div className={`flex flex-wrap items-center gap-2 ${full ? "pointer-events-none opacity-50" : ""}`}><Input className="h-9 max-w-xs" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={L("Name of the manual", "Nome del manuale")} data-testid="manual-name" />
        <UploadButton big accept="application/pdf" variant="default" onUploaded={start} testid="manual-upload">{L("Upload PDF manual", "Carica manuale PDF")}</UploadButton></div>
      {list.length > 0 && <ul className="space-y-2" data-testid="manual-list">{list.map((m) => { const n = Object.values(m.counts || {}).reduce((a, b) => a + b, 0), here = inCampaign.includes(m.id); return (
        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background/50 p-3 text-sm" data-testid={`manual-${m.id}`}>
          <span className="min-w-0"><b className="break-words">{m.name}</b>
            <span className="block text-xs text-muted-foreground" data-testid={`manual-status-${m.id}`}>{m.status === "running" ? `${L("Reading…", "Lettura in corso…")} ${m.total ? `${m.done}/${m.total}` : ""}` : m.status === "error" ? ERR[m.error] || ERR.failed : `${n} ${L("entries", "contenuti")}${m.status === "review" ? ` · ${L("to review", "da rivedere")}` : ""}${m.cut ? ` · ${L("only the first part was read", "letta solo la prima parte")}` : ""}`}</span></span>
          <span className="flex flex-wrap gap-2">
            {(m.status === "review" || m.status === "ready") && <Button size="sm" variant={m.status === "review" ? "default" : "secondary"} onClick={() => open(m)} data-testid={`manual-review-${m.id}`}>{m.status === "review" ? L("Choose what to keep", "Scegli cosa tenere") : L("Contents", "Contenuti")}</Button>}
            {cid && m.status === "ready" && <Button size="sm" disabled={here} onClick={() => use(m)} data-testid={`manual-use-${m.id}`}>{here ? L("Already in this campaign", "Già in questa campagna") : L("Add to this campaign", "Aggiungi a questa campagna")}</Button>}
            {m.status !== "running" && <DangerButton onConfirm={() => api.del(`/my/manuals/${m.id}`).then(reload, fail)} testid={`manual-delete-${m.id}`}>{L("Delete", "Elimina")}</DangerButton>}
          </span>
        </li>); })}</ul>}
      {!cid && list.some((m) => m.status === "ready") && <p className="text-xs text-muted-foreground">{L("To play a manual, open the Homebrew page of a campaign you run and press \"Add to this campaign\".", "Per giocare un manuale apri la pagina Homebrew di una campagna in cui sei master e premi \"Aggiungi a questa campagna\".")}</p>}
      <Modal open={!!review} onClose={() => setReview(null)} title={review ? `${review.name}: ${L("what the AI found", "cosa ha trovato l'IA")}` : ""} wide testid="manual-review-dialog">
        {review && <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span data-testid="manual-keep-count">{keep.size}/{review.items.length} {L("selected", "selezionati")}</span>
            <span className="flex gap-2"><button className="chip normal-case" onClick={() => setKeep(new Set(review.items.map((_, i) => i)))} data-testid="manual-keep-all">{L("All", "Tutti")}</button><button className="chip normal-case" onClick={() => setKeep(new Set())} data-testid="manual-keep-none">{L("None", "Nessuno")}</button></span></div>
          {!review.items.length && <p className="text-sm text-muted-foreground">{L("Nothing was found in this manual.", "In questo manuale non è stato trovato nulla.")}</p>}
          <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">{kinds.map((k) => <div key={k}><div className="eyebrow mb-1 text-amber-400/90">{NAMES[k] || k}</div>
            <ul className="space-y-1">{review.items.map((it, i) => it.kind === k && <li key={i}><label className="flex cursor-pointer items-start gap-2 rounded-md border bg-background/50 p-2 text-sm"><input type="checkbox" className="mt-1 accent-amber-500" checked={keep.has(i)} onChange={() => toggle(i)} data-testid={`manual-item-${i}`} />
              <span className="min-w-0"><b>{it.name}</b>{it.data.class ? <span className="ml-2 text-xs text-muted-foreground">({it.data.class})</span> : null}<span className="block break-words text-xs text-muted-foreground">{String(it.data.desc || it.data.traits || it.data.actions || (it.data.levels || []).map((x) => `${x.level}: ${x.name}`).join(", ") || "").slice(0, 220)}</span></span></label></li>)}</ul></div>)}</div>
          <div className="flex justify-end"><Button onClick={confirm} data-testid="manual-keep-save">{L("Keep the selected ones", "Tieni i selezionati")}</Button></div>
        </div>}
      </Modal>
    </section>
  );
}
