import { useEffect, useState } from "react";
import { CheckCircle2, Dices, Eye, EyeOff, Lock, RotateCcw, Search, Send, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/common";
import { api, uid } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { rulesOf } from "@/data/investigator";
import { derive } from "@/lib/charcalc";

const COLOR = { hidden: "#a78bfa", available: "#facc15", unlocked: "#34d399" };
export const pinStateOf = (p, solved) => { const st = p.state || (p.secret ? "hidden" : "available"); return st === "available" && solved ? "unlocked" : st; };

// Glowing magnifying-glass marker: violet dashed = hidden (GM only), gold = available, green = unlocked.
export function PinMarker({ p, g, gm, solved, onOpen }) {
  const st = pinStateOf(p, solved || p.solved), cx = p.x + g / 2, cy = p.y + g / 2, r = g * 0.32, col = COLOR[st];
  return (
    <g className="cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); onOpen(p); }} data-testid={`vtt-pin-${p.id}`} data-state={st} data-secret={st === "hidden" ? "yes" : "no"}>
      <circle cx={cx} cy={cy} r={r * 1.9} fill={col} fillOpacity="0.16" filter="url(#vtt-pin-glow)"><animate attributeName="fill-opacity" values="0.1;0.3;0.1" dur="2.4s" repeatCount="indefinite" /></circle>
      <circle cx={cx} cy={cy} r={r * 1.15} fill="#0b1220" fillOpacity="0.85" stroke={col} strokeWidth="2" strokeDasharray={st === "hidden" && gm ? "4 3" : undefined} />
      <circle cx={cx - r * 0.18} cy={cy - r * 0.18} r={r * 0.45} fill="none" stroke={col} strokeWidth="2.4" />
      <line x1={cx + r * 0.15} y1={cy + r * 0.15} x2={cx + r * 0.6} y2={cy + r * 0.6} stroke={col} strokeWidth="3" strokeLinecap="round" />
      {gm && p.title && <title>{p.title}</title>}
    </g>
  );
}

const skillsOf = (ruleset) => rulesOf(ruleset).skills;

function Choice({ value, options, onChange, testid }) {
  return (
    <div className={`grid gap-2`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} data-testid={testid}>
      {options.map(([v, l]) => <button key={v} type="button" onClick={() => onChange(v)} data-testid={`${testid}-${v}`} data-on={value === v} className={`rounded-md border px-2 py-2 text-xs transition-colors ${value === v ? "border-amber-400 bg-amber-500/15 text-amber-200" : "text-muted-foreground hover:border-amber-500/40"}`}>{l}</button>)}
    </div>
  );
}

function Attempts({ rolls, chars, onReset }) {
  const { L } = useL();
  const list = Object.entries(rolls || {});
  if (!list.length) return <p className="text-xs text-muted-foreground" data-testid="pin-attempts-empty">{L("No attempts yet.", "Nessun tentativo per ora.")}</p>;
  return (
    <div className="space-y-2">
      <ul className="space-y-1 text-xs" data-testid="pin-attempts">
        {list.map(([cid, r]) => <li key={cid} className="flex items-center gap-2" data-testid={`pin-attempt-${cid}`}>{r.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-red-400" />}<span className="font-medium">{chars.find((c) => c.id === cid)?.name || "?"}</span><span className="text-muted-foreground">d20 {r.d20} {r.mod >= 0 ? "+" : ""}{r.mod} = {r.total}</span>
          <button type="button" onClick={() => onReset(cid)} className="ml-auto inline-flex items-center gap-1 rounded border border-amber-500/30 px-1.5 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/10" title={L("Remove this attempt as if it never happened", "Cancella il tentativo come se non fosse mai avvenuto")} data-testid={`pin-attempt-reset-${cid}`}><RotateCcw className="h-3 w-3" />{L("Redo", "Rifai")}</button></li>)}
      </ul>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">{L("Only you see this. Use it for your own test rolls: the attempt disappears and the character can roll again (the roll stays in the chat).", "Lo vedi solo tu. Serve per le prove del Master per vedere com'è: il tentativo sparisce e il personaggio può ritirare (il tiro resta nella chat).")}</p>
        {list.length > 1 && <button type="button" onClick={() => onReset("all")} className="shrink-0 rounded border border-amber-500/30 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/10" data-testid="pin-attempts-reset-all">{L("Redo all", "Rifai tutti")}</button>}
      </div>
    </div>
  );
}

// GM: create or edit a pin (public prompt, skill, hidden DC, secret clue, failure note, state, who may try).
export function PinEditor({ pin, ruleset, chars = [], rolls, onReset, onSave, onDelete, onClose }) {
  const { L, lang } = useL();
  const skills = skillsOf(ruleset);
  const [f, setF] = useState({ title: "", desc: "", fail: "", crit: "", fumble: "", skill: pin.id ? "" : "investigation", dc: 13, allowed: [], revealed: false, ...pin, state: pinStateOf(pin) });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = (extra = {}) => {
    const nx = { ...f, ...extra }, sk = skills.find(([k]) => k === nx.skill);
    onSave({ ...nx, id: pin.id || uid(), title: nx.title.trim(), dc: Math.max(1, Math.min(30, Number(nx.dc) || 10)), skill_n: sk ? [sk[1], sk[2]] : [], secret: nx.state === "hidden" });
  };
  const toggle = (id) => set("allowed")(f.allowed.includes(id) ? f.allowed.filter((x) => x !== id) : [...f.allowed, id]);
  return (
    <Modal open onClose={onClose} title={pin.id ? L("Clue pin", "Pin indizio") : L("Place clue pin", "Piazza pin indizio")} testid="pin-editor">
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
        <label className="block text-xs text-muted-foreground">{L("Public title / prompt (players see this)", "Titolo pubblico / richiesta (lo vedono i giocatori)")}
          <Input className="mt-1" value={f.title} maxLength={80} onChange={(e) => set("title")(e.target.value)} placeholder={L("e.g. Scorched Brass Lock", "es. Serratura d'ottone bruciata")} data-testid="pin-title" /></label>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <label className="block text-xs text-muted-foreground">{L("Required skill", "Abilità richiesta")}
            <select className="sel mt-1 h-9 w-full" value={f.skill} onChange={(e) => set("skill")(e.target.value)} data-testid="pin-skill">
              <option value="">{L("No check (text readable on arrival)", "Nessuna prova (testo leggibile da vicino)")}</option>
              {skills.map(([k, en, it]) => <option key={k} value={k}>{lang === "it" ? it : en}</option>)}
            </select></label>
          <label className="block text-xs text-muted-foreground">{L("DC (hidden)", "CD (nascosta)")}
            <Input className="mt-1" type="number" min={1} max={30} value={f.dc} disabled={!f.skill} onChange={(e) => set("dc")(e.target.value)} data-testid="pin-dc" /></label>
        </div>
        <label className="block text-xs text-muted-foreground">{L("Secret clue text (after a success or your reveal)", "Testo segreto dell'indizio (dopo un successo o la tua rivelazione)")}
          <Textarea className="mt-1" rows={4} value={f.desc} maxLength={600} onChange={(e) => set("desc")(e.target.value)} placeholder={L("What the investigators find", "Cosa trovano gli investigatori")} data-testid="pin-desc" /></label>
        {f.skill && <label className="block text-xs text-muted-foreground">{L("Failure / cost note (optional)", "Nota di fallimento / costo (facoltativa)")}
          <Textarea className="mt-1" rows={2} value={f.fail} maxLength={300} onChange={(e) => set("fail")(e.target.value)} placeholder={L("You find no obvious marks, or you trigger a complication", "Non trovi segni evidenti, oppure provochi una complicazione")} data-testid="pin-fail" /></label>}
        {f.skill && <div className="grid gap-2 sm:grid-cols-2" data-testid="pin-crits">
          <label className="block text-xs text-emerald-300">{L("Critical success (natural 20, optional)", "Successo critico (20 naturale, facoltativo)")}
            <Textarea className="mt-1" rows={2} value={f.crit} maxLength={300} onChange={(e) => set("crit")(e.target.value)} placeholder={L("An extra detail only a brilliant mind notices", "Un dettaglio in più che nota solo una mente brillante")} data-testid="pin-crit" /></label>
          <label className="block text-xs text-red-300">{L("Critical failure (natural 1, optional)", "Fallimento critico (1 naturale, facoltativo)")}
            <Textarea className="mt-1" rows={2} value={f.fumble} maxLength={300} onChange={(e) => set("fumble")(e.target.value)} placeholder={L("You smudge the evidence or alert someone", "Rovini la prova o metti qualcuno in allarme")} data-testid="pin-fumble" /></label>
        </div>}
        {f.skill && <p className="text-[11px] text-muted-foreground">{L("A natural 20 always succeeds, a natural 1 always fails.", "Un 20 naturale riesce sempre, un 1 naturale fallisce sempre.")}</p>}
        <div className="text-xs text-muted-foreground">{L("Pin state", "Stato del pin")}</div>
        <Choice testid="pin-state" value={f.state} onChange={set("state")} options={[["hidden", L("Hidden", "Segreto")], ["available", L("Available", "Disponibile")], ["unlocked", L("Unlocked", "Scoperto")]]} />
        {f.skill && chars.length > 0 && <div data-testid="pin-allowed">
          <div className="mb-1 text-xs text-muted-foreground">{L("Who may try (none selected = everyone)", "Chi può provare (nessuno selezionato = tutti)")}</div>
          <div className="flex flex-wrap gap-1.5">{chars.map((c) => <button key={c.id} type="button" onClick={() => toggle(c.id)} data-testid={`pin-allowed-${c.id}`} data-on={f.allowed.includes(c.id)} className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${f.allowed.includes(c.id) ? "border-emerald-400 bg-emerald-500/15 text-emerald-200" : "text-muted-foreground hover:border-emerald-500/40"}`}>{c.name}</button>)}</div>
        </div>}
        {pin.id && f.skill && <div className="rounded-md border p-2"><div className="mb-1 text-xs font-semibold">{L("Attempts", "Tentativi")}</div><Attempts rolls={rolls} chars={chars} onReset={onReset} /></div>}
        {pin.id && <Button variant="outline" className="w-full" onClick={() => save(f.revealed ? { revealed: false } : { revealed: true, state: "unlocked" })} data-testid="pin-reveal">
          {f.revealed ? <><EyeOff className="mr-1.5 h-4 w-4" />{L("Hide the clue text again", "Nascondi di nuovo il testo")}</> : <><Eye className="mr-1.5 h-4 w-4" />{L("Reveal clue to players", "Rivela l'indizio ai giocatori")}</>}
        </Button>}
        <div className="flex justify-between gap-2">
          {pin.id ? <Button variant="ghost" className="text-red-300" onClick={onDelete} data-testid="pin-delete"><Trash2 className="mr-1 h-4 w-4" />{L("Delete", "Elimina")}</Button> : <span />}
          <Button disabled={!f.title.trim()} onClick={() => save()} data-testid="pin-save">{L("Save pin", "Salva pin")}</Button>
        </div>
      </div>
    </Modal>
  );
}

const bonusOf = (ch, skill) => { try { return derive(ch).skills.find((s) => s.k === skill)?.bonus ?? 0; } catch { return 0; } };

function RollRow({ c, ch, skill, label, busy, onRoll }) {
  const { L } = useL();
  const bonus = ch ? bonusOf(ch, skill) : null;
  const state = c.tried ? (c.ok ? L("Succeeded", "Riuscito") : L("Already tried", "Già tentato")) : !c.can ? L("Cannot try this", "Non può provare") : "";
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-slate-900/10 px-2 py-1.5" data-testid={`pin-char-${c.id}`}>
      <span className="text-sm font-medium">{c.name}{bonus !== null && <span className="ml-1.5 text-xs text-slate-600" data-testid={`pin-char-bonus-${c.id}`}>{bonus >= 0 ? "+" : ""}{bonus}</span>}</span>
      {state ? <span className="text-xs text-slate-600" data-testid={`pin-char-state-${c.id}`}>{state}</span>
        : <Button size="sm" disabled={busy || !ch} onClick={() => onRoll(c.id)} className="bg-slate-900 text-amber-200 hover:bg-slate-800" data-testid={`pin-roll-${c.id}`}><Dices className="mr-1.5 h-4 w-4" />{L(`Roll ${label}`, `Tira ${label}`)}</Button>}
    </div>
  );
}

// Player card: public title and a roll button; the secret text only after a success (checked on the server).
export function PinInspect({ sid, clue: start, chars = [], board, onClose }) {
  const { L, lang } = useL();
  const [clue, setClue] = useState(start), [busy, setBusy] = useState(false), [last, setLast] = useState(null);
  const label = (lang === "it" ? clue.skill_n?.[1] : clue.skill_n?.[0]) || clue.skill;
  useEffect(() => {
    if (clue.open) return undefined;
    const iv = setInterval(() => { api.post(`/sessions/${sid}/pins/${clue.id}/inspect`).then((c) => setClue((o) => ({ ...o, ...c })), () => {}); }, 4000);
    return () => clearInterval(iv);
  }, [sid, clue.id, clue.open]);
  const roll = async (cid) => {
    const ch = chars.find((c) => c.id === cid);
    if (!ch) return;
    setBusy(true);
    try { const r = await api.post(`/sessions/${sid}/pins/${clue.id}/roll`, { character_id: cid, mod: Math.max(-5, Math.min(20, bonusOf(ch, clue.skill))) }); setLast(r); setClue(r.clue); }
    catch (e) { toast.error(e.response?.status === 409 ? L("This character already tried.", "Questo personaggio ha già tentato.") : e.response?.status === 403 ? L("This character cannot try this check from here.", "Questo personaggio non può tentare la prova da qui.") : L("Roll failed", "Tiro non riuscito")); }
    setBusy(false);
  };
  const send = async () => {
    setBusy(true);
    try { const r = await api.post(`/sessions/${sid}/pins/${clue.id}/board`); toast.success(r.already ? L("Already on the Clue Board", "Già sulla Bacheca Indizi") : L("Sent to the Clue Board", "Inviato alla Bacheca Indizi")); }
    catch (e) { toast.error(e.response?.status === 402 ? L("The Clue Board needs the Investigator's Handbook", "La Bacheca Indizi richiede il Manuale dell'Investigatore") : L("Could not send it", "Invio non riuscito")); }
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={clue.title || L("Clue", "Indizio")} testid="pin-inspect">
      <div className="space-y-3 rounded-lg border border-amber-500/25 bg-[#f5ecd7] p-4 text-slate-900">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-800"><Search className="h-4 w-4" />{clue.rollable ? L(`${label} check`, `Prova di ${label}`) : L("Clue", "Indizio")}</div>
        {last && <div className={`rounded-md px-3 py-2 text-sm font-semibold ${last.ok ? "bg-emerald-600 text-white" : "bg-red-700/90 text-white"}`} data-testid="pin-roll-result">
          d20 {last.d20} {last.mod >= 0 ? "+" : ""}{last.mod} = {last.total} · {last.d20 === 20 ? L("Critical success!", "Successo critico!") : last.d20 === 1 ? L("Critical failure!", "Fallimento critico!") : last.ok ? L("Success! You found something.", "Successo! Hai trovato qualcosa.") : L("Failure", "Fallimento")}</div>}
        {clue.open ? <p className="whitespace-pre-wrap text-sm" data-testid="pin-inspect-desc">{clue.desc || L("Nothing more to see here.", "Nient'altro da vedere qui.")}</p>
          : <p className="flex items-center gap-2 text-sm text-slate-700" data-testid="pin-inspect-locked"><Lock className="h-4 w-4" />{clue.state === "unlocked" ? L("Another investigator has solved this clue. Try your own check, or ask the GM.", "Un altro investigatore ha risolto questo indizio. Tenta la tua prova o chiedi al Master.") : L("Something here deserves a closer look.", "Qui c'è qualcosa che merita uno sguardo più attento.")}</p>}
        {clue.crit && <p className="whitespace-pre-wrap rounded-md border border-emerald-700/40 bg-emerald-600/15 p-2 text-sm text-emerald-900" data-testid="pin-inspect-crit"><b>{L("Critical success: ", "Successo critico: ")}</b>{clue.crit}</p>}
        {clue.fumble && <p className="whitespace-pre-wrap rounded-md border border-red-800/50 bg-red-800/15 p-2 text-sm text-red-950" data-testid="pin-inspect-fumble"><b>{L("Critical failure: ", "Fallimento critico: ")}</b>{clue.fumble}</p>}
        {clue.fail && <p className="whitespace-pre-wrap rounded-md border border-red-700/40 bg-red-700/10 p-2 text-sm text-red-900" data-testid="pin-inspect-fail">{clue.fail}</p>}
        {clue.rollable && !clue.open && <div className="space-y-1.5" data-testid="pin-roll-list">{clue.chars.map((c) => <RollRow key={c.id} c={c} ch={chars.find((x) => x.id === c.id)} skill={clue.skill} label={label} busy={busy} onRoll={roll} />)}</div>}
      </div>
      {board && clue.open && <Button className="mt-3 w-full bg-emerald-700 text-white hover:bg-emerald-600" disabled={busy} onClick={send} data-testid="pin-send-board"><Send className="mr-1.5 h-4 w-4" />{L("Send to Clue Board", "Invia alla Bacheca Indizi")}</Button>}
    </Modal>
  );
}
