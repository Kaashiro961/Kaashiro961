import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { History, MapPin, Network, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DangerButton, Empty, Field, Modal, PageHead, UploadButton, VisToggle } from "@/components/common";
import { ENTITY_TYPES } from "@/data/rules";
import { fileUrl, uid, useCamp, useList, useMutate } from "@/lib/api";
import { useL } from "@/lib/i18n";

const EntitySelect = ({ value, onChange, entities, testid }) => (
  <select className="sel" value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
    <option value="">—</option>{entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
  </select>
);

export function WorldMaps() {
  const { cid } = useParams();
  const { L } = useL();
  const { data: maps = [], isLoading } = useList(cid, "maps");
  const { data: entities = [] } = useList(cid, "entities");
  const m = useMutate("maps", cid);
  const { gm } = useCamp(cid);
  const [sel, setSel] = useState(null);
  const [draft, setDraft] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [pin, setPin] = useState(null);
  const map = maps.find((x) => x.id === sel) || maps[0];
  const savePin = () => {
    const pins = map.pins.some((p) => p.id === pin.id) ? map.pins.map((p) => (p.id === pin.id ? pin : p)) : [...map.pins, pin];
    m.update.mutate({ ...map, pins }); setPin(null);
  };
  const add = gm && <Button onClick={() => setDraft({ name: "", image: "" })} data-testid="new-map-button"><Plus className="mr-1 h-4 w-4" />{L("New map", "Nuova mappa")}</Button>;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Worldbuilding", "Worldbuilding")} title={L("Maps", "Mappe")} sub={L("Upload a map and drop pins linked to your codex.", "Carica una mappa e posiziona segnaposti collegati al codex.")}>{maps.length > 0 && add}</PageHead>
      {!isLoading && !maps.length && <Empty icon={MapPin} testid="maps-empty" title={L("No maps uploaded", "Nessuna mappa caricata")} desc={L("Upload a world or region map and place your first points of interest.", "Carica una mappa del mondo o di una regione e posiziona i primi punti d'interesse.")}>{add}</Empty>}
      {map && <>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {maps.map((x) => <button key={x.id} onClick={() => setSel(x.id)} data-testid={`map-tab-${x.id}`} className={`chip normal-case ${x.id === map.id ? "chip-on" : ""}`}>{x.name}</button>)}
          {gm && <div className="ml-auto flex flex-wrap gap-2">
            <VisToggle name="maps" cid={cid} doc={map} />
            <Button size="sm" variant={placing ? "default" : "secondary"} onClick={() => setPlacing(!placing)} data-testid="place-pin-toggle"><MapPin className="mr-1 h-4 w-4" />{placing ? L("Click on the map…", "Clicca sulla mappa…") : L("Add pin", "Aggiungi segnaposto")}</Button>
            <DangerButton testid="delete-map" onConfirm={() => m.remove.mutate(map.id)}>{L("Delete map", "Elimina mappa")}</DangerButton>
          </div>}
        </div>
        <div className="panel relative overflow-hidden" data-testid="world-map">
          <img src={fileUrl(map.image)} alt={map.name} className={`block w-full select-none ${placing ? "cursor-crosshair" : ""}`} draggable={false} data-testid="world-map-image"
            onClick={(e) => { if (!placing) return; const r = e.currentTarget.getBoundingClientRect(); setPin({ id: uid(), x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, label: "", entity_id: "" }); setPlacing(false); }} />
          {map.pins.map((p) => (
            <button key={p.id} onClick={() => setPin(p)} data-testid={`pin-${p.id}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} className="group absolute -translate-x-1/2 -translate-y-full">
              <MapPin className="h-7 w-7 fill-amber-500 text-slate-950 drop-shadow transition-transform group-hover:scale-125" />
              <span className="absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/90 px-1.5 py-0.5 text-xs text-amber-100">{p.label}</span>
            </button>))}
        </div>
      </>}
      <Modal open={!!draft} onClose={() => setDraft(null)} title={L("New map", "Nuova mappa")} testid="map-dialog">
        {draft && <div className="space-y-4">
          <Field label={L("Name", "Nome")}><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} data-testid="map-name-input" /></Field>
          <div className="flex items-center gap-3">{draft.image && <img src={fileUrl(draft.image)} alt="" className="h-16 rounded border" />}<UploadButton testid="map-image-upload" onUploaded={(f) => setDraft({ ...draft, image: f.url })}>{L("Upload image", "Carica immagine")}</UploadButton></div>
          <div className="flex justify-end"><Button disabled={!draft.name.trim() || !draft.image} data-testid="map-save-button" onClick={() => m.create.mutateAsync({ ...draft, name: draft.name.trim() }).then((x) => { setSel(x.id); setDraft(null); }).catch(() => toast.error("Error"))}>{L("Save", "Salva")}</Button></div>
        </div>}
      </Modal>
      <Modal open={!!pin} onClose={() => setPin(null)} title={L("Pin", "Segnaposto")} testid="pin-dialog">
        {pin && !gm && <div className="space-y-3"><h3 className="text-xl">{pin.label || L("Pin", "Segnaposto")}</h3>{pin.entity_id && <Link className="text-sm text-amber-400 underline" to={`/c/${cid}/world/${pin.entity_id}`}>{L("Open entry", "Apri la voce")}</Link>}</div>}
        {pin && gm && <div className="space-y-4">
          <Field label={L("Label", "Etichetta")}><Input autoFocus value={pin.label} onChange={(e) => setPin({ ...pin, label: e.target.value })} data-testid="pin-label-input" /></Field>
          <Field label={L("Linked entry", "Voce collegata")}><EntitySelect value={pin.entity_id} onChange={(v) => setPin({ ...pin, entity_id: v })} entities={entities} testid="pin-entity-select" /></Field>
          {pin.entity_id && <Link className="text-sm text-amber-400 underline" to={`/c/${cid}/world/${pin.entity_id}`} data-testid="pin-open-entity">{L("Open entry", "Apri la voce")}</Link>}
          <div className="flex justify-between">
            <DangerButton testid="pin-delete" onConfirm={() => { m.update.mutate({ ...map, pins: map.pins.filter((p) => p.id !== pin.id) }); setPin(null); }}>{L("Remove", "Rimuovi")}</DangerButton>
            <Button onClick={savePin} data-testid="pin-save-button">{L("Save", "Salva")}</Button>
          </div>
        </div>}
      </Modal>
    </div>
  );
}

export function WorldTimeline() {
  const { cid } = useParams();
  const { L } = useL();
  const { data: events = [], isLoading } = useList(cid, "events");
  const { data: entities = [] } = useList(cid, "entities");
  const m = useMutate("events", cid);
  const { gm } = useCamp(cid);
  const [draft, setDraft] = useState(null);
  const sorted = [...events].sort((a, b) => a.year - b.year);
  const byId = Object.fromEntries(entities.map((e) => [e.id, e]));
  const save = () => (draft.id ? m.update.mutateAsync(draft) : m.create.mutateAsync(draft)).then(() => setDraft(null)).catch(() => toast.error(L("Could not save", "Salvataggio non riuscito")));
  const add = gm && <Button onClick={() => setDraft({ name: "", year: 0, era: "", description: "", entity_id: "" })} data-testid="new-event-button"><Plus className="mr-1 h-4 w-4" />{L("New event", "Nuovo evento")}</Button>;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHead eyebrow={L("Worldbuilding", "Worldbuilding")} title={L("Timeline", "Cronologia")} sub={L("The history of your world in order.", "La storia del tuo mondo, in ordine.")}>{events.length > 0 && add}</PageHead>
      {!isLoading && !events.length && <Empty icon={History} testid="timeline-empty" title={L("The timeline awaits its first event", "La linea temporale attende gli eventi")} desc={L("Record ancient ages or the battles of your campaign.", "Registra le ere antiche o le battaglie della campagna.")}>{add}</Empty>}
      <ol className="relative ml-4 space-y-6 border-l border-amber-500/30 pl-8" data-testid="timeline-list">
        {sorted.map((ev) => (
          <li key={ev.id} className="rise relative" data-testid={`event-${ev.id}`}>
            <span className="absolute -left-[39px] top-2 h-3.5 w-3.5 rounded-full border-2 border-amber-500 bg-background" />
            <button onClick={() => gm && setDraft(ev)} className="panel card-hover block w-full p-4 text-left" data-testid={`event-open-${ev.id}`}>
              <div className="eyebrow text-amber-500/80">{ev.year}{ev.era ? ` · ${ev.era}` : ""}{ev.hidden && <span className="chip ml-2">{L("Hidden", "Nascosto")}</span>}</div>
              <h3 className="mt-1 font-display text-lg text-amber-100">{ev.name}</h3>
              {ev.description && <p className="mt-1 text-sm text-muted-foreground">{ev.description}</p>}
              {byId[ev.entity_id] && <span className="chip mt-2 normal-case">{byId[ev.entity_id].name}</span>}
            </button>
          </li>))}
      </ol>
      <Modal open={!!draft} onClose={() => setDraft(null)} title={L("Event", "Evento")} testid="event-dialog">
        {draft && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (draft.name.trim()) save(); }}>
          <Field label={L("Title", "Titolo")}><Input autoFocus required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} data-testid="event-name-input" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={L("Year", "Anno")}><Input type="number" value={draft.year} onChange={(e) => setDraft({ ...draft, year: Number(e.target.value) || 0 })} data-testid="event-year-input" /></Field>
            <Field label={L("Era", "Era")}><Input value={draft.era} onChange={(e) => setDraft({ ...draft, era: e.target.value })} data-testid="event-era-input" /></Field>
          </div>
          <Field label={L("Description", "Descrizione")}><Textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} data-testid="event-description-input" /></Field>
          <Field label={L("Linked entry", "Voce collegata")}><EntitySelect value={draft.entity_id} onChange={(v) => setDraft({ ...draft, entity_id: v })} entities={entities} testid="event-entity-select" /></Field>
          <div className="flex justify-between">
            <div className="flex gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-500" checked={!!draft.hidden} onChange={(e) => setDraft({ ...draft, hidden: e.target.checked })} data-testid="event-hidden" />{L("Hidden from players", "Nascosto ai giocatori")}</label>{draft.id && <DangerButton testid="event-delete" onConfirm={() => { m.remove.mutate(draft.id); setDraft(null); }}>{L("Delete", "Elimina")}</DangerButton>}</div>
            <Button type="submit" data-testid="event-save-button">{L("Save", "Salva")}</Button>
          </div>
        </form>}
      </Modal>
    </div>
  );
}

const COLORS = ["#f59e0b", "#38bdf8", "#34d399", "#f472b6", "#a78bfa", "#fb7185", "#facc15", "#2dd4bf", "#fb923c", "#94a3b8", "#c084fc", "#4ade80", "#60a5fa", "#e2e8f0"];
export function WorldGraph() {
  const { cid } = useParams();
  const { L } = useL();
  const nav = useNavigate();
  const { data: entities = [], isLoading } = useList(cid, "entities");
  const [hover, setHover] = useState(null);
  const color = Object.fromEntries(ENTITY_TYPES.map(([k], i) => [k, COLORS[i % COLORS.length]]));
  const R = 260, C = 330;
  const pos = Object.fromEntries(entities.map((e, i) => { const a = (i / Math.max(entities.length, 1)) * Math.PI * 2 - Math.PI / 2; return [e.id, [C + R * Math.cos(a), C + R * Math.sin(a), a]]; }));
  const edges = entities.flatMap((e) => e.links.filter((l) => pos[l.target_id]).map((l) => ({ a: e.id, b: l.target_id, label: l.label, secret: !!l.hidden || !!e.hidden || !!entities.find((x) => x.id === l.target_id)?.hidden })));
  const used = ENTITY_TYPES.filter(([k]) => entities.some((e) => e.type === k));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Worldbuilding", "Worldbuilding")} title={L("Relationships", "Relazioni")} sub={L("Every link between your codex entries. Click a node to open it.", "Ogni collegamento tra le voci del codex. Clicca un nodo per aprirlo.")} />
      {!isLoading && !entities.length ? <Empty icon={Network} testid="graph-empty" title={L("Nothing to connect yet", "Ancora niente da collegare")} desc={L("Create codex entries and link them: the graph draws itself.", "Crea voci nel codex e collegale: il grafo si disegna da solo.")}><Button asChild><Link to={`/c/${cid}/world`}>{L("Open the codex", "Apri il codex")}</Link></Button></Empty> : (
        <div className="panel p-4">
          <div className="mb-2 flex flex-wrap gap-2">{used.map(([k, en, it]) => <span key={k} className="chip normal-case"><i className="h-2 w-2 rounded-full" style={{ background: color[k] }} />{L(en, it)}</span>)}<span className="eyebrow ml-auto" data-testid="graph-stats">{entities.length} · {edges.length} {L("links", "legami")}</span></div>
          <svg viewBox="-170 0 1000 660" className="mx-auto w-full max-w-4xl" data-testid="world-graph">
            {edges.map((ed, i) => { const [x1, y1] = pos[ed.a], [x2, y2] = pos[ed.b], on = hover === ed.a || hover === ed.b; return (
              <g key={i}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? "#f59e0b" : "#334155"} strokeWidth={on ? 2 : 1} strokeDasharray={ed.secret ? "5 5" : undefined} />
                {on && ed.label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2} fill="#fde68a" fontSize="11" textAnchor="middle">{ed.label}</text>}</g>); })}
            {entities.map((e) => { const [x, y, a] = pos[e.id], right = Math.cos(a) >= 0; return (
              <g key={e.id} className="cursor-pointer" onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)} onClick={() => nav(`/c/${cid}/world/${e.id}`)} data-testid={`graph-node-${e.id}`}>
                <circle cx={x} cy={y} r={hover === e.id ? 10 : 7} fill={color[e.type] || "#94a3b8"} fillOpacity={e.hidden ? 0.35 : 1} stroke={e.hidden ? "#94a3b8" : "#0b0f15"} strokeDasharray={e.hidden ? "3 3" : undefined} strokeWidth="2" />
                <text x={x + (right ? 14 : -14)} y={y + 4} fill={hover === e.id ? "#fde68a" : "#cbd5e1"} fontSize="12" textAnchor={right ? "start" : "end"}>{e.name.slice(0, 22)}{e.hidden ? " (nascosto)" : ""}</text>
              </g>); })}
          </svg>
        </div>)}
    </div>
  );
}
