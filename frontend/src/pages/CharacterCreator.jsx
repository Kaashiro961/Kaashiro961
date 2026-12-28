import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, PageHead, UploadButton } from "@/components/common";
import { Portrait } from "@/pages/Characters";
import { spellFits } from "@/lib/privatePack";
import { featureDesc } from "@/data/features";
import { ABIL, ABILITIES, ALIGNMENTS, CLASS as CLASS_ALL, POINT_COST, STANDARD_ARRAY } from "@/data/rules";
import { FORBIDDEN, SCHOOL_IT, INV_KIT, MAGIC_LAW, invEquip, rulesOf } from "@/data/investigator";
import { FEATS } from "@/data/catalog";
import { useCompendium } from "@/lib/compendium";
import { useCamp, useDoc, useMutate } from "@/lib/api";
import { derive, featSlots, fmt, multiclassSkills, parseEquip } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";
import { roll3d } from "@/lib/dice3d";
import { MulticlassWarn } from "@/components/MulticlassWarn";
import { AiCharacter, AiLocked } from "@/components/AiCharacter";
import { TestBadge, usePickRolls } from "@/components/DicePicker";
import { Wand2 } from "lucide-react";

const BLANK = {
  name: "", level: 1, species: "Human", lineage: "", cls: "", subclass: "", background: "", alignment: "",
  abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, bg_bonus: {}, skills: [], feats: [], cantrips: [], spells: [],
  inventory: [], gold: 0, portrait: "", notes: "", appearance: "", backstory: "", extra: { method: "standard", equipCls: "pack", equipBg: "pack" },
};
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
        <p><b className="text-slate-300">{L("Features", "Privilegi")}:</b> {d.features.map((f) => (Array.isArray(f.name) ? N(f.name) : f.name)).join(", ") || "—"}</p>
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
  const [school, setSchool] = useState("");
  const { camp, me, gm } = useCamp(cid);
  const [aiOpen, setAiOpen] = useState(false);
  usePickRolls("creator", !!ch.extra.test);
  const rs = existing?.extra?.ruleset || camp?.ruleset || "dnd2024", inv = rs === "investigator";
  const R = rulesOf(rs);
  const SKILL = useMemo(() => new Proxy(Object.fromEntries(R.skills.map(([k, en, it, , tip]) => [k, [en, it, tip]])), { get: (o, k) => o[k] || [String(k), String(k), ""] }), [R]);
  const loaded = useRef("");
  useEffect(() => { if (existing && loaded.current !== existing.id) { loaded.current = existing.id; setCh({ ...BLANK, ...existing, extra: { ...BLANK.extra, ...existing.extra } }); setGroup(rulesOf().SPECIE[existing.species]?.group || "Common"); } }, [existing]);
  // Total Conversion: a new character never starts as a base-rules species.
  const firstHbSpecies = comp.coreOff ? R.species.find((s) => s.homebrew) : null;
  useEffect(() => { if (!id && firstHbSpecies && !R.SPECIE[ch.species]?.homebrew) { setCh((c) => ({ ...c, species: firstHbSpecies.id, lineage: "" })); setGroup(firstHbSpecies.group); } }, [id, comp.coreOff, firstHbSpecies?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch) => setCh((p) => ({ ...p, ...patch }));
  const setExtra = (patch) => setCh((p) => ({ ...p, extra: { ...p.extra, ...patch } }));
  const toggle = (key, v, limit) => setCh((p) => { const has = p[key].includes(v); if (!has && p[key].length >= limit) return p; return { ...p, [key]: has ? p[key].filter((x) => x !== v) : [...p[key], v] }; });
  const chR = useMemo(() => ({ ...ch, extra: { ...ch.extra, ruleset: rs } }), [ch, rs]);
  const d = useMemo(() => derive(chR), [chR]);
  const mc = ch.extra.multiclass || [];
  const cls = R.CLASS[ch.cls], bg = R.BACKGROUND[ch.background], sp = R.SPECIE[ch.species];
  const order = inv ? ["c", 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
  const label = { c: L("Concept", "Concetto"), 0: inv ? L("Looks & species", "Aspetto e specie") : L("Basics", "Base"), 1: L("Class", "Classe"), 2: L("Abilities", "Caratteristiche"), 3: L("Background & gear", "Background ed equip."), 4: L("Spells & feats", "Incantesimi e talenti"), 5: inv ? L("Story", "Storia") : L("Review", "Riepilogo") };
  const steps = order.map((k) => label[k]);
  const goto = (k) => setStep(order.indexOf(k));
  const points = 27 - ABILITIES.reduce((s, [k]) => s + (POINT_COST[ch.abilities[k]] ?? 99), 0);
  const nFeats = featSlots(ch);
  const mcs = multiclassSkills(ch), nSkills = (cls?.nSkills || 0) + mcs.n, skillList = cls ? [...new Set([...cls.skills, ...mcs.list])] : [];
  const bgFeat = bg ? ch.extra.bg_feat || bg.feat : "";
  const hpManual = ch.extra.hp_manual !== undefined && ch.extra.hp_manual !== null;
  const rollHp = () => {
    const die = (n) => 1 + Math.floor(Math.random() * n);
    let tot = 0;
    d.parts.forEach((p, i) => { const hd = (R.CLASS[p.id] || CLASS_ALL[p.id])?.hd || 8; for (let l = 1; l <= p.level; l++) tot += Math.max(1, (i === 0 && l === 1 ? hd : die(hd)) + d.mods.con); });
    setExtra({ hp_manual: tot + (ch.species === "Dwarf" ? d.lvl : 0) + (d.feats.includes("Tough") ? 2 * d.lvl : 0) });
  };

  const rolls = ch.extra.rolls || [], rollPick = ch.extra.rollPick || {};
  const rollN = ch.extra.rollN || 6, [rolling, setRolling] = useState(false);
  const resetRolls = (n) => setCh((p) => ({ ...p, abilities: Object.fromEntries(ABILITIES.map(([k]) => [k, 8])), extra: { ...p.extra, rollN: n, rolls: [], rollPick: {} } }));
  const rollOne = async () => {
    setRolling(true);
    const r = await roll3d("4d6");
    setRolling(false);
    if (!r) return;
    const d = r.dice.map((x) => x[1]).sort((a, b) => b - a);
    setCh((p) => ((p.extra.rolls || []).length >= (p.extra.rollN || 6) ? p : { ...p, extra: { ...p.extra, rolls: [...(p.extra.rolls || []), { v: d[0] + d[1] + d[2], d }] } }));
  };
  const pickRoll = (k, i) => setCh((p) => { const rp = { ...(p.extra.rollPick || {}) }; if (i === "") delete rp[k]; else rp[k] = Number(i); return { ...p, abilities: { ...p.abilities, [k]: i === "" ? 8 : p.extra.rolls[Number(i)].v }, extra: { ...p.extra, rollPick: rp } }; });
  const setMethod = (method) => { setExtra({ method }); if (method === "standard") set({ abilities: BLANK.abilities }); if (method === "pointbuy") set({ abilities: Object.fromEntries(ABILITIES.map(([k]) => [k, 8])) }); };
  const assign = (k, v) => setCh((p) => { const other = Object.keys(p.abilities).find((a) => p.abilities[a] === v); return { ...p, abilities: { ...p.abilities, ...(other ? { [other]: p.abilities[k] } : {}), [k]: v } }; });
  const bump = (k, dv) => { const v = ch.abilities[k] + dv; if (v < 8 || v > 15) return; if (dv > 0 && POINT_COST[v] - POINT_COST[v - 1] > points) return; set({ abilities: { ...ch.abilities, [k]: v } }); };
  const bonusMode = Object.keys(ch.bg_bonus).length === 3 ? "111" : "21";
  const plus2 = Object.keys(ch.bg_bonus).find((k) => ch.bg_bonus[k] === 2), plus1 = Object.keys(ch.bg_bonus).find((k) => ch.bg_bonus[k] === 1);

  const finish = async () => {
    if (!ch.name.trim()) { goto(inv ? "c" : 0); return toast.error(L("Give your character a name", "Dai un nome al personaggio")); }
    if (!cls) { goto(1); return toast.error(L("Choose a class", "Scegli una classe")); }
    if (!R.SPECIE[ch.species] || (comp.coreOff && R.species.some((s) => s.homebrew) && !R.SPECIE[ch.species]?.homebrew)) { goto(inv ? "c" : 0); return toast.error(L("Choose a species", "Scegli una specie")); }
    if (comp.coreOff && mc.some((m) => !R.CLASS[m.cls]?.homebrew)) { goto(1); return toast.error(L("Remove the base-rules classes from the multiclass", "Togli dal multiclasse le classi delle regole base")); }
    const body = { ...chR, name: ch.name.trim(), level: Math.max(1, Number(ch.level) || 1), abilities: Object.fromEntries(Object.entries(ch.abilities).map(([k, v]) => [k, Math.max(1, Number(v) || 1)])) };
    if (!id && inv) {
      const packA = ch.extra.equipCls === "pack";
      body.inventory = invEquip(cls, ch.extra.equipPick || 0, packA);
      body.gold = packA ? cls.gear.gold : cls.gear.alt;
      body.hp_current = derive(body).hp;
    } else if (!id) {
      const pack = ch.extra.equipCls === "pack", bpack = ch.extra.equipBg === "pack";
      body.inventory = [...(pack ? parseEquip(cls.equip) : []), ...(bg && bpack ? parseEquip(bg.equip) : [])];
      body.gold = (pack ? cls.gold : cls.altGold) + (bg ? (bpack ? bg.gold : 50) : 0);
      body.hp_current = derive(body).hp;
    }
    try { const saved = id ? await m.update.mutateAsync(body) : await m.create.mutateAsync(body); nav(`/c/${cid}/characters/${saved.id}`); }
    catch { toast.error(L("Could not save", "Salvataggio non riuscito")); }
  };

  const coreOff = !!comp.coreOff, spOff = coreOff && R.species.some((s) => s.homebrew), badge = (x) => <span className="ml-1 rounded bg-slate-700/70 px-1 align-middle text-[9px] font-normal uppercase tracking-wide text-slate-300" data-testid="source-badge">{x.homebrew ? x.book || "Homebrew" : L("Core", "Base")}</span>;
  const spellList = d.spell ? comp.spells.filter((s) => (!coreOff || s.homebrew) && spellFits(s, d.spell?.classes || []) && s.level <= d.spell.maxLevel).sort((a, b) => a.level - b.level || N(a.n).localeCompare(N(b.n))) : [];
  const body = [
    <div className="space-y-5" key="0">
      <div className="grid gap-4 sm:grid-cols-3">
        {!inv && <Field label={L("Name", "Nome")} className="sm:col-span-1"><Input value={ch.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} data-testid="char-name-input" /></Field>}
        <Field label={L("Level", "Livello")}><Input type="number" min={1} max={20} value={ch.level} onChange={(e) => set({ level: e.target.value === "" ? "" : Math.min(20, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} onBlur={() => set({ level: Math.max(1, Number(ch.level) || 1) })} data-testid="char-level-input" /></Field>
        <Field label={L("Alignment", "Allineamento")}><select className="sel" value={ch.alignment} onChange={(e) => set({ alignment: e.target.value })} data-testid="char-alignment-select"><option value="">—</option>{ALIGNMENTS.map((a) => <option key={a}>{a}</option>)}</select></Field>
      </div>
      <div>
        <div className="eyebrow mb-2">{L("Species", "Specie")}</div>
        <div className="mb-3 flex flex-wrap gap-1.5">{R.groups.filter((g) => !spOff || R.species.some((s) => s.group === g && s.homebrew)).map((g) => <button type="button" key={g} onClick={() => setGroup(g)} data-testid={`species-group-${g}`} className={`chip ${group === g ? "chip-on" : ""}`}>{g}</button>)}</div>
        <div className="grid gap-2 sm:grid-cols-3">{R.species.filter((s) => s.group === group && (!spOff || s.homebrew)).map((s) => <Pick key={s.id} on={ch.species === s.id} onClick={() => set({ species: s.id, lineage: "" })} data-testid={`species-${s.id}`}>{N(s.n)}{badge(s)}</Pick>)}</div>
        {sp && <p className="mt-3 text-sm text-muted-foreground" data-testid="species-desc">{sp.note && <span className="mb-1 block text-slate-200">{Array.isArray(sp.note) ? N(sp.note) : sp.note}</span>}{sp.desc}</p>}
        {sp?.lin.length > 0 && <Field label={L("Lineage / ancestry", "Lignaggio / ascendenza")} className="mt-3 max-w-xs"><select className="sel" value={ch.lineage} onChange={(e) => set({ lineage: e.target.value })} data-testid="char-lineage-select"><option value="">—</option>{sp.lin.map((l) => <option key={l}>{l}</option>)}</select></Field>}
      </div>
      {inv && <div className="grid gap-4 sm:grid-cols-2">
        <Field label={L("4. What do they look like?", "4. Che aspetto ha?")}><Textarea rows={3} value={ch.appearance} onChange={(e) => set({ appearance: e.target.value })} data-testid="char-appearance-input" /></Field>
        <Field label={L("…and their family?", "…e la sua famiglia?")}><Textarea rows={3} value={ch.extra.family || ""} onChange={(e) => setExtra({ family: e.target.value })} data-testid="char-family-input" /></Field>
      </div>}
    </div>,
    <div className="space-y-5" key="1">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">{R.classes.filter((c) => !coreOff || c.homebrew).map((c) => (
        <Pick key={c.id} on={ch.cls === c.id} onClick={() => set({ cls: c.id, subclass: "", skills: [], cantrips: [], spells: [] })} data-testid={`class-${c.id}`}>
          <div className="font-medium">{N(c.n)}{badge(c)}</div>{c.role && <div className="text-xs text-amber-300/90">{N(c.role)}</div>}<div className="eyebrow mt-0.5">d{c.hd} · {c.prim.map((a) => N(ABIL[a]).slice(0, 3)).join("/")}</div>
        </Pick>))}</div>
      {cls && <>
        {Object.keys(cls.features || {}).length > 0 && <details className="rounded-md border p-3 text-sm" data-testid="class-features"><summary className="cursor-pointer text-amber-200">{L("Class features, level by level", "Privilegi di classe, livello per livello")}</summary>
          <ul className="mt-2 space-y-1">{Object.entries(cls.features).map(([l, names]) => <li key={l}><b className="font-mono text-xs text-amber-400">{l}°</b> {names.map((f) => { const t = featureDesc(cls.id, f) || (Array.isArray(cls.hbText?.[f]) ? N(cls.hbText[f]) : cls.hbText?.[f]); return <span key={f} className="mr-2" title={t || ""}>{f}{t ? <span className="block pl-5 text-xs text-muted-foreground">{t}</span> : ""}</span>; })}</li>)}</ul></details>}
        {cls.roleDesc && <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-100" data-testid="class-role"><b>{N(cls.role)}.</b> {Array.isArray(cls.roleDesc) ? N(cls.roleDesc) : cls.roleDesc}</p>}
        <div className="space-y-0.5 text-sm text-muted-foreground" data-testid="class-training">{d.train.map((t, i) => <p key={t.id}>{i > 0 && <b className="text-amber-200">+ {N(R.CLASS[t.id].n)}: </b>}{t.text}</p>)}{mcs.n > 0 && <p className="text-xs text-amber-200/80">{L(`Multiclass: +${mcs.n} skill of your choice (below).`, `Multiclasse: +${mcs.n} abilità a scelta (qui sotto).`)}</p>}</div>
        <div className="space-y-2 rounded-md border border-dashed p-3" data-testid="multiclass-box">
          <div className="flex items-center justify-between"><span className="eyebrow">{L("Multiclass", "Multiclasse")} · {N(cls.n)} {d.parts[0].level}{d.parts.slice(1).map((c) => ` / ${N((R.CLASS[c.id] || CLASS_ALL[c.id] || { n: [c.id, c.id] }).n)} ${c.level}`).join("")}</span>
            <button type="button" className="chip normal-case hover:text-amber-300" data-testid="multiclass-add" onClick={() => { const nx = R.classes.filter((c) => !coreOff || c.homebrew).find((c) => c.id !== ch.cls && !mc.some((m) => m.cls === c.id)); if (nx) setExtra({ multiclass: [...mc, { cls: nx.id, level: 1, subclass: "" }] }); }}>+ {L("Add class", "Aggiungi classe")}</button></div>
          {mc.map((m, i) => { const upd = (p) => setExtra({ multiclass: mc.map((x, j) => (j === i ? { ...x, ...p } : x)) }); return (
            <div key={i} className="grid grid-cols-[1fr_5rem_1fr_auto] items-center gap-2" data-testid={`multiclass-row-${i}`}>
              <select className="sel h-9" value={m.cls} onChange={(e) => upd({ cls: e.target.value, subclass: "" })} data-testid={`multiclass-cls-${i}`}>{R.classes.filter((c) => c.id !== ch.cls && (!coreOff || c.homebrew || c.id === m.cls)).map((c) => <option key={c.id} value={c.id}>{N(c.n)}</option>)}</select>
              <Input type="number" className="h-9" value={m.level} onChange={(e) => upd({ level: e.target.value === "" ? "" : Math.max(0, Math.floor(Number(e.target.value) || 0)) })} data-testid={`multiclass-level-${i}`} />
              <select className="sel h-9" value={m.subclass || ""} onChange={(e) => upd({ subclass: e.target.value })} data-testid={`multiclass-sub-${i}`}><option value="">{L("Subclass —", "Sottoclasse —")}</option>{(R.CLASS[m.cls]?.subs || []).map((x) => <option key={x} value={x}>{R.CLASS[m.cls].hbSubs?.[x]?.n ? N(R.CLASS[m.cls].hbSubs[x].n) : x}</option>)}</select>
              <button type="button" className="text-muted-foreground hover:text-red-400" onClick={() => setExtra({ multiclass: mc.filter((_, j) => j !== i) })} data-testid={`multiclass-remove-${i}`} aria-label="remove">✕</button>
            </div>); })}
          <MulticlassWarn ids={d.parts.map((p) => p.id)} scores={d.scores} />
          <p className="text-xs text-muted-foreground">{L("The level at the top is the total. Levels given here are taken from the main class (which keeps at least 1). Skills and saving throws come from the main class only.", "Il livello in alto è quello totale. I livelli messi qui vengono tolti alla classe principale (che ne tiene almeno 1). Abilità e tiri salvezza vengono solo dalla classe principale.")}</p>
        </div>
        {ch.level >= 3 && <Field label={L("Subclass", "Sottoclasse")} className="max-w-sm"><select className="sel" value={ch.subclass} onChange={(e) => set({ subclass: e.target.value })} data-testid="char-subclass-select"><option value="">—</option>{cls.subs.map((s) => <option key={s} value={s}>{cls.hbSubs?.[s]?.n ? N(cls.hbSubs[s].n) : s}</option>)}</select></Field>}
        <div>
          <div className="eyebrow mb-2">{L("Skill proficiencies", "Competenze nelle abilità")} · <span data-testid="skills-count">{ch.skills.length}/{nSkills}</span></div>
          <div className="flex flex-wrap gap-2">{skillList.map((k) => <Pick key={k} on={ch.skills.includes(k)} disabled={bg?.skills.includes(k)} onClick={() => toggle("skills", k, nSkills)} title={SKILL[k][2]} data-testid={`skill-${k}`}>{N(SKILL[k])}</Pick>)}</div>
          {inv && ch.skills.length > 0 && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{ch.skills.map((k) => <li key={k}><b className="text-slate-300">{N(SKILL[k])}:</b> {SKILL[k][2]}</li>)}</ul>}
        </div>
      </>}
    </div>,
    <div className="space-y-5" key="2">
      <div className="flex flex-wrap gap-2">{[["standard", L("Standard array", "Serie standard")], ["pointbuy", L("Point buy", "Acquisto a punti")], ["roll", L("Roll the dice", "Tira i dadi")], ["manual", L("Manual", "Manuale")]].map(([k, l]) => <Pick key={k} on={ch.extra.method === k} onClick={() => setMethod(k)} data-testid={`method-${k}`}>{l}</Pick>)}</div>
      {ch.extra.method === "roll" && <div className="space-y-2 rounded-md border bg-background/50 p-3" data-testid="roll-box">
        <div className="flex flex-wrap items-center gap-2">
          <Pick on={rollN === 6} onClick={() => rollN !== 6 && resetRolls(6)} data-testid="roll-6">{L("6 rolls", "6 tiri")}</Pick>
          <Pick on={rollN === 7} onClick={() => rollN !== 7 && resetRolls(7)} data-testid="roll-7">{L("7 rolls, drop one", "7 tiri, ne scarti uno")}</Pick>
          <Button type="button" size="sm" disabled={rolling || rolls.length >= rollN} onClick={rollOne} data-testid="roll-4d6">{rolls.length >= rollN ? L("All rolled", "Tiri completati") : `${L("Roll 4d6", "Tira 4d6")} (${rolls.length + 1}/${rollN})`}</Button>
          {rolls.length > 0 && <Button type="button" size="sm" variant="outline" onClick={() => resetRolls(rollN)} data-testid="roll-reset">{L("Start over", "Ricomincia")}</Button>}
          <span className="text-xs text-muted-foreground">{L("You roll each score: 4d6, the lowest die is dropped.", "Ogni punteggio lo tiri tu: 4d6, si scarta il dado più basso.")}</span>
        </div>
        {rolls.length > 0 && <div className="flex flex-wrap gap-2" data-testid="roll-results">{rolls.map((r, i) => { const used = Object.values(rollPick).includes(i); return (
          <div key={i} className={`rounded-md border px-3 py-1.5 text-center ${used ? "border-slate-700 opacity-40" : "border-amber-500/50"}`} data-testid={`roll-result-${i}`}><div className="font-mono text-xl text-amber-200">{r.v}</div><div className="font-mono text-[10px] text-muted-foreground">{r.d.slice(0, 3).join("+")} <s>{r.d[3]}</s></div></div>); })}</div>}
        <p className="text-xs text-muted-foreground">{rolls.length >= rollN ? L("Now assign each result to an ability below.", "Ora assegna ogni risultato a una caratteristica qui sotto.") : L("Roll first, then assign the results.", "Prima tira, poi assegna i risultati.")}{rolls.length === 7 ? ` ${L("One result stays unused.", "Un risultato resta inutilizzato.")}` : ""}</p>
      </div>}
      {ch.extra.method === "pointbuy" && <div className="eyebrow">{L("Points left", "Punti rimasti")}: <span className="text-amber-300" data-testid="points-left">{points}</span></div>}
      <div className="grid gap-3 sm:grid-cols-3">{ABILITIES.map(([k, en, it]) => (
        <div key={k} className="rounded-md border bg-background/50 p-3">
          <div className="eyebrow mb-2">{L(en, it)}{cls?.prim.includes(k) ? " ★" : ""}</div>
          {ch.extra.method === "standard" && <select className="sel" value={ch.abilities[k]} onChange={(e) => assign(k, Number(e.target.value))} data-testid={`ability-${k}`}>{STANDARD_ARRAY.map((v) => <option key={v}>{v}</option>)}</select>}
          {ch.extra.method === "roll" && <select className="sel" disabled={rolls.length < rollN} value={rollPick[k] ?? ""} onChange={(e) => pickRoll(k, e.target.value)} data-testid={`ability-${k}`}><option value="">—</option>{rolls.map((r, i) => (rollPick[k] === i || !Object.values(rollPick).includes(i)) && <option key={i} value={i}>{r.v}</option>)}</select>}
          {ch.extra.method === "pointbuy" && <div className="flex items-center justify-between"><Button type="button" size="icon" variant="outline" onClick={() => bump(k, -1)} data-testid={`ability-${k}-minus`}><Minus className="h-4 w-4" /></Button><span className="font-mono text-xl" data-testid={`ability-${k}`}>{ch.abilities[k]}</span><Button type="button" size="icon" variant="outline" onClick={() => bump(k, 1)} data-testid={`ability-${k}-plus`}><Plus className="h-4 w-4" /></Button></div>}
          {ch.extra.method === "manual" && <Input type="number" max={30} value={ch.abilities[k]} onChange={(e) => set({ abilities: { ...ch.abilities, [k]: e.target.value === "" ? "" : Math.min(30, Math.max(0, Math.floor(Number(e.target.value) || 0))) } })} onBlur={() => set({ abilities: { ...ch.abilities, [k]: Math.max(1, Number(ch.abilities[k]) || 1) } })} data-testid={`ability-${k}`} />}
        </div>))}</div>
      {cls && <div className="space-y-2 rounded-md border bg-background/50 p-3" data-testid="hp-box">
        <div className="eyebrow">{L("Hit points", "Punti ferita")}</div>
        <div className="flex flex-wrap items-center gap-2">
          <Pick on={!hpManual} onClick={() => setExtra({ hp_manual: null })} data-testid="hp-mode-auto">{L("Automatic (average)", "Automatica (media)")} · {d.hpAuto}</Pick>
          <Pick on={hpManual} onClick={() => !hpManual && setExtra({ hp_manual: d.hpAuto })} data-testid="hp-mode-manual">{L("Manual", "Manuale")}</Pick>
          {hpManual && <><Input type="number" className="h-9 w-24" value={ch.extra.hp_manual} onChange={(e) => setExtra({ hp_manual: e.target.value === "" ? "" : Math.max(0, Math.floor(Number(e.target.value) || 0)) })} data-testid="hp-manual-input" />
            <Button type="button" size="sm" variant="outline" onClick={rollHp} data-testid="hp-roll">{L("Roll hit dice", "Tira i dadi vita")}</Button></>}
        </div>
        <p className="text-xs text-muted-foreground">{hpManual ? L("Write the total you want, or roll: maximum at 1st level, then one hit die per level, plus Constitution.", "Scrivi il totale che vuoi, oppure tira: massimo al 1° livello, poi un dado vita per livello, più Costituzione.") : L("Maximum at 1st level, then the average of the hit die, plus Constitution. Updates by itself.", "Massimo al 1° livello, poi la media del dado vita, più Costituzione. Si aggiorna da sola.")}</p>
      </div>}
      <p className="text-xs text-muted-foreground">{L("Background bonuses are added in the next step. For ability increases from higher levels, use Manual.", "I bonus del background si aggiungono al passo successivo. Per gli aumenti dei livelli alti usa Manuale.")}</p>
    </div>,
    <div className="space-y-5" key="3">
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">{R.backgrounds.map((b) => <Pick key={b.id} on={ch.background === b.id} onClick={() => set({ background: b.id, bg_bonus: { [b.abil[0]]: 2, [b.abil[1]]: 1 }, skills: ch.skills.filter((s) => !b.skills.includes(s)), extra: { ...ch.extra, bg_feat: "" } })} data-testid={`background-${b.id}`}>{N(b.n)}</Pick>)}</div>
      {bg && <div className="space-y-4 rounded-md border bg-background/50 p-4">
        {bg.note && <p className="text-sm text-slate-200" data-testid="background-note">{Array.isArray(bg.note) ? N(bg.note) : bg.note}</p>}
        <p className="text-sm text-muted-foreground"><b className="text-slate-200">{L("Skills", "Abilità")}:</b> {bg.skills.map((s) => N(SKILL[s])).join(", ")} · <b className="text-slate-200">{L("Tool", "Strumento")}:</b> {bg.tool}</p>
        <Field label={L("Origin feat (the background suggests one, pick any)", "Talento d'origine (il background ne propone uno, puoi cambiarlo)")} className="max-w-md">
          <select className="sel" value={bgFeat} onChange={(e) => setExtra({ bg_feat: e.target.value === bg.feat ? "" : e.target.value })} data-testid="background-feat">{FEATS.filter((f) => f.category === "Origin" || f.id === bg.feat).map((f) => <option key={f.id} value={f.id}>{N(f.n)}{f.id === bg.feat ? ` (${L("suggested", "proposto")})` : ""}</option>)}</select>
          <p className="mt-1 text-xs text-muted-foreground" data-testid="background-feat-desc">{FEATS.find((f) => f.id === bgFeat)?.desc}</p>
        </Field>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-2"><Pick on={bonusMode === "21"} onClick={() => set({ bg_bonus: { [bg.abil[0]]: 2, [bg.abil[1]]: 1 } })} data-testid="bonus-mode-21">+2 / +1</Pick><Pick on={bonusMode === "111"} onClick={() => set({ bg_bonus: Object.fromEntries(bg.abil.map((a) => [a, 1])) })} data-testid="bonus-mode-111">+1 / +1 / +1</Pick></div>
          {bonusMode === "21" && <>
            <Field label="+2"><select className="sel" value={plus2} onChange={(e) => { const a2 = e.target.value; const a1 = plus1 && plus1 !== a2 ? plus1 : bg.abil.find((a) => a !== a2); set({ bg_bonus: { [a2]: 2, [a1]: 1 } }); }} data-testid="bonus-plus2">{bg.abil.map((a) => <option key={a} value={a}>{N(ABIL[a])}</option>)}</select></Field>
            <Field label="+1"><select className="sel" value={plus1} onChange={(e) => set({ bg_bonus: { [plus2]: 2, [e.target.value]: 1 } })} data-testid="bonus-plus1">{bg.abil.filter((a) => a !== plus2).map((a) => <option key={a} value={a}>{N(ABIL[a])}</option>)}</select></Field>
          </>}
        </div>
      </div>}
      {!id && cls && inv && <div className="space-y-2" data-testid="equipment-choice">
        <div className="eyebrow">{L("Starting equipment", "Equipaggiamento iniziale")} · {N(cls.n)}</div>
        <p className="text-xs text-muted-foreground">{L("Every class starts with the Investigator kit", "Ogni classe inizia con il kit da Investigatore")}: {INV_KIT}.</p>
        <Pick on={ch.extra.equipCls === "pack"} onClick={() => setExtra({ equipCls: "pack" })} data-testid="equipCls-pack"><b>A</b> · {cls.gear.pick ? `${cls.gear.pick.join(L(" or ", " o "))}, ` : ""}{cls.gear.fixed} + {cls.gear.gold} gp</Pick>
        {cls.gear.pick && ch.extra.equipCls === "pack" && <div className="flex flex-wrap gap-2 pl-4">{cls.gear.pick.map((p, i) => <Pick key={p} on={(ch.extra.equipPick || 0) === i} onClick={() => setExtra({ equipPick: i })} data-testid={`equip-pick-${i}`}>{p}</Pick>)}</div>}
        <Pick on={ch.extra.equipCls === "gold"} onClick={() => setExtra({ equipCls: "gold" })} data-testid="equipCls-gold"><b>B</b> · {cls.gear.alt} gp</Pick>
      </div>}
      {!id && cls && !inv && <div className="grid gap-4 sm:grid-cols-2" data-testid="equipment-choice">
        {[["equipCls", N(cls.n), cls.equip, cls.gold, cls.altGold], ...(bg ? [["equipBg", N(bg.n), bg.equip, bg.gold, 50]] : [])].map(([key, title, equip, gold, alt]) => (
          <div key={key} className="space-y-2">
            <div className="eyebrow">{L("Starting equipment", "Equipaggiamento iniziale")} · {title}</div>
            <Pick on={ch.extra[key] === "pack"} onClick={() => setExtra({ [key]: "pack" })} data-testid={`${key}-pack`}><b>A</b> · {equip}, {gold} GP</Pick>
            <Pick on={ch.extra[key] === "gold"} onClick={() => setExtra({ [key]: "gold" })} data-testid={`${key}-gold`}><b>B</b> · {alt} GP</Pick>
          </div>))}
      </div>}
    </div>,
    <div className="space-y-6" key="4">
      {inv && <div className="rounded-md border border-red-500/30 bg-red-500/5 p-4 text-sm" data-testid="magic-law">
        <div className="eyebrow mb-2 text-red-300">{L("Laws on magic", "Le leggi sulla magia")}</div>
        <ul className="list-disc space-y-1 pl-5 text-slate-300">{MAGIC_LAW.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="mt-2 text-xs text-muted-foreground">{L("Spells marked ⚠ are illegal in town, ☠ everywhere.", "Gli incantesimi con ⚠ sono illegali in città, con ☠ ovunque.")}</p>
      </div>}
      <div>
        <div className="eyebrow mb-2">{L("Extra feats", "Talenti aggiuntivi")} · <span data-testid="feats-count">{ch.feats.length}/{nFeats}</span></div>
        <p className="mb-2 text-xs text-muted-foreground">{bg ? `${L("From background", "Dal background")}: ${bgFeat}. ` : ""}{L("Slots come from Human (origin feat), Fighting Style, level 4+ improvements and the level 19 Epic Boon.", "Gli slot arrivano da Umano (talento d'origine), Stile di Combattimento, aumenti dal 4° livello e Dono Epico al 19°.")}</p>
        {nFeats > 0 && <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto rounded-md border p-3">{FEATS.map((f) => <button type="button" key={f.id} title={f.desc} onClick={() => toggle("feats", f.id, nFeats)} data-testid={`feat-${f.id}`} className={`chip normal-case ${ch.feats.includes(f.id) ? "chip-on" : ""}`}>{N(f.n)}</button>)}</div>}
      </div>
      {d.spell && <div className="flex flex-wrap items-center gap-1.5" data-testid="spell-school-filter">
        <span className="eyebrow mr-1">{L("School", "Scuola")}</span>
        {["", ...new Set(spellList.map((s) => s.school))].map((k) => <button type="button" key={k} onClick={() => setSchool(k)} data-testid={`school-${k || "all"}`} className={`chip normal-case ${school === k ? "chip-on" : ""}`}>{k ? L(k, SCHOOL_IT[k] || k) : L("All", "Tutte")}</button>)}
      </div>}
      {d.spell ? [[0, "cantrips", d.spell.cantrips, L("Cantrips", "Trucchetti")], [1, "spells", d.spell.prepared, L("Prepared spells", "Incantesimi preparati")]].map(([min, key, limit, label]) => limit > 0 && (
        <div key={key}>
          <div className="eyebrow mb-2">{label} · <span data-testid={`${key}-count`}>{ch[key].length}/{limit}</span></div>
          <div className="max-h-80 space-y-3 overflow-y-auto rounded-md border p-3">
            {[...new Set(spellList.filter((s) => (min === 0 ? s.level === 0 : s.level > 0) && (!school || s.school === school)).map((s) => s.level))].map((lv) => <div key={lv} data-testid={`spell-group-${lv}`}>
              {lv > 0 && <div className="eyebrow mb-1.5 text-amber-300/90">{L("Level", "Livello")} {lv}</div>}
              <div className="flex flex-wrap gap-1.5">{spellList.filter((s) => s.level === lv && (!school || s.school === school)).map((s) => <button type="button" key={s.id} title={N(s.desc)} onClick={() => toggle(key, s.id, limit)} data-testid={`spell-${s.id}`} className={`chip normal-case ${ch[key].includes(s.id) ? "chip-on" : ""}`}>{s.level > 0 && <b>{s.level}</b>}{N(s.n)}{inv && FORBIDDEN[s.school] && <span className="text-red-400">{FORBIDDEN[s.school] === "world" ? "☠" : "⚠"}</span>}</button>)}</div>
            </div>)}
          </div>
        </div>)) : <p className="text-sm text-muted-foreground" data-testid="no-spells">{cls ? L("This class does not cast spells.", "Questa classe non lancia incantesimi.") : L("Choose a class first.", "Scegli prima una classe.")}</p>}
    </div>,
    <div className="space-y-4" key="5">
      <div className="flex items-center gap-4">
        <Portrait src={ch.portrait} name={ch.name} className="h-24 w-24" />
        <UploadButton onUploaded={(f) => set({ portrait: f.url })} testid="portrait-upload">{L("Upload portrait", "Carica ritratto")}</UploadButton>
        {ch.portrait && <Button type="button" size="sm" variant="ghost" onClick={() => set({ portrait: "" })} data-testid="portrait-remove">{L("Remove icon", "Rimuovi icona")}</Button>}
      </div>
      {!inv && <Field label={L("Appearance", "Aspetto")}><Textarea rows={2} value={ch.appearance} onChange={(e) => set({ appearance: e.target.value })} data-testid="char-appearance-input" /></Field>}
      {inv && <div className="rounded-md border bg-background/50 p-4 text-sm text-muted-foreground" data-testid="story-guide">
        <p className="mb-2 text-slate-200">{L("7. Now widen what you answered so far:", "7. Ora amplia quello che hai già risposto:")}</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>{L("Who is their family and what role do they play where they live?", "Chi è la sua famiglia e che ruolo ha nel luogo dove abita?")}</li>
          <li>{L("The most meaningful anecdotes of their youth.", "Gli aneddoti più importanti e significativi della sua gioventù.")}</li>
          <li>{L("Why found a new guild that solves cases with friends, rather than joining the police or an existing adventurers' guild?", "Perché vuole creare con i suoi amici una nuova gilda che risolve casi, invece di unirsi alla polizia o a una gilda di avventurieri già esistente?")}</li>
        </ul>
      </div>}
      <Field label={L("Backstory", "Storia")}><Textarea rows={inv ? 9 : 4} value={ch.backstory} onChange={(e) => set({ backstory: e.target.value })} data-testid="char-backstory-input" /></Field>
      {inv && <Field label={L("Tip: what would they risk their life for?", "Tip: per cosa rischierebbe la vita?")}><Textarea rows={2} value={ch.extra.risk || ""} onChange={(e) => setExtra({ risk: e.target.value })} data-testid="char-risk-input" /></Field>}
    </div>,
  ];
  const ask = (key, label, hint, testid) => <Field label={label}><Textarea rows={2} placeholder={hint} value={ch.extra[key] || ""} onChange={(e) => setExtra({ [key]: e.target.value })} data-testid={testid} /></Field>;
  const pages = { ...body, c: (
    <div className="space-y-4" key="c">
      <p className="text-sm text-muted-foreground">{L("Start from an idea, not from numbers. Class and background come later.", "Parti da un'idea, non dai numeri. Classe e background arrivano dopo.")}</p>
      <Field label={L("Name", "Nome")} className="max-w-sm"><Input value={ch.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} data-testid="char-name-input" /></Field>
      {ask("concept", L("1. The concept", "1. Il concetto"), L("I want a character who has a soft spot for saving people…", "Voglio creare un personaggio che ha un debole nel salvare le persone…"), "char-concept-input")}
      {ask("motivation", L("2. Why?", "2. La motivazione: perché?"), L("Because once they were saved too, and want to give it back.", "Perché in passato è stato salvato anche lui e vuole riproporlo agli altri."), "char-motivation-input")}
      <div className="grid gap-4 sm:grid-cols-2">
        {ask("likes", L("3. What they like", "3. Cosa gli piace"), "", "char-likes-input")}
        {ask("dislikes", L("…and what they don't", "…e cosa no"), "", "char-dislikes-input")}
      </div>
    </div>) };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Character creator", "Creazione del personaggio")} title={id ? L("Edit character", "Modifica personaggio") : L("New character", "Nuovo personaggio")} sub={inv ? L("Investigator's Handbook", "Manuale dell'Investigatore") : undefined} />
      <div className="mb-5 flex flex-wrap items-center gap-3" data-testid="creator-tools">
        {!id && (me && me.tier !== "free" ? <Button variant="secondary" onClick={() => setAiOpen(true)} data-testid="ai-char-open"><Wand2 className="mr-1.5 h-4 w-4" />{L("Create with AI from a description", "Crea con l'IA da una descrizione")}</Button> : me && <AiLocked />)}
        {gm && <label className="flex items-center gap-2 rounded-md border border-fuchsia-400/30 px-3 py-2 text-sm" data-testid="test-char-row"><input type="checkbox" checked={!!ch.extra.test} onChange={(e) => setExtra({ test: e.target.checked })} data-testid="test-char-toggle" />{L("Test character: you choose every dice result", "Personaggio di prova: scegli tu ogni risultato dei dadi")}</label>}
        {ch.extra.test && <TestBadge />}
      </div>
      {aiOpen && <AiCharacter cid={cid} ch={ch} R={R} coreOff={!!comp.coreOff} onClose={() => setAiOpen(false)} onApply={(next) => { setCh(next); setGroup(R.SPECIE[next.species]?.group || group); setAiOpen(false); setStep(0); }} />}
      <div className="mb-6 flex flex-wrap gap-2" data-testid="creator-steps">
        {steps.map((s, i) => <button key={s} onClick={() => setStep(i)} data-testid={`step-${i}`} className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors ${i === step ? "border-amber-500/70 bg-amber-500/10 text-amber-200" : "text-muted-foreground hover:text-foreground"}`}><span className="font-mono text-xs">{i < step ? <Check className="h-3 w-3" /> : i + 1}</span>{s}</button>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="panel p-6">
          {pages[order[step]]}
          <div className="mt-8 flex justify-between border-t pt-4">
            <Button variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)} data-testid="creator-prev">{L("Back", "Indietro")}</Button>
            {step < steps.length - 1 ? <Button onClick={() => setStep(step + 1)} data-testid="creator-next">{L("Next", "Avanti")}</Button>
              : <Button onClick={finish} disabled={m.create.isPending || m.update.isPending} data-testid="creator-finish">{id ? L("Save changes", "Salva modifiche") : L("Create character", "Crea personaggio")}</Button>}
          </div>
        </div>
        <Preview ch={chR} />
      </div>
    </div>
  );
}
