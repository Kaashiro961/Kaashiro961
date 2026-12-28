import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { api, useCamp, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";

// Which manuals are valid in this campaign: built-in rules plus the manuals added to it.
export function ActiveBooks({ cid }) {
  const { L } = useL();
  const { camp, gm } = useCamp(cid);
  const { data: list = [] } = useList(cid, "homebrew");
  const qc = useQueryClient();
  if (!camp) return null;
  const off = camp.books_off || [], manuals = list.filter((h) => h.kind === "manual");
  if (!gm && !manuals.length) return null;
  const rows = [{ id: "core", name: camp.ruleset === "investigator" ? L("Investigator's Handbook", "Manuale dell'Investigatore") : L("5E core rules (SRD 5.2.1)", "Regole base 5E (SRD 5.2.1)"), tag: L("Built-in", "Base") },
    ...manuals.map((m) => ({ id: m.id, name: m.name, tag: L("My manual", "Mio manuale"), mode: m.data?.mode || "add", n: list.filter((h) => h.data?.manual === m.id).length }))];
  const done = () => { qc.invalidateQueries({ queryKey: ["campaigns"] }); qc.invalidateQueries({ queryKey: ["homebrew", "list", cid] }); };
  const err = (e) => toast.error(e.response?.data?.detail === "base_locked" ? L("Locked because characters already exist in this campaign", "Bloccato perché in questa campagna esistono già dei personaggi") : e.response?.status === 409 ? L("At least one manual must stay active", "Almeno un manuale deve restare attivo") : L("Could not save", "Salvataggio non riuscito"));
  const toggle = (id, on) => (rows.find((r) => r.id === id)?.mode === "add" ? api.put(`/campaigns/${cid}/books/${id}/on`, { on }) : api.put(`/campaigns/${cid}/books`, { off: on ? off.filter((x) => x !== id) : [...off, id], focus: on ? id : "" }))
    .then(done, err);
  const setMode = (id, mode) => api.put(`/campaigns/${cid}/books/${id}/mode`, { mode }).then(() => { done(); toast.success(mode === "replace" ? L("Total Conversion: base rules and other replacing manuals are off", "Conversione totale: regole base e altri manuali sostitutivi spenti") : L("Supplement: its rules join the others", "Espansione: le sue regole si aggiungono alle altre")); }, err);
  const replacing = rows.find((r) => r.mode === "replace" && !off.includes(r.id));
  return (
    <section className="panel mb-8 p-5" data-testid="active-books">
      <h2 className="text-lg text-amber-200">{L("Active manuals", "Manuali attivi")}</h2>
      <p className="mb-3 text-xs text-muted-foreground">{L("Classes, species, spells, monsters and items offered in this campaign come only from the manuals switched on. Supplement adds a manual to the others; Total Conversion hides the base rules and keeps only that manual (one at a time) plus any supplements. Characters already built keep what they have.", "Classi, specie, incantesimi, mostri e oggetti proposti in questa campagna arrivano solo dai manuali accesi. Aggiungi Regole somma il manuale agli altri; Sostituisci Regole Base nasconde le regole base e tiene solo quel manuale (uno alla volta) più eventuali espansioni. I personaggi già creati tengono ciò che hanno.")}</p>
      {replacing && <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100" data-testid="books-total-conversion">{L("Total Conversion active:", "Conversione totale attiva:")} <b>{replacing.name}</b></p>}
      <ul className="grid gap-2 sm:grid-cols-2">{rows.map((r) => (
        <li key={r.id} className="rounded-lg border bg-background/40 px-3 py-2 text-sm" data-testid={`book-${r.id}`}>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0"><span className="block truncate">{r.name}</span><span className="eyebrow">{r.tag}{r.n != null ? ` · ${r.n} ${L("entries", "contenuti")}` : ""}</span></span>
            {gm ? <Switch checked={!off.includes(r.id)} onCheckedChange={(on) => toggle(r.id, on)} data-testid={`book-switch-${r.id}`} /> : <span className={`chip ${off.includes(r.id) ? "" : "chip-on"}`}>{off.includes(r.id) ? L("Off", "Spento") : L("Active", "Attivo")}</span>}
          </div>
          {r.mode && (gm ? <div className="mt-2 grid grid-cols-2 gap-1.5" data-testid={`book-mode-${r.id}`}>{[["add", L("Add rules", "Aggiungi Regole")], ["replace", L("Replace base rules", "Sostituisci Regole Base")]].map(([v, l]) => <button key={v} type="button" onClick={() => r.mode !== v && setMode(r.id, v)} data-on={r.mode === v} className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${r.mode === v ? "border-amber-400 bg-amber-500/15 text-amber-200" : "text-muted-foreground hover:border-amber-500/40"}`} data-testid={`book-mode-${r.id}-${v}`}>{l}</button>)}</div>
            : <span className="mt-1 block text-[11px] text-muted-foreground">{r.mode === "replace" ? L("Replaces base rules", "Sostituisce le regole base") : L("Adds rules", "Aggiunge regole")}</span>)}
        </li>))}</ul>
      {false && <p className="mt-2 text-xs text-muted-foreground">{L("To add another manual, take it from your library below or upload it in Personal homebrew.", "Per aggiungere un altro manuale prendilo dalla tua libreria qui sotto o caricalo in Homebrew personale.")}</p>}
    </section>
  );
}
