import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookMarked, Cog, Lock, Moon, Mountain, Palette, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { AtmoEditor } from "@/components/AtmoEditor";
import { api, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { RULESETS } from "@/data/investigator";
import { ATMOS, atmoOf } from "@/lib/atmo";

export const useLibrary = (on = true) => {
  const { data = [] } = useQuery({ queryKey: ["my-manuals"], queryFn: () => api.get("/my/manuals"), enabled: on });
  const ready = data.filter((m) => m.status === "ready");
  return { bases: ready.filter((m) => m.mode === "replace"), supplements: ready.filter((m) => m.mode !== "replace") };
};

const Opt = ({ on, disabled, onClick, title, sub, testid }) => (
  <button type="button" disabled={disabled} onClick={onClick} data-testid={testid} data-on={on}
    className={`rounded-md border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? "border-amber-500/70 bg-amber-500/10" : "hover:border-amber-500/40"}`}>
    <div className="flex items-center gap-2 font-medium"><span className={`h-3 w-3 shrink-0 rounded-full border ${on ? "border-amber-400 bg-amber-400" : "border-muted-foreground"}`} />{title}</div>
    {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
  </button>
);

// Section A (one base ruleset) + Section B (supplements). value = { ruleset, base_manual, manuals }.
export function RulesetPicker({ value, onBase, onSupplement, locked, inCampaign, busy }) {
  const { L } = useL();
  const { bases, supplements } = useLibrary();
  const lockMsg = L("Locked because characters already exist in this campaign", "Bloccato perché in questa campagna esistono già dei personaggi");
  return (
    <div className="space-y-4" data-testid="ruleset-picker">
      <div>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{L("A \u00b7 Base ruleset", "A \u00b7 Regolamento base")}{locked && <span title={lockMsg} className="inline-flex items-center gap-1 normal-case text-muted-foreground" data-testid="ruleset-locked"><Lock className="h-3.5 w-3.5" />{lockMsg}</span>}</div>
        <div className="grid gap-2 sm:grid-cols-2" data-testid="campaign-ruleset" title={locked ? lockMsg : undefined}>
          {RULESETS.map(([k, n, d]) => <Opt key={k} on={!value.base_manual && (value.ruleset || "dnd2024") === k} disabled={locked || busy} onClick={() => onBase({ ruleset: k, manual: "" })} title={L(...n)} sub={L(...d)} testid={`ruleset-${k}`} />)}
          {bases.map((m) => <Opt key={m.id} on={value.base_manual === m.id} disabled={locked || busy} onClick={() => onBase({ ruleset: "dnd2024", manual: m.id })} title={m.name} sub={`${L("Total Conversion: replaces the base rules", "Conversione totale: sostituisce le regole base")}${ATMOS[m.theme] ? ` \u00b7 ${L(...ATMOS[m.theme].n)}` : ""}`} testid={`ruleset-manual-${m.id}`} />)}
        </div>
      </div>
      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{L("B \u00b7 Supplements & add-ons", "B \u00b7 Espansioni e supplementi")}</div>
        {supplements.length ? <div className="space-y-1" data-testid="campaign-manuals">{supplements.map((m) => (
          <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm hover:border-amber-500/40" data-testid={`supplement-${m.id}`}>
            <input type="checkbox" className="accent-amber-500" disabled={busy} checked={(value.manuals || []).includes(m.id)} onChange={(e) => onSupplement(m.id, e.target.checked)} data-testid={`supplement-check-${m.id}`} />
            <span className="min-w-0 flex-1 truncate">{m.name}</span><span className="text-xs text-muted-foreground">{m.counts ? Object.values(m.counts).reduce((a, b) => a + b, 0) : 0} {L("entries", "contenuti")}</span>
          </label>))}</div>
          : <p className="text-xs text-muted-foreground" data-testid="supplements-empty">{L("No supplements in My Manuals yet: upload one as \u201cAdd rules\u201d.", "Nessuna espansione nei Miei Manuali: caricane una come \u201cAggiungi regole\u201d.")}</p>}
        {inCampaign && <p className="mt-1 text-xs text-muted-foreground">{L("You can switch supplements on and off at any time.", "Puoi accendere e spegnere le espansioni in qualsiasi momento.")}</p>}
      </div>
    </div>
  );
}

// Campaign settings version: talks to the server directly.
export function CampaignRules({ camp, characters }) {
  const { L } = useL();
  const qc = useQueryClient();
  const { data: hb = [] } = useList(camp.id, "homebrew");
  const off = camp.books_off || [];
  const copies = hb.filter((h) => h.kind === "manual");
  const manuals = copies.filter((h) => h.data?.library && !off.includes(h.id) && h.data?.mode !== "replace").map((h) => h.data.library);
  const done = () => { qc.invalidateQueries({ queryKey: ["campaigns"] }); qc.invalidateQueries({ queryKey: ["homebrew", "list", camp.id] }); };
  const err = (e) => toast.error(e.response?.data?.detail === "base_locked" ? L("Locked because characters already exist in this campaign", "Bloccato perché in questa campagna esistono già dei personaggi") : e.response?.status === 402 ? L("Your plan does not include it", "Il tuo piano non lo include") : L("Could not save", "Salvataggio non riuscito"));
  const [busy, setBusy] = useState(false);
  const run = (p) => { setBusy(true); return p.then(done, err).finally(() => setBusy(false)); };
  const onBase = (b) => run(api.put(`/campaigns/${camp.id}/base`, b).then(() => toast.success(L("Base ruleset updated", "Regolamento base aggiornato"))));
  const onSupplement = (mid, on) => {
    const copy = copies.find((h) => h.data?.library === mid);
    run(on && !copy ? api.post(`/my/manuals/${mid}/use`, { campaign_id: camp.id }) : api.put(`/campaigns/${camp.id}/books/${copy.id}/on`, { on }));
  };
  return (
    <section className="panel mb-8 p-5" data-testid="campaign-rules">
      <h2 className="mb-3 flex items-center gap-2 text-lg"><BookMarked className="h-5 w-5" />{L("Sourcebooks & manuals", "Manuali e regolamenti")}</h2>
      <RulesetPicker value={{ ruleset: camp.ruleset, base_manual: camp.base_manual, manuals }} onBase={onBase} onSupplement={onSupplement} locked={characters > 0} busy={busy} inCampaign />
    </section>
  );
}

const ICONS = { Swords, Cog, Mountain, Moon };

// Campaign header banner: the active manual's badge, emblem and tint; the master switches the atmosphere on or off.
export function AtmoBanner({ camp, gm }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const base = camp.atmo && ATMOS[camp.atmo.theme];
  const editor = gm && <AtmoEditor key={String(edit)} camp={camp} open={edit} onClose={() => setEdit(false)} />;
  const tweak = gm && <Button size="sm" variant="outline" onClick={() => setEdit(true)} data-testid="atmo-customize"><Palette className="mr-1.5 h-4 w-4" />{L("Customise", "Personalizza")}</Button>;
  if (!base) return gm ? <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm text-muted-foreground" data-testid="atmo-banner">{L("No atmosphere: Grimvault's default look.", "Nessuna atmosfera: aspetto standard di Grimvault.")}{tweak}{editor}</div> : null;
  const on = !!atmoOf(camp), Icon = ICONS[base.icon], tint = camp.atmo.accent || base.tint;
  const flip = (v) => api.put(`/campaigns/${camp.id}/atmosphere`, { off: !v }).then(() => qc.invalidateQueries({ queryKey: ["campaigns"] }), () => toast.error(L("Could not save", "Salvataggio non riuscito")));
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border p-4" style={{ background: on ? `linear-gradient(100deg, ${tint}55, transparent 70%)` : undefined }} data-testid="atmo-banner">
      <span className="flex h-11 w-11 items-center justify-center rounded-full border" style={{ borderColor: tint, color: on ? "hsl(var(--primary))" : undefined }} data-testid="atmo-emblem"><Icon className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="eyebrow">{L("Atmosphere", "Atmosfera")} · {L(...base.n)}</div>
        {camp.atmo.name && <span className="chip chip-on mt-1 normal-case" data-testid="atmo-manual">{camp.atmo.name}</span>}
        {camp.atmo.custom && <span className="chip mt-1 ml-1 normal-case" data-testid="atmo-custom-badge">{L("Retouched by the Master", "Ritoccato dal Master")}</span>}
      </div>
      {tweak}
      {gm && <label className="flex items-center gap-2 text-sm">{on ? L("On", "Attiva") : L("Off", "Spenta")}<Switch checked={on} onCheckedChange={flip} data-testid="atmo-switch" /></label>}
      {editor}
    </div>
  );
}
