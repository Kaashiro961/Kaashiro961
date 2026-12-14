import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileUp, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal, UploadButton } from "@/components/common";
import { api, fileUrl } from "@/lib/api";
import { useL } from "@/lib/i18n";

const download = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); };
const TYPE = { npc: ["NPC", "PNG"], location: ["Place", "Luogo"], settlement: ["Settlement", "Insediamento"], country: ["Country", "Nazione"], organization: ["Organization", "Organizzazione"], deity: ["Deity", "Divinità"], religion: ["Religion", "Religione"], species: ["People", "Popolo"], item: ["Item", "Oggetto"], note: ["Note", "Nota"] };
const ERR = { pdf: ["The file is not a valid PDF.", "Il file non è un PDF valido."], notext: ["The PDF has no readable text (it is a scan).", "Il PDF non contiene testo leggibile (è una scansione)."], credits: ["The app's AI credits need a top-up.", "I crediti IA dell'app vanno ricaricati."], failed: ["The AI could not read it: try again.", "Lettura IA non riuscita: riprova."] };

// One clear "Export": a PDF to read, or a full backup to import again.
export function ExportButton({ cid, name }) {
  const { L } = useL();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const run = async (kind) => {
    setBusy(kind);
    const file = (name || "campagna").replace(/[^\w\- ]+/g, "").trim() || "campagna";
    try {
      if (kind === "pdf") download(await api.blob(`/campaigns/${cid}/export.pdf`), `${file}.pdf`);
      else download(new Blob([JSON.stringify(await api.get(`/campaigns/${cid}/export`))], { type: "application/json" }), `${file}-backup.json`);
      toast.success(L("Downloaded", "Scaricato")); setOpen(false);
    } catch (e) { if (e.response?.status !== 402) toast.error(L("Export failed", "Esportazione non riuscita")); }
    setBusy("");
  };
  return (
    <>
      <button className="chip normal-case hover:text-amber-300" onClick={() => setOpen(true)} data-testid="export-open"><Download className="mr-1 inline h-3.5 w-3.5" />{L("Export campaign", "Esporta campagna")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={L("Export campaign", "Esporta campagna")} testid="export-dialog">
        <div className="grid gap-3 sm:grid-cols-2">
          <button disabled={!!busy} onClick={() => run("pdf")} className="rounded-md border p-4 text-left transition-colors hover:border-amber-500/60 disabled:opacity-50" data-testid="export-pdf">
            <div className="font-medium text-amber-100">{busy === "pdf" ? L("Preparing…", "Preparo…") : L("PDF to read", "PDF da leggere")}</div>
            <p className="mt-1 text-xs text-muted-foreground">{L("Cover, contents, characters, World Codex, timeline, identikits and clue board. To read or print: it cannot be imported back.", "Copertina, indice, personaggi, Codex del mondo, cronologia, identikit e bacheca indizi. Da leggere o stampare: non si può reimportare.")}</p>
          </button>
          <button disabled={!!busy} onClick={() => run("json")} className="rounded-md border p-4 text-left transition-colors hover:border-amber-500/60 disabled:opacity-50" data-testid="export-json">
            <div className="font-medium text-amber-100">{busy === "json" ? L("Preparing…", "Preparo…") : L("Full backup", "Backup completo")}</div>
            <p className="mt-1 text-xs text-muted-foreground">{L("Everything in one file (characters, Codex, maps, timeline, scenes, homebrew, board). Import it from the home page to recreate the campaign.", "Tutto in un file (personaggi, Codex, mappe, cronologia, scene, homebrew, bacheca). Importalo dalla pagina iniziale per ricreare la campagna.")}</p>
          </button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{L("Export is part of the Master plan.", "L'esportazione fa parte del piano Master.")}</p>
      </Modal>
    </>
  );
}

// The master's own campaign PDF read by the AI into Codex entries and timeline events (all hidden until he reveals them).
export function StoryImport({ cid }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [keep, setKeep] = useState(null);
  const [open, setOpen] = useState(false);
  const { data: job } = useQuery({ queryKey: ["story-import", cid], queryFn: () => api.get(`/campaigns/${cid}/story-import`), refetchInterval: (x) => (x.state.data?.status === "running" ? 3000 : false) });
  const reload = () => qc.invalidateQueries({ queryKey: ["story-import", cid] });
  const fail = (e) => { const c = e.response?.data?.detail; if (e.response?.status !== 402) toast.error(c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : typeof c === "string" ? c : L("It did not work", "Operazione non riuscita")); };
  const start = (f, file) => api.post(`/campaigns/${cid}/story-import`, { file: f.url, name: file.name.slice(0, 200) }).then(() => { reload(); toast.success(L("Reading started", "Lettura avviata")); }, fail);
  const items = job?.items || [], sel = keep || new Set(items.map((_, i) => i));
  const toggle = (i) => { const n = new Set(sel); if (n.has(i)) n.delete(i); else n.add(i); setKeep(n); };
  const confirm = () => api.post(`/campaigns/${cid}/story-import/keep`, { keep: [...sel] }).then((r) => { setOpen(false); setKeep(null); reload(); ["entities", "events", "maps"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); toast.success(`${r.entities} ${L("Codex entries and", "voci del Codex e")} ${r.events} ${L("events added (hidden from players)", "eventi aggiunti (nascosti ai giocatori)")}${r.maps ? ` · ${r.maps} ${L("maps", "mappe")}` : ""}`); }, fail);
  return (
    <>
      {job?.status === "running" ? <span className="chip chip-on normal-case" data-testid="story-import-progress">{L("The AI is reading the PDF…", "L'IA sta leggendo il PDF…")} {job.total ? `${job.done}/${job.total}` : ""}</span>
        : job?.status === "review" && items.length ? <button className="chip chip-on normal-case" onClick={() => setOpen(true)} data-testid="story-import-review">{items.length} {L("elements found: choose what to keep", "elementi trovati: scegli cosa tenere")}</button>
          : <UploadButton big accept="application/pdf" onUploaded={start} testid="story-import-upload"><FileUp className="mr-1 inline h-3.5 w-3.5" />{L("Import from PDF (AI, 1 credit)", "Importa da PDF (IA, 1 credito)")}</UploadButton>}
      {job?.error && job.status !== "running" && !items.length && <span className="text-xs text-red-300" data-testid="story-import-error">{L(...(ERR[job.error] || ERR.failed))}</span>}
      <Modal open={open} onClose={() => setOpen(false)} title={L("What the AI found in your PDF", "Cosa ha trovato l'IA nel tuo PDF")} wide testid="story-import-dialog">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm"><span data-testid="story-keep-count">{sel.size}/{items.length} {L("selected", "selezionati")}</span>
          <span className="flex gap-2"><button className="chip normal-case" onClick={() => setKeep(new Set(items.map((_, i) => i)))}>{L("All", "Tutti")}</button><button className="chip normal-case" onClick={() => setKeep(new Set())}>{L("None", "Nessuno")}</button></span></div>
        <ul className="max-h-[55vh] space-y-1 overflow-y-auto pr-1">{items.map((it, i) => (
          <li key={i}><label className="flex cursor-pointer items-start gap-2 rounded-md border bg-background/50 p-2 text-sm"><input type="checkbox" className="mt-1 accent-amber-500" checked={sel.has(i)} onChange={() => toggle(i)} data-testid={`story-item-${i}`} />
            {it.kind === "map" && <img src={fileUrl(it.image)} alt="" className="h-16 w-24 shrink-0 rounded border object-cover" />}
            <span className="min-w-0"><span className="chip mr-2">{it.kind === "map" ? L("Map / picture", "Mappa / immagine") : it.kind === "event" ? L("Event", "Evento") : L(...(TYPE[it.type] || TYPE.note))}</span><b>{it.name}</b>{it.kind === "event" && it.year ? <span className="ml-2 text-xs text-muted-foreground">{it.year} {it.era}</span> : null}
              <span className="block break-words text-xs text-muted-foreground">{String(it.summary || it.description || it.content || "").slice(0, 240)}</span></span></label></li>))}</ul>
        <p className="mt-2 text-xs text-muted-foreground">{L("Entries and events are added hidden from the players. The large pictures of the PDF are offered as maps: keep only the real maps (they go in the Maps section, visible to players who can open it).", "Voci ed eventi vengono aggiunti nascosti ai giocatori. Le immagini grandi del PDF sono proposte come mappe: tieni solo le mappe vere (vanno nella sezione Mappe, visibile ai giocatori che possono aprirla).")}</p>
        <div className="mt-3 flex justify-end"><Button onClick={confirm} data-testid="story-keep-save">{L("Add the selected ones", "Aggiungi i selezionati")}</Button></div>
      </Modal>
    </>
  );
}

// Home page: a new campaign from a Grimvault backup, or from the master's own PDF.
export function ImportCampaign() {
  const { L } = useL();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fail = (e) => { setBusy(false); const c = e?.response?.data?.detail; if (e?.response?.status !== 402) toast.error(typeof c === "string" && c !== "ai_credits" ? c : c === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : L("Import failed", "Importazione non riuscita")); };
  const backup = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return toast.error(L("The backup is over 25 MB", "Il backup supera i 25 MB"));
    setBusy(true);
    let data;
    try { data = JSON.parse(await file.text()); } catch { setBusy(false); return toast.error(L("This file is not a Grimvault backup", "Questo file non è un backup di Grimvault")); }
    api.post("/campaigns/import", { backup: data }).then((r) => { qc.invalidateQueries({ queryKey: ["campaigns"] }); toast.success(`${r.name}: ${L("campaign recreated", "campagna ricreata")}`); nav(`/c/${r.id}`); }, fail);
  };
  const pdf = async (f, file) => {
    setBusy(true);
    try {
      const camp = await api.post("/campaigns", { name: file.name.replace(/\.pdf$/i, "").slice(0, 120) || "Campagna importata" });
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      await api.post(`/campaigns/${camp.id}/story-import`, { file: f.url, name: file.name.slice(0, 200) }).catch(fail);
      nav(`/c/${camp.id}`);
    } catch (e) { fail(e); }
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} data-testid="import-campaign-button"><Upload className="mr-1 h-4 w-4" />{L("Import campaign", "Importa campagna")}</Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={L("Import a campaign", "Importa una campagna")} testid="import-campaign-dialog">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border p-4">
            <div className="font-medium text-amber-100">{L("From a Grimvault backup", "Da un backup di Grimvault")}</div>
            <p className="mb-3 mt-1 text-xs text-muted-foreground">{L("The .json file made with Export → Full backup. The campaign comes back identical, as a new one, without players.", "Il file .json creato con Esporta → Backup completo. La campagna torna identica, come nuova campagna, senza giocatori.")}</p>
            <label className={`chip chip-on cursor-pointer normal-case ${busy ? "pointer-events-none opacity-50" : ""}`}>{busy ? "…" : L("Choose the backup file", "Scegli il file di backup")}<input type="file" accept="application/json,.json" className="hidden" onChange={backup} data-testid="import-backup-input" /></label>
          </div>
          <div className="rounded-md border p-4">
            <div className="font-medium text-amber-100">{L("From your PDF (AI)", "Dal tuo PDF (IA)")}</div>
            <p className="mb-3 mt-1 text-xs text-muted-foreground">{L("Upload the PDF of a campaign or adventure you wrote: a new campaign is created and the AI extracts places, characters, factions, events and the large pictures (maps) for you to review. 1 AI credit; about the first 300,000 characters are read.", "Carica il PDF di una campagna o avventura scritta da te: viene creata una nuova campagna e l'IA ne ricava luoghi, personaggi, fazioni, eventi e le immagini grandi (mappe) che poi rivedi. 1 credito IA; vengono letti circa i primi 300.000 caratteri.")}</p>
            <UploadButton big accept="application/pdf" variant="default" onUploaded={pdf} testid="import-pdf-upload">{L("Upload the PDF", "Carica il PDF")}</UploadButton>
          </div>
        </div>
      </Modal>
    </>
  );
}
