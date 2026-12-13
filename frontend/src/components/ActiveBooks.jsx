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
    ...manuals.map((m) => ({ id: m.id, name: m.name, tag: L("My manual", "Mio manuale"), n: list.filter((h) => h.data?.manual === m.id).length }))];
  const toggle = (id, on) => api.put(`/campaigns/${cid}/books`, { off: on ? off.filter((x) => x !== id) : [...off, id] })
    .then(() => qc.invalidateQueries({ queryKey: ["campaigns"] }), (e) => toast.error(e.response?.status === 409 ? L("At least one manual must stay active", "Almeno un manuale deve restare attivo") : L("Could not save", "Salvataggio non riuscito")));
  return (
    <section className="panel mb-8 p-5" data-testid="active-books">
      <h2 className="text-lg text-amber-200">{L("Active manuals", "Manuali attivi")}</h2>
      <p className="mb-3 text-xs text-muted-foreground">{L("Classes, species, spells, monsters and items offered in this campaign come only from the manuals switched on. Characters already built keep what they have.", "Classi, specie, incantesimi, mostri e oggetti proposti in questa campagna arrivano solo dai manuali accesi. I personaggi già creati tengono ciò che hanno.")}</p>
      <ul className="grid gap-2 sm:grid-cols-2">{rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border bg-background/40 px-3 py-2 text-sm" data-testid={`book-${r.id}`}>
          <span className="min-w-0"><span className="block truncate">{r.name}</span><span className="eyebrow">{r.tag}{r.n != null ? ` · ${r.n} ${L("entries", "contenuti")}` : ""}</span></span>
          {gm ? <Switch checked={!off.includes(r.id)} onCheckedChange={(on) => toggle(r.id, on)} data-testid={`book-switch-${r.id}`} /> : <span className={`chip ${off.includes(r.id) ? "" : "chip-on"}`}>{off.includes(r.id) ? L("Off", "Spento") : L("Active", "Attivo")}</span>}
        </li>))}</ul>
      {false && <p className="mt-2 text-xs text-muted-foreground">{L("To add another manual, take it from your library below or upload it in Personal homebrew.", "Per aggiungere un altro manuale prendilo dalla tua libreria qui sotto o caricalo in Homebrew personale.")}</p>}
    </section>
  );
}
