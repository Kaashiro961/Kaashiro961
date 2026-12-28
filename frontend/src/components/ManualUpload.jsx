import { useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/common";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { ATMOS, THEMES } from "@/lib/atmo";

const ACCEPT = ".pdf,.md,.markdown,.txt,.json,application/pdf,text/markdown,text/plain,application/json";
const CATS = ["Regolamento", "Ambientazione", "Avventura", "Homebrew"];

// One step: title, atmosphere, type and file; the manual is read in the background straight into the library.
export function ManualUpload({ open, onClose, onDone, maxFile, tier }) {
  const { L } = useL();
  const [f, setF] = useState({ name: "", theme: "", accent: "", mode: "", category: CATS[0], description: "" });
  const [file, setFile] = useState(null), [pct, setPct] = useState(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const go = async () => {
    if (maxFile && file.size > maxFile) { toast.error(L("This file is larger than your plan allows", "Il file supera il limite del tuo piano")); return; }
    setPct(0);
    try {
      const up = file.size > 20 * 1048576 ? await api.uploadBig(file, setPct) : await api.upload(file);
      const r = await api.post("/my/manuals", { file: up.url, ...f, theme: f.theme === "auto" ? "" : f.theme, name: f.name.trim() || file.name.replace(/\.(pdf|md|markdown|txt|json)$/i, "").slice(0, 120) });
      if (f.theme === "auto") api.post(`/my/manuals/${r.id}/style`).then(() => { toast.success(L("Style taken from the manual", "Stile preso dal manuale")); onDone(); }, () => toast.error(L("Could not read the manual's style", "Non sono riuscito a leggere lo stile del manuale")));
      toast.success(/\.json$/i.test(file.name) ? L("Manual saved and ready", "Manuale salvato e pronto") : tier === "free" ? L("Manual saved (AI reading needs Adventurer or Master)", "Manuale salvato (la lettura IA richiede Adventurer o Master)") : L("Manual saved: the AI is reading it in the background", "Manuale salvato: l'IA lo sta leggendo in background"));
      setF({ name: "", theme: "", accent: "", mode: "", category: CATS[0], description: "" }); setFile(null); onDone(); onClose();
    } catch (e) {
      const c = e.response?.data?.detail;
      toast.error(c === "plan_manuals" ? L("Limit of your plan reached", "Limite del tuo piano raggiunto") : c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : typeof c === "string" ? c : L("Upload failed", "Caricamento non riuscito"));
    }
    setPct(null);
  };
  const types = [["replace", L("Base ruleset / Total Conversion", "Regolamento base / Sovrascrivi manuale base"), L("A standalone system that replaces the core rules (e.g. a Middle-earth 5E).", "Un sistema completo che sostituisce le regole base (es. una 5E della Terra di Mezzo).")],
    ["add", L("Supplement / Add-on", "Espansione / Aggiungi regole"), L("Adds classes, subclasses, items or rules on top of a base ruleset.", "Aggiunge classi, sottoclassi, oggetti o regole a un regolamento base.")]];
  return (
    <Modal open={open} onClose={onClose} title={L("Upload a manual", "Carica un manuale")} testid="manual-upload-dialog">
      <div className="space-y-3">
        <Input value={f.name} maxLength={120} onChange={(e) => set("name")(e.target.value)} placeholder={L("Manual title", "Titolo del manuale")} data-testid="manual-name" />
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <select className="sel h-9" value={f.theme} onChange={(e) => set("theme")(e.target.value)} data-testid="manual-theme">
            {THEMES.map((t) => <option key={t} value={t}>{t ? L(...ATMOS[t].n) : L("No atmosphere (Grimvault default)", "Nessuna atmosfera (stile Grimvault)")}</option>)}
            {tier !== "free" && /\.pdf$/i.test(file?.name || "") && <option value="auto">{L("From the manual (AI looks at its pages)", "Dal manuale (l'IA ne guarda le pagine)")}</option>}
          </select>
          <label className="flex items-center gap-1 text-xs text-muted-foreground" title={L("Custom accent colour", "Colore d'accento personalizzato")}>
            <input type="color" className="h-9 w-10 cursor-pointer rounded border bg-transparent" value={f.accent || "#c9a45a"} disabled={!f.theme || f.theme === "auto"} onChange={(e) => set("accent")(e.target.value)} data-testid="manual-accent" />
            {f.accent && <button type="button" className="underline" onClick={() => set("accent")("")} data-testid="manual-accent-reset">{L("reset", "togli")}</button>}
          </label>
        </div>
        <div className="text-xs font-semibold text-amber-200">{L("Manual type (required)", "Tipo di manuale (obbligatorio)")}</div>
        <div className="grid gap-2 sm:grid-cols-2" data-testid="manual-mode">{types.map(([v, t, d]) => (
          <button key={v} type="button" onClick={() => set("mode")(v)} data-on={f.mode === v} className={`rounded-md border p-2 text-left transition-colors ${f.mode === v ? "border-amber-400 bg-amber-500/10" : "hover:border-amber-500/40"}`} data-testid={`manual-mode-${v}`}><b className="block text-xs text-amber-200">{t}</b><span className="text-[11px] text-muted-foreground">{d}</span></button>))}</div>
        <div className="grid grid-cols-2 gap-2">
          <select className="sel h-9" value={f.category} onChange={(e) => set("category")(e.target.value)} data-testid="manual-category">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
          <Input className="h-9" value={f.description} maxLength={500} onChange={(e) => set("description")(e.target.value)} placeholder={L("Short description", "Breve descrizione")} data-testid="manual-description" />
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-3 text-sm hover:border-amber-500/50" data-testid="manual-file-label">
          <Upload className="h-4 w-4" /><span className="truncate">{file ? file.name : L("Choose PDF, Markdown, TXT or JSON", "Scegli PDF, Markdown, TXT o JSON")}</span>
          <input type="file" accept={ACCEPT} className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} data-testid="manual-file" />
        </label>
        <p className="text-[11px] text-muted-foreground">{tier === "free" ? L("On the free plan the manual is stored to read; reading its rules with AI needs the Adventurer or Master plan.", "Con il piano gratuito il manuale viene salvato da leggere; estrarne le regole con l'IA richiede il piano Adventurer o Master.") : L("PDF, Markdown and TXT are read by the AI in the background (1 credit); JSON is read at once. You can fix the contents later from Contents.", "PDF, Markdown e TXT li legge l'IA in background (1 credito); il JSON \u00e8 letto subito. Puoi correggere i contenuti dopo, da Contenuti.")}</p>
        <div className="flex items-center justify-end gap-3">
          {pct !== null && <span className="text-xs text-muted-foreground" data-testid="manual-upload-progress">{pct ? `${pct}%` : L("Uploading\u2026", "Caricamento\u2026")}</span>}
          <Button disabled={!file || !f.mode || pct !== null} onClick={go} data-testid="manual-upload-save">{L("Upload & save", "Carica e salva")}</Button>
        </div>
      </div>
    </Modal>
  );
}
