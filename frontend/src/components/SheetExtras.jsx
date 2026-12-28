import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { api, useList } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field, Modal } from "@/components/common";
import { ABILITIES, CLASS, CLASSES } from "@/data/rules";
import { FEATS } from "@/data/catalog";
import { derive, spellLimits } from "@/lib/charcalc";
import { roll3d } from "@/lib/dice3d";
import { restTraits } from "@/components/Traits";
import { spellFits } from "@/lib/privatePack";
import { useL } from "@/lib/i18n";
import { restResources } from "@/data/features";
import { MulticlassWarn } from "@/components/MulticlassWarn";
import { FORBIDDEN, SCHOOL_IT } from "@/data/investigator";

export function SpellSlots({ ch, d, save }) {
  const { L } = useL();
  const used = ch.extra?.slots_used || {};
  const rows = d.spell.slots.pact ? [["pact", `${L("Pact", "Patto")} · ${L("lv", "liv")} ${d.spell.slots.level}`, d.spell.slots.pact]] : d.spell.slots.list.map((n, i) => [String(i + 1), `${i + 1}°`, n]);
  const set = (k, n) => save({ extra: { ...ch.extra, slots_used: { ...used, [k]: n } } });
  return (
    <div className="mb-4 space-y-1.5" data-testid="spell-slots">
      {rows.map(([k, label, total]) => { const u = Math.min(used[k] || 0, total); return (
        <div key={k} className="flex items-center gap-3">
          <span className="eyebrow w-24 shrink-0">{label}</span>
          <div className="flex flex-wrap gap-1.5">{Array.from({ length: total }, (_, i) => (
            <button key={i} aria-label={`slot ${k} ${i + 1}`} data-testid={`slot-${k}-${i}`} onClick={() => set(k, i < u ? i : i + 1)}
              className={`h-5 w-5 rounded-full border-2 transition-colors ${i < u ? "border-slate-600 bg-slate-700" : "border-amber-400 bg-amber-400/80 shadow-[0_0_8px_rgba(244,198,89,.5)]"}`} />))}</div>
          <span className="font-mono text-xs text-muted-foreground" data-testid={`slot-left-${k}`}>{total - u}/{total}</span>
        </div>); })}
      <p className="text-xs text-muted-foreground">{L("Tap a slot to mark it as used. A long rest restores them all.", "Tocca uno slot per segnarlo come usato. Il riposo lungo li ripristina tutti.")}</p>
    </div>
  );
}

const CHOICE = { ASI: "General", "Epic Boon": "Epic Boon", "Fighting Style": "Fighting Style" };

export function LevelUp({ ch, open, onClose, onApply, spells = [] }) {
  const { L, N } = useL();
  const [target, setTarget] = useState(ch.cls);
  const d = derive(ch), cls = target === ch.cls ? d.cls : CLASS[target] || d.cls, lvl = ch.level + 1, main = target === ch.cls;
  const clsLvl = (d.parts.find((c) => c.id === target)?.level || 0) + 1;
  const sub = cls?.hbSubs?.[main ? ch.subclass : d.parts.find((c) => c.id === target)?.subclass];
  const gained = [...(cls?.features[clsLvl] || []), ...(sub?.features?.[clsLvl] || []).map((f) => (sub.names?.[f] ? N(sub.names[f]) : f))];
  const choice = gained.find((f) => CHOICE[f]);
  const options = FEATS.filter((f) => f.category === CHOICE[choice]);
  const avg = cls ? cls.hd / 2 + 1 : 0;
  const [mode, setMode] = useState("avg");
  const [rolled, setRolled] = useState(null);
  const [subclass, setSubclass] = useState(ch.subclass);
  const [feat, setFeat] = useState("");
  const [a1, setA1] = useState("str");
  const [a2, setA2] = useState("str");
  const [picks, setPicks] = useState([]);
  const [seen, setSeen] = useState(null);
  const [swap, setSwap] = useState("");
  if (!cls) return null;
  const mc = ch.extra?.multiclass || [];
  const multiclass = main ? mc : mc.some((m) => m.cls === target) ? mc.map((m) => (m.cls === target ? { ...m, level: clsLvl } : m)) : [...mc, { cls: target, level: 1, subclass: "" }];
  const lim = spellLimits({ ...ch, level: lvl, extra: { ...ch.extra, multiclass } });
  const known = new Set([...(ch.cantrips || []), ...(ch.spells || [])]);
  const pool = lim ? spells.filter((x) => !known.has(x.id) && x.level <= lim.maxLevel && spellFits(x, lim.classes)).sort((a, b) => a.level - b.level || N(a.n).localeCompare(N(b.n))) : [];
  const swapIsC = (ch.cantrips || []).includes(swap);
  const room = lim ? { c: Math.max(0, lim.cantrips - (ch.cantrips || []).length + (swap && swapIsC ? 1 : 0)), s: Math.max(0, lim.prepared - (ch.spells || []).length + (swap && !swapIsC ? 1 : 0)) } : { c: 0, s: 0 };
  const nameOf = (id) => { const x = spells.find((y) => y.id === id); return x ? N(x.n) : id; };
  const picked = picks.map((id) => pool.find((x) => x.id === id)).filter(Boolean), nC = picked.filter((x) => x.level === 0).length, nS = picked.length - nC;
  const toggle = (x) => { setSeen(x); setPicks((p) => (p.includes(x.id) ? p.filter((i) => i !== x.id) : (x.level === 0 ? nC < room.c : nS < room.s) ? [...p, x.id] : p)); };
  const featId = feat || options[0]?.id;
  const fTxt = [].concat(options.find((f) => f.id === featId)?.desc || "").map((x) => N(x)).join(" ");
  const incr = featId && featId !== "Ability Score Improvement" && /\+1|increase|aumenta/i.test(fTxt) ? (ABILITIES.filter(([, en, itn]) => fTxt.includes(en) || fTxt.includes(itn)).length ? ABILITIES.filter(([, en, itn]) => fTxt.includes(en) || fTxt.includes(itn)) : /choice|scelta/i.test(fTxt) ? ABILITIES : []) : [];
  const incAb = incr.some(([k]) => k === a1) ? a1 : incr[0]?.[0];
  const needSub = main && clsLvl >= 3 && !ch.subclass;
  const hpDie = mode === "roll" ? rolled : avg;
  const apply = () => {
    const abilities = { ...ch.abilities };
    if (featId === "Ability Score Improvement") [a1, a2].forEach((a) => { abilities[a] = Math.min(20, abilities[a] + 1); });
    else if (choice && incAb) abilities[incAb] = Math.min(20, (abilities[incAb] ?? 10) + 1);
    const body = { ...ch, cantrips: [...(ch.cantrips || []).filter((i) => i !== swap), ...picked.filter((x) => x.level === 0).map((x) => x.id)], spells: [...(ch.spells || []).filter((i) => i !== swap), ...picked.filter((x) => x.level > 0).map((x) => x.id)], level: lvl, subclass, abilities, feats: choice ? [...(ch.feats || []), featId] : ch.feats || [], extra: { ...ch.extra, multiclass, ...(Number(ch.extra?.hp_manual) > 0 ? { hp_manual: Number(ch.extra.hp_manual) + Math.max(1, hpDie + d.mods.con) + (ch.species === "Dwarf" ? 1 : 0) + (d.feats.includes("Tough") ? 2 : 0) } : { hp_bonus: (ch.extra?.hp_bonus || 0) + (hpDie - avg) }) } };
    body.hp_current = (ch.hp_current ?? d.hp) + (derive(body).hp - d.hp);
    onApply(body);
  };
  return (
    <Modal open={open} onClose={onClose} title={`${L("Level up to", "Sali al livello")} ${lvl}`} testid="levelup-dialog">
      <div className="space-y-5">
        <Field label={L("Class to advance (pick another one to multiclass)", "Classe in cui salire (scegline un'altra per multiclassare)")}>
          <select className="sel" value={target} onChange={(e) => { setTarget(e.target.value); setMode("avg"); setPicks([]); }} data-testid="levelup-class">{CLASSES.map((c) => { const has = d.parts.find((p) => p.id === c.id); return <option key={c.id} value={c.id}>{N(c.n)}{has ? ` (${has.level} → ${has.level + 1})` : ` (${L("new", "nuova")})`}</option>; })}</select></Field>
        <MulticlassWarn ids={[...new Set([...d.parts.map((p) => p.id), target])]} scores={d.scores} />
        <section><div className="eyebrow mb-2">{L("Hit points", "Punti ferita")} · d{cls.hd}</div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={mode === "avg" ? "default" : "outline"} onClick={() => setMode("avg")} data-testid="levelup-hp-avg">{L("Average", "Media")} (+{avg})</Button>
            <Button size="sm" variant={mode === "roll" ? "default" : "outline"} data-testid="levelup-hp-roll" disabled={mode === "roll" && rolled != null} onClick={async () => { const r = await roll3d(`1d${cls.hd}`); if (r) { setRolled(r.total); setMode("roll"); } }}>{L("Roll the die", "Tira il dado")} d{cls.hd}{mode === "roll" ? ` (+${rolled})` : ""}</Button>
            <span className="text-sm text-muted-foreground" data-testid="levelup-hp-gain">+{hpDie + d.mods.con} {L("HP with Constitution", "PF con Costituzione")}</span>
          </div></section>
        <section><div className="eyebrow mb-2">{L("New features", "Nuovi privilegi")}</div>
          <ul className="space-y-1 text-sm" data-testid="levelup-features">{gained.map((f) => <li key={f} className="rounded-lg border bg-background/50 px-3 py-1.5">{f}</li>)}{!gained.length && <li className="text-muted-foreground">{L("No new class features at this level.", "Nessun nuovo privilegio a questo livello.")}</li>}</ul></section>
        {needSub && <Field label={L("Choose your subclass", "Scegli la sottoclasse")}><select className="sel" value={subclass} onChange={(e) => setSubclass(e.target.value)} data-testid="levelup-subclass"><option value="">—</option>{cls.subs.map((s) => <option key={s} value={s}>{cls.hbSubs?.[s]?.n ? N(cls.hbSubs[s].n) : s}</option>)}</select></Field>}
        {choice && <section className="space-y-2">
          <Field label={L("Feat", "Talento")}><select className="sel" value={featId} onChange={(e) => setFeat(e.target.value)} data-testid="levelup-feat">{options.map((f) => <option key={f.id} value={f.id}>{N(f.n)}</option>)}</select></Field>
          <p className="text-xs text-muted-foreground">{options.find((f) => f.id === featId)?.desc}</p>
          {featId === "Ability Score Improvement" && <div className="grid grid-cols-2 gap-3">{[[a1, setA1, "a1"], [a2, setA2, "a2"]].map(([v, fn, k]) => <Field key={k} label="+1"><select className="sel" value={v} onChange={(e) => fn(e.target.value)} data-testid={`levelup-asi-${k}`}>{ABILITIES.map(([a, en, it]) => <option key={a} value={a}>{L(en, it)}</option>)}</select></Field>)}</div>}
          {incr.length > 0 && <Field label={L("Feat ability +1", "Caratteristica del talento +1")}><select className="sel" value={incAb} onChange={(e) => setA1(e.target.value)} data-testid="levelup-feat-ability">{incr.map(([a, en, it]) => <option key={a} value={a}>{L(en, it)}</option>)}</select></Field>}
        </section>}
        {lim && <section className="space-y-2" data-testid="levelup-spells">
          <div className="eyebrow">{L("Spells", "Incantesimi")} · {L("up to level", "fino al livello")} {lim.maxLevel}</div>
          <p className="text-sm text-muted-foreground" data-testid="levelup-spell-room">{room.c + room.s === 0 ? L("No new spells to choose at this level.", "Nessun nuovo incantesimo da scegliere a questo livello.") : `${L("To choose", "Da scegliere")}: ${L("cantrips", "trucchetti")} ${nC}/${room.c} · ${L("spells", "incantesimi")} ${nS}/${room.s}`} <Link to="edit" className="text-amber-400 underline">{L("Swap the old ones from Edit.", "Cambia quelli vecchi da Modifica.")}</Link></p>
          {known.size > 0 && <Field label={L("Swap a known spell (optional)", "Sostituisci un incantesimo noto (facoltativo)")}><select className="sel" value={swap} onChange={(e) => { setSwap(e.target.value); setPicks([]); }} data-testid="levelup-swap"><option value="">{L("Keep them all", "Tienili tutti")}</option>{[...known].map((id) => <option key={id} value={id}>{L("Give up", "Rinuncia a")}: {nameOf(id)}{(ch.cantrips || []).includes(id) ? ` (${L("cantrip", "trucchetto")})` : ""}</option>)}</select></Field>}
          {room.c + room.s > 0 && <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border p-2">{[...new Set(pool.map((x) => x.level))].filter((lv) => (lv === 0 ? room.c : room.s) > 0).map((lv) => <div key={lv}><div className="eyebrow mb-1">{lv === 0 ? L("Cantrips", "Trucchetti") : `${L("Level", "Livello")} ${lv}`}</div>
            <div className="flex flex-wrap gap-1.5">{pool.filter((x) => x.level === lv).map((x) => <button key={x.id} type="button" title={[].concat(x.desc || "").join(" ").slice(0, 300)} onClick={() => toggle(x)} data-testid={`levelup-spell-${x.id}`} className={`chip normal-case ${picks.includes(x.id) ? "chip-on" : ""}`}>{N(x.n)}</button>)}</div></div>)}</div>}
          {seen && <div className="rounded-md border border-amber-500/30 bg-background/60 p-3 text-sm" data-testid="levelup-spell-desc"><div className="font-medium text-amber-200">{N(seen.n)} <span className="eyebrow ml-1">{seen.level === 0 ? L("Cantrip", "Trucchetto") : `${L("Level", "Livello")} ${seen.level}`}{seen.school ? ` · ${seen.school}` : ""}</span></div>
            <div className="mt-0.5 text-xs text-muted-foreground">{[seen.cast, seen.range, seen.duration].filter(Boolean).join(" · ")}</div><p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-slate-300">{[].concat(seen.desc || "").map((x) => (Array.isArray(x) ? N(x) : x)).join("\n")}</p></div>}
        </section>}
        <div className="flex justify-end"><Button onClick={apply} disabled={needSub && !subclass} data-testid="levelup-apply">{L("Confirm level", "Conferma livello")} {lvl}</Button></div>
      </div>
    </Modal>
  );
}

export function ShortRest({ ch, d, open, onClose, save }) {
  const { L } = useL();
  const left = Math.max(0, ch.level - (ch.extra?.hd_used || 0));
  const [n, setN] = useState(Math.min(1, left));
  const hp = ch.hp_current ?? d.hp;
  const rest = () => {
    let heal = 0;
    for (let i = 0; i < n; i++) heal += Math.max(1, 1 + Math.floor(Math.random() * d.cls.hd) + d.mods.con);
    const used = { ...(ch.extra?.slots_used || {}) };
    if (d.spell?.slots.pact) used.pact = 0;
    save({ hp_current: Math.min(d.hp, hp + heal), extra: { ...ch.extra, traits: restTraits(ch, d, false), hd_used: (ch.extra?.hd_used || 0) + n, slots_used: used, psi_used: Math.max(0, (ch.extra?.psi_used || 0) - 1), res: restResources(d, ch.extra?.res, "short") } });
    toast.success(`${L("Short rest", "Riposo breve")}: +${Math.min(heal, d.hp - hp)} ${L("HP", "PF")}${d.spell?.slots.pact ? L(", pact slots restored", ", slot del patto ripristinati") : ""}`);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={L("Short rest", "Riposo breve")} testid="shortrest-dialog">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{L("Hit dice available", "Dadi vita disponibili")}: <b className="text-amber-200" data-testid="shortrest-left">{left}</b> / {ch.level} (d{d.cls.hd}{d.mods.con >= 0 ? "+" : ""}{d.mods.con} {L("each", "ciascuno")}) · {L("HP", "PF")} {hp}/{d.hp}</p>
        <Field label={L("Hit dice to spend", "Dadi vita da spendere")}><Input type="number" min={0} max={left} value={n} onChange={(e) => setN(Math.max(0, Math.min(left, Number(e.target.value) || 0)))} data-testid="shortrest-dice" /></Field>
        {d.spell?.slots.pact && <p className="text-sm text-muted-foreground">{L("Your pact slots come back.", "Gli slot del patto tornano disponibili.")}</p>}
        <div className="flex justify-end"><Button onClick={rest} data-testid="shortrest-apply">{L("Rest", "Riposa")}</Button></div>
      </div>
    </Modal>
  );
}

export function CastSpell({ cid, ch, d, spell, save }) {
  const { L, N } = useL();
  const nav = useNavigate();
  const { data: sessions = [] } = useList(cid, "sessions");
  const used = ch.extra?.slots_used || {};
  const options = spell.level === 0 ? [] : d.spell.slots.pact
    ? (d.spell.slots.level >= spell.level && (used.pact || 0) < d.spell.slots.pact ? [["pact", `${L("Pact slot, level", "Slot del patto, livello")} ${d.spell.slots.level}`]] : [])
    : d.spell.slots.list.map((n, i) => [String(i + 1), `${L("Level", "Livello")} ${i + 1} (${n - Math.min(used[i + 1] || 0, n)}/${n})`, n - (used[i + 1] || 0)]).filter(([k, , free]) => Number(k) >= spell.level && free > 0);
  const [slot, setSlot] = useState("");
  const [sid, setSid] = useState("");
  const slotKey = slot || options[0]?.[0], scene = sid || sessions[0]?.id;
  const blocked = spell.level > 0 && !slotKey;
  const inv = ch.extra?.ruleset === "investigator", ban = inv && FORBIDDEN[spell.school], permit = !!ch.extra?.magic_permit;
  const alerts = inv ? [
    ban === "world" && L("Necromancy is forbidden everywhere: casting it is a crime.", "La Necromanzia è proibita in tutto il mondo: lanciarla è un crimine."),
    ban === "city" && `${L("Forbidden school in town", "Scuola proibita in città")}: ${SCHOOL_IT[spell.school]}.`,
    !permit && L("No magic permit: casting any spell is illegal.", "Senza porto di magia: lanciare qualsiasi incantesimo è illegale."),
    permit && !ban && L("Remember: you still need a just cause.", "Ricorda: serve comunque una giusta causa."),
  ].filter(Boolean) : [];
  const illegal = inv && (ban || !permit);
  const cast = async () => {
    if (illegal && !scene) toast.warning(L("Illegal casting", "Lancio illegale"), { description: alerts.filter((a) => !a.startsWith("Ricorda") && !a.startsWith("Remember")).join(" ") });
    if (scene) return nav(`/c/${cid}/tabletop/${scene}?cast=${encodeURIComponent(spell.id)}&ch=${ch.id}&slot=${slotKey || ""}`);
    if (slotKey) save({ extra: { ...ch.extra, slots_used: { ...used, [slotKey]: (used[slotKey] || 0) + 1 } } });
    if (!scene) return toast.success(`${ch.name}: ${N(spell.n)}`);
    await api.post(`/sessions/${scene}/chat`, { text: `${ch.name} ${L("casts", "lancia")} ${N(spell.n)}${slotKey && slotKey !== "pact" ? ` (${L("level", "livello")} ${slotKey})` : ""}${illegal ? ` ⚠ ${[ban && `${L("forbidden school", "scuola proibita")}: ${SCHOOL_IT[spell.school]}`, !permit && L("no magic permit", "senza porto di magia")].filter(Boolean).join(", ")}` : ""}` }).catch(() => {});
    nav(`/c/${cid}/tabletop/${scene}?cast=${encodeURIComponent(spell.id)}`);
  };
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3" data-testid="cast-box">
      <div className="eyebrow text-amber-300">{L("Cast at the table", "Lancia al tavolo")}</div>
      {alerts.length > 0 && <ul className={`space-y-1 rounded-md border p-2 text-xs ${illegal ? "border-red-500/50 bg-red-500/10 text-red-200" : "text-muted-foreground"}`} data-testid="cast-law">{alerts.map((a) => <li key={a}>{illegal ? "⚠ " : ""}{a}</li>)}</ul>}
      <div className="grid gap-2 sm:grid-cols-2">
        {spell.level > 0 && <select className="sel" value={slotKey || ""} onChange={(e) => setSlot(e.target.value)} data-testid="cast-slot">{!options.length && <option value="">{L("No slots left", "Nessuno slot disponibile")}</option>}{options.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>}
        <select className="sel" value={scene || ""} onChange={(e) => setSid(e.target.value)} data-testid="cast-scene">{!sessions.length && <option value="">{L("No scene available", "Nessuna scena disponibile")}</option>}{sessions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      </div>
      {scene && <p className="text-xs text-muted-foreground">{L("You will see range and area on the map; the slot is spent only when you confirm there.", "Vedrai gittata e area sulla mappa; lo slot si consuma solo quando confermi lì.")}</p>}
      <Button size="sm" disabled={blocked} onClick={cast} data-testid="cast-button">{scene ? L("Aim on the scene", "Mira sulla scena") : L("Cast", "Lancia")}</Button>
    </div>
  );
}
