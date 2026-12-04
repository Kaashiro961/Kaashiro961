import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, PageHead, UploadButton } from "@/components/common";
import { Portrait } from "@/pages/Characters";
import { ABIL, ABILITIES, ALIGNMENTS, BACKGROUND, BACKGROUNDS, CLASS, CLASSES, POINT_COST, SKILLS, SPECIE, SPECIES, SPECIES_GROUPS, STANDARD_ARRAY } from "@/data/rules";
import { FEATS } from "@/data/catalog";
import { useCompendium } from "@/lib/compendium";
import { useDoc, useMutate } from "@/lib/api";
import { derive, featSlots, fmt, parseEquip } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";

const BLANK = {
  name: "", level: 1, species: "Human", lineage: "", cls: "", subclass: "", background: "", alignment: "",
  abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, bg_bonus: {}, skills: [], feats: [], cantrips: [], spells: [],
  inventory: [], gold: 0, portrait: "", notes: "", appearance: "", backstory: "", extra: { method: "standard", equipCls: "pack", equipBg: "pack" },
};
const SKILL = Object.fromEntries(SKILLS.map(([k, en, it]) => [k, [en, it]]));
const Pick = ({ on, children, ...p }) => <button type="button" {...p} className={`rounded-md border px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${on ? "border-amber-500/70 bg-amber-500/10 text-amber-200" : "hover:border-amber-500/40"}`}>{children}</button>;

function Preview({ ch }) {
  const { L, N } = useL();
  const d = derive(ch);
  return (
    <aside className="panel sticky top-0 space-y-4 p-5" data-testid="creator-preview">
      <div className="flex items-center gap-3">
        <Portrait src={ch.portrait} name={ch.name} className="h-14 w-14" />
        <div className="min-w-0">
          <div className="truncate font-display text-lg text-amber-100" data-testid="preview-name">{ch.name || L("Unnamed hero", "Eroe senza nome")}</div>
          <div className="text-xs text-muted-foreground">{d.sp ? N(d.sp.n) : "—"} · {d.cls ? N(d.cls.n) : "—"} {ch.level}{d.bg ? ` · ${N(d.bg.n)}` : ""}</div>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 text-center">
        {[["CA", d.ac, "ac"], ["PF", d.hp, "hp"], [L("Init", "Iniz"), fmt(d.init), "init"], [L("Prof", "Comp"), fmt(d.pb), "pb"]].map(([l, v, k]) => (
          <div key={k} className="rounded-md border bg-background/60 py-2"><div className="eyebrow">{l}</div><div className="font-mono text-lg text-amber-100" data-testid={`preview-${k}`}>{v}</div></div>
        ))}
      </div>
      <div className="grid grid-cols-6 gap-1 text-center">
        {ABILITIES.map(([k, en, it]) => (
          <div key={k} className="rounded border bg-background/60 py-1"><div className="eyebrow">{L(en, it).slice(0, 3)}</div><div className="font-mono text-sm" data-testid={`preview-score-${k}`}>{d.scores[k]}</div><div className="font-mono text-[11px] text-amber-400">{fmt(d.mods[k])}</div></div>
        ))}
      </div>
      <div className="space-y-2 text-xs text-muted-foreground">
        <p><b className="text-slate-300">{L("Skills", "Abilità")}:</b> {d.skills.filter((s) => s.prof).map((s) => N(s.n)).join(", ") || "—"}</p>
        <p><b className="text-slate-300">{L("Feats", "Talenti")}:</b> {d.feats.join(", ") || "—"}</p>
        {d.spell && <p><b className="text-slate-300">{L("Spells", "Incantesimi")}:</b> {ch.cantrips.length}/{d.spell.cantrips} {L("cantrips", "trucchetti")}, {ch.spells.length}/{d.spell.prepared} {L("prepared", "preparati")} · CD {d.spell.dc}</p>}
        <p><b className="text-slate-300">{L("Features", "Privilegi")}:</b> {d.features.map((f) => f.name).join(", ") || "—"}</p>
      </div>
    </aside>
  );
}

export default function CharacterCreator() {
  const { cid, id } = useParams();
  const { L, N } = useL();
  const nav = useNavigate();
  const m = useMutate("characters", cid);
  const comp = useCompendium(cid);
  const { data: existing } = useDoc("characters", id);
  const [ch, setCh] = useState(BLANK);
  const [step, setStep] = useState(0);
  const [group, setGroup] = useState("Common");
  useEffect(() => { if (existing) { setCh({ ...BLANK, ...existing, extra: { ...BLANK.extra, ...existing.extra } }); setGroup(SPECIE[existing.species]?.group || "Common"); } }, [existing]);
  const set = (patch) => setCh((p) => ({ ...p, ...patch }));
  const setExtra = (patch) => setCh((p) => ({ ...p, extra: { ...p.extra, ...patch } }));
  const toggle = (key, v, limit) => setCh((p) => { const has = p[key].includes(v); if (!has && p[key].length >= limit) return p; return { ...p, [key]: has ? p[key].filter((x) => x !== v) : [...p[key], v] }; });
  const d = useMemo(() => derive(ch), [ch]);
  const cls = CLASS[ch.cls], bg = BACKGROUND[ch.background], sp = SPECIE[ch.species];
  const steps = [L("Basics", "Base"), L("Class", "Classe"), L("Abilities", "Caratteristiche"), L("Background & gear", "Background ed equip."), L("Spells & feats", "Incantesimi e talenti"), L("Review", "Riepilogo")];
  const points = 27 - ABILITIES.reduce((s, [k]) => s + (POINT_COST[ch.abilities[k]] ?? 99), 0);
  const nFeats = featSlots(ch);

  const setMethod = (method) => { setExtra({ method }); if (method === "standard") set({ abilities: BLANK.abilities }); if (method === "pointbuy") set({ abilities: Object.fromEntries(ABILITIES.map(([k]) => [k, 8])) }); };
  const assign = (k, v) => setCh((p) => { const other = Object.keys(p.abilities).find((a) => p.abilities[a] === v); return { ...p, abilities: { ...p.abilities, ...(other ? { [other]: p.abilities[k] } : {}), [k]: v } }; });
  const bump = (k, dv) => { const v = ch.abilities[k] + dv; if (v < 8 || v > 15) return; if (dv > 0 && POINT_COST[v] - POINT_COST[v - 1] > points) return; set({ abilities: { ...ch.abilities, [k]: v } }); };
  const bonusMode = Object.keys(ch.bg_bonus).length === 3 ? "111" : "21";
  const plus2 = Object.keys(ch.bg_bonus).find((k) => ch.bg_bonus[k] === 2), plus1 = Object.keys(ch.bg_bonus).find((k) => ch.bg_bonus[k] === 1);

  const finish = async () => {
    if (!ch.name.trim()) { setStep(0); return toast.error(L("Give your character a name", "Dai un nome al personaggio")); }
    if (!cls) { setStep(1); return toast.error(L("Choose a class", "Scegli una classe")); }
    const body = { ...ch, name: ch.name.trim() };
    if (!id) {
      const pack = ch.extra.equipCls === "pack", bpack = ch.extra.equipBg === "pack";
      body.inventory = [...(pack ? parseEquip(cls.equip) : []), ...(bg && bpack ? parseEquip(bg.equip) : [])];
      body.gold = (pack ? cls.gold : cls.altGold) + (bg ? (bpack ? bg.gold : 50) : 0);
      body.hp_current = derive(body).hp;
    }
    try { const saved = id ? await m.update.mutateAsync(body) : await m.create.mutateAsync(body); nav(`/c/${cid}/characters/${saved.id}`); }
    catch { toast.error(L("Could not save", "Salvataggio non riuscito")); }
  };

  const spellList = cls?.caster ? comp.spells.filter((s) => s.classes.includes(cls.id) && s.level <= d.spell.maxLevel).sort((a, b) => a.level - b.level || N(a.n).localeCompare(N(b.n))) : [];
  const body = [
    <div className="space-y-5" key="0">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={L("Name", "Nome")} className="sm:col-span-1"><Input value={ch.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} data-testid="char-name-input" /></Field>
        <Field label={L("Level", "Livello")}><Input type="number" min={1} max={20} value={ch.level} onChange={(e) => set({ level: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} data-testid="char-level-input" /></Field>
        <Field label={L("Alignment", "Allineamento")}><select className="sel" value={ch.alignment} onChange={(e) => set({ alignment: e.target.value })} data-testid="char-alignment-select"><option value="">—</option>{ALIGNMENTS.map((a) => <option key={a}>{a}</option>)}</select></Field>
      </div>
      <div>
        <div className="eyebrow mb-2">{L("Species", "Specie")}</div>
        <div className="mb-3 flex flex-wrap gap-1.5">{SPECIES_GROUPS.map((g) => <button type="button" key={g} onClick={() => setGroup(g)} data-testid={`species-group-${g}`} className={`chip ${group === g ? "chip-on" : ""}`}>{g}</button>)}</div>
        <div className="grid gap-2 sm:grid-cols-3">{SPECIES.filter((s) => s.group === group).map((s) => <Pick key={s.id} on={ch.species === s.id} onClick={() => set({ species: s.id, lineage: "" })} data-testid={`species-${s.id}`}>{N(s.n)}</Pick>)}</div>
        {sp && <p className="mt-3 text-sm text-muted-foreground" data-testid="species-desc">{sp.desc}</p>}
        {sp?.lin.length > 0 && <Field label={L("Lineage / ancestry", "Lignaggio / ascendenza")} className="mt-3 max-w-xs"><select className="sel" value={ch.lineage} onChange={(e) => set({ lineage: e.target.value })} data-testid="char-lineage-select"><option value="">—</option>{sp.lin.map((l) => <option key={l}>{l}</option>)}</select></Field>}
      </div>
    </div>,
    <div className="space-y-5" key="1">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">{CLASSES.map((c) => (
        <Pick key={c.id} on={ch.cls === c.id} onClick={() => set({ cls: c.id, subclass: "", skills: [], cantrips: [], spells: [] })} data-testid={`class-${c.id}`}>
          <div className="font-medium">{N(c.n)}</div><div className="eyebrow mt-0.5">d{c.hd} · {c.prim.map((a) => N(ABIL[a]).slice(0, 3)).join("/")}</div>
        </Pick>))}</div>
      {cls && <>
        <p className="text-sm text-muted-foreground">{cls.train}</p>
        {ch.level >= 3 && <Field label={L("Subclass", "Sottoclasse")} className="max-w-sm"><select className="sel" value={ch.subclass} onChange={(e) => set({ subclass: e.target.value })} data-testid="char-subclass-select"><option value="">—</option>{cls.subs.map((s) => <option key={s}>{s}</option>)}</select></Field>}
        <div>
          <div className="eyebrow mb-2">{L("Skill proficiencies", "Competenze nelle abilità")} · <span data-testid="skills-count">{ch.skills.length}/{cls.nSkills}</span></div>
          <div className="flex flex-wrap gap-2">{cls.skills.map((k) => <Pick key={k} on={ch.skills.includes(k)} disabled={bg?.skills.includes(k)} onClick={() => toggle("skills", k, cls.nSkills)} data-testid={`skill-${k}`}>{N(SKILL[k])}</Pick>)}</div>
        </div>
      </>}
    </div>,
    <div className="space-y-5" key="2">
      <div className="flex flex-wrap gap-2">{[["standard", L("Standard array", "Serie standard")], ["pointbuy", L("Point buy", "Acquisto a punti")], ["manual", L("Manual", "Manuale")]].map(([k, l]) => <Pick key={k} on={ch.extra.method === k} onClick={() => setMethod(k)} data-testid={`method-${k}`}>{l}</Pick>)}</div>
      {ch.extra.method === "pointbuy" && <div className="eyebrow">{L("Points left", "Punti rimasti")}: <span className="text-amber-300" data-testid="points-left">{points}</span></div>}
      <div className="grid gap-3 sm:grid-cols-3">{ABILITIES.map(([k, en, it]) => (
        <div key={k} className="rounded-md border bg-background/50 p-3">
          <div className="eyebrow mb-2">{L(en, it)}{cls?.prim.includes(k) ? " ★" : ""}</div>
          {ch.extra.method === "standard" && <select className="sel" value={ch.abilities[k]} onChange={(e) => assign(k, Number(e.target.value))} data-testid={`ability-${k}`}>{STANDARD_ARRAY.map((v) => <option key={v}>{v}</option>)}</select>}
          {ch.extra.method === "pointbuy" && <div className="flex items-center justify-between"><Button type="button" size="icon" variant="outline" onClick={() => bump(k, -1)} data-testid={`ability-${k}-minus`}><Minus className="h-4 w-4" /></Button><span className="font-mono text-xl" data-testid={`ability-${k}`}>{ch.abilities[k]}</span><Button type="button" size="icon" variant="outline" onClick={() => bump(k, 1)} data-testid={`ability-${k}-plus`}><Plus className="h-4 w-4" /></Button></div>}
          {ch.extra.method === "manual" && <Input type="number" min={3} max={20} value={ch.abilities[k]} onChange={(e) => set({ abilities: { ...ch.abilities, [k]: Math.max(3, Math.min(20, Number(e.target.value) || 3)) } })} data-testid={`ability-${k}`} />}
        </div>))}</div>
      <p className="text-xs text-muted-foreground">{L("Background bonuses are added in the next step. For ability increases from higher levels, use Manual.", "I bonus del background si aggiungono al passo successivo. Per gli aumenti dei livelli alti usa Manuale.")}</p>
    </div>,
    <div className="space-y-5" key="3">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">{BACKGROUNDS.map((b) => <Pick key={b.id} on={ch.background === b.id} onClick={() => set({ background: b.id, bg_bonus: { [b.abil[0]]: 2, [b.abil[1]]: 1 }, skills: ch.skills.filter((s) => !b.skills.includes(s)) })} data-testid={`background-${b.id}`}>{N(b.n)}</Pick>)}</div>
      {bg && <div className="space-y-4 rounded-md border bg-background/50 p-4">
        <p className="text-sm text-muted-foreground"><b className="text-slate-200">{L("Feat", "Talento")}:</b> {bg.feat} · <b className="text-slate-200">{L("Skills", "Abilità")}:</b> {bg.skills.map((s) => N(SKILL[s])).join(", ")} · <b className="text-slate-200">{L("Tool", "Strumento")}:</b> {bg.tool}</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-2"><Pick on={bonusMode === "21"} onClick={() => set({ bg_bonus: { [bg.abil[0]]: 2, [bg.abil[1]]: 1 } })} data-testid="bonus-mode-21">+2 / +1</Pick><Pick on={bonusMode === "111"} onClick={() => set({ bg_bonus: Object.fromEntries(bg.abil.map((a) => [a, 1])) })} data-testid="bonus-mode-111">+1 / +1 / +1</Pick></div>
          {bonusMode === "21" && <>
            <Field label="+2"><select className="sel" value={plus2} onChange={(e) => { const a2 = e.target.value; const a1 = plus1 && plus1 !== a2 ? plus1 : bg.abil.find((a) => a !== a2); set({ bg_bonus: { [a2]: 2, [a1]: 1 } }); }} data-testid="bonus-plus2">{bg.abil.map((a) => <option key={a} value={a}>{N(ABIL[a])}</option>)}</select></Field>
            <Field label="+1"><select className="sel" value={plus1} onChange={(e) => set({ bg_bonus: { [plus2]: 2, [e.target.value]: 1 } })} data-testid="bonus-plus1">{bg.abil.filter((a) => a !== plus2).map((a) => <option key={a} value={a}>{N(ABIL[a])}</option>)}</select></Field>
          </>}
        </div>
      </div>}
      {!id && cls && <div className="grid gap-4 sm:grid-cols-2" data-testid="equipment-choice">
        {[["equipCls", N(cls.n), cls.equip, cls.gold, cls.altGold], ...(bg ? [["equipBg", N(bg.n), bg.equip, bg.gold, 50]] : [])].map(([key, title, equip, gold, alt]) => (
          <div key={key} className="space-y-2">
            <div className="eyebrow">{L("Starting equipment", "Equipaggiamento iniziale")} · {title}</div>
            <Pick on={ch.extra[key] === "pack"} onClick={() => setExtra({ [key]: "pack" })} data-testid={`${key}-pack`}><b>A</b> · {equip}, {gold} GP</Pick>
            <Pick on={ch.extra[key] === "gold"} onClick={() => setExtra({ [key]: "gold" })} data-testid={`${key}-gold`}><b>B</b> · {alt} GP</Pick>
          </div>))}
      </div>}
    </div>,
    <div className="space-y-6" key="4">
      <div>
        <div className="eyebrow mb-2">{L("Extra feats", "Talenti aggiuntivi")} · <span data-testid="feats-count">{ch.feats.length}/{nFeats}</span></div>
        <p className="mb-2 text-xs text-muted-foreground">{bg ? `${L("From background", "Dal background")}: ${bg.feat}. ` : ""}{L("Slots come from Human (origin feat), Fighting Style, level 4+ improvements and the level 19 Epic Boon.", "Gli slot arrivano da Umano (talento d'origine), Stile di Combattimento, aumenti dal 4° livello e Dono Epico al 19°.")}</p>
        {nFeats > 0 && <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-3">{FEATS.map((f) => <button type="button" key={f.id} title={f.desc} onClick={() => toggle("feats", f.id, nFeats)} data-testid={`feat-${f.id}`} className={`chip normal-case ${ch.feats.includes(f.id) ? "chip-on" : ""}`}>{N(f.n)}</button>)}</div>}
      </div>
      {d.spell ? [[0, "cantrips", d.spell.cantrips, L("Cantrips", "Trucchetti")], [1, "spells", d.spell.prepared, L("Prepared spells", "Incantesimi preparati")]].map(([min, key, limit, label]) => limit > 0 && (
        <div key={key}>
          <div className="eyebrow mb-2">{label} · <span data-testid={`${key}-count`}>{ch[key].length}/{limit}</span></div>
          <div className="flex max-h-64 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-3">
            {spellList.filter((s) => (min === 0 ? s.level === 0 : s.level > 0)).map((s) => <button type="button" key={s.id} title={N(s.desc)} onClick={() => toggle(key, s.id, limit)} data-testid={`spell-${s.id}`} className={`chip normal-case ${ch[key].includes(s.id) ? "chip-on" : ""}`}>{s.level > 0 && <b>{s.level}</b>}{N(s.n)}</button>)}
          </div>
        </div>)) : <p className="text-sm text-muted-foreground" data-testid="no-spells">{cls ? L("This class does not cast spells.", "Questa classe non lancia incantesimi.") : L("Choose a class first.", "Scegli prima una classe.")}</p>}
    </div>,
    <div className="space-y-4" key="5">
      <div className="flex items-center gap-4">
        <Portrait src={ch.portrait} name={ch.name} className="h-24 w-24" />
        <UploadButton onUploaded={(f) => set({ portrait: f.url })} testid="portrait-upload">{L("Upload portrait", "Carica ritratto")}</UploadButton>
      </div>
      <Field label={L("Appearance", "Aspetto")}><Textarea rows={2} value={ch.appearance} onChange={(e) => set({ appearance: e.target.value })} data-testid="char-appearance-input" /></Field>
      <Field label={L("Backstory", "Storia")}><Textarea rows={4} value={ch.backstory} onChange={(e) => set({ backstory: e.target.value })} data-testid="char-backstory-input" /></Field>
    </div>,
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Character creator", "Creazione del personaggio")} title={id ? L("Edit character", "Modifica personaggio") : L("New character", "Nuovo personaggio")} />
      <div className="mb-6 flex flex-wrap gap-2" data-testid="creator-steps">
        {steps.map((s, i) => <button key={s} onClick={() => setStep(i)} data-testid={`step-${i}`} className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors ${i === step ? "border-amber-500/70 bg-amber-500/10 text-amber-200" : "text-muted-foreground hover:text-foreground"}`}><span className="font-mono text-xs">{i < step ? <Check className="h-3 w-3" /> : i + 1}</span>{s}</button>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="panel p-6">
          {body[step]}
          <div className="mt-8 flex justify-between border-t pt-4">
            <Button variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)} data-testid="creator-prev">{L("Back", "Indietro")}</Button>
            {step < steps.length - 1 ? <Button onClick={() => setStep(step + 1)} data-testid="creator-next">{L("Next", "Avanti")}</Button>
              : <Button onClick={finish} disabled={m.create.isPending || m.update.isPending} data-testid="creator-finish">{id ? L("Save changes", "Salva modifiche") : L("Create character", "Crea personaggio")}</Button>}
          </div>
        </div>
        <Preview ch={ch} />
      </div>
    </div>
  );
}
