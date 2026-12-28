import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/common";
import { makeMsg } from "@/components/vtt/VttPanels";
import { CONDITIONS, WEAPONS } from "@/data/catalog";
import { ABILITIES } from "@/data/rules";
import { attacksOf, derive, fmt, mod } from "@/lib/charcalc";
import { DISCIPLINES, psiDice } from "@/data/psion";
import { roll3d } from "@/lib/dice3d";
import { addCond, edgeCells, attackRange, attackMode, condMeta, modeNote, rollSave, spellArea, hasMark, markDie, markedBy, hmFree } from "@/lib/cast";
import { useL } from "@/lib/i18n";
import { ClassResources } from "@/components/ClassResources";
import { DeathSaves } from "@/components/DeathSaves";
import { Traits } from "@/components/Traits";

const clean = (s) => s.replace(/\*\*/g, "");
const ABK = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha", for: "str", des: "dex", cos: "con", int: "int", sag: "wis", car: "cha" };
// Splits a block of monster text into named entries and finds what can be rolled.
export function parseActions(text) {
  if (!text) return [];
  const srd = /\n|Attack Roll:|Saving Throw:/.test(text) || /^[A-Z][^.;:]{1,60}\. [A-Z]/.test(text);
  const parts = srd ? text.split(/\n(?=[A-Z][^\n.:]{1,60}\. )/) : text.split(/;\s*/);
  return parts.map((raw) => raw.trim()).filter(Boolean).map((raw) => {
    const dot = raw.match(/^([^.:(]{2,60}?)(?: \([^)]*\))?\. /);
    if (!srd) {
      const hitM = raw.match(/ ([+-]\d+) \(/), saveM = raw.match(/TS (\w+) CD (\d+)/);
      return { name: raw.split(/ [+-]\d+ \(| \(|: /)[0].slice(0, 60), text: raw, hit: hitM ? Number(hitM[1]) : null, save: saveM ? [saveM[1], Number(saveM[2])] : null,
        dmg: [...raw.matchAll(/(\d+d\d+(?:[+-]\d+)?)(?: ([a-zà-ù]+))?/g)].map((m) => [m[1], m[2] || ""]) };
    }
    const hit = raw.match(/(?:Attack Roll|to hit)[:,]? ?([+-]\d+)|([+-]\d+) to hit/i);
    const dmg = [...raw.matchAll(/\((\d+d\d+(?: ?[+-] ?\d+)?)\) ?([A-Za-z]+)? ?(?:damage|danni)?/g)].map((m) => [m[1].replace(/ /g, ""), m[2] || ""]);
    const save = raw.match(/([A-Z][a-z]+) Saving Throw: DC (\d+)/);
    return { name: dot ? dot[1] : raw.split(/[.:]/)[0].slice(0, 40), text: clean(dot ? raw.slice(dot[0].length) : raw), hit: hit ? Number(hit[1] || hit[2]) : null, dmg, save: save ? [save[1], Number(save[2])] : null };
  });
}

// What an area effect does, read from its text: damage dice, save ability, DC, half on success.
// First condition named in a rule text (English id or Italian name), if any.
export function condOf(text) {
  const hit = CONDITIONS.filter((c) => !["Invisible", "Exhaustion"].includes(c.id)).map((c) => [c.id, String(text).search(new RegExp(`\\b(${c.id}|${c.n[1].slice(0, -1)})`, "i"))]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]);
  return hit.length ? hit[0][0] : "";
}

export function effectOf(text) {
  const dice = text.match(/(\d+d\d+(?: ?[+-] ?\d+)?)/), save = text.match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) sav/i) || text.match(/TS (For|Des|Cos|Int|Sag|Car)/i), dc = text.match(/(?:DC|CD) (\d+)/);
  const ty = text.match(/\d+d\d+(?: ?[+-] ?\d+)?\)? (?:danni )?(?:da |di )?([A-Za-zà-ù]+)/);
  return { type: ty ? ty[1] : "", dice: dice ? dice[1].replace(/ /g, "") : "", ability: save ? ABK[save[1].toLowerCase()] : "", dc: dc ? Number(dc[1]) : 0, half: true, cond: condOf(text), repeat: /end of each of (its|their) turns?|repeat(s|ing)? th(e|is) sav|fine di ogni suo turno|ripet/i.test(text), rounds: /until the (start|end) of (your|its|the)[^.]{0,30}next turn|fino al(la fine|l.inizio) del[^.]{0,30}prossimo turno/i.test(text) ? 1 : /1 minute|1 minuto/i.test(text) ? 10 : 0 };
}

const TYPES = { taglienti: "slashing", perforanti: "piercing", contundenti: "bludgeoning", fuoco: "fire", freddo: "cold", fulmine: "lightning", tuono: "thunder", acido: "acid", veleno: "poison", necrotici: "necrotic", radiosi: "radiant", psichici: "psychic", forza: "force" };
// 0 = immune, 0.5 = resistant, 1 = normal, for a monster and a damage type (English or Italian).
export const dmgKey = (type) => TYPES[(type || "").toLowerCase()] || (type || "").toLowerCase();
export function resistFactor(monster, type, own = {}) {
  const t = TYPES[(type || "").toLowerCase()] || (type || "").toLowerCase();
  if (!t || !Object.values(TYPES).includes(t)) return 1;
  const has = (s) => String(s || "").toLowerCase().split(";")[0].includes(t);
  return has(monster?.raw?.immune) || (own.immune || []).includes(t) ? 0 : has(monster?.raw?.resist) || (own.resist || []).includes(t) ? 0.5 : 1;
}

export function tokensInArea(s, a) {
  const g = s.map.grid, len = a.size * g, rad = ((a.rot || 0) * Math.PI) / 180;
  return s.tokens.filter((t) => {
    const size = (t.size || 1) * g, dx = t.x + size / 2 - a.x, dy = t.y + size / 2 - a.y;
    if (a.shape === "circle") return Math.hypot(dx, dy) <= len + 1;
    if (a.shape === "square") return dx >= 0 && dy >= 0 && dx <= len && dy <= len;
    const lx = dx * Math.cos(rad) + dy * Math.sin(rad), ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
    return lx > 1 && lx <= len + 1 && Math.abs(ly) <= (a.shape === "cone" ? lx / 2 : g / 2) + 1;
  });
}

const areaSpell = (a) => {
  if (!spellArea({ desc: a.text })) return null;
  const within = a.text.match(/within (\d+) feet/i), self = /emanation|emanazione/i.test(a.text);
  return { id: a.name, n: [a.name, a.name], level: 0, monster: true, desc: a.text, range: self ? "Self" : within ? `${within[1]} feet` : "" };
};

function DamageBox({ last, setLast, tokens, selfId, onHit, onCond, preset }) {
  const { L, N } = useL();
  const fx = last?.fx, cn = fx?.cond ? CONDITIONS.find((c) => c.id === fx.cond) : null;
  const [picked, setTarget] = useState("");
  const target = picked || preset || "";
  if (!last) return null;
  return (
    <div className="sticky top-0 z-10 space-y-2 rounded-md border border-red-400/50 bg-card p-2 text-sm shadow-lg" data-testid="damage-apply">
      <div className="flex items-center justify-between gap-2"><span className="truncate">{last.label}: <b className="font-mono text-red-300" data-testid="damage-total">{last.total}</b></span><button className="text-xs text-muted-foreground" onClick={() => setLast(null)} data-testid="damage-dismiss">✕</button></div>
      <select className="sel h-8" value={target} onChange={(e) => setTarget(e.target.value)} data-testid="damage-target"><option value="">{L("Choose the target…", "Scegli il bersaglio…")}</option>{tokens.filter((t) => t.id !== selfId).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.hp}/{t.hp_max})</option>)}</select>
      <div className="grid grid-cols-4 gap-1">{[["full", L("Apply", "Applica"), 1], ["half", L("Half", "Metà"), 0.5], ["double", L("Double", "Doppi"), 2], ["heal", L("Heal", "Cura"), -1]].map(([k, l, f]) => <Button key={k} size="sm" variant={k === "full" ? "default" : "outline"} className="h-7 px-1 text-xs" disabled={!target} data-testid={`damage-${k}`} onClick={() => onHit([{ id: target, n: Math.floor(last.total * Math.abs(f)) * Math.sign(f), type: last.type }])}>{l}</Button>)}</div>
      {cn && onCond && <Button size="sm" variant="secondary" className="h-7 w-full px-1 text-xs" disabled={!target} data-testid="damage-condition" onClick={() => onCond({ id: target, ability: fx.ability, dc: fx.dc, cond: fx.cond, name: last.label, rounds: fx.rounds, repeat: fx.repeat })}>
        {fx.ability ? `${L("Save", "TS")} ${L(...ABILITIES.find((a) => a[0] === fx.ability).slice(1)).slice(0, 3)} ${L("DC", "CD")} ${fx.dc || 10} → ${N(cn.n)}` : `${L("Apply", "Applica")} ${N(cn.n)}`}</Button>}
    </div>
  );
}

// Attack target: its conditions (and the attacker's) set advantage or disadvantage by themselves.
export const doubleDice = (dice) => String(dice).replace(/(\d*)d(\d+)/g, (_, n, sides) => `${2 * (Number(n) || 1)}d${sides}`);
function useAim(token, tokens, grid, mode, { update, who, onHit, setLast, acOf, onAct, pickTarget, sendHit, turnCheck, rangerLv = 0 } = {}) {
  const { L, N } = useL();
  const [aim, setAim] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const say = (label, r) => r && update((p) => ({ chat: [...p.chat, makeMsg(`${who || token.name} · ${label}`, "", r)].slice(-200) }));
  // One click: d20 against the target's AC, then the damage (dice doubled on a critical), applied to the target.
  // Target is clicked on the map, inside the reach of the attack; beyond normal range the roll has disadvantage.
  // `use`: what the attack costs in the turn ({ want: "attack" | "bonus" | "reaction" | "free", n: attacks per action }).
  const strike = async (name, bonus, dmg, fx, range = [1, 1], use = { want: "attack", n: 1 }) => {
    if (busy) return;
    const kind = use.want === "free" ? "" : turnCheck ? turnCheck(token.id, use.want) : use.want === "attack" ? "action" : use.want;
    if (kind === null) return;
    const job = { name, bonus, dmg, fx, kind, n: use.n || 1 };
    if (!pickTarget) return setPending(job);
    const got = await pickTarget({ tokenId: token.id, name, norm: range[0], long: range[1] });
    if (got !== undefined) run(got?.token || null, job, got?.far);
  };
  const run = async (tgt, job = pending, far = false) => {
    const marked = !!tgt && hasMark(tokens.find((t) => t.id === tgt.id), token.id), base = far ? (mode === "adv" ? "normal" : "dis") : mode;
    const { name, bonus, dmg, fx, kind, n } = job, m = attackMode(token, tgt, grid, marked && rangerLv >= 17 ? (base === "dis" ? "normal" : "adv") : base);
    setPending(null); setAim(tgt?.id || "");
    setBusy(true);
    try {
      const r = await roll3d(`1d20${fmt(bonus)}`, m.mode);
      if (!r) return;
      if (kind) onAct?.(token.id, kind, n);
      const ac = tgt && acOf ? acOf(tgt) : null, hit = r.crit || (!r.fumble && (ac == null || r.total >= ac));
      const verdict = r.crit ? L("CRITICAL HIT!", "COLPO CRITICO!") : r.fumble ? L("critical miss", "fallimento critico") : ac == null ? "" : hit ? L("hit", "colpito") : L("miss", "mancato");
      say(`${name} · ${L("attack", "attacco")}${tgt ? ` → ${tgt.name}${ac != null ? ` (${L("AC", "CA")} ${ac})` : ""}` : ""}${verdict ? ` · ${verdict}` : ""}${far ? ` · ${L("long range: disadvantage", "lunga gittata: svantaggio")}` : ""}${modeNote(m, L, N)}`, r);
      if (!hit) return;
      const hits = [];
      for (const [dice, type] of dmg) {
        const d = await roll3d(r.crit ? doubleDice(dice) : dice);
        if (!d) continue;
        say(`${name} · ${L("damage", "danni")} ${type}${r.crit ? ` · ${L("critical, dice doubled", "critico, dadi raddoppiati")}` : ""}`, d);
        hits.push({ n: d.total, type });
      }
      if (marked && hits.length) {
        const die = markDie(rangerLv), d = await roll3d(r.crit ? doubleDice(die) : die);
        if (d) { say(`${L("Hunter's Mark", "Marchio del Cacciatore")} · ${L("force damage", "danni da forza")}`, d); hits.push({ n: d.total, type: "force" }); }
      }
      if (!hits.length) return;
      if (tgt && (onHit || sendHit)) hits.forEach((h, i) => { const x = { ...h, ko: i ? 0 : r.crit ? 2 : 1 }; return onHit ? onHit([{ id: tgt.id, ...x }]) : sendHit(token.id, tgt.id, x); });
      else setLast({ total: hits.reduce((n, h) => n + h.n, 0), label: name, type: hits[0].type, fx });
    } finally { setBusy(false); }
  };
  const others = tokens.filter((t) => t.id !== token.id && !t.hidden);
  const ui = (pre) => pending && <Modal open onClose={() => setPending(null)} title={`${pending.name}: ${L("who do you attack?", "chi colpisci?")}`} testid={`${pre}-target-picker`}>
    <ul className="space-y-1.5">{others.map((t) => { const m = attackMode(token, t, grid, mode), ac = acOf ? acOf(t) : null; return (
      <li key={t.id}><button className="flex w-full items-center justify-between gap-2 rounded-md border bg-background/60 px-3 py-2 text-left text-sm hover:border-amber-500/60" onClick={() => run(t, pending)} data-testid={`${pre}-target-${t.id}`}>
        <span className="min-w-0"><span className="block truncate text-slate-100">{t.name}</span>{(m.adv.length > 0 || m.dis.length > 0) && <span className={`block text-xs ${m.mode === "adv" ? "text-emerald-300" : m.mode === "dis" ? "text-red-300" : "text-muted-foreground"}`}>{modeNote(m, L, N).trim()}</span>}</span>
        <span className="shrink-0 font-mono text-xs text-muted-foreground">{onHit && ac != null ? `${L("AC", "CA")} ${ac} · ` : ""}{L("HP", "PF")} {onHit ? `${t.hp}/${t.hp_max}` : "?"}</span></button></li>); })}</ul>
    {!others.length && <p className="text-sm text-muted-foreground">{L("No other token on the map.", "Nessun altro segnalino sulla mappa.")}</p>}
    <button className="mt-3 text-xs text-muted-foreground underline hover:text-amber-300" onClick={() => run(null, pending)} data-testid={`${pre}-target-none`}>{L("No target: just roll", "Nessun bersaglio: tira soltanto")}</button>
  </Modal>;
  return { aim, strike, busy, ui };
}

const Modes = ({ mode, setMode, L, pre }) => <div className="flex gap-1">{[["normal", L("Normal", "Normale")], ["adv", L("Advantage", "Vantaggio")], ["dis", L("Disadvantage", "Svantaggio")]].map(([k, l]) => <button key={k} onClick={() => setMode(k)} data-testid={`${pre}-mode-${k}`} className={`chip flex-1 justify-center normal-case ${mode === k ? "chip-on" : ""}`}>{l}</button>)}</div>;

export function MonsterSheet({ token, monster, update, tokens = [], onArea, onHit, onCond, grid = 50, acOf, onAct, pickTarget, sendHit, turnCheck }) {
  const { L, N } = useL();
  const [mode, setMode] = useState("normal");
  const [last, setLast] = useState(null);
  const aim = useAim(token || {}, tokens, grid, mode, { update, onHit, setLast, acOf, onAct, pickTarget, sendHit, turnCheck });
  if (!monster) return <p className="text-sm text-muted-foreground" data-testid="monster-sheet-empty">{token ? L("This token has no sheet.", "Questo segnalino non ha una scheda.") : L("Select a token to see its sheet, attacks and reactions.", "Seleziona un segnalino per vedere scheda, attacchi e reazioni.")}</p>;
  const say = (label, r) => r && update((p) => ({ chat: [...p.chat, makeMsg(`${token.name} · ${label}`, "", r)].slice(-200) }));
  const NUM = { two: 2, three: 3, four: 4, five: 5, due: 2, tre: 3, quattro: 4, cinque: 5 };
  const mm = String(N(monster.raw.actions) || "").match(/(?:Multiattack|Multiattacco)[^\n;]*?\b(two|three|four|five|due|tre|quattro|cinque)\b/i), multi = mm ? NUM[mm[1].toLowerCase()] : 1;
  const blocks = [["traits", L("Traits", "Tratti")], ["actions", L("Actions", "Azioni")], ["bonus", L("Bonus actions", "Azioni bonus")], ["reactions", L("Reactions", "Reazioni")], ["legendary", L("Legendary actions", "Azioni leggendarie")]];
  const acts = parseActions(N(monster.raw.actions)).filter((x) => x.hit !== null);
  const refOf = (a, key) => (key !== "actions" && a.hit === null ? acts.find((x) => a.text.toLowerCase().includes(x.name.toLowerCase().replace(/\s*\(.*\)$/, ""))) : null);
  return (
    <div className="space-y-4" data-testid="monster-sheet">
      <div className="flex gap-3">
        {monster.image && <img src={monster.image} alt="" className="gv-icon h-20 w-20 rounded-lg border object-cover" />}
        <div className="min-w-0"><div className="font-display text-lg text-amber-100" data-testid="monster-sheet-name">{token.name}</div><div className="eyebrow">{monster.sub}</div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs"><span className="chip">CA {monster.ac}</span><span className="chip">PF {token.hp}/{token.hp_max}</span>{monster.raw.speed && <span className="chip normal-case">{N(monster.raw.speed)}</span>}</div></div>
      </div>
      <div className="grid grid-cols-6 gap-1">{ABILITIES.map(([k, en, itn], i) => { const m = mod(monster.abilities[i]); return (
        <button key={k} className="rounded-md border bg-background/60 py-1 text-center transition-colors hover:border-amber-500/60" title={L("Roll check", "Tira la prova")} data-testid={`monster-ability-${k}`} onClick={async () => say(L(en, itn), await roll3d(`1d20${fmt(m)}`, mode))}>
          <div className="eyebrow">{L(en, itn).slice(0, 3)}</div><div className="font-mono text-sm text-amber-300">{fmt(m)}</div></button>); })}</div>
      <Modes mode={mode} setMode={setMode} L={L} pre="monster" />
      {aim.ui("monster")}
      <p className="text-[11px] text-muted-foreground">{L("Press Attack and choose who you hit: the d20 is rolled against the target's AC, then the damage (doubled dice on a critical) is rolled and applied.", "Premi Attacca e clicca sulla mappa chi colpisci, entro la portata dell'attacco: tira il d20 contro la sua CA, poi i danni (dadi doppi col critico) e glieli toglie.")}</p>
      {onHit && <DamageBox last={last} setLast={setLast} tokens={tokens} selfId={token.id} onHit={onHit} onCond={onCond} preset={aim.aim} />}
      {blocks.map(([key, label]) => { const list = parseActions(N(monster.raw[key])); return list.length > 0 && (
        <div key={key} data-testid={`monster-${key}`}>
          <div className="eyebrow mb-1.5 text-amber-300/90">{label}</div>
          <ul className="space-y-2">{list.map((a, i) => (
            <li key={`${a.name}${i}`} className="rounded-md border bg-background/50 p-2 text-sm" data-testid={`monster-action-${key}-${i}`}>
              <div className="font-medium text-slate-100">{a.name}</div>
              <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{a.text}</p>
              {(a.hit !== null || a.dmg.length > 0 || a.save || areaSpell(a) || refOf(a, key)) && <div className="mt-1.5 flex flex-wrap gap-1.5">
                {a.hit !== null && <Button size="sm" className="h-7 px-2 text-xs" data-testid={`monster-hit-${key}-${i}`} disabled={aim.busy} onClick={() => aim.strike(a.name, a.hit, a.dmg, effectOf(a.text), attackRange({ text: a.text }), { want: { bonus: "bonus", reactions: "reaction", legendary: "free" }[key] || "attack", n: multi })}>{L("Attack", "Attacca")} {fmt(a.hit)}</Button>}
                {refOf(a, key) && (() => { const r = refOf(a, key); return <Button size="sm" className="h-7 px-2 text-xs" data-testid={`monster-ref-${key}-${i}`} disabled={aim.busy} onClick={() => aim.strike(`${a.name} · ${r.name}`, r.hit, r.dmg, effectOf(r.text), attackRange({ text: r.text }), { want: { bonus: "bonus", reactions: "reaction", legendary: "free" }[key] || "attack", n: 1 })}>{r.name} {fmt(r.hit)}</Button>; })()}
                {a.dmg.map(([dice, type], j) => <Button key={j} size="sm" variant="outline" className="h-7 px-2 font-mono text-xs" data-testid={`monster-dmg-${key}-${i}-${j}`} onClick={async () => { const r = await roll3d(dice); say(`${a.name} · ${L("damage", "danni")} ${type}`, r); if (r) setLast({ total: r.total, label: `${a.name} ${type}`, type, fx: effectOf(a.text) }); }}>{dice} {type}</Button>)}
                {onArea && areaSpell(a) && <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" data-testid={`monster-area-${key}-${i}`} onClick={() => onArea(areaSpell(a))}>{L("Show area", "Mostra area")}</Button>}
                {a.save && <span className="chip border-violet-400/50 text-violet-200" data-testid={`monster-save-${key}-${i}`}>{L("Save", "TS")} {a.save[0].slice(0, 3)} · CD {a.save[1]}</span>}
              </div>}
            </li>))}</ul>
        </div>); })}
    </div>
  );
}

export function CharSheet({ token, ch, spells, update, tokens = [], onCast, onHit, who, onSave, onCond, grid = 50, acOf, onAct, pickTarget, sendHit, turnCheck, moveMark, downState, stabilize, deathTurn }) {
  const { L, N } = useL();
  const [mode, setMode] = useState("normal");
  const [last, setLast] = useState(null);
  const d = derive(ch);
  const say = (label, r) => r && update((p) => ({ chat: [...p.chat, makeMsg(`${who || token.name} · ${label}`, "", r)].slice(-200) }));
  const d20 = async (label, bonus) => say(label, await roll3d(`1d20${fmt(bonus)}`, mode));
  const rangerLv = d.parts.find((x) => x.id === "ranger")?.level || 0, markTok = markedBy(tokens, token.id);
  const aim = useAim(token, tokens, grid, mode, { update, who, onHit, setLast, acOf, onAct, pickTarget, sendHit, turnCheck, rangerLv });

  const attacks = attacksOf(ch, d);
  const lv = (id) => d.parts.find((x) => x.id === id)?.level || 0;
  const nAtk = Math.max(1, lv("fighter") >= 20 ? 4 : lv("fighter") >= 11 ? 3 : lv("fighter") >= 5 ? 2 : 1, ["barbarian", "monk", "paladin", "ranger"].some((k) => lv(k) >= 5) ? 2 : 1);
  const psi = psiDice(d.parts[0].level), psiUsed = Math.min(psi.n, ch.extra?.psi_used || 0);
  const rollPsi = async (label, spend) => { const r = await roll3d(`1d${psi.die}`); if (!r) return; say(label, r); if (spend) onSave({ extra: { ...ch.extra, psi_used: psiUsed + 1 } }); };
  const known = [...(ch.cantrips || []), ...(ch.spells || [])].map((id) => spells.find((x) => x.id === id)).filter(Boolean).sort((a, b) => a.level - b.level);
  const cell = "rounded-md border bg-background/60 py-1 text-center transition-colors hover:border-amber-500/60";
  if (token.hp_max > 0 && token.hp <= 0) return (
    <div className="space-y-4" data-testid="char-sheet-panel">
      <div><div className="font-display text-lg text-amber-100" data-testid="char-panel-name">{ch.name}</div><div className="mt-1 flex flex-wrap gap-1 text-xs"><span className="chip" data-testid="char-panel-hp">PF 0/{token.hp_max}</span></div></div>
      <DeathSaves ch={ch} hp={token.hp} save={onSave} say={say} turn={deathTurn?.(token.id)} notify={(text) => update((p) => ({ chat: [...p.chat, makeMsg(who || token.name, text)].slice(-200) }))} />
      <p className="text-xs text-muted-foreground" data-testid="char-down-note">{L("Down: no attacks, spells or other actions until you are healed.", "A terra: niente attacchi, incantesimi o altre azioni finché non vieni curato.")}</p>
    </div>);
  return (
    <div className="space-y-4" data-testid="char-sheet-panel">
      <DeathSaves ch={ch} hp={token.hp} save={onSave} />
      {stabilize && tokens.filter((t) => t.id !== token.id && t.kind === "character" && t.hp_max > 0 && t.hp <= 0 && !t.hidden && edgeCells(token, t, grid) <= 0.5 && !downState?.(t)).map((t) => (
        <Button key={t.id} size="sm" variant="outline" className="w-full border-emerald-500/50 text-xs" data-testid={`stabilize-${t.id}`} onClick={async () => {
          const kind = turnCheck ? turnCheck(token.id, "action") : "action";
          if (kind === null) return;
          const r = await roll3d(`1d20${fmt(d.skills.find((x) => x.k === "medicine")?.bonus ?? d.mods.wis)}`, mode);
          if (!r) return;
          onAct?.(token.id, "action");
          say(`${L("Medicine to stabilize", "Medicina per stabilizzare")} ${t.name} · ${L("DC", "CD")} 10 · ${r.total >= 10 ? L("stable!", "stabilizzato!") : L("failed", "fallita")}`, r);
          if (r.total >= 10) stabilize(t);
        }}>{L("Stabilize", "Stabilizza")} {t.name} ({L("Medicine DC 10", "Medicina CD 10")})</Button>))}
      <div className="flex gap-3">
        <div className="min-w-0"><div className="font-display text-lg text-amber-100" data-testid="char-panel-name">{ch.name}</div><div className="eyebrow">{d.cls ? N(d.cls.n) : ""} · {L("Level", "Livello")} {d.lvl}</div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs"><span className="chip">CA {d.ac}</span><span className="chip" data-testid="char-panel-hp">PF {token.hp}/{token.hp_max}</span>{d.spell && <span className="chip">{L("Spell DC", "CD inc.")} {d.spell.dc}</span>}</div></div>
      </div>
      <Modes mode={mode} setMode={setMode} L={L} pre="char" />
      {aim.ui("char")}
      <p className="text-[11px] text-muted-foreground">{L("Press Attack and choose who you hit: the d20 is rolled against the target's AC, then the damage (doubled dice on a critical) is rolled and applied.", "Premi Attacca e clicca sulla mappa chi colpisci, entro la portata dell'attacco: tira il d20 contro la sua CA, poi i danni (dadi doppi col critico) e glieli toglie.")}</p>
      {(rangerLv > 0 || markTok) && <div className="space-y-1 rounded-md border border-red-500/40 bg-red-500/5 p-2 text-xs" data-testid="char-mark">
        <div className="flex items-center justify-between gap-2"><span className="eyebrow text-red-300">{L("Hunter's Mark", "Marchio del Cacciatore")}</span>{rangerLv > 0 && <span className="font-mono" data-testid="char-mark-free">{L("free uses", "usi gratuiti")} {Math.max(0, hmFree(rangerLv) - (ch.extra?.hm_used || 0))}/{hmFree(rangerLv)}</span>}</div>
        {markTok ? <div className="flex items-center justify-between gap-2"><span data-testid="char-mark-target">{L("Marked", "Marchiato")}: <b>{markTok.name}</b> · +{markDie(rangerLv)} {L("force", "forza")}{rangerLv >= 17 ? ` · ${L("advantage", "vantaggio")}` : ""}</span>
          {moveMark && <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={markTok.hp > 0} title={markTok.hp > 0 ? L("Only when the marked creature is at 0 HP", "Solo quando il marchiato è a 0 PF") : ""} onClick={() => moveMark(token.id)} data-testid="char-mark-move">{L("Move mark", "Sposta il marchio")}</Button>}</div>
          : <p className="text-muted-foreground">{L("Cast it from the spell list (bonus action), then click the creature on the map.", "Lancialo dagli incantesimi (azione bonus), poi clicca la creatura sulla mappa.")}</p>}
      </div>}
      <ClassResources ch={ch} d={d} save={onSave} compact />
      <details open><summary className="eyebrow cursor-pointer" data-testid="char-traits-toggle">{L("Traits and features", "Tratti e privilegi")}</summary><div className="mt-2"><Traits compact ch={ch} d={d} save={onSave} say={say} gate={(a) => { if (a !== "reaction" || !turnCheck) return true; if (turnCheck(token.id, "reaction") === null) return false; onAct?.(token.id, "reaction"); return true; }} announce={(text) => update((p) => ({ chat: [...p.chat, makeMsg(who || token.name, `${token.name} ${text}`)].slice(-200) }))} /></div></details>
      <div><div className="eyebrow mb-1">{L("Checks", "Prove")}</div><div className="grid grid-cols-6 gap-1">{ABILITIES.map(([k, en, itn]) => <button key={k} className={cell} data-testid={`char-ability-${k}`} onClick={() => d20(L(en, itn), d.mods[k])}><div className="eyebrow">{L(en, itn).slice(0, 3)}</div><div className="font-mono text-sm text-amber-300">{fmt(d.mods[k])}</div></button>)}</div></div>
      <div><div className="eyebrow mb-1">{L("Saving throws", "Tiri salvezza")}</div><div className="grid grid-cols-6 gap-1">{d.saves.map((sv) => { const [, en, itn] = ABILITIES.find((a) => a[0] === sv.k); return <button key={sv.k} className={`${cell} ${sv.prof ? "border-amber-500/40" : ""}`} data-testid={`char-save-${sv.k}`} onClick={() => d20(`${L("Save", "TS")} ${L(en, itn)}`, sv.bonus)}><div className="eyebrow">{L(en, itn).slice(0, 3)}</div><div className="font-mono text-sm text-amber-300">{fmt(sv.bonus)}</div></button>; })}</div></div>
      <details open><summary className="eyebrow cursor-pointer" data-testid="char-skills-toggle">{L("Skills", "Abilità")}</summary>
        {ABILITIES.filter(([k]) => d.skills.some((x) => x.ab === k)).map(([k, en, itn]) => <div key={k} className="mt-2" data-testid={`char-skills-${k}`}><div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400/80">{L(en, itn)} {fmt(d.mods[k])}</div>
        <div className="grid grid-cols-2 gap-1">{d.skills.filter((x) => x.ab === k).map((sk) => <button key={sk.k} className={`flex items-center justify-between rounded border px-2 py-1 text-xs hover:border-amber-500/60 ${sk.prof ? "border-amber-500/40 text-amber-100" : "text-muted-foreground"}`} data-testid={`char-skill-${sk.k}`} onClick={() => d20(N(sk.n), sk.bonus)}><span className="truncate">{sk.exp ? "●● " : sk.prof ? "● " : ""}{N(sk.n)}</span><b className="font-mono">{fmt(sk.bonus)}</b></button>)}</div></div>)}</details>
      {ch.cls === "psion" && <div className="rounded-md border border-violet-400/40 p-2" data-testid="char-psi">
        <div className="flex items-center justify-between"><span className="eyebrow text-violet-300">{L("Psionic energy", "Energia psionica")}</span><span className="font-mono text-xs" data-testid="char-psi-count">{psi.n - psiUsed}/{psi.n} d{psi.die}</span></div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Button size="sm" className="h-7 px-2 text-xs" disabled={psiUsed >= psi.n || !onSave} onClick={() => rollPsi(L("Psionic die", "Dado psionico"), true)} data-testid="char-psi-spend">{L("Roll and spend", "Tira e consuma")}</Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => rollPsi(L("Psionic die (kept)", "Dado psionico (non consumato)"), false)} data-testid="char-psi-keep">{L("Roll only", "Solo tira")}</Button>
        </div>
        <ul className="mt-2 space-y-1.5">{DISCIPLINES.filter(([name]) => (ch.extra?.disciplines || []).includes(name)).map(([name, text]) => <li key={name} className="text-xs text-muted-foreground" data-testid={`char-discipline-${name}`}>
          <button className="chip mr-1 normal-case text-violet-200 hover:text-amber-300" disabled={psiUsed >= psi.n || !onSave} onClick={() => rollPsi(name, true)} data-testid={`char-discipline-use-${name}`}>{name}</button>{text}</li>)}</ul>
      </div>}
      {onHit && <DamageBox last={last} setLast={setLast} tokens={tokens} selfId={token.id} onHit={onHit} onCond={onCond} preset={aim.aim} />}
      {attacks.length > 0 && <div data-testid="char-attacks"><div className="eyebrow mb-1.5 text-amber-300/90">{L("Attacks", "Attacchi")}</div>
        <ul className="space-y-2">{attacks.map(({ id: wid, n: wn, props, hit, dmg, type }) => <li key={wid} className="rounded-md border bg-background/50 p-2 text-sm">
          <div className="font-medium text-slate-100">{N(wn)}</div><div className="text-xs text-muted-foreground">{props}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Button size="sm" className="h-7 px-2 text-xs" data-testid={`char-hit-${wid}`} disabled={aim.busy} onClick={() => aim.strike(N(wn), hit, [[dmg, type]], null, attackRange({ id: wid, props: String(props || "") }), { want: "attack", n: nAtk })}>{L("Attack", "Attacca")} {fmt(hit)}</Button>
            <Button size="sm" variant="outline" className="h-7 px-2 font-mono text-xs" data-testid={`char-dmg-${wid}`} onClick={async () => { const r = await roll3d(dmg); say(`${N(wn)} · ${L("damage", "danni")}`, r); if (r) setLast({ total: r.total, label: N(wn), type }); }}>{dmg} {type}</Button>
          </div></li>)}</ul></div>}
      {known.length > 0 && <div data-testid="char-spells"><div className="eyebrow mb-1.5 text-amber-300/90">{L("Spells (click to aim)", "Incantesimi (clicca per mirare)")}</div>
        <div className="flex flex-wrap gap-1.5">{known.map((x) => <button key={x.key} className="chip normal-case hover:text-amber-300" onClick={() => onCast(x)} data-testid={`char-spell-${x.id}`}>{x.level > 0 && <b>{x.level}</b>}{N(x.n)}</button>)}</div></div>}
    </div>
  );
}

export function AreaDamage({ s, job, characters, monsters, onHit, onClose, update }) {
  const { L, N } = useL();
  const fx = job.fx;
  const [dice, setDice] = useState(fx.dice);
  const [dc, setDc] = useState(fx.dc || 10);
  const [ab, setAb] = useState(fx.ability);
  const [half, setHalf] = useState(fx.half);
  const [res, setRes] = useState(null);
  const caster = s.tokens.find((t) => t.id === job.casterId);
  // Chosen targets (no area) must be inside the range of the effect.
  const targets = (job.area ? tokensInArea(s, job.area) : s.tokens.filter((t) => !caster || !(job.range > 0) || edgeCells(caster, t, s.map.grid) <= job.range - 0.5)).filter((t) => t.id !== job.casterId);
  const [off, setOff] = useState(() => (job.area ? {} : Object.fromEntries(s.tokens.map((t) => [t.id, true]))));
  const [cond, setCond] = useState(fx.cond || "");
  const [rounds, setRounds] = useState(fx.rounds || 0);
  const [repeat, setRepeat] = useState(!!fx.repeat);
  const bonus = (t) => {
    if (!ab) return 0;
    if (t.kind === "character") { const ch = characters.find((c) => c.id === t.ref); return ch ? derive(ch).saves.find((x) => x.k === ab)?.bonus || 0 : 0; }
    const m = monsters.find((x) => x.key === t.ref);
    return m ? mod(m.abilities[ABILITIES.findIndex((a) => a[0] === ab)]) : 0;
  };
  const roll = async () => {
    const r = dice ? await roll3d(dice) : { total: 0 };
    if (!r) return;
    if (dice) update((p) => ({ chat: [...p.chat, makeMsg(`${job.name} · ${L("damage", "danni")}`, "", r)].slice(-200) }));
    setRes({ total: r.total, saves: Object.fromEntries(targets.map((t) => { const d = 1 + Math.floor(Math.random() * 20), b = bonus(t); return [t.id, ab ? rollSave(t, ab, b, dc) : { d, b, ok: false }]; })) });
  };
  const dmgOf = (t) => (off[t.id] ? 0 : res.saves[t.id]?.ok ? (half ? Math.floor(res.total / 2) : 0) : res.total);
  const apply = () => {
    if (ab) update((p) => ({ chat: [...p.chat, makeMsg("DM", `${job.name} · ${L("saves", "tiri salvezza")} CD ${dc}: ${targets.filter((t) => !off[t.id]).map((t) => `${t.name} ${res.saves[t.id].auto ? L("auto-fail", "fallisce in automatico") : res.saves[t.id].d + res.saves[t.id].b}${res.saves[t.id].dis ? ` (${L("disadv.", "svant.")})` : ""} ${res.saves[t.id].ok ? "✓" : "✗"}`).join(", ")}`)].slice(-200) }));
    onHit(targets.map((t) => ({ id: t.id, n: dmgOf(t), type: fx.type })).filter((x) => x.n > 0));
    const failed = cond ? targets.filter((t) => !off[t.id] && !(ab && res.saves[t.id]?.ok)).map((t) => t.id) : [];
    if (failed.length) update((p) => ({ tokens: p.tokens.map((t) => (failed.includes(t.id) ? addCond(t, cond, condMeta(p, { ability: ab, dc }, rounds, repeat && !!ab)) : t)),
      chat: [...p.chat, makeMsg("DM", `${N(CONDITIONS.find((c) => c.id === cond).n)}: ${targets.filter((t) => failed.includes(t.id)).map((t) => t.name).join(", ")}`)].slice(-200) }));
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`${job.name}: ${L("area damage", "danni ad area")}`} testid="area-damage">
      <div className="grid grid-cols-4 gap-2 text-xs">
        <label className="col-span-2"><span className="eyebrow">{L("Damage", "Danni")}</span><Input className="h-8 font-mono" value={dice} onChange={(e) => setDice(e.target.value)} data-testid="area-dice" /></label>
        <label><span className="eyebrow">{L("Save", "TS")}</span><select className="sel h-8" value={ab} onChange={(e) => setAb(e.target.value)} data-testid="area-ability"><option value="">{L("None", "Nessuno")}</option>{ABILITIES.map(([k, en, itn]) => <option key={k} value={k}>{L(en, itn).slice(0, 3)}</option>)}</select></label>
        <label><span className="eyebrow">CD</span><Input type="number" className="h-8" value={dc} onChange={(e) => setDc(Number(e.target.value) || 0)} data-testid="area-dc" /></label>
      </div>
      {ab && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-500" checked={half} onChange={(e) => setHalf(e.target.checked)} data-testid="area-half" />{L("Half damage on a successful save", "Danni dimezzati se il tiro salvezza riesce")}</label>}
      <label className="flex items-center gap-2 text-sm"><span className="eyebrow shrink-0">{ab ? L("Condition on a failed save", "Condizione se il TS fallisce") : L("Condition applied", "Condizione applicata")}</span>
        <select className="sel h-8" value={cond} onChange={(e) => setCond(e.target.value)} data-testid="area-condition"><option value="">{L("None", "Nessuna")}</option>{CONDITIONS.map((c) => <option key={c.id} value={c.id}>{N(c.n)}</option>)}</select></label>
      {cond && <div className="flex flex-wrap items-center gap-3 text-xs" data-testid="area-cond-duration">
        <label className="flex items-center gap-1.5"><span className="eyebrow">{L("Lasts (rounds, 0 = until removed)", "Dura (round, 0 = finché la togli)")}</span><Input type="number" min={0} className="h-8 w-16" value={rounds} onChange={(e) => setRounds(Math.max(0, Number(e.target.value) || 0))} data-testid="area-cond-rounds" /></label>
        {ab && <label className="flex items-center gap-1.5"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} data-testid="area-cond-repeat" />{L("New save at the end of each of its turns", "Nuovo TS alla fine di ogni suo turno")}</label>}
      </div>}
      {!job.area && <p className="text-xs text-muted-foreground">{job.range > 0 ? L(`Only tokens within ${job.range * 1.5} m are listed. `, `Sono elencati solo i segnalini entro ${job.range * 1.5} m. `) : ""}{L("No area: tick the targets.", "Nessuna area: spunta i bersagli.")}</p>}
      {!targets.length && <p className="text-sm text-muted-foreground" data-testid="area-empty">{L("No token inside the area.", "Nessun segnalino dentro l'area.")}</p>}
      <ul className="space-y-1.5" data-testid="area-targets">{targets.map((t) => { const sv = res?.saves[t.id]; return (
        <li key={t.id} className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${off[t.id] ? "opacity-40" : ""}`} data-testid={`area-target-${t.id}`}>
          <input type="checkbox" className="accent-amber-500" checked={!off[t.id]} onChange={(e) => setOff({ ...off, [t.id]: !e.target.checked })} data-testid={`area-include-${t.id}`} />
          <span className="min-w-0 flex-1 truncate">{t.name} <span className="text-xs text-muted-foreground">({t.hp}/{t.hp_max})</span></span>
          {sv && ab && <button className={`chip normal-case ${sv.ok ? "border-emerald-400/60 text-emerald-300" : "border-red-400/60 text-red-300"}`} title={L("Click to flip", "Clicca per invertire")} data-testid={`area-save-${t.id}`}
            onClick={() => setRes({ ...res, saves: { ...res.saves, [t.id]: { ...sv, ok: !sv.ok } } })}>{sv.auto ? L("auto", "auto") : `${sv.d}${fmt(sv.b)} = ${sv.d + sv.b}`}{sv.dis ? ` ${L("dis.", "svant.")}` : ""} {sv.ok ? L("saved", "riuscito") : L("failed", "fallito")}</button>}
          {res && <b className="w-10 text-right font-mono text-red-300" data-testid={`area-dmg-${t.id}`}>-{dmgOf(t)}</b>}
        </li>); })}</ul>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={!targets.length} onClick={roll} data-testid="area-roll">{res ? L("Roll again", "Ritira") : dice ? L("Roll damage and saves", "Tira danni e tiri salvezza") : L("Roll saves", "Tira i tiri salvezza")}</Button>
        <Button disabled={!res} onClick={apply} data-testid="area-apply">{L("Apply", "Applica")}</Button>
      </div>
    </Modal>
  );
}
