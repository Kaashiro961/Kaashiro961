import { useState } from "react";
import { ChevronRight, Eye, EyeOff, Pause, Play, Square, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Modal, UploadButton } from "@/components/common";
import { CONDITIONS } from "@/data/catalog";
import { fileUrl, uid, useList } from "@/lib/api";
import { derive, mod } from "@/lib/charcalc";
import { useCompendium } from "@/lib/compendium";
import { roll3d } from "@/lib/dice3d";
import { AMBIENCES, EFFECTS } from "@/lib/ambience";
import { DMG_TYPES, ResistChips } from "@/components/ResistChips";
import { darkvisionOf, tokenDark, tokenLight, tokenSpeed, tokenVision, visionOf } from "@/lib/cast";
import { CodexList } from "@/components/vtt/VttCodex";
import { rulesOf } from "@/data/investigator";
import { Switch } from "@/components/ui/switch";
import { useL } from "@/lib/i18n";

const PALETTE = ["#f59e0b", "#ef4444", "#10b981", "#38bdf8", "#a78bfa", "#f472b6", "#e2e8f0"];
const imageDims = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res([1, 1]); i.src = fileUrl(url); });
export const Swatches = ({ value, onChange, testid }) => <div className="flex gap-1" data-testid={testid}>{PALETTE.map((c) => <button key={c} type="button" onClick={() => onChange(c)} aria-label={c} className={`h-5 w-5 rounded-full border-2 ${value === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />)}</div>;

export const makeMsg = (who, text, roll) => ({ id: uid(), who, text, roll, ts: Date.now() });
const pushChat = (update, msg) => update((p) => ({ chat: [...p.chat, msg].slice(-200) }));

// New token on the map, at `pos` or in the next free slot of the top-left grid.
export const spawnToken = (s, update, t, pos) => {
  const n = s.tokens.length, g = s.map.grid, key = t.ref || t.entity, same = key ? s.tokens.filter((x) => (x.ref || x.entity) === key).length : 0;
  update((p) => ({ tokens: [...p.tokens, { id: uid(), x: pos?.[0] ?? g * (1 + (n % 8)), owner_name: "", y: pos?.[1] ?? g * (1 + Math.floor(n / 8)), size: 1, color: PALETTE[n % PALETTE.length], image: "", hidden: false, conditions: [], initBonus: 0, vision: 0, speed: 6, ...t, name: same ? `${t.name} ${same + 1}` : t.name }] }));
  toast.success(t.name);
};

export function AddTokenDialog({ cid, open, onClose, s, update }) {
  const { L, N } = useL();
  const { data: characters = [] } = useList(cid, "characters");
  const monsters = useCompendium(cid).monsters;
  const [tab, setTab] = useState("characters");
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState({ name: "", color: PALETTE[0], hp: 10, ac: 10 });
  const add = (t) => spawnToken(s, update, t);
  const t = q.trim().toLowerCase();
  return (
    <Modal open={open} onClose={onClose} title={L("Add token", "Aggiungi segnalino")} testid="token-dialog">
      <div className="flex gap-2">{[["characters", L("Characters", "Personaggi")], ["monsters", L("Monsters", "Mostri")], ["codex", L("Codex NPCs", "PNG del Codex")], ["custom", L("Custom", "Personalizzato")]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} data-testid={`token-tab-${k}`} className={`chip normal-case ${tab === k ? "chip-on" : ""}`}>{l}</button>)}</div>
      {tab === "characters" && <div className="space-y-1">
        {!characters.length && <p className="text-sm text-muted-foreground">{L("No characters in this campaign yet.", "Nessun personaggio in questa campagna.")}</p>}
        {characters.map((c) => { const d = derive(c); return <button key={c.id} data-testid={`token-char-${c.id}`} className="flex w-full justify-between rounded px-2 py-1.5 text-sm hover:bg-accent" onClick={() => add({ name: c.name, kind: "character", ref: c.id, image: c.portrait, hp: c.hp_current ?? d.hp, hp_max: d.hp, ac: d.ac, initBonus: d.init, vision: visionOf(rulesOf(c.extra?.ruleset).SPECIE[c.species]), darkvision: darkvisionOf(rulesOf(c.extra?.ruleset).SPECIE[c.species]), speed: Math.round((d.speed || 9) / 1.5) })}><span>{c.name}</span><span className="eyebrow">CA {d.ac} · PF {d.hp}</span></button>; })}
      </div>}
      {tab === "codex" && <CodexList cid={cid} onPick={add} />}
      {tab === "monsters" && <>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Search monsters…", "Cerca mostri…")} data-testid="token-monster-search" />
        <div className="max-h-72 space-y-1 overflow-y-auto">{monsters.filter((m) => !t || m.n.some((n) => n.toLowerCase().includes(t))).slice(0, 80).map((m) => (
          <button key={m.key} data-testid={`token-monster-${m.id}`} className="flex w-full justify-between rounded px-2 py-1.5 text-sm hover:bg-accent"
            onClick={() => add({ name: N(m.n), kind: "monster", ref: m.key, image: m.image || "", hp: m.hp, hp_max: m.hp, ac: m.ac, initBonus: m.init ?? mod(m.abilities[1]), size: /Huge/.test(m.sub) ? 3 : /Large/.test(m.sub) ? 2 : 1, color: "#ef4444" })}>
            <span>{N(m.n)}{m.homebrew && <span className="chip chip-on ml-2">HB</span>}</span><span className="eyebrow">{m.facet} · CA {m.ac} · PF {m.hp}</span></button>))}</div>
      </>}
      {tab === "custom" && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (custom.name.trim()) add({ name: custom.name.trim(), kind: "custom", ref: "", hp: custom.hp, hp_max: custom.hp, ac: custom.ac, color: custom.color }); }}>
        <Field label={L("Name", "Nome")}><Input required value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} data-testid="token-custom-name" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="PF"><Input type="number" min={0} value={custom.hp} onChange={(e) => setCustom({ ...custom, hp: Number(e.target.value) || 0 })} data-testid="token-custom-hp" /></Field>
          <Field label="CA"><Input type="number" value={custom.ac} onChange={(e) => setCustom({ ...custom, ac: Number(e.target.value) || 0 })} data-testid="token-custom-ac" /></Field>
        </div>
        <Swatches value={custom.color} onChange={(color) => setCustom({ ...custom, color })} testid="token-custom-color" />
        <Button type="submit" data-testid="token-custom-add">{L("Add", "Aggiungi")}</Button>
      </form>}
    </Modal>
  );
}

export function SelectionPanel({ s, update, selected, setSelected }) {
  const { L, N } = useL();
  if (!selected) return null;
  const key = { token: "tokens", prop: "props", area: "areas" }[selected.kind];
  const item = s[key].find((x) => x.id === selected.id);
  if (!item) return null;
  const patch = (p) => update((prev) => ({ [key]: prev[key].map((x) => (x.id === item.id ? { ...x, ...p } : x)) }));
  const remove = () => { update((prev) => ({ [key]: prev[key].filter((x) => x.id !== item.id), initiative: prev.initiative.filter((i) => i.tokenId !== item.id) })); setSelected(null); };
  return (
    <div className="absolute bottom-3 left-3 w-72 space-y-3 rounded-lg border bg-card/95 p-3 shadow-xl backdrop-blur" data-testid="selection-panel">
      <div className="flex items-center justify-between"><span className="eyebrow text-amber-400">{L("Selection", "Selezione")}</span><div className="flex gap-1">
        <button onClick={remove} data-testid="selection-delete" aria-label="delete"><Trash2 className="h-4 w-4 text-red-400" /></button>
        <button onClick={() => setSelected(null)} aria-label="close"><X className="h-4 w-4" /></button></div></div>
      {selected.kind === "token" && <>
        <Input className="h-8" value={item.name} onChange={(e) => patch({ name: e.target.value })} data-testid="selection-name" />
        <div className="flex items-center gap-2 text-sm">
          <span className="eyebrow">PF</span>
          <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => patch({ hp: Math.max(0, item.hp - 1) })} data-testid="selection-hp-minus">−</Button>
          <Input type="number" className="h-7 w-16" value={item.hp} onChange={(e) => patch({ hp: Number(e.target.value) || 0 })} data-testid="selection-hp" />
          <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => patch({ hp: item.hp + 1 })} data-testid="selection-hp-plus">+</Button>
          <span className="text-muted-foreground">/ {item.hp_max}</span><span className="chip ml-auto">CA {item.ac}</span>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">{L("For the players it is", "Per i giocatori è")}
          <select className="sel h-7 w-32" value={item.side || (item.kind === "character" ? "ally" : "enemy")} onChange={(e) => patch({ side: e.target.value })} data-testid="selection-side"><option value="ally">{L("Ally (HP visible)", "Alleato (PF visibili)")}</option><option value="neutral">{L("Neutral", "Neutrale")}</option><option value="enemy">{L("Enemy", "Nemico")}</option></select></label>
        <div className="flex items-center gap-2">
          <select className="sel h-8 w-24" value={item.size} onChange={(e) => patch({ size: Number(e.target.value) })} data-testid="selection-size">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}×{n}</option>)}</select>
          <Button size="sm" variant={item.hidden ? "default" : "outline"} onClick={() => patch({ hidden: !item.hidden })} data-testid="selection-hidden">{item.hidden ? <EyeOff className="mr-1 h-4 w-4" /> : <Eye className="mr-1 h-4 w-4" />}{item.hidden ? L("Hidden", "Nascosto") : L("Visible", "Visibile")}</Button>
          <Swatches value={item.color} onChange={(color) => patch({ color })} />
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label className="flex items-center gap-1.5"><span className="eyebrow">{L("Vision m", "Vista m")}</span><Input type="number" min={0} step={1.5} className="h-7" value={tokenVision(item) * 1.5} onChange={(e) => patch({ vision: Math.max(0, Math.round((Number(e.target.value) || 0) / 1.5)) })} data-testid="selection-vision" /></label>
          <label className="flex items-center gap-1.5"><span className="eyebrow">{L("Speed m", "Velocità m")}</span><Input type="number" min={0} step={1.5} className="h-7" value={tokenSpeed(item) * 1.5} onChange={(e) => patch({ speed: Math.max(0, Math.round((Number(e.target.value) || 0) / 1.5)) })} data-testid="selection-speed" /></label>
          <label className="flex items-center gap-1.5" title={L("Bright light radius: lights up Darkness", "Raggio di luce intensa: illumina il Buio")}><span className="eyebrow">{L("Bright m", "Luce m")}</span><Input type="number" min={0} step={1.5} className="h-7" value={(item.light || 0) * 1.5} onChange={(e) => patch({ light: Math.max(0, Math.round((Number(e.target.value) || 0) / 1.5)) })} data-testid="selection-light" /></label>
          <label className="flex items-center gap-1.5" title={L("Extra dim light beyond the bright radius", "Luce fioca oltre il raggio di luce intensa")}><span className="eyebrow">{L("+Dim m", "+Fioca m")}</span><Input type="number" min={0} step={1.5} className="h-7" value={(item.dim || 0) * 1.5} onChange={(e) => patch({ dim: Math.max(0, Math.round((Number(e.target.value) || 0) / 1.5)) })} data-testid="selection-dim" /></label>
          <label className="flex items-center gap-1.5" title={L("Allies see through Darkness within this radius", "Gli alleati vedono attraverso il Buio entro questo raggio")}><span className="eyebrow">{L("Darkvision m", "Scurovisione m")}</span><Input type="number" min={0} step={1.5} className="h-7" value={tokenDark(item) * 1.5} onChange={(e) => patch({ darkvision: Math.max(0, Math.round((Number(e.target.value) || 0) / 1.5)) })} data-testid="selection-darkvision" /></label>
          <div className="col-span-2 flex flex-wrap items-center gap-1.5" data-testid="selection-light-presets"><span className="eyebrow">{L("Light source", "Fonte di luce")}</span>{[["torch", L("Torch 6 m (20 ft) +6", "Torcia 6 m +6"), 4], ["lantern", L("Hooded lantern 9 m (30 ft) +9", "Lanterna 9 m +9"), 6], ["off", L("Off", "Spenta"), 0]].map(([k, l, v]) => <button key={k} onClick={() => patch({ light: v, dim: v })} data-testid={`selection-light-${k}`} className={`chip normal-case transition-colors ${(item.light || 0) === v && (item.dim || 0) === v ? "chip-on" : "hover:text-amber-300"}`}>{l}</button>)}</div>
          <div className="col-span-2 flex flex-wrap items-center gap-1.5" data-testid="selection-dv-presets"><span className="eyebrow">{L("Darkvision", "Scurovisione")}</span>{[[0, "0"], [12, "18 m (60 ft)"], [24, "36 m (120 ft)"]].map(([v, l]) => <button key={v} onClick={() => patch({ darkvision: v })} data-testid={`selection-dv-${v}`} className={`chip normal-case transition-colors ${tokenDark(item) === v ? "chip-on" : "hover:text-amber-300"}`}>{l}</button>)}</div>
        </div>
        {Object.entries(item.cond_meta || {}).some(([c, m]) => (m.until || m.ab) && (item.conditions || []).includes(c)) && <ul className="space-y-0.5 text-[11px] text-muted-foreground" data-testid="selection-cond-meta">{Object.entries(item.cond_meta).filter(([c, m]) => (m.until || m.ab) && (item.conditions || []).includes(c)).map(([c, m]) => <li key={c}><b className="text-slate-300">{N(CONDITIONS.find((x) => x.id === c)?.n || [c, c])}</b>{m.ab ? ` · ${L("save", "TS")} ${m.ab.toUpperCase()} ${L("DC", "CD")} ${m.dc} ${L("at end of turn", "a fine turno")}` : ""}{m.until ? ` · ${L("until round", "fino al round")} ${m.until}` : ""}</li>)}</ul>}
        {item.wards?.length > 0 && <ul className="space-y-1" data-testid="selection-wards">{item.wards.map((w) => <li key={w.id} className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/5 px-2 py-1 text-xs">
          <span className="min-w-0 truncate"><b className="text-emerald-200">{w.spell}</b> · {w.mark ? L("marked target", "bersaglio marchiato") : "½ "}{w.mark ? "" : w.types.length > 5 ? L("all damage", "tutti i danni") : w.types.map((k) => L(k, (DMG_TYPES.find((d) => d[0] === k) || [k, k])[1].toLowerCase())).join(", ")}{w.conc ? ` · ${L("conc.", "conc.")}` : ""}{w.until ? ` · ${L("until round", "fino al round")} ${w.until}` : ""}</span>
          <button className="shrink-0 text-muted-foreground hover:text-red-400" onClick={() => patch({ wards: item.wards.filter((x) => x.id !== w.id) })} data-testid={`ward-end-${w.id}`}>{L("End", "Termina")}</button></li>)}</ul>}
        <div><div className="eyebrow mb-1">{L("Temporary resistances (spells, effects)", "Resistenze temporanee (incantesimi, effetti)")}</div><ResistChips testid="token-resist" resist={item.resist || []} immune={item.immune || []} onChange={(v) => patch(v)} /></div>
        <div className="flex flex-wrap gap-1" data-testid="selection-conditions">{CONDITIONS.map((c) => { const on = (item.conditions || []).includes(N(c.n)) || (item.conditions || []).includes(c.id); return (
          <button key={c.id} title={c.desc} data-testid={`condition-${c.id}`} className={`chip normal-case ${on ? "chip-on" : ""}`}
            onClick={() => patch({ conditions: on ? item.conditions.filter((x) => x !== c.id && x !== N(c.n)) : [...item.conditions, c.id] })}>{N(c.n)}</button>); })}</div>
      </>}
      {selected.kind === "prop" && <Field label={L("Width", "Larghezza")}><input type="range" min={20} max={1200} value={item.w} className="w-full accent-amber-500" data-testid="selection-prop-size" onChange={(e) => { const w = Number(e.target.value); patch({ w, h: (w * item.h) / item.w }); }} /></Field>}
      {selected.kind === "area" && <>
        <Field label={L("Size (squares)", "Dimensione (quadretti)")}><Input type="number" min={1} max={40} className="h-8" value={item.size} onChange={(e) => patch({ size: Math.max(1, Number(e.target.value) || 1) })} data-testid="selection-area-size" /></Field>
        {(item.shape === "cone" || item.shape === "line") && <Field label={L("Rotation", "Rotazione")}><input type="range" min={0} max={359} step={15} value={item.rot || 0} className="w-full accent-amber-500" onChange={(e) => patch({ rot: Number(e.target.value) })} data-testid="selection-area-rot" /></Field>}
      </>}
    </div>
  );
}

export function InitiativePanel({ s, update, readOnly, playerOf }) {
  const { L } = useL();
  const order = [...s.initiative].sort((a, b) => b.init - a.init);
  const rollAll = () => update((p) => ({ initiative: [...p.initiative, ...p.tokens.filter((t) => !p.initiative.some((i) => i.tokenId === t.id)).map((t) => ({ id: uid(), tokenId: t.id, name: t.name, init: 1 + Math.floor(Math.random() * 20) + (t.initBonus || 0) }))] }));
  const next = () => update((p) => (p.initiative.length ? (p.turn + 1 >= p.initiative.length ? { turn: 0, round: p.round + 1 } : { turn: p.turn + 1 }) : {}));
  return (
    <div className="space-y-3" data-testid="initiative-panel">
      {!readOnly ? <label className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"><span>{L("Turn mode", "Modalità a turni")}<span className="block text-xs text-muted-foreground">{L("Players move only on their turn, within their speed.", "I giocatori muovono solo nel loro turno, entro la loro velocità.")}</span></span><Switch checked={!!s.turn_mode} onCheckedChange={(on) => update({ turn_mode: on })} data-testid="turn-mode-switch" /></label>
        : s.turn_mode && <p className="rounded-md border border-amber-500/40 px-3 py-2 text-xs text-amber-200" data-testid="turn-mode-note">{L("Turn mode: you can move only on your turn, within your speed.", "Modalità a turni: puoi muovere solo nel tuo turno, entro la tua velocità.")}</p>}
      <div className="flex items-center justify-between"><span className="font-mono text-sm">{L("Round", "Round")} <b className="text-amber-300" data-testid="round-number">{s.round}</b></span>
        {!readOnly && <div className="flex gap-1"><Button size="sm" variant="secondary" onClick={rollAll} data-testid="initiative-roll">{L("Roll all", "Tira per tutti")}</Button><Button size="sm" onClick={next} data-testid="initiative-next"><ChevronRight className="h-4 w-4" /></Button></div>}</div>
      {!order.length && <p className="text-sm text-muted-foreground">{L("Add tokens, then roll initiative.", "Aggiungi i segnalini, poi tira l'iniziativa.")}</p>}
      <ol className="space-y-1" data-testid="initiative-list">{order.map((i, idx) => (
        <li key={i.id} data-testid={`initiative-${idx}`} className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${idx === s.turn ? "border-amber-500/70 bg-amber-500/10" : ""}`}>
          <Input type="number" readOnly={readOnly} className="h-7 w-14 font-mono" value={i.init} onChange={(e) => update((p) => ({ initiative: p.initiative.map((x) => (x.id === i.id ? { ...x, init: Number(e.target.value) || 0 } : x)) }))} />
          <span className="flex-1 truncate">{s.tokens.find((t) => t.id === i.tokenId)?.name || i.name}{playerOf?.(i.tokenId) && <span className="ml-1.5 text-xs text-muted-foreground" data-testid={`initiative-player-${idx}`}>· {playerOf(i.tokenId)}</span>}</span>
          {!readOnly && <button onClick={() => update((p) => ({ initiative: p.initiative.filter((x) => x.id !== i.id) }))} aria-label="remove"><X className="h-4 w-4 text-muted-foreground" /></button>}
        </li>))}</ol>
      {order.length > 0 && !readOnly && <Button size="sm" variant="ghost" onClick={() => update({ initiative: [], turn: 0, round: 1 })} data-testid="initiative-clear">{L("End combat", "Fine combattimento")}</Button>}
    </div>
  );
}

export function DicePanel({ update }) {
  const { L } = useL();
  const [expr, setExpr] = useState("1d20");
  const [mode, setMode] = useState("normal");
  const [last, setLast] = useState(null);
  const roll = async (e) => { const r = await roll3d(e, mode); if (!r) return toast.error(L("Invalid dice formula", "Formula dei dadi non valida")); setLast(r); pushChat(update, makeMsg("DM", "", r)); };
  return (
    <div className="space-y-4" data-testid="dice-panel">
      <div className="flex gap-1">{[["normal", L("Normal", "Normale")], ["adv", L("Advantage", "Vantaggio")], ["dis", L("Disadvantage", "Svantaggio")]].map(([k, l]) => <button key={k} onClick={() => setMode(k)} data-testid={`dice-mode-${k}`} className={`chip flex-1 justify-center normal-case ${mode === k ? "chip-on" : ""}`}>{l}</button>)}</div>
      <div className="grid grid-cols-4 gap-2">{[4, 6, 8, 10, 12, 20, 100].map((d) => <Button key={d} variant="outline" className="font-mono" onClick={() => roll(`1d${d}`)} data-testid={`dice-d${d}`}>d{d}</Button>)}</div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); roll(expr); }}>
        <Input className="font-mono" value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="2d6+3" data-testid="dice-expr" /><Button type="submit" data-testid="dice-roll">{L("Roll", "Tira")}</Button>
      </form>
      {last && <div className={`rounded-lg border p-4 text-center ${last.crit ? "border-emerald-500/60" : last.fumble ? "border-red-500/60" : ""}`}>
        <div className="font-mono text-4xl text-amber-200" data-testid="dice-total">{last.total}</div><div className="mt-1 font-mono text-xs text-muted-foreground" data-testid="dice-detail">{last.detail}</div>
        {last.crit && <div className="eyebrow mt-1 text-emerald-400">{L("Critical!", "Critico!")}</div>}{last.fumble && <div className="eyebrow mt-1 text-red-400">{L("Natural 1", "1 naturale")}</div>}
      </div>}
    </div>
  );
}

export function ChatPanel({ s, update }) {
  const { L } = useL();
  const [text, setText] = useState("");
  const send = async (e) => {
    e.preventDefault();
    const t = text.trim(); if (!t) return;
    const m = t.match(/^\/(?:r|roll)\s+(.+)$/i);
    if (m) { const r = await roll3d(m[1]); if (!r) return toast.error(L("Invalid dice formula", "Formula dei dadi non valida")); pushChat(update, makeMsg("DM", "", r)); }
    else pushChat(update, makeMsg("DM", t));
    setText("");
  };
  return (
    <div className="flex h-full flex-col" data-testid="chat-panel">
      <div className="flex-1 space-y-2 overflow-y-auto pb-2" data-testid="chat-list">
        {!s.chat.length && <p className="text-sm text-muted-foreground">{L("Notes and rolls appear here. Type /r 2d6+3 to roll.", "Qui compaiono note e tiri. Scrivi /r 2d6+3 per tirare.")}</p>}
        {s.chat.map((m) => (
          <div key={m.id} className="rounded-md border bg-background/50 px-3 py-2 text-sm">
            <div className="eyebrow">{m.who} · {new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
            {m.roll ? <div className="font-mono"><span className="text-muted-foreground">{m.roll.detail}</span> = <b className={m.roll.crit ? "text-emerald-400" : m.roll.fumble ? "text-red-400" : "text-amber-300"}>{m.roll.total}</b></div> : <p className="whitespace-pre-wrap">{m.text}</p>}
          </div>))}
      </div>
      <form className="flex gap-2 border-t pt-2" onSubmit={send}><Input value={text} onChange={(e) => setText(e.target.value)} placeholder={L("Message or /r 1d20+5", "Messaggio o /r 1d20+5")} data-testid="chat-input" /><Button type="submit" size="sm" data-testid="chat-send">{L("Send", "Invia")}</Button></form>
    </div>
  );
}

const ytId = (url) => (url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];

export function AudioPanel({ s, update, enable }) {
  const { L } = useL();
  const [yt, setYt] = useState("");
  const [playing, setPlaying] = useState(null);
  const a = s.audio || {}, amb = a.amb || [];
  const setAudio = async (p) => { await enable(); update((prev) => ({ audio: { ...(prev.audio || {}), ...p } })); };
  const addYt = (e) => { e.preventDefault(); const id = ytId(yt); if (!id) return toast.error(L("Not a valid YouTube link", "Link YouTube non valido")); update((p) => ({ tracks: [...p.tracks, { id: uid(), kind: "youtube", name: `YouTube ${id}`, url: id }] })); setYt(""); return undefined; };
  return (
    <div className="space-y-4" data-testid="audio-panel">
      <p className="text-xs text-muted-foreground">{L("Everything you start here is heard by the players who turned the scene sounds on.", "Tutto quello che avvii qui lo sentono i giocatori che hanno attivato i suoni della scena.")}</p>
      <div><div className="mb-2 flex items-center justify-between"><span className="eyebrow">{L("Ambience (mixable)", "Ambienti (si possono sommare)")}</span>
        {(amb.length > 0 || a.track) && <button className="chip normal-case text-red-300" onClick={() => setAudio({ amb: [], track: "" })} data-testid="audio-stop-all"><Square className="mr-1 h-3 w-3" />{L("Stop all", "Ferma tutto")}</button>}</div>
        <div className="grid grid-cols-3 gap-2">{AMBIENCES.map(([k, en, it]) => <Button key={k} size="sm" variant={amb.includes(k) ? "default" : "outline"} className="h-auto whitespace-normal py-1.5 text-xs" onClick={() => setAudio({ amb: amb.includes(k) ? amb.filter((x) => x !== k) : [...amb, k] })} data-testid={`amb-${k}`}>{L(en, it)}</Button>)}</div></div>
      <div><div className="eyebrow mb-2">{L("Quick effects", "Effetti rapidi")}</div>
        <div className="grid grid-cols-3 gap-2">{EFFECTS.map(([k, en, it]) => <Button key={k} size="sm" variant="outline" className="text-xs" onClick={() => setAudio({ sfx: { k, id: uid() } })} data-testid={`sfx-${k}`}>{L(en, it)}</Button>)}</div></div>
      <div className="space-y-2"><div className="eyebrow">{L("My tracks", "Le mie tracce")}</div>
        <UploadButton accept="audio/*" testid="audio-upload" onUploaded={(f) => update((p) => ({ tracks: [...p.tracks, { id: uid(), kind: "file", name: f.name, url: f.url }] }))}>{L("Upload audio file", "Carica file audio")}</UploadButton>
        <form className="flex gap-2" onSubmit={addYt}><Input value={yt} onChange={(e) => setYt(e.target.value)} placeholder={L("YouTube link (only you hear it)", "Link YouTube (lo senti solo tu)")} data-testid="youtube-input" /><Button size="sm" type="submit" data-testid="youtube-add">+</Button></form>
      </div>
      {!s.tracks.length && <p className="text-sm text-muted-foreground">{L("No tracks yet.", "Ancora nessuna traccia.")}</p>}
      <ul className="space-y-2" data-testid="track-list">{s.tracks.map((t) => { const on = t.kind === "file" ? a.track === t.id : playing === t.id; return (
        <li key={t.id} className={`rounded-md border bg-background/50 p-2 ${on ? "border-amber-500/60" : ""}`} data-testid={`track-${t.id}`}>
          <div className="flex items-center gap-2 text-sm">
            <button onClick={() => (t.kind === "file" ? setAudio({ track: on ? "" : t.id }) : setPlaying(on ? null : t.id))} data-testid={`track-play-${t.id}`} aria-label="play">{on ? <Pause className="h-4 w-4 text-amber-400" /> : <Play className="h-4 w-4" />}</button>
            <span className="flex-1 truncate">{t.name}</span>
            <button onClick={() => update((p) => ({ tracks: p.tracks.filter((x) => x.id !== t.id), ...(p.audio?.track === t.id ? { audio: { ...p.audio, track: "" } } : {}) }))} data-testid={`track-remove-${t.id}`} aria-label="remove"><X className="h-4 w-4 text-muted-foreground" /></button></div>
          {t.kind === "youtube" && on && <iframe title={t.name} className="mt-2 aspect-video w-full rounded" allow="autoplay; encrypted-media" src={`https://www.youtube.com/embed/${t.url}?autoplay=1&loop=1&playlist=${t.url}`} />}
        </li>); })}</ul>
    </div>
  );
}

export function MapPanel({ s, update, setHandout }) {
  const { L } = useL();
  const map = s.map, setMap = (p) => update((prev) => ({ map: { ...prev.map, ...p } }));
  const num = (k, min, max) => <Input type="number" className="h-8" min={min} max={max} value={map[k]} onChange={(e) => setMap({ [k]: Math.max(min, Math.min(max, Number(e.target.value) || min)) })} data-testid={`map-${k}`} />;
  return (
    <div className="space-y-5" data-testid="map-panel">
      <div className="space-y-2"><div className="eyebrow">{L("Battlemap", "Mappa tattica")}</div>
        <div className="flex gap-2">
          <UploadButton testid="map-upload" onUploaded={async (f) => { const [w, h] = await imageDims(f.url); setMap({ image: f.url, rows: Math.max(1, Math.round((map.cols * h) / w)) }); }}>{L("Upload image", "Carica immagine")}</UploadButton>
          {map.image && <Button size="sm" variant="ghost" onClick={() => setMap({ image: "" })} data-testid="map-remove-image">{L("Remove", "Rimuovi")}</Button>}
        </div>
        <div className="grid grid-cols-3 gap-2"><Field label={L("Columns", "Colonne")}>{num("cols", 5, 100)}</Field><Field label={L("Rows", "Righe")}>{num("rows", 5, 100)}</Field><Field label="px">{num("grid", 20, 120)}</Field></div>
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-amber-500" checked={map.showGrid} onChange={(e) => setMap({ showGrid: e.target.checked })} data-testid="map-show-grid" />{L("Grid", "Griglia")}</label>
          <input type="color" value={map.gridColor} onChange={(e) => setMap({ gridColor: e.target.value })} data-testid="map-grid-color" title={L("Grid colour", "Colore griglia")} />
          <input type="color" value={map.bg} onChange={(e) => setMap({ bg: e.target.value })} data-testid="map-bg-color" title={L("Background", "Sfondo")} />
        </div></div>
      <div className="space-y-2"><div className="eyebrow">{L("Atmosphere", "Atmosfera")}</div>
        <div className="flex flex-wrap gap-1">{[["none", L("None", "Nessuno")], ["rain", L("Rain", "Pioggia")], ["storm", L("Thunderstorm", "Temporale")], ["snow", L("Snow", "Neve")], ["fog", L("Mist", "Nebbia")], ["sand", L("Sandstorm", "Tempesta di sabbia")], ["embers", L("Embers", "Braci")]].map(([k, l]) => <button key={k} onClick={() => update({ weather: k })} data-testid={`weather-${k}`} className={`chip normal-case ${s.weather === k ? "chip-on" : ""}`}>{l}</button>)}</div>
        {s.weather !== "none" && <div className="flex items-center gap-1 text-xs"><span className="eyebrow mr-1">{L("Intensity", "Intensità")}</span>{[[1, L("Light", "Leggera")], [2, L("Medium", "Media")], [3, L("Heavy", "Forte")]].map(([n, l]) => <button key={n} onClick={() => update({ weather_level: n })} data-testid={`weather-level-${n}`} className={`chip normal-case ${(s.weather_level || 2) === n ? "chip-on" : ""}`}>{l}</button>)}</div>}</div>
      <div className="space-y-2"><div className="eyebrow">{L("Fog of war", "Nebbia di guerra")}</div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={s.fog_enabled ? "default" : "outline"} onClick={() => update({ fog_enabled: !s.fog_enabled })} data-testid="fog-toggle">{s.fog_enabled ? L("On", "Attiva") : L("Off", "Spenta")}</Button>
          <Button size="sm" variant="secondary" data-testid="fog-cover-all" onClick={() => update((p) => ({ fog_enabled: true, fog: Array.from({ length: p.map.cols * p.map.rows }, (_, i) => `${i % p.map.cols},${Math.floor(i / p.map.cols)}`) }))}>{L("Cover all", "Copri tutto")}</Button>
          <Button size="sm" variant="secondary" data-testid="fog-reveal-all" onClick={() => update({ fog: [] })}>{L("Reveal all", "Rivela tutto")}</Button>
          <Button size="sm" variant="secondary" data-testid="dark-cover-all" onClick={() => update((p) => ({ fog_enabled: true, dark: Array.from({ length: p.map.cols * p.map.rows }, (_, i) => `${i % p.map.cols},${Math.floor(i / p.map.cols)}`) }))}>{L("Darken all", "Tutto al buio")}</Button>
          <Button size="sm" variant="secondary" data-testid="dark-clear-all" onClick={() => update({ dark: [] })}>{L("Clear darkness", "Togli il buio")}</Button>
        </div>
        <label className="block text-xs"><span className="eyebrow">{L("Characters' vision", "Vista dei personaggi")}</span>
          <select className="sel mt-1 h-8" value={s.vision || "off"} onChange={(e) => update((p) => ({ vision: e.target.value, ...(e.target.value !== "off" ? { fog_enabled: true, ...(!p.fog.length ? { fog: Array.from({ length: p.map.cols * p.map.rows }, (_, i) => `${i % p.map.cols},${Math.floor(i / p.map.cols)}`) } : {}) } : {}) }))} data-testid="vision-mode">
            <option value="off">{L("Off: only the fog I paint", "Spenta: solo la nebbia che dipingo io")}</option>
            <option value="live">{L("Live: only what they see now", "Dal vivo: solo ciò che vedono ora")}</option>
            <option value="explored">{L("Explored: line of sight + memory (5E)", "Esplorata: linea di vista + memoria (5E)")}</option>
          </select></label>
        <p className="text-xs text-muted-foreground">{L("Three states for players: Unexplored (black), Explored memory (dimmed map, creatures hidden) and Active vision (clear). Paint Darkness and Lit zones with the fog tool, draw walls and doors with the wall tool; tokens see by light, torches/lanterns and darkvision (in grey).", "Tre stati per i giocatori: Inesplorato (nero), Memoria esplorata (mappa attenuata, creature nascoste) e Vista diretta (chiara). Dipingi zone di Buio e Illuminate con lo strumento nebbia, traccia muri e porte con lo strumento muri; i segnalini vedono con la luce, torce/lanterne e scurovisione (in grigio).")}</p></div>
      <div className="space-y-2"><div className="eyebrow">{L("Map objects", "Oggetti sulla mappa")}</div>
        <div className="flex flex-wrap gap-2">
          <UploadButton testid="prop-upload" onUploaded={async (f) => { const [w, h] = await imageDims(f.url); const pw = map.grid * 3; update((p) => ({ props: [...p.props, { id: uid(), image: f.url, x: map.grid, y: map.grid, w: pw, h: (pw * h) / w }] })); }}>{L("Add image", "Aggiungi immagine")}</UploadButton>
          <Button size="sm" variant="ghost" onClick={() => update({ drawings: [] })} data-testid="clear-drawings">{L("Clear drawings", "Cancella disegni")}</Button>
          <Button size="sm" variant="ghost" onClick={() => update({ areas: [] })} data-testid="clear-areas">{L("Clear areas", "Cancella aree")}</Button>
        </div></div>
      <div className="space-y-2"><div className="eyebrow">Handout</div>
        <UploadButton testid="handout-upload" onUploaded={(f) => update((p) => ({ handouts: [...p.handouts, { id: uid(), name: f.name, image: f.url }] }))}>{L("Upload handout", "Carica handout")}</UploadButton>
        <ul className="space-y-1" data-testid="handout-list">{s.handouts.map((h) => (
          <li key={h.id} className="flex items-center gap-2 text-sm"><img src={fileUrl(h.image)} alt="" className="h-8 w-8 rounded border object-cover" /><span className="flex-1 truncate">{h.name}</span>
            <Button size="sm" variant="secondary" onClick={() => setHandout(h)} data-testid={`handout-show-${h.id}`}>{L("Show", "Mostra")}</Button>
            <button onClick={() => update((p) => ({ handouts: p.handouts.filter((x) => x.id !== h.id) }))} data-testid={`handout-remove-${h.id}`} aria-label="remove"><X className="h-4 w-4 text-muted-foreground" /></button></li>))}</ul></div>
    </div>
  );
}
