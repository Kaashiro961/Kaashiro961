import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CloudFog, Eraser, Eye, Hand, MousePointer2, Pencil, Ruler, Shapes, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LangSwitch } from "@/App";
import { VttCanvas } from "@/components/vtt/VttCanvas";
import { AddTokenDialog, AudioPanel, ChatPanel, DicePanel, InitiativePanel, MapPanel, SelectionPanel, Swatches } from "@/components/vtt/VttPanels";
import { DEFAULT_MAP } from "@/pages/Tabletop";
import { api, fileUrl, useDoc } from "@/lib/api";
import { useL } from "@/lib/i18n";

export default function TabletopSession() {
  const { cid, sid } = useParams();
  const { L } = useL();
  const qc = useQueryClient();
  const { data, isError } = useDoc("sessions", sid);
  const [s, setS] = useState(null);
  const [saved, setSaved] = useState(true);
  const [tool, setTool] = useState("select");
  const [opts, setOpts] = useState({ color: "#f59e0b", width: 4, shape: "circle", size: 4 });
  const [gm, setGm] = useState(true);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("initiative");
  const [adding, setAdding] = useState(false);
  const [handout, setHandout] = useState(null);
  const latest = useRef(null), timer = useRef(null);

  useEffect(() => { if (data && !latest.current) { const init = { ...data, map: { ...DEFAULT_MAP, ...data.map } }; latest.current = init; setS(init); } }, [data]);
  const flush = useCallback(() => {
    clearTimeout(timer.current); timer.current = null;
    const body = latest.current;
    return api.put(`/sessions/${sid}`, body).then(() => { qc.setQueryData(["sessions", "doc", sid], body); setSaved(true); }).catch(() => toast.error("Save failed"));
  }, [sid, qc]);
  const update = useCallback((patch) => {
    const next = { ...latest.current, ...(typeof patch === "function" ? patch(latest.current) : patch) };
    latest.current = next; setS(next); setSaved(false);
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }, [flush]);
  useEffect(() => () => { if (timer.current) flush(); qc.invalidateQueries({ queryKey: ["sessions", "list"] }); }, [flush, qc]);

  if (isError) return <p className="p-8 text-muted-foreground" data-testid="session-missing">{L("Scene not found.", "Scena non trovata.")}</p>;
  if (!s) return null;
  const tools = [["select", MousePointer2, L("Select & move", "Seleziona e sposta")], ["pan", Hand, L("Pan", "Sposta la vista")], ["measure", Ruler, L("Measure", "Misura")], ["draw", Pencil, L("Draw", "Disegna")], ["erase", Eraser, L("Erase drawing", "Cancella disegno")], ["area", Shapes, L("Spell area", "Area incantesimo")], ["fog", CloudFog, L("Fog of war", "Nebbia di guerra")]];
  const tabs = [["initiative", L("Initiative", "Iniziativa")], ["dice", L("Dice", "Dadi")], ["chat", "Chat"], ["audio", "Audio"], ["map", L("Map", "Mappa")]];

  return (
    <div className="flex h-full flex-col" data-testid="vtt-session">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
        <Link to={`/c/${cid}/tabletop`} className="text-muted-foreground hover:text-amber-400" data-testid="vtt-back" aria-label="back"><ArrowLeft className="h-4 w-4" /></Link>
        <Input className="h-8 w-56 border-transparent bg-transparent font-display text-amber-100 hover:border-input" value={s.name} onChange={(e) => e.target.value && update({ name: e.target.value })} data-testid="vtt-name" />
        <span className="eyebrow" data-testid="vtt-save-state">{saved ? L("Saved", "Salvato") : L("Saving…", "Salvataggio…")}</span>
        <div className="ml-auto flex items-center gap-2">
          {tool === "draw" && <><Swatches value={opts.color} onChange={(color) => setOpts({ ...opts, color })} testid="draw-colors" /><input type="range" min={2} max={14} value={opts.width} onChange={(e) => setOpts({ ...opts, width: Number(e.target.value) })} className="w-20 accent-amber-500" data-testid="draw-width" /></>}
          {tool === "area" && <><select className="sel h-8 w-28" value={opts.shape} onChange={(e) => setOpts({ ...opts, shape: e.target.value })} data-testid="area-shape">{[["circle", L("Sphere", "Sfera")], ["cone", L("Cone", "Cono")], ["square", L("Cube", "Cubo")], ["line", L("Line", "Linea")]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <Input type="number" min={1} max={40} className="h-8 w-16" value={opts.size} onChange={(e) => setOpts({ ...opts, size: Math.max(1, Number(e.target.value) || 1) })} data-testid="area-size" title={L("Size in squares", "Dimensione in quadretti")} /><Swatches value={opts.color} onChange={(color) => setOpts({ ...opts, color })} /></>}
          {tool === "fog" && !s.fog_enabled && <Button size="sm" onClick={() => update({ fog_enabled: true })} data-testid="fog-enable-inline">{L("Turn fog on", "Attiva la nebbia")}</Button>}
          <Button size="sm" variant={gm ? "secondary" : "default"} onClick={() => setGm(!gm)} data-testid="vtt-view-toggle"><Eye className="mr-1 h-4 w-4" />{gm ? L("DM view", "Vista DM") : L("Player view", "Vista giocatori")}</Button>
          <LangSwitch />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r py-2" data-testid="vtt-tools">
          {tools.map(([k, Icon, label]) => <button key={k} title={label} aria-label={label} onClick={() => setTool(k)} data-testid={`tool-${k}`} className={`rounded-md p-2 transition-colors ${tool === k ? "bg-amber-500 text-slate-950" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}><Icon className="h-4 w-4" /></button>)}
          <div className="my-1 h-px w-6 bg-border" />
          <button title={L("Add token", "Aggiungi segnalino")} aria-label="add token" onClick={() => setAdding(true)} data-testid="tool-add-token" className="rounded-md p-2 text-amber-400 hover:bg-accent"><UserPlus className="h-4 w-4" /></button>
        </div>
        <div className="relative min-w-0 flex-1">
          <VttCanvas s={s} update={update} tool={tool} opts={opts} gm={gm} selected={selected} setSelected={setSelected} />
          <SelectionPanel s={s} update={update} selected={selected} setSelected={setSelected} />
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-card/80 px-2 py-1 text-[11px] text-muted-foreground">{L("Middle-click or double-click to ping", "Clic con la rotellina o doppio clic per segnalare")}</div>
        </div>
        <aside className="flex w-80 shrink-0 flex-col border-l bg-card/60">
          <div className="flex border-b" data-testid="vtt-tabs">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} data-testid={`vtt-tab-${k}`} className={`flex-1 px-1 py-2.5 text-xs transition-colors ${tab === k ? "border-b-2 border-amber-500 text-amber-300" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>)}</div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {tab === "initiative" && <InitiativePanel s={s} update={update} />}
            {tab === "dice" && <DicePanel update={update} />}
            {tab === "chat" && <ChatPanel s={s} update={update} />}
            {tab === "audio" && <AudioPanel s={s} update={update} />}
            {tab === "map" && <MapPanel s={s} update={update} setHandout={setHandout} />}
          </div>
        </aside>
      </div>
      <AddTokenDialog cid={cid} open={adding} onClose={() => setAdding(false)} s={s} update={update} />
      {handout && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-8" onClick={() => setHandout(null)} data-testid="handout-overlay">
        <button className="absolute right-6 top-6 text-white" aria-label="close"><X className="h-6 w-6" /></button>
        <img src={fileUrl(handout.image)} alt={handout.name} className="max-h-full max-w-full rounded-lg border" />
      </div>}
    </div>
  );
}
