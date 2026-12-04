import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CloudFog, Eraser, Eye, Hand, MousePointer2, Pencil, Ruler, Shapes, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LangSwitch } from "@/App";
import { DiceStyle } from "@/components/DiceStyle";
import { replayRoll } from "@/lib/dice3d";
import { VttCanvas } from "@/components/vtt/VttCanvas";
import { AddTokenDialog, AudioPanel, ChatPanel, DicePanel, InitiativePanel, MapPanel, SelectionPanel, Swatches } from "@/components/vtt/VttPanels";
import { DEFAULT_MAP } from "@/pages/Tabletop";
import { api, fileUrl, useCamp, useDoc, useList } from "@/lib/api";
import { useCompendium } from "@/lib/compendium";
import { useL } from "@/lib/i18n";

function spellArea(desc) {
  const d = Array.isArray(desc) ? desc[0] : desc || "";
  const hit = (re) => { const m = d.match(re); return m ? Math.max(1, Math.round(Number(m[1]) / 5)) : 0; };
  const tries = [["circle", /(\d+)-foot-radius[^.]{0,40}?(?:sphere|cylinder|circle)/i], ["cone", /(\d+)-foot cone/i], ["square", /(\d+)-foot cube/i], ["line", /line (\d+) feet long/i], ["circle", /(\d+)-foot emanation/i], ["circle", /(\d+)-foot-radius/i]];
  for (const [shape, re] of tries) { const size = hit(re); if (size) return { shape, size }; }
  return null;
}

export default function TabletopSession() {
  const { cid, sid } = useParams();
  const { L, lang } = useL();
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
  const latest = useRef(null), timer = useRef(null), seen = useRef(0), hold = useRef(0), castDone = useRef(false);
  const { camp, me, gm: master } = useCamp(cid);
  const player = !!camp && !master;
  const { data: characters = [] } = useList(cid, "characters");
  const comp = useCompendium(cid);
  const [params, setParams] = useSearchParams();
  const [banner, setBanner] = useState("");
  const [dismissed, setDismissed] = useState("");
  const mine = new Set(characters.filter((c) => c.owner_id === me?.user_id).map((c) => c.id));

  useEffect(() => { if (data && !latest.current) { const init = { ...data, inbox: {}, map: { ...DEFAULT_MAP, ...data.map } }; seen.current = data.inbox_seen || 0; latest.current = init; setS(init); } }, [data]);
  useEffect(() => { if (player) { setGm(false); setTool("select"); } }, [player]);
  const flush = useCallback(() => {
    clearTimeout(timer.current); timer.current = null;
    const body = latest.current;
    if (!master) return Promise.resolve();
    return api.put(`/sessions/${sid}`, body).then(() => { qc.setQueryData(["sessions", "doc", sid], body); setSaved(true); }).catch(() => toast.error("Save failed"));
  }, [sid, qc, master]);
  const update = useCallback((patch) => {
    if (!master) {
      const cur = latest.current, p = typeof patch === "function" ? patch(cur) : patch;
      const moved = p.tokens?.find((t) => { const o = cur.tokens.find((x) => x.id === t.id); return o && (o.x !== t.x || o.y !== t.y); });
      const msg = p.chat && p.chat.length > cur.chat.length ? p.chat[p.chat.length - 1] : null;
      if (!moved && !msg) return;
      hold.current = Date.now() + 1500;
      const local = { ...cur, ...(moved ? { tokens: p.tokens } : {}), ...(msg ? { chat: p.chat } : {}) };
      latest.current = local; setS(local);
      if (moved) api.post(`/sessions/${sid}/move`, { token_id: moved.id, x: moved.x, y: moved.y }).catch(() => toast.error("Move not allowed"));
      if (msg) api.post(`/sessions/${sid}/chat`, { text: msg.text, roll: msg.roll }).catch(() => {});
      return;
    }
    const next = { ...latest.current, ...(typeof patch === "function" ? patch(latest.current) : patch) };
    latest.current = next; setS(next); setSaved(false);
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }, [flush, master, sid]);
  useEffect(() => {
    if (!camp) return undefined;
    const iv = setInterval(async () => {
      const d = await api.get(`/sessions/${sid}`).catch(() => null);
      if (!d || !latest.current) return;
      if (!master) { if (Date.now() > hold.current) { const next = { ...d, map: { ...DEFAULT_MAP, ...d.map } }; latest.current = next; setS(next); } return; }
      const fresh = (o) => Object.entries(o || {}).filter(([, v]) => v.ts > seen.current);
      const moves = fresh(d.inbox?.moves), chats = fresh(d.inbox?.chat).map(([, v]) => v).sort((a, b) => a.ts - b.ts);
      if (!moves.length && !chats.length) return;
      seen.current = Math.max(...moves.map(([, v]) => v.ts), ...chats.map((v) => v.ts));
      update((p) => ({ inbox_seen: seen.current, tokens: p.tokens.map((t) => { const mv = moves.find(([id]) => id === t.id); return mv ? { ...t, x: mv[1].x, y: mv[1].y } : t; }), chat: [...p.chat, ...chats.filter((c) => !p.chat.some((x) => x.id === c.id))].slice(-200) }));
    }, 2500);
    return () => clearInterval(iv);
  }, [camp, master, sid, update]);
  useEffect(() => {
    const cast = params.get("cast");
    if (!cast || castDone.current || !s || !camp) return;
    const spell = comp.spells.find((x) => x.id === cast);
    if (!spell) return;
    castDone.current = true;
    const area = spellArea(spell.desc), name = spell.n[lang === "it" ? 1 : 0];
    if (master && area) { setTool("area"); setOpts((o) => ({ ...o, ...area, label: name })); setBanner(`${name}: ${L("click on the map to place the area", "clicca sulla mappa per piazzare l'area")}`); }
    else setBanner(`${name}: ${area ? L("the master places the area", "il master piazza l'area") : L("no area to place", "nessuna area da piazzare")}`);
    setParams({}, { replace: true });
  }, [params, s, camp, comp, master, lang, L, setParams]);
  const shownRolls = useRef(null);
  useEffect(() => {
    if (!s) return;
    if (!shownRolls.current) { shownRolls.current = new Set(s.chat.map((c) => c.id)); return; }
    s.chat.forEach((c) => { if (!shownRolls.current.has(c.id)) { shownRolls.current.add(c.id); if (c.roll) replayRoll(c.roll); } });
  }, [s]);
  useEffect(() => () => { if (timer.current) flush(); qc.invalidateQueries({ queryKey: ["sessions", "list"] }); }, [flush, qc]);

  if (isError) return <p className="p-8 text-muted-foreground" data-testid="session-missing">{L("Scene not found.", "Scena non trovata.")}</p>;
  if (!s || !camp) return null;
  const shown = player ? s.handouts[0] && s.handouts[0].id !== dismissed && s.handouts[0] : handout;
  const closeHandout = () => { if (player) setDismissed(s.handouts[0]?.id || ""); else { setHandout(null); update({ shown_handout: "" }); } };
  const tools = [["select", MousePointer2, L("Select & move", "Seleziona e sposta")], ["pan", Hand, L("Pan", "Sposta la vista")], ["measure", Ruler, L("Measure", "Misura")], ["draw", Pencil, L("Draw", "Disegna")], ["erase", Eraser, L("Erase drawing", "Cancella disegno")], ["area", Shapes, L("Spell area", "Area incantesimo")], ["fog", CloudFog, L("Fog of war", "Nebbia di guerra")]].filter(([k]) => master || ["select", "pan", "measure"].includes(k));
  const tabs = [["initiative", L("Initiative", "Iniziativa")], ["dice", L("Dice", "Dadi")], ["chat", "Chat"], ["audio", "Audio"], ["map", L("Map", "Mappa")]].filter(([k]) => master || !["audio", "map"].includes(k));

  return (
    <div className="flex h-full flex-col" data-testid="vtt-session">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
        <Link to={`/c/${cid}/tabletop`} className="text-muted-foreground hover:text-amber-400" data-testid="vtt-back" aria-label="back"><ArrowLeft className="h-4 w-4" /></Link>
        <Input readOnly={player} className="h-8 w-56 border-transparent bg-transparent font-display text-amber-100 hover:border-input" value={s.name} onChange={(e) => e.target.value && update({ name: e.target.value })} data-testid="vtt-name" />
        <span className="eyebrow" data-testid="vtt-save-state">{player ? L("Live", "Dal vivo") : saved ? L("Saved", "Salvato") : L("Saving…", "Salvataggio…")}</span>
        <div className="ml-auto flex items-center gap-2">
          {tool === "draw" && <><Swatches value={opts.color} onChange={(color) => setOpts({ ...opts, color })} testid="draw-colors" /><input type="range" min={2} max={14} value={opts.width} onChange={(e) => setOpts({ ...opts, width: Number(e.target.value) })} className="w-20 accent-amber-500" data-testid="draw-width" /></>}
          {tool === "area" && <><select className="sel h-8 w-28" value={opts.shape} onChange={(e) => setOpts({ ...opts, shape: e.target.value })} data-testid="area-shape">{[["circle", L("Sphere", "Sfera")], ["cone", L("Cone", "Cono")], ["square", L("Cube", "Cubo")], ["line", L("Line", "Linea")]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <Input type="number" min={1} max={40} className="h-8 w-16" value={opts.size} onChange={(e) => setOpts({ ...opts, size: Math.max(1, Number(e.target.value) || 1) })} data-testid="area-size" title={L("Size in squares", "Dimensione in quadretti")} /><Swatches value={opts.color} onChange={(color) => setOpts({ ...opts, color })} /></>}
          {tool === "fog" && !s.fog_enabled && <Button size="sm" onClick={() => update({ fog_enabled: true })} data-testid="fog-enable-inline">{L("Turn fog on", "Attiva la nebbia")}</Button>}
          {master && <Button size="sm" variant={gm ? "secondary" : "default"} onClick={() => setGm(!gm)} data-testid="vtt-view-toggle"><Eye className="mr-1 h-4 w-4" />{gm ? L("DM view", "Vista DM") : L("Player view", "Vista giocatori")}</Button>}
          <DiceStyle /><LangSwitch />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r py-2" data-testid="vtt-tools">
          {tools.map(([k, Icon, label]) => <button key={k} title={label} aria-label={label} onClick={() => setTool(k)} data-testid={`tool-${k}`} className={`rounded-md p-2 transition-colors ${tool === k ? "bg-amber-500 text-slate-950" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}><Icon className="h-4 w-4" /></button>)}
          <div className="my-1 h-px w-6 bg-border" />
          {master && <button title={L("Add token", "Aggiungi segnalino")} aria-label="add token" onClick={() => setAdding(true)} data-testid="tool-add-token" className="rounded-md p-2 text-amber-400 hover:bg-accent"><UserPlus className="h-4 w-4" /></button>}
        </div>
        <div className="relative min-w-0 flex-1">
          <VttCanvas s={s} update={update} tool={tool} opts={opts} gm={gm} selected={selected} setSelected={setSelected} canDrag={player ? (kind, item) => kind === "token" && item.kind === "character" && mine.has(item.ref) : null} onPlaced={() => { if (opts.label) { setOpts((o) => ({ ...o, label: "" })); setTool("select"); setBanner(""); } }} />
          {banner && <button onClick={() => setBanner("")} className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full border border-amber-400/60 bg-card/95 px-4 py-1.5 text-sm text-amber-200 shadow-lg" data-testid="cast-banner">{banner}</button>}
          {master && <SelectionPanel s={s} update={update} selected={selected} setSelected={setSelected} />}
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-card/80 px-2 py-1 text-[11px] text-muted-foreground">{L("Middle-click or double-click to ping", "Clic con la rotellina o doppio clic per segnalare")}</div>
        </div>
        <aside className="flex w-80 shrink-0 flex-col border-l bg-card/60">
          <div className="flex border-b" data-testid="vtt-tabs">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} data-testid={`vtt-tab-${k}`} className={`flex-1 px-1 py-2.5 text-xs transition-colors ${tab === k ? "border-b-2 border-amber-500 text-amber-300" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>)}</div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {tab === "initiative" && <InitiativePanel s={s} update={update} readOnly={player} />}
            {tab === "dice" && <DicePanel update={update} />}
            {tab === "chat" && <ChatPanel s={s} update={update} />}
            {tab === "audio" && <AudioPanel s={s} update={update} />}
            {tab === "map" && <MapPanel s={s} update={update} setHandout={(h) => { setHandout(h); update({ shown_handout: h.id }); }} />}
          </div>
        </aside>
      </div>
      {master && <AddTokenDialog cid={cid} open={adding} onClose={() => setAdding(false)} s={s} update={update} />}
      {shown && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-8" onClick={closeHandout} data-testid="handout-overlay">
        <button className="absolute right-6 top-6 text-white" aria-label="close"><X className="h-6 w-6" /></button>
        <img src={fileUrl(shown.image)} alt={shown.name} className="max-h-full max-w-full rounded-lg border" />
      </div>}
    </div>
  );
}
