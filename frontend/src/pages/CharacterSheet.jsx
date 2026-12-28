import { IconsSwitch } from "@/pages/Settings";
import { Traits, restTraits } from "@/components/Traits";
import { rulesOf as rulesFor } from "@/data/investigator";
import { VisToggle } from "@/components/common";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Minus, Pencil, Plus, Shield, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ItemDetail } from "@/components/ItemDetail";
import { DangerButton, Modal } from "@/components/common";
import { Portrait } from "@/pages/Characters";
import { ABILITIES } from "@/data/rules";
import { api as pdfApi, uid, useCamp, useDoc, useMutate } from "@/lib/api";
import { attacksOf, derive, fmt } from "@/lib/charcalc";
import { useCompendium } from "@/lib/compendium";
import { CastSpell, LevelUp, ShortRest, SpellSlots } from "@/components/SheetExtras";
import { ArrowUpCircle, Coffee, Moon } from "lucide-react";
import { roll3d } from "@/lib/dice3d";
import { WEAPONS } from "@/data/catalog";
import { FORBIDDEN } from "@/data/investigator";
import { ResistChips, charResist } from "@/components/ResistChips";
import { CLASS } from "@/data/rules";
import { Psionics } from "@/components/Psionics";
import { Notebook } from "@/components/Notebook";
import { ClassResources } from "@/components/ClassResources";
import { DeathSaves } from "@/components/DeathSaves";
import { featureDesc } from "@/data/features";
import { Switch } from "@/components/ui/switch";
import { useL } from "@/lib/i18n";

const Box = ({ title, children, right }) => <section className="panel p-5"><div className="mb-3 flex items-center justify-between"><h3 className="eyebrow text-amber-400/90">{title}</h3>{right}</div>{children}</section>;

export default function CharacterSheet() {
  const { cid, id } = useParams();
  const { L, N } = useL();
  const nav = useNavigate();
  const { data: ch, isError } = useDoc("characters", id);
  const m = useMutate("characters", cid);
  const spTrait = ch ? rulesFor(ch.extra?.ruleset).SPECIE[ch.species] : null;
  const [detail, setDetail] = useState(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [invTab, setInvTab] = useState("equipment");
  const [own, setOwn] = useState({ name: "", desc: "", qty: 1 });
  const comp = useCompendium(cid);
  const [leveling, setLeveling] = useState(false);
  const [resting, setResting] = useState(false);
  const [dmgType, setDmgType] = useState({});
  const { camp, me, gm } = useCamp(cid);
  const byName = useMemo(() => Object.fromEntries([...comp.equipment, ...comp.magic].flatMap((i) => [[i.n[0], i], ...(i.id && i.id !== i.n[0] ? [[i.id, i]] : [])])), [comp]);
  if (isError) return <p className="text-muted-foreground" data-testid="character-missing">{L("Character not found.", "Personaggio non trovato.")}</p>;
  if (!ch) return null;
  const d = derive(ch);
  const canEdit = gm || (!!me && ch.owner_id === me.user_id);
  const people = camp ? [{ user_id: camp.owner_id, name: `${camp.owner_name || "Master"} (master)` }, ...camp.members] : [];
  const save = (patch) => canEdit && m.update.mutate({ ...ch, ...patch });
  const hp = ch.hp_current ?? d.hp;
  const roll = async (label, bonus) => { const r = await roll3d(`1d20${fmt(bonus)}`); toast(`${label}: ${r.total}`, { description: r.detail }); };
  const inv = ch.extra?.ruleset === "investigator";
  const rollDmg = async (label, expr) => { const r = await roll3d(expr); toast(`${label}: ${r.total}`, { description: r.detail }); };
  const attacks = attacksOf(ch, d);
  const lookup = (section, name) => comp[section].find((i) => i.id === name);
  const setInv = (inventory) => save({ inventory });
  const t = q.trim().toLowerCase();
  const addable = (invTab === "magic" ? comp.magic : comp.equipment).filter((i) => !comp.coreOff || i.homebrew || !(invTab === "magic" ? comp.magic : comp.equipment).some((x) => x.homebrew)).filter((i) => !t || i.n.some((n) => n.toLowerCase().includes(t))).slice(0, 60);

  return (
    <div className="mx-auto max-w-6xl space-y-5" data-testid="character-sheet">
      <div className="panel flex flex-wrap items-center gap-5 p-6">
        <Portrait src={ch.portrait} name={ch.name} className="h-24 w-24" />
        <div className="min-w-0 flex-1">
          <div className="eyebrow text-amber-500/80">{L("Level", "Livello")} {ch.level}{ch.alignment ? ` · ${ch.alignment}` : ""}</div>
          <h1 className="text-3xl text-amber-50" data-testid="sheet-name">{ch.name}</h1>
          <IconsSwitch compact />
          <p className="text-sm text-muted-foreground">{d.sp ? N(d.sp.n) : ""}{ch.lineage ? ` (${ch.lineage})` : ""} · {d.cls ? N(d.cls.n) : ""}{d.cls?.role ? ` (${N(d.cls.role)})` : ""}{d.parts.length > 1 ? ` ${d.parts[0].level}${d.parts.slice(1).map((c) => ` / ${N(CLASS[c.id].n)} ${c.level}`).join("")}` : ""}{ch.subclass ? ` — ${ch.subclass}` : ""}{d.bg ? ` · ${N(d.bg.n)}` : ""}</p>
        </div>
        {!canEdit && <span className="chip" data-testid="sheet-readonly">{L("Read only", "Sola lettura")}</span>}
        {canEdit && <div className="flex flex-wrap gap-2">
          {gm && people.length > 1 && <select className="sel h-8 w-44" value={ch.owner_id} onChange={(e) => save({ owner_id: e.target.value })} data-testid="sheet-owner" title={L("Player who controls this character", "Giocatore che controlla il personaggio")}>{people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select>}
          {ch.level < 20 && d.cls && <Button size="sm" onClick={() => setLeveling(true)} data-testid="sheet-levelup"><ArrowUpCircle className="mr-1 h-4 w-4" />{L("Level up", "Sali di livello")}</Button>}
          {gm && <VisToggle name="characters" cid={cid} doc={ch} />}
          <Button size="sm" variant="outline" data-testid="sheet-pdf" onClick={async () => {
            const AB = Object.fromEntries(ABILITIES.map(([k, , itn]) => [k, itn])), sc = ch.abilities || {};
            const body = { subtitle: [ch.species, d.cls ? N(d.cls.n) : ch.cls, ch.subclass, `${L("level", "livello")} ${d.lvl}`, ch.background].filter(Boolean).join(" · "),
              stats: [["PF", `${hp}/${d.hp}`], ["CA", String(d.ac)], ["Iniziativa", fmt(d.init)], ["Velocità", `${d.speed} m`], ["Competenza", fmt(d.pb)], ["Perc. passiva", String(d.passive)], ...ABILITIES.map(([k, , itn]) => [itn, `${sc[k] ?? ""} (${fmt(d.mods[k])})`])],
              sections: [
                { title: "Tiri salvezza", rows: d.saves.map((x) => [`${x.prof ? "● " : ""}${AB[x.k]}`, fmt(x.bonus)]) },
                { title: "Abilità", rows: d.skills.map((x) => [`${x.exp ? "●● " : x.prof ? "● " : ""}${x.n[1]}`, `${fmt(x.bonus)} (${AB[x.ab].slice(0, 3)})`]) },
                { title: "Attacchi", rows: attacksOf(ch, d).map((a) => [a.n[1] || a.n[0], `${fmt(a.hit)} · ${a.dmg} ${a.type}`]) },
                ...(d.spell ? [{ title: "Incantesimi", rows: [["CD / attacco", `${d.spell.dc} / ${fmt(d.spell.atk)}`], ...[...(ch.cantrips || []), ...(ch.spells || [])].map((id) => comp.spells.find((x) => x.id === id)).filter(Boolean).sort((a, b) => a.level - b.level).map((x) => [x.n[1] || x.n[0], x.level ? `livello ${x.level}` : "trucchetto"])] }] : []),
                { title: "Inventario", rows: (ch.inventory || []).map((i) => [String(i.name || ""), i.qty > 1 ? `×${i.qty}` : ""]) },
                { title: "Privilegi e talenti", text: [...(d.features || []), ...(d.feats || [])].map((x) => (typeof x === "string" ? x : x?.name || x?.n?.[1] || "")).map((x) => (Array.isArray(x) ? x[1] : x)).filter(Boolean).join(" · ") },
                { title: "Aspetto", text: ch.appearance || "" }, { title: "Storia", text: ch.backstory || "" }, { title: "Note", text: ch.notes || "" },
              ].map((x) => ({ ...x, rows: (x.rows || []).slice(0, 80).map((r) => r.map((c) => String(c ?? "").slice(0, 300))), text: String(x.text || "").slice(0, 12000) })) };
            try { const a = document.createElement("a"); a.href = URL.createObjectURL(await pdfApi.postBlob(`/characters/${ch.id}/sheet.pdf`, body)); a.download = `${ch.name || "scheda"}.pdf`; a.click(); } catch (e) { toast.error(e.response?.status === 402 ? L("PDF export is part of the Adventurer and Pro plans.", "L'esportazione in PDF è dei piani Adventurer e Pro.") : L("Could not create the PDF", "Non riesco a creare il PDF")); }
          }}>{L("Download PDF", "Scarica PDF")}</Button>
          <Button size="sm" variant="secondary" data-testid="sheet-long-rest" onClick={() => { save({ hp_current: d.hp, hp_temp: 0, extra: { ...ch.extra, slots_used: {}, hd_used: 0, psi_used: 0, hm_used: 0, traits: restTraits(ch, d, true), res: {} } }); toast.success(L("Long rest: hit points, spell slots and class resources restored", "Riposo lungo: punti ferita, slot e risorse di classe ripristinati")); }}><Moon className="mr-1 h-4 w-4" />{L("Long rest", "Riposo lungo")}</Button>
          {d.cls && <Button size="sm" variant="secondary" onClick={() => setResting(true)} data-testid="sheet-short-rest"><Coffee className="mr-1 h-4 w-4" />{L("Short rest", "Riposo breve")}</Button>}
          <Button asChild variant="secondary" size="sm" data-testid="sheet-edit"><Link to="edit"><Pencil className="mr-1 h-4 w-4" />{L("Edit", "Modifica")}</Link></Button>
          <DangerButton testid="sheet-delete" onConfirm={() => m.remove.mutateAsync(id).then(() => nav(`/c/${cid}/characters`))}>{L("Delete", "Elimina")}</DangerButton>
        </div>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="panel flex items-center justify-center gap-2 p-4"><Shield className="h-5 w-5 text-amber-400" /><div><div className="eyebrow">CA</div><div className="font-mono text-2xl" data-testid="sheet-ac">{d.ac}</div></div></div>
        <div className="panel col-span-2 p-4 text-center">
          <div className="eyebrow">{L("Hit points", "Punti ferita")}</div>
          <div className="mt-1 flex items-center justify-center gap-3">
            <Button size="icon" variant="outline" onClick={() => save({ hp_current: Math.max(0, hp - 1) })} data-testid="hp-minus"><Minus className="h-4 w-4" /></Button>
            <span className="font-mono text-2xl"><span data-testid="sheet-hp">{hp}</span><span className="text-muted-foreground"> / {d.hp}</span></span>
            <Button size="icon" variant="outline" onClick={() => save({ hp_current: Math.min(d.hp, hp + 1) })} data-testid="hp-plus"><Plus className="h-4 w-4" /></Button>
          </div>
          <div className="mt-3 text-left empty:hidden"><DeathSaves ch={ch} hp={hp} save={save} /></div>
        </div>
        {[[L("Initiative", "Iniziativa"), fmt(d.init), () => roll(L("Initiative", "Iniziativa"), d.init)], [L("Speed", "Velocità"), `${d.speed} m`], [L("Passive Perc.", "Perc. passiva"), d.passive]].map(([l, v, fn]) => (
          <button key={l} onClick={fn} disabled={!fn} className="panel p-4 text-center enabled:hover:border-amber-500/50"><div className="eyebrow">{l}</div><div className="font-mono text-2xl">{v}</div></button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Box title={`${L("Abilities & saves", "Caratteristiche e tiri salvezza")} · ${L("Prof.", "Comp.")} ${fmt(d.pb)}`}>
          <div className="space-y-2">{ABILITIES.map(([k, en, it]) => { const sv = d.saves.find((s) => s.k === k); return (
            <div key={k} className="flex items-center justify-between rounded-md border bg-background/50 px-3 py-2">
              <button className="text-left hover:text-amber-300" onClick={() => roll(L(en, it), d.mods[k])} data-testid={`roll-ability-${k}`}><span className="text-sm">{L(en, it)}</span> <span className="font-mono text-xs text-muted-foreground">{d.scores[k]}</span> <span className="font-mono text-amber-400">{fmt(d.mods[k])}</span></button>
              <button className={`chip ${sv.prof ? "chip-on" : ""}`} onClick={() => roll(`${L("Save", "TS")} ${L(en, it)}`, sv.bonus)} data-testid={`roll-save-${k}`}>{L("Save", "TS")} {fmt(sv.bonus)}</button>
            </div>); })}</div>
        </Box>
        <Box title={L("Skills", "Abilità")}>
          {ABILITIES.filter(([k]) => d.skills.some((x) => x.ab === k)).map(([k, en, itn]) => <div key={k} className="mb-3 last:mb-0" data-testid={`skills-${k}`}><div className="mb-1 flex items-center justify-between border-b border-amber-500/20 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400/80"><span>{L(en, itn)}</span><span className="font-mono">{fmt(d.mods[k])}</span></div>
          <div className="grid grid-cols-1 gap-1">{d.skills.filter((x) => x.ab === k).map((s) => (
            <div key={s.k} className="flex items-center rounded hover:bg-accent">
              <button type="button" disabled={!s.prof} title={s.prof ? (s.exp ? L("Expertise: click to remove", "Maestria: clicca per toglierla") : L("Click to add expertise (double proficiency)", "Clicca per dare maestria (competenza doppia)")) : ""} onClick={() => { const cur = ch.extra?.expertise || []; save({ extra: { ...ch.extra, expertise: s.exp ? cur.filter((x) => x !== s.k) : [...cur, s.k] } }); }} data-testid={`skill-exp-${s.k}`} data-exp={s.exp ? "1" : "0"} className={`w-9 shrink-0 py-1 pl-2 text-left text-sm ${s.prof ? "text-amber-300" : "text-muted-foreground"}`}>{s.exp ? "●●" : s.prof ? "●" : "○"}</button>
              <button onClick={() => roll(N(s.n), s.bonus)} data-testid={`roll-skill-${s.k}`} className="flex min-w-0 flex-1 items-center justify-between py-1 pr-2 text-sm">
                <span className={`truncate ${s.prof ? "text-amber-200" : "text-muted-foreground"}`}>{N(s.n)}</span><span className="font-mono">{fmt(s.bonus)}</span>
              </button></div>))}</div></div>)}
          <p className="mt-2 text-[11px] text-muted-foreground">{L("● proficient · ●● expertise (click the dot of a proficient skill).", "● competenza · ●● maestria (clicca il pallino di un'abilità con competenza).")}</p>
        </Box>
        <div className="space-y-5">
          <Box title={L("Resistances and immunities", "Resistenze e immunità")}>
            <ResistChips resist={charResist(ch).resist} immune={charResist(ch).immune} locked={charResist(ch).auto} onChange={canEdit ? (v) => save({ extra: { ...ch.extra, resist: v.resist.filter((k) => !charResist(ch).auto.includes(k)), immune: v.immune.filter((k) => !charResist(ch).auto.includes(k)) } }) : null} />
          </Box>
          <ClassResources ch={ch} d={d} save={canEdit ? save : null} />
          {ch.cls === "psion" && <Psionics ch={ch} d={d} save={save} canEdit={canEdit} />}
          <Box title={L("Armor, weapon and tool training", "Competenze in armature, armi e strumenti")}>
            <ul className="space-y-1 text-sm" data-testid="sheet-training">{d.train.map((t, i) => <li key={t.id}>{i > 0 && <b className="text-amber-200">+ {N(CLASS[t.id]?.n || [t.id, t.id])}: </b>}<span className="text-muted-foreground">{t.text}</span></li>)}</ul>
          </Box>
          <Box title={L("Traits and features to use", "Tratti e privilegi da usare")}><Traits ch={ch} d={d} save={canEdit ? save : null} /></Box>
          <Box title={L("Class features", "Privilegi di classe")}>
            <ul className="space-y-1 text-sm" data-testid="sheet-features">{d.features.map((f, i) => { const desc = featureDesc(f.cls, f.key) || (Array.isArray(f.text) ? N(f.text) : f.text), name = f.name === "Subclass" && ch.subclass ? ch.subclass : Array.isArray(f.name) ? N(f.name) : f.name; return (
              <li key={i} data-testid={`feature-${i}`}>{desc ? <details className="group"><summary className="flex cursor-pointer list-none justify-between gap-2 hover:text-amber-200"><span>{name}</span><span className="font-mono text-xs text-muted-foreground">{f.level}</span></summary><p className="mt-1 border-l border-amber-500/40 pl-2 text-xs leading-relaxed text-muted-foreground">{desc}</p></details>
                : <div className="flex justify-between gap-2"><span>{name}</span><span className="font-mono text-xs text-muted-foreground">{f.level}</span></div>}</li>); })}</ul>
            <p className="mt-2 text-[11px] text-muted-foreground">{L("Click a feature to read what it does.", "Clicca un privilegio per leggere cosa fa.")}</p>
          </Box>
          <Box title={L("Feats", "Talenti")}>
            <div className="flex flex-wrap gap-1.5">{d.feats.map((f, i) => <button key={i} className="chip normal-case hover:text-amber-300" onClick={() => setDetail(lookup("feats", f))} data-testid={`sheet-feat-${f}`}>{lookup("feats", f) ? N(lookup("feats", f).n) : f}</button>)}{!d.feats.length && <span className="text-sm text-muted-foreground">—</span>}</div>
            {d.sp && <p className="mt-3 text-xs text-muted-foreground"><b className="text-slate-300">{N(d.sp.n)}:</b> {d.sp.desc}</p>}
          </Box>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {attacks.length > 0 && <div className="lg:col-span-2"><Box title={L("Attacks", "Attacchi")}>
          <ul className="grid gap-2 sm:grid-cols-2" data-testid="attack-list">{attacks.map(({ id: wid, n: wn, props, hit, dmg, type, types }) => { const ty = dmgType[wid] || type; return (
            <li key={wid} className="flex flex-wrap items-center gap-2 rounded-md border bg-background/50 px-3 py-2 text-sm" data-testid={`attack-${wid}`}>
              <div className="min-w-0 flex-1"><div>{N(wn)}</div><div className="text-xs text-muted-foreground">{props}</div></div>
              <button className="chip chip-on" onClick={() => roll(`${N(wn)} · ${L("attack", "attacco")}`, hit)} data-testid={`attack-hit-${wid}`}>{L("Hit", "Colpire")} {fmt(hit)}</button>
              {types && <select className="sel h-7 w-28 text-xs" value={ty} onChange={(e) => setDmgType({ ...dmgType, [wid]: e.target.value })} title={L("Damage type", "Tipo di danno")} data-testid={`attack-type-${wid}`}>{types.map((x) => <option key={x} value={x}>{x}</option>)}</select>}
              <button className="chip normal-case hover:text-amber-300" onClick={() => rollDmg(`${N(wn)} · ${L("damage", "danni")} (${ty})`, dmg)} data-testid={`attack-dmg-${wid}`}>{dmg} {ty}</button>
            </li>); })}</ul>
        </Box></div>}
        <Box title={L("Inventory", "Inventario")} right={<Button size="sm" variant="secondary" onClick={() => setAdding(true)} data-testid="inventory-add"><Plus className="mr-1 h-4 w-4" />{L("Add", "Aggiungi")}</Button>}>
          <div className="mb-3 flex items-center gap-2 text-sm"><span className="eyebrow">{L("Gold", "Monete d'oro")}</span><Input type="number" className="h-8 w-28" defaultValue={ch.gold} onBlur={(e) => Number(e.target.value) !== ch.gold && save({ gold: Number(e.target.value) || 0 })} data-testid="gold-input" /></div>
          <ul className="divide-y" data-testid="inventory-list">{ch.inventory.map((i) => { const ref = byName[i.name]; return (
            <li key={i.id} className="flex items-center gap-2 py-2 text-sm" data-testid={`inv-${i.name}`}>
              <button className="min-w-0 flex-1 text-left hover:text-amber-300" onClick={() => ref && setDetail(ref)}>{ref ? N(ref.n) : i.name}{ref?.homebrew && <span className="chip chip-on ml-2">HB</span>}{i.desc && <span className="block whitespace-pre-wrap break-words text-xs text-muted-foreground">{i.desc}</span>}</button>
              <Input type="number" min={1} className="h-7 w-16" value={i.qty} onChange={(e) => setInv(ch.inventory.map((x) => (x.id === i.id ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} />
              <button className={`chip ${i.equipped ? "chip-on" : ""}`} onClick={() => setInv(ch.inventory.map((x) => (x.id === i.id ? { ...x, equipped: !x.equipped } : x)))} data-testid={`equip-${i.name}`}>{L("Equipped", "Equip.")}</button>
              <button onClick={() => setInv(ch.inventory.filter((x) => x.id !== i.id))} aria-label="remove" data-testid={`inv-remove-${i.name}`}><X className="h-4 w-4 text-muted-foreground hover:text-red-400" /></button>
            </li>); })}</ul>
          {!ch.inventory.length && <p className="text-sm text-muted-foreground">{L("Empty pack.", "Zaino vuoto.")}</p>}
        </Box>
        <div className="space-y-5">
          {d.spell && <Box title={`${L("Spells", "Incantesimi")} · CD ${d.spell.dc} · ${L("Attack", "Attacco")} ${fmt(d.spell.atk)}`}>
            {inv && <label className="mb-3 flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm" data-testid="magic-permit-row">
              <span>{L("Magic permit", "Porto di magia")} <span className={`chip ml-2 ${ch.extra?.magic_permit ? "chip-on" : ""}`} data-testid="magic-permit-state">{ch.extra?.magic_permit ? L("Licensed", "In regola") : L("None", "Assente")}</span></span>
              <Switch checked={!!ch.extra?.magic_permit} disabled={!canEdit} onCheckedChange={(on) => save({ extra: { ...ch.extra, magic_permit: on } })} data-testid="magic-permit-switch" />
            </label>}
            <SpellSlots ch={ch} d={d} save={save} />
            <div className="flex flex-wrap gap-1.5">{[...ch.cantrips, ...ch.spells].map((s) => { const sp = lookup("spells", s); return <button key={s} className="chip normal-case hover:text-amber-300" onClick={() => setDetail(sp)} data-testid={`sheet-spell-${s}`}>{sp ? N(sp.n) : s}{inv && FORBIDDEN[sp?.school] && <span className="text-red-400" title={L("Forbidden school", "Scuola proibita")}>{FORBIDDEN[sp.school] === "world" ? "☠" : "⚠"}</span>}</button>; })}</div>
            {d.always.length > 0 && <div className="mt-2" data-testid="sheet-always-spells"><div className="eyebrow mb-1 text-amber-400/90">{L("Always prepared (subclass)", "Sempre preparati (sottoclasse)")}</div><div className="flex flex-wrap gap-1.5">{d.always.map((s) => { const sp = lookup("spells", s); return <button key={s} className="chip chip-on normal-case" onClick={() => sp && setDetail(sp)} data-testid={`sheet-always-${s}`}>{sp ? N(sp.n) : s}</button>; })}</div></div>}
          </Box>}
          {inv && <Notebook ch={ch} cid={cid} gm={gm} save={canEdit ? save : null} />}
          <Box title={L("Notes & story", "Note e storia")}>
            {[["concept", L("Concept", "Concetto")], ["motivation", L("Motivation", "Motivazione")], ["likes", L("Likes", "Gli piace")], ["dislikes", L("Dislikes", "Non gli piace")], ["family", L("Family", "Famiglia")], ["risk", L("Would risk their life for", "Rischierebbe la vita per")]].map(([k, l]) => ch.extra?.[k] && <p key={k} className="mb-2 text-sm text-slate-300" data-testid={`sheet-${k}`}><b className="text-amber-200/90">{l}:</b> {ch.extra[k]}</p>)}
            <label className="eyebrow">{L("Short description (everyone sees it, also in the character list)", "Descrizione breve (la vedono tutti, anche nell'elenco dei personaggi)")}</label>
            {canEdit ? <Textarea key={`sum-${ch.id}`} rows={2} maxLength={400} className="mb-3 mt-1" defaultValue={ch.summary} placeholder={L("Who is this character, in two lines…", "Chi è questo personaggio, in due righe…")} onBlur={(e) => e.target.value !== (ch.summary || "") && save({ summary: e.target.value })} data-testid="sheet-summary" />
              : <p className="mb-3 mt-1 text-sm text-slate-300" data-testid="sheet-summary-text">{ch.summary || "—"}</p>}
            {canEdit && <div className="mb-3 rounded-md border border-red-400/30 bg-red-500/5 p-2" data-testid="sheet-secret-box">
              <label className="eyebrow text-red-300">{L("Private section: only the player and the master see it", "Sezione privata: la vedono solo il giocatore e il master")}</label>
              <Textarea key={`sec-${ch.id}`} rows={3} maxLength={6000} className="mt-1" defaultValue={ch.secret} placeholder={L("Secrets, hidden goals, things the others must not know…", "Segreti, obiettivi nascosti, cose che gli altri non devono sapere…")} onBlur={(e) => e.target.value !== (ch.secret || "") && save({ secret: e.target.value })} data-testid="sheet-secret" /></div>}
            {ch.appearance && <p className="mb-2 text-sm text-slate-300">{ch.appearance}</p>}
            {ch.backstory && <p className="mb-3 whitespace-pre-line text-sm text-slate-300">{ch.backstory}</p>}
            <Textarea rows={4} defaultValue={ch.notes} placeholder={L("Session notes…", "Appunti di sessione…")} onBlur={(e) => e.target.value !== ch.notes && save({ notes: e.target.value })} data-testid="sheet-notes" />
          </Box>
        </div>
      </div>

      {leveling && <LevelUp spells={comp.coreOff ? comp.spells.filter((x) => x.homebrew) : comp.spells} ch={ch} open onClose={() => setLeveling(false)} onApply={(body) => m.update.mutateAsync(body).then(() => { setLeveling(false); toast.success(`${L("Level", "Livello")} ${body.level}!`); })} />}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={L("Details", "Dettagli")}>{detail && <ItemDetail item={detail} />}{detail?.section === "spells" && canEdit && d.spell && <CastSpell key={detail.id} cid={cid} ch={ch} d={d} spell={detail} save={save} />}</Modal>
      {resting && <ShortRest ch={ch} d={d} open onClose={() => setResting(false)} save={save} />}
      <Modal open={adding} onClose={() => setAdding(false)} title={L("Add to inventory", "Aggiungi all'inventario")} testid="inventory-dialog">
        <div className="flex overflow-hidden rounded-md border text-xs" data-testid="inventory-tabs">{[["equipment", L("Equipment", "Equipaggiamento")], ["magic", L("Magic items", "Oggetti magici")], ["own", L("Describe it yourself", "Lo descrivo io")]].map(([k, l]) => <button key={k} type="button" onClick={() => setInvTab(k)} data-testid={`inventory-tab-${k}`} className={`flex-1 px-2 py-2 ${invTab === k ? "bg-amber-500 text-slate-950" : "text-muted-foreground"}`}>{l}</button>)}</div>
        {invTab === "own" ? <div className="space-y-2" data-testid="inventory-own">
          <Input value={own.name} maxLength={80} onChange={(e) => setOwn({ ...own, name: e.target.value })} placeholder={L("Name of the item", "Nome dell'oggetto")} data-testid="inventory-own-name" />
          <Textarea rows={4} value={own.desc} maxLength={1500} onChange={(e) => setOwn({ ...own, desc: e.target.value })} placeholder={L("What it is, what it does…", "Che cos'è, cosa fa…")} data-testid="inventory-own-desc" />
          <div className="flex items-center justify-between gap-2"><label className="flex items-center gap-2 text-sm">{L("Quantity", "Quantità")}<Input type="number" min={1} className="h-8 w-20" value={own.qty} onChange={(e) => setOwn({ ...own, qty: Math.max(1, Number(e.target.value) || 1) })} data-testid="inventory-own-qty" /></label>
            <Button disabled={!own.name.trim()} onClick={() => { setInv([...ch.inventory, { id: uid(), name: own.name.trim(), qty: own.qty, equipped: false, desc: own.desc.trim(), custom: true }]); toast.success(own.name.trim()); setOwn({ name: "", desc: "", qty: 1 }); }} data-testid="inventory-own-add">{L("Add", "Aggiungi")}</Button></div>
        </div> : <>
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={invTab === "magic" ? L("Search magic items…", "Cerca oggetti magici…") : L("Search equipment…", "Cerca equipaggiamento…")} data-testid="inventory-search" />
        <div className="max-h-80 space-y-1 overflow-y-auto">{!addable.length && <p className="p-2 text-sm text-muted-foreground">{L("Nothing found: use \"Describe it yourself\".", "Niente trovato: usa \"Lo descrivo io\".")}</p>}{addable.map((i) => (
          <button key={i.key} data-testid={`inventory-pick-${i.id}`} className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
            onClick={() => { setInv([...ch.inventory, { id: uid(), name: i.n[0], qty: 1, equipped: false, ref: i.key }]); toast.success(N(i.n)); }}>
            <span>{N(i.n)}{i.homebrew && <span className="chip chip-on ml-2">HB</span>}</span><span className="eyebrow">{i.sub}</span>
          </button>))}</div></>}
      </Modal>
    </div>
  );
}
