import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Field, Modal } from "@/components/common";
import { ABILITIES } from "@/data/rules";
import { FEATS } from "@/data/catalog";
import { derive, spellLimits } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";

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

export function LevelUp({ ch, open, onClose, onApply }) {
  const { L, N } = useL();
  const d = derive(ch), cls = d.cls, lvl = ch.level + 1;
  const gained = cls?.features[lvl] || [];
  const choice = gained.find((f) => CHOICE[f]);
  const options = FEATS.filter((f) => f.category === CHOICE[choice]);
  const avg = cls ? cls.hd / 2 + 1 : 0;
  const [mode, setMode] = useState("avg");
  const [rolled, setRolled] = useState(null);
  const [subclass, setSubclass] = useState(ch.subclass);
  const [feat, setFeat] = useState("");
  const [a1, setA1] = useState("str");
  const [a2, setA2] = useState("str");
  if (!cls) return null;
  const featId = feat || options[0]?.id;
  const needSub = lvl >= 3 && !ch.subclass;
  const hpDie = mode === "roll" ? rolled : avg;
  const apply = () => {
    const abilities = { ...ch.abilities };
    if (featId === "Ability Score Improvement") [a1, a2].forEach((a) => { abilities[a] = Math.min(20, abilities[a] + 1); });
    const body = { ...ch, level: lvl, subclass, abilities, feats: choice ? [...ch.feats, featId] : ch.feats, extra: { ...ch.extra, hp_bonus: (ch.extra?.hp_bonus || 0) + (hpDie - avg) } };
    body.hp_current = (ch.hp_current ?? d.hp) + (derive(body).hp - d.hp);
    onApply(body);
  };
  const lim = cls.caster ? spellLimits({ ...ch, level: lvl }) : null;
  return (
    <Modal open={open} onClose={onClose} title={`${L("Level up to", "Sali al livello")} ${lvl}`} testid="levelup-dialog">
      <div className="space-y-5">
        <section><div className="eyebrow mb-2">{L("Hit points", "Punti ferita")} · d{cls.hd}</div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={mode === "avg" ? "default" : "outline"} onClick={() => setMode("avg")} data-testid="levelup-hp-avg">{L("Average", "Media")} (+{avg})</Button>
            <Button size="sm" variant={mode === "roll" ? "default" : "outline"} data-testid="levelup-hp-roll" onClick={() => { setMode("roll"); setRolled(1 + Math.floor(Math.random() * cls.hd)); }}>{L("Roll", "Tira")}{mode === "roll" ? ` (+${rolled})` : ""}</Button>
            <span className="text-sm text-muted-foreground" data-testid="levelup-hp-gain">+{hpDie + d.mods.con} {L("HP with Constitution", "PF con Costituzione")}</span>
          </div></section>
        <section><div className="eyebrow mb-2">{L("New features", "Nuovi privilegi")}</div>
          <ul className="space-y-1 text-sm" data-testid="levelup-features">{gained.map((f) => <li key={f} className="rounded-lg border bg-background/50 px-3 py-1.5">{f}</li>)}{!gained.length && <li className="text-muted-foreground">{L("No new class features at this level.", "Nessun nuovo privilegio a questo livello.")}</li>}</ul></section>
        {needSub && <Field label={L("Choose your subclass", "Scegli la sottoclasse")}><select className="sel" value={subclass} onChange={(e) => setSubclass(e.target.value)} data-testid="levelup-subclass"><option value="">—</option>{cls.subs.map((s) => <option key={s}>{s}</option>)}</select></Field>}
        {choice && <section className="space-y-2">
          <Field label={L("Feat", "Talento")}><select className="sel" value={featId} onChange={(e) => setFeat(e.target.value)} data-testid="levelup-feat">{options.map((f) => <option key={f.id} value={f.id}>{N(f.n)}</option>)}</select></Field>
          <p className="text-xs text-muted-foreground">{options.find((f) => f.id === featId)?.desc}</p>
          {featId === "Ability Score Improvement" && <div className="grid grid-cols-2 gap-3">{[[a1, setA1, "a1"], [a2, setA2, "a2"]].map(([v, fn, k]) => <Field key={k} label="+1"><select className="sel" value={v} onChange={(e) => fn(e.target.value)} data-testid={`levelup-asi-${k}`}>{ABILITIES.map(([a, en, it]) => <option key={a} value={a}>{L(en, it)}</option>)}</select></Field>)}</div>}
        </section>}
        {lim && <p className="text-sm text-muted-foreground">{L("At this level", "A questo livello")}: {lim.cantrips} {L("cantrips", "trucchetti")}, {lim.prepared} {L("prepared spells, up to level", "incantesimi preparati, fino al livello")} {lim.maxLevel}. <Link to="edit" className="text-amber-400 underline">{L("Choose them from Edit.", "Sceglili da Modifica.")}</Link></p>}
        <div className="flex justify-end"><Button onClick={apply} disabled={needSub && !subclass} data-testid="levelup-apply">{L("Confirm level", "Conferma livello")} {lvl}</Button></div>
      </div>
    </Modal>
  );
}
