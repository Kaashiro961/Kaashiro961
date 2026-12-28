import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/common";
import { ATMOS, FONTS } from "@/lib/atmo";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

const STYLES = ["classic", "noir", "epic", "horror"];

const Color = ({ label, value, onChange, testid }) => (
  <label className="flex items-center justify-between gap-3 text-sm">{label}
    <span className="flex items-center gap-2">
      <input type="color" className="h-9 w-12 cursor-pointer rounded border bg-transparent" value={value || "#000000"} onChange={(e) => onChange(e.target.value)} data-testid={testid} />
      {value && <button type="button" className="chip normal-case" onClick={() => onChange("")} data-testid={`${testid}-clear`}>×</button>}
    </span>
  </label>
);

// Master only: pick a style for this campaign and retouch its colours and lettering; players see it at once.
export function AtmoEditor({ camp, open, onClose }) {
  const { L } = useL();
  const qc = useQueryClient();
  const a = camp.atmo || {};
  const [f, setF] = useState({ theme: a.theme || "classic", accent: a.accent || "", palette: { bg: "", panel: "", text: "", font: "", ...(a.palette || {}) } });
  const [busy, setBusy] = useState(false);
  const pal = (k) => (v) => setF((x) => ({ ...x, palette: { ...x.palette, [k]: v } }));
  const send = async (body) => {
    setBusy(true);
    try { await api.put(`/campaigns/${camp.id}/atmosphere`, body); await qc.invalidateQueries({ queryKey: ["campaigns"] }); toast.success(L("Style saved", "Stile salvato")); onClose(); }
    catch { toast.error(L("Could not save", "Salvataggio non riuscito")); }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={L("Campaign style", "Stile della campagna")} testid="atmo-editor">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">{STYLES.map((t) => (
          <button key={t} type="button" onClick={() => setF(t === f.theme ? f : { theme: t, accent: "", palette: { bg: "", panel: "", text: "", font: "" } })} data-testid={`atmo-style-${t}`}
            className={`relative h-20 overflow-hidden rounded-md border text-left transition-transform hover:-translate-y-0.5 ${f.theme === t ? "border-amber-400 ring-2 ring-amber-400/60" : ""}`}
            style={{ backgroundImage: `linear-gradient(transparent, rgba(0,0,0,.85)), url(/atmo/${t}.webp)`, backgroundSize: "cover", backgroundPosition: "center" }}>
            <span className="absolute bottom-1.5 left-2 text-xs font-semibold text-white">{L(...ATMOS[t].n)}</span>
          </button>))}
        </div>
        <Color label={L("Main colour", "Colore principale")} value={f.accent} onChange={(v) => setF({ ...f, accent: v })} testid="atmo-accent" />
        <Color label={L("Background", "Sfondo")} value={f.palette.bg} onChange={pal("bg")} testid="atmo-bg" />
        <Color label={L("Panels", "Riquadri")} value={f.palette.panel} onChange={pal("panel")} testid="atmo-panel" />
        <Color label={L("Text", "Testo")} value={f.palette.text} onChange={pal("text")} testid="atmo-text" />
        <label className="flex items-center justify-between gap-3 text-sm">{L("Lettering", "Caratteri")}
          <select className="sel h-9 w-48" value={f.palette.font} onChange={(e) => pal("font")(e.target.value)} data-testid="atmo-font">{Object.entries(FONTS).map(([k, n]) => <option key={k} value={k}>{L(...n)}</option>)}</select>
        </label>
        <p className="text-[11px] text-muted-foreground">{L("Empty colours keep the style's own. Only you can change it; every player of the campaign sees it.", "I colori vuoti restano quelli dello stile. Puoi cambiarlo solo tu; lo vedono tutti i giocatori della campagna.")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {a.custom && <Button variant="outline" disabled={busy} onClick={() => send({ reset: true })} data-testid="atmo-reset">{L("Back to the manual's style", "Torna allo stile del manuale")}</Button>}
          <Button disabled={busy} onClick={() => send({ custom: f, off: false })} data-testid="atmo-save">{L("Save", "Salva")}</Button>
        </div>
      </div>
    </Modal>
  );
}
