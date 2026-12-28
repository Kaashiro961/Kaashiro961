import { IconsSwitch } from "@/pages/Settings";
import { Traits, restTraits } from "@/components/Traits";
import { VisToggle } from "@/components/common";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowUpCircle, Coffee, FlaskConical, Minus, Moon, Pencil, Plus, Shield, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ItemDetail } from "@/components/ItemDetail";
import { DangerButton, Modal } from "@/components/common";
import { Portrait } from "@/pages/Characters";
import { ABILITIES, CLASS } from "@/data/rules";
import { api as pdfApi, uid, useCamp, useDoc, useMutate } from "@/lib/api";
import { attacksOf, derive, fmt } from "@/lib/charcalc";
import { useCompendium } from "@/lib/compendium";
import { CastSpell, LevelUp, ShortRest, SpellSlots } from "@/components/SheetExtras";
import { roll3d } from "@/lib/dice3d";
import { FORBIDDEN } from "@/data/investigator";
import { ResistChips, charResist } from "@/components/ResistChips";
import { Psionics } from "@/components/Psionics";
import { Notebook } from "@/components/Notebook";
import { ClassResources } from "@/components/ClassResources";
import { DeathSaves } from "@/components/DeathSaves";
import { featureDesc } from "@/data/features";
import { Switch } from "@/components/ui/switch";
import { BuildTest } from "@/components/AiCharacter";
import { TestBadge, usePickRolls } from "@/components/DicePicker";
import { useL } from "@/lib/i18n";

const Box = ({ title, children, right, testid }) => <section className="panel min-w-0 p-4 sm:p-5" data-testid={testid}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="eyebrow text-amber-400/90">{title}</h3>{right}</div>{children}</section>;

async function downloadPdf(ch, d, hp, comp, N, L) {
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
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(await pdfApi.postBlob(`/characters/${ch.id}/sheet.pdf`, body)); a.download = `${ch.name || "scheda"}.pdf`; a.click(); }
  catch (e) { if (e.response?.status !== 402) toast.error(L("Could not create the PDF", "Non riesco a creare il PDF")); }
}

function Stats({ d, hp, ch, save, roll, L }) {
  const cells = [[L("Initiative", "Iniziativa"), fmt(d.init), () => roll(L("Initiative", "Iniziativa"), d.init), "init"], [L("Speed", "Velocità"), `${d.speed} m`, null, "speed"], [L("Passive Perc.", "Perc. passiva"), d.passive, null, "passive"], [L("Proficiency", "Competenza"), fmt(d.pb), null, "pb"]];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6" data-testid="sheet-stats">
      <div className="panel col-span-2 p-3 text-center sm:col-span-1 lg:order-2">
        <div className="eyebrow">{L("Hit points", "Punti ferita")}</div>
        <div className="mt-1 flex items-center justify-center gap-2">
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => save({ hp_current: Math.max(0, hp - 1) })} data-testid="hp-minus"><Minus className="h-4 w-4" /></Button>
          <span className="font-mono text-2xl"><span data-testid="sheet-hp">{hp}</span><span className="text-base text-muted-foreground">/{d.hp}</span></span>
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => save({ hp_current: Math.min(d.hp, hp + 1) })} data-testid="hp-plus"><Plus className="h-4 w-4" /></Button>
        </div>
        <div className="mt-2 text-left empty:hidden"><DeathSaves ch={ch} hp={hp} save={save} /></div>
      </div>
      <div className="panel flex items-center justify-center gap-2 p-3 lg:order-1"><Shield className="h-5 w-5 text-amber-400" /><div><div className="eyebrow">{L("AC", "CA")}</div><div className="font-mono text-2xl" data-testid="sheet-ac">{d.ac}</div></div></div>
      {cells.map(([l, v, fn, k]) => <button key={k} onClick={fn || undefined} disabled={!fn} className="panel p-3 text-center enabled:hover:border-amber-500/50 lg:order-3" data-testid={`sheet-stat-${k}`}><div className="eyebrow truncate">{l}</div><div className="font-mono text-2xl">{v}</div></button>)}
    </div>
  );
}

function AbilitiesBox({ d, roll, L }) {
  return (
    <Box title={`${L("Abilities & saves", "Caratteristiche e tiri salvezza")} · ${L("Prof.", "Comp.")} ${fmt(d.pb)}`} testid="sheet-abilities">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">{ABILITIES.map(([k, en, it]) => { const sv = d.saves.find((s) => s.k === k); return (
        <div key={k} className="flex min-w-0 flex-wrap items-center justify-between gap-1 rounded-md border bg-background/50 px-2.5 py-2">
          <button className="min-w-0 text-left hover:text-amber-300" onClick={() => roll(L(en, it), d.mods[k])} data-testid={`roll-ability-${k}`}><span className="block truncate text-sm">{L(en, it)}</span><span className="font-mono text-xs text-muted-foreground">{d.scores[k]}</span> <span className="font-mono text-amber-400">{fmt(d.mods[k])}</span></button>
          <button className={`chip ${sv.prof ? "chip-on" : ""}`} onClick={() => roll(`${L("Save", "TS")} ${L(en, it)}`, sv.bonus)} data-testid={`roll-save-${k}`}>{L("Save", "TS")} {fmt(sv.bonus)}</button>
        </div>); })}</div>
    </Box>
  );
}

function SkillsBox({ ch, d, save, roll, L, N }) {
  return (
    <Box title={L("Skills", "Abilità")} testid="sheet-skills">
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-1">{ABILITIES.filter(([k]) => d.skills.some((x) => x.ab === k)).map(([k, en, itn]) => <div key={k} className="mb-3" data-testid={`skills-${k}`}><div className="mb-1 flex items-center justify-between border-b border-amber-500/20 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400/80"><span>{L(en, itn)}</span><span className="font-mono">{fmt(d.mods[k])}</span></div>
        {d.skills.filter((x) => x.ab === k).map((s) => (
          <div key={s.k} className="flex items-center rounded hover:bg-accent">
            <button type="button" disabled={!s.prof} title={s.prof ? (s.exp ? L("Expertise: click to remove", "Maestria: clicca per toglierla") : L("Click to add expertise (double proficiency)", "Clicca per dare maestria (competenza doppia)")) : ""} onClick={() => { const cur = ch.extra?.expertise || []; save({ extra: { ...ch.extra, expertise: s.exp ? cur.filter((x) => x !== s.k) : [...cur, s.k] } }); }} data-testid={`skill-exp-${s.k}`} data-exp={s.exp ? "1" : "0"} className={`w-9 shrink-0 py-1 pl-2 text-left text-sm ${s.prof ? "text-amber-300" : "text-muted-foreground"}`}>{s.exp ? "●●" : s.prof ? "●" : "○"}</button>
            <button onClick={() => roll(N(s.n), s.bonus)} data-testid={`roll-skill-${s.k}`} className="flex min-w-0 flex-1 items-center justify-between gap-2 py-1 pr-2 text-sm"><span className={`truncate ${s.prof ? "text-amber-200" : "text-muted-foreground"}`}>{N(s.n)}</span><span className="font-mono">{fmt(s.bonus)}</span></button>
          </div>))}</div>)}</div>
      <p className="text-[11px] text-muted-foreground">{L("● proficient · ●● expertise (click the dot of a proficient skill).", "● competenza · ●● maestria (clicca il pallino di un'abilità con competenza).")}</p>
    </Box>
  );
}

function Attacks({ attacks, roll, rollDmg, L, N }) {
  const [dmgType, setDmgType] = useState({});
  if (!attacks.length) return null;
  return (
    <Box title={L("Attacks", "Attacchi")} testid="sheet-attacks">
      <ul className="grid gap-2 xl:grid-cols-2" data-testid="attack-list">{attacks.map(({ id: wid, n: wn, props, hit, dmg, type, types }) => { const ty = dmgType[wid] || type; return (
        <li key={wid} className="flex min-w-0 flex-wrap items-center gap-2 rounded-md border bg-background/50 px-3 py-2 text-sm" data-testid={`attack-${wid}`}>
          <div className="min-w-0 flex-1 basis-40"><div className="break-words">{N(wn)}</div><div className="break-words text-xs text-muted-foreground">{props}</div></div>
          <button className="chip chip-on" onClick={() => roll(`${N(wn)} · ${L("attack", "attacco")}`, hit)} data-testid={`attack-hit-${wid}`}>{L("Hit", "Colpire")} {fmt(hit)}</button>
          {types && <select className="sel h-7 w-28 text-xs" value={ty} onChange={(e) => setDmgType({ ...dmgType, [wid]: e.target.value })} title={L("Damage type", "Tipo di danno")} data-testid={`attack-type-${wid}`}>{types.map((x) => <option key={x} value={x}>{x}</option>)}</select>}
          <button className="chip normal-case hover:text-amber-300" onClick={() => rollDmg(`${N(wn)} · ${L("damage", "danni")} (${ty})`, dmg)} data-testid={`attack-dmg-${wid}`}>{dmg} {ty}</button>
        </li>); })}</ul>
    </Box>
  );
}

function Inventory({ ch, comp, byName, setInv, setDetail, L, N }) {
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [invTab, setInvTab] = useState("equipment");
  const [own, setOwn] = useState({ name: "", desc: "", qty: 1 });
  const t = q.trim().toLowerCase(), list = invTab === "magic" ? comp.magic : comp.equipment;
  const addable = list.filter((i) => !comp.coreOff || i.homebrew || !list.some((x) => x.homebrew)).filter((i) => !t || i.n.some((n) => n.toLowerCase().includes(t))).slice(0, 60);
  return (
    <Box title={L("Inventory", "Inventario")} testid="sheet-inventory" right={<Button size="sm" variant="secondary" onClick={() => setAdding(true)} data-testid="inventory-add"><Plus className="mr-1 h-4 w-4" />{L("Add", "Aggiungi")}</Button>}>
      <div className="mb-3 flex items-center gap-2 text-sm"><span className="eyebrow">{L("Gold", "Monete d'oro")}</span><Input type="number" className="h-8 w-28" defaultValue={ch.gold} onBlur={(e) => Number(e.target.value) !== ch.gold && setInv(ch.inventory, { gold: Number(e.target.value) || 0 })} data-testid="gold-input" /></div>
      <ul className="divide-y" data-testid="inventory-list">{ch.inventory.map((i) => { const ref = byName[i.name]; return (
        <li key={i.id} className="flex flex-wrap items-center gap-2 py-2 text-sm" data-testid={`inv-${i.name}`}>
          <button className="min-w-0 flex-1 basis-40 text-left hover:text-amber-300" onClick={() => ref && setDetail(ref)}><span className="break-words">{ref ? N(ref.n) : i.name}</span>{ref?.homebrew && <span className="chip chip-on ml-2">HB</span>}{i.desc && <span className="block whitespace-pre-wrap break-words text-xs text-muted-foreground">{i.desc}</span>}</button>
          <div className="flex items-center gap-2">
            <Input type="number" min={1} className="h-7 w-16" value={i.qty} onChange={(e) => setInv(ch.inventory.map((x) => (x.id === i.id ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} />
            <button className={`chip ${i.equipped ? "chip-on" : ""}`} onClick={() => setInv(ch.inventory.map((x) => (x.id === i.id ? { ...x, equipped: !x.equipped } : x)))} data-testid={`equip-${i.name}`}>{L("Equipped", "Equip.")}</button>
            <button onClick={() => setInv(ch.inventory.filter((x) => x.id !== i.id))} aria-label="remove" data-testid={`inv-remove-${i.name}`}><X className="h-4 w-4 text-muted-foreground hover:text-red-400" /></button>
          </div>
        </li>); })}</ul>
      {!ch.inventory.length && <p className="text-sm text-muted-foreground">{L("Empty pack.", "Zaino vuoto.")}</p>}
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
            <button key={i.key} data-testid={`inventory-pick-${i.id}`} className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => { setInv([...ch.inventory, { id: uid(), name: i.n[0], qty: 1, equipped: false, ref: i.key }]); toast.success(N(i.n)); }}>
              <span className="min-w-0 break-words">{N(i.n)}{i.homebrew && <span className="chip chip-on ml-2">HB</span>}</span><span className="eyebrow shrink-0">{i.sub}</span>
            </button>))}</div></>}
      </Modal>
    </Box>
  );
}

function Features({ ch, d, lookup, setDetail, L, N }) {
  return <>
    <Box title={L("Class features", "Privilegi di classe")} testid="sheet-features-box">
      <ul className="space-y-1 text-sm" data-testid="sheet-features">{d.features.map((f, i) => { const desc = featureDesc(f.cls, f.key) || (Array.isArray(f.text) ? N(f.text) : f.text), name = f.name === "Subclass" && ch.subclass ? ch.subclass : Array.isArray(f.name) ? N(f.name) : f.name; return (
        <li key={i} data-testid={`feature-${i}`}>{desc ? <details className="group"><summary className="flex cursor-pointer list-none justify-between gap-2 hover:text-amber-200"><span className="break-words">{name}</span><span className="font-mono text-xs text-muted-foreground">{f.level}</span></summary><p className="mt-1 break-words border-l border-amber-500/40 pl-2 text-xs leading-relaxed text-muted-foreground">{desc}</p></details>
          : <div className="flex justify-between gap-2"><span className="break-words">{name}</span><span className="font-mono text-xs text-muted-foreground">{f.level}</span></div>}</li>); })}</ul>
      <p className="mt-2 text-[11px] text-muted-foreground">{L("Click a feature to read what it does.", "Clicca un privilegio per leggere cosa fa.")}</p>
    </Box>
    <Box title={L("Feats", "Talenti")} testid="sheet-feats">
      <div className="flex flex-wrap gap-1.5">{d.feats.map((f, i) => <button key={i} className="chip normal-case hover:text-amber-300" onClick={() => setDetail(lookup("feats", f))} data-testid={`sheet-feat-${f}`}>{lookup("feats", f) ? N(lookup("feats", f).n) : f}</button>)}{!d.feats.length && <span className="text-sm text-muted-foreground">—</span>}</div>
      {d.sp && <p className="mt-3 break-words text-xs text-muted-foreground"><b className="text-slate-300">{N(d.sp.n)}:</b> {d.sp.desc}</p>}
    </Box>
    <Box title={L("Armor, weapon and tool training", "Competenze in armature, armi e strumenti")}>
      <ul className="space-y-1 text-sm" data-testid="sheet-training">{d.train.map((t, i) => <li key={t.id} className="break-words">{i > 0 && <b className="text-amber-200">+ {N(CLASS[t.id]?.n || [t.id, t.id])}: </b>}<span className="text-muted-foreground">{t.text}</span></li>)}</ul>
    </Box>
  </>;
}

function Spells({ ch, d, inv, canEdit, save, lookup, setDetail, L, N }) {
  if (!d.spell) return null;
  return (
    <Box title={`${L("Spells", "Incantesimi")} · ${L("DC", "CD")} ${d.spell.dc} · ${L("Attack", "Attacco")} ${fmt(d.spell.atk)}`} testid="sheet-spells">
      {inv && <label className="mb-3 flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm" data-testid="magic-permit-row">
        <span>{L("Magic permit", "Porto di magia")} <span className={`chip ml-2 ${ch.extra?.magic_permit ? "chip-on" : ""}`} data-testid="magic-permit-state">{ch.extra?.magic_permit ? L("Licensed", "In regola") : L("None", "Assente")}</span></span>
        <Switch checked={!!ch.extra?.magic_permit} disabled={!canEdit} onCheckedChange={(on) => save({ extra: { ...ch.extra, magic_permit: on } })} data-testid="magic-permit-switch" />
      </label>}
      <SpellSlots ch={ch} d={d} save={save} />
      <div className="flex flex-wrap gap-1.5">{[...ch.cantrips, ...ch.spells].map((s) => { const sp = lookup("spells", s); return <button key={s} className="chip normal-case hover:text-amber-300" onClick={() => setDetail(sp)} data-testid={`sheet-spell-${s}`}>{sp ? N(sp.n) : s}{inv && FORBIDDEN[sp?.school] && <span className="text-red-400" title={L("Forbidden school", "Scuola proibita")}>{FORBIDDEN[sp.school] === "world" ? "☠" : "⚠"}</span>}</button>; })}</div>
      {d.always.length > 0 && <div className="mt-2" data-testid="sheet-always-spells"><div className="eyebrow mb-1 text-amber-400/90">{L("Always prepared (subclass)", "Sempre preparati (sottoclasse)")}</div><div className="flex flex-wrap gap-1.5">{d.always.map((s) => { const sp = lookup("spells", s); return <button key={s} className="chip chip-on normal-case" onClick={() => sp && setDetail(sp)} data-testid={`sheet-always-${s}`}>{sp ? N(sp.n) : s}</button>; })}</div></div>}
      <p className="mt-3 text-[11px] text-muted-foreground">{L("Click a spell to read it and cast it.", "Clicca un incantesimo per leggerlo e lanciarlo.")}</p>
    </Box>
  );
}

function Story({ ch, canEdit, save, L }) {
  return (
    <Box title={L("Notes & story", "Note e storia")} testid="sheet-story">
      {[["concept", L("Concept", "Concetto")], ["motivation", L("Motivation", "Motivazione")], ["likes", L("Likes", "Gli piace")], ["dislikes", L("Dislikes", "Non gli piace")], ["family", L("Family", "Famiglia")], ["risk", L("Would risk their life for", "Rischierebbe la vita per")]].map(([k, l]) => ch.extra?.[k] && <p key={k} className="mb-2 break-words text-sm text-slate-300" data-testid={`sheet-${k}`}><b className="text-amber-200/90">{l}:</b> {ch.extra[k]}</p>)}
      <label className="eyebrow">{L("Short description (everyone sees it, also in the character list)", "Descrizione breve (la vedono tutti, anche nell'elenco dei personaggi)")}</label>
      {canEdit ? <Textarea key={`sum-${ch.id}`} rows={2} maxLength={400} className="mb-3 mt-1" defaultValue={ch.summary} placeholder={L("Who is this character, in two lines…", "Chi è questo personaggio, in due righe…")} onBlur={(e) => e.target.value !== (ch.summary || "") && save({ summary: e.target.value })} data-testid="sheet-summary" />
        : <p className="mb-3 mt-1 break-words text-sm text-slate-300" data-testid="sheet-summary-text">{ch.summary || "—"}</p>}
      {canEdit && <div className="mb-3 rounded-md border border-red-400/30 bg-red-500/5 p-2" data-testid="sheet-secret-box">
        <label className="eyebrow text-red-300">{L("Private section: only the player and the master see it", "Sezione privata: la vedono solo il giocatore e il master")}</label>
        <Textarea key={`sec-${ch.id}`} rows={3} maxLength={6000} className="mt-1" defaultValue={ch.secret} placeholder={L("Secrets, hidden goals, things the others must not know…", "Segreti, obiettivi nascosti, cose che gli altri non devono sapere…")} onBlur={(e) => e.target.value !== (ch.secret || "") && save({ secret: e.target.value })} data-testid="sheet-secret" /></div>}
      {ch.appearance && <p className="mb-2 break-words text-sm text-slate-300">{ch.appearance}</p>}
      {ch.backstory && <p className="mb-3 whitespace-pre-line break-words text-sm text-slate-300">{ch.backstory}</p>}
      <Textarea rows={4} defaultValue={ch.notes} placeholder={L("Session notes…", "Appunti di sessione…")} onBlur={(e) => e.target.value !== ch.notes && save({ notes: e.target.value })} data-testid="sheet-notes" />
    </Box>
  );
}

export default function CharacterSheet() {
  const { cid, id } = useParams();
  const { L, N } = useL();
  const nav = useNavigate();
  const { data: ch, isError } = useDoc("characters", id);
  const m = useMutate("characters", cid);
  const [detail, setDetail] = useState(null);
  const comp = useCompendium(cid);
  const [leveling, setLeveling] = useState(false);
  const [resting, setResting] = useState(false);
  const [testing, setTesting] = useState(false);
  const { camp, me, gm } = useCamp(cid);
  const byName = useMemo(() => Object.fromEntries([...comp.equipment, ...comp.magic].flatMap((i) => [[i.n[0], i], ...(i.id && i.id !== i.n[0] ? [[i.id, i]] : [])])), [comp]);
  const canEdit = !!ch && (gm || (!!me && ch.owner_id === me.user_id));
  usePickRolls(`sheet-${id}`, !!ch?.extra?.test && canEdit);
  if (isError) return <p className="text-muted-foreground" data-testid="character-missing">{L("Character not found.", "Personaggio non trovato.")}</p>;
  if (!ch) return null;
  const d = derive(ch);
  const people = camp ? [{ user_id: camp.owner_id, name: `${camp.owner_name || "Master"} (master)` }, ...camp.members] : [];
  const save = (patch) => canEdit && m.update.mutate({ ...ch, ...patch });
  const hp = ch.hp_current ?? d.hp;
  const roll = async (label, bonus) => { const r = await roll3d(`1d20${fmt(bonus)}`); if (r) toast(`${label}: ${r.total}`, { description: r.detail }); };
  const rollDmg = async (label, expr) => { const r = await roll3d(expr); if (r) toast(`${label}: ${r.total}`, { description: r.detail }); };
  const inv = ch.extra?.ruleset === "investigator";
  const lookup = (section, name) => comp[section].find((i) => i.id === name);
  const setInv = (inventory, more = {}) => save({ inventory, ...more });
  const P = { ch, d, L, N, save, canEdit, roll, lookup, setDetail };
  const tabs = [["stats", L("Abilities", "Caratteristiche"), "lg:hidden"], ["combat", L("Combat", "Combattimento")], ...(d.spell ? [["spells", L("Spells", "Incantesimi")]] : []), ["gear", L("Inventory", "Inventario")], ["features", L("Features & feats", "Privilegi e talenti")], ["story", L("Story & notes", "Storia e note")]];

  return (
    <div className="mx-auto max-w-7xl space-y-4" data-testid="character-sheet">
      <header className="panel flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Portrait src={ch.portrait} name={ch.name} className="h-16 w-16 shrink-0 sm:h-24 sm:w-24" />
          <div className="min-w-0">
            <div className="eyebrow flex flex-wrap items-center gap-2 text-amber-500/80">{L("Level", "Livello")} {ch.level}{ch.alignment ? ` · ${ch.alignment}` : ""}{ch.extra?.test && <TestBadge />}{!canEdit && <span className="chip" data-testid="sheet-readonly">{L("Read only", "Sola lettura")}</span>}</div>
            <h1 className="break-words text-2xl text-amber-50 sm:text-3xl" data-testid="sheet-name">{ch.name}</h1>
            <p className="break-words text-sm text-muted-foreground">{d.sp ? N(d.sp.n) : ""}{ch.lineage ? ` (${ch.lineage})` : ""} · {d.cls ? N(d.cls.n) : ""}{d.cls?.role ? ` (${N(d.cls.role)})` : ""}{d.parts.length > 1 ? ` ${d.parts[0].level}${d.parts.slice(1).map((c) => ` / ${N(CLASS[c.id].n)} ${c.level}`).join("")}` : ""}{ch.subclass ? ` — ${ch.subclass}` : ""}{d.bg ? ` · ${N(d.bg.n)}` : ""}</p>
            <IconsSwitch compact />
          </div>
        </div>
        {canEdit && <div className="grid grid-cols-2 gap-2 sm:flex sm:max-w-md sm:flex-wrap sm:justify-end [&>*]:min-w-0" data-testid="sheet-actions">
          {ch.level < 20 && d.cls && <Button size="sm" onClick={() => setLeveling(true)} data-testid="sheet-levelup"><ArrowUpCircle className="mr-1 h-4 w-4" />{L("Level up", "Sali di livello")}</Button>}
          <Button size="sm" variant="secondary" data-testid="sheet-long-rest" onClick={() => { save({ hp_current: d.hp, hp_temp: 0, extra: { ...ch.extra, slots_used: {}, hd_used: 0, psi_used: 0, hm_used: 0, traits: restTraits(ch, d, true), res: {} } }); toast.success(L("Long rest: hit points, spell slots and class resources restored", "Riposo lungo: punti ferita, slot e risorse di classe ripristinati")); }}><Moon className="mr-1 h-4 w-4" />{L("Long rest", "Riposo lungo")}</Button>
          {d.cls && <Button size="sm" variant="secondary" onClick={() => setResting(true)} data-testid="sheet-short-rest"><Coffee className="mr-1 h-4 w-4" />{L("Short rest", "Riposo breve")}</Button>}
          {me?.tier !== "free" && <Button size="sm" variant="outline" onClick={() => setTesting(true)} data-testid="sheet-ai-build"><FlaskConical className="mr-1 h-4 w-4" />{L("AI build test", "Test IA build")}</Button>}
          <Button size="sm" variant="outline" data-testid="sheet-pdf" onClick={() => downloadPdf(ch, d, hp, comp, N, L)}>{L("PDF", "PDF")}</Button>
          <Button asChild variant="outline" size="sm" data-testid="sheet-edit"><Link to="edit"><Pencil className="mr-1 h-4 w-4" />{L("Edit", "Modifica")}</Link></Button>
          {gm && people.length > 1 && <select className="sel col-span-2 h-8 w-full sm:w-44" value={ch.owner_id} onChange={(e) => save({ owner_id: e.target.value })} data-testid="sheet-owner" title={L("Account that controls this character", "Account che controlla il personaggio")}>{people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select>}
          {gm && <label className="flex items-center gap-2 text-xs text-fuchsia-200" data-testid="sheet-test-row"><Switch checked={!!ch.extra?.test} onCheckedChange={(on) => save({ extra: { ...ch.extra, test: on } })} data-testid="sheet-test-toggle" />{L("Test character", "Personaggio di prova")}</label>}
          {gm && <VisToggle name="characters" cid={cid} doc={ch} />}
          <DangerButton testid="sheet-delete" onConfirm={() => m.remove.mutateAsync(id).then(() => nav(`/c/${cid}/characters`))}>{L("Delete", "Elimina")}</DangerButton>
        </div>}
      </header>
      {ch.extra?.test && canEdit && <p className="rounded-md border border-fuchsia-400/30 bg-fuchsia-500/5 px-3 py-2 text-xs text-fuchsia-100" data-testid="sheet-test-note">{L("Test character: the dice are not rolled, you type each result. Move it to another account with the menu above to try it as a player.", "Personaggio di prova: i dadi non vengono tirati, scrivi tu ogni risultato. Spostalo su un altro account con il menu qui sopra per provarlo come giocatore.")}</p>}

      <Stats d={d} hp={hp} ch={ch} save={save} roll={roll} L={L} />

      <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="hidden space-y-4 lg:block" data-testid="sheet-side"><AbilitiesBox d={d} roll={roll} L={L} /><SkillsBox {...P} /></aside>
        <Tabs defaultValue={typeof window !== "undefined" && window.innerWidth < 1024 ? "stats" : "combat"} className="min-w-0" data-testid="sheet-tabs">
          <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto whitespace-nowrap bg-transparent p-0">
            {tabs.map(([k, l, cls = ""]) => <TabsTrigger key={k} value={k} className={`rounded-md border px-3 py-1.5 text-sm data-[state=active]:border-amber-500/60 data-[state=active]:bg-amber-500/10 data-[state=active]:text-amber-200 ${cls}`} data-testid={`sheet-tab-${k}`}>{l}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="stats" className="space-y-4 lg:hidden"><AbilitiesBox d={d} roll={roll} L={L} /><SkillsBox {...P} /></TabsContent>
          <TabsContent value="combat" className="space-y-4">
            <Attacks attacks={attacksOf(ch, d)} roll={roll} rollDmg={rollDmg} L={L} N={N} />
            <div className="grid gap-4 xl:grid-cols-2">
              <Box title={L("Traits and features to use", "Tratti e privilegi da usare")}><Traits ch={ch} d={d} save={canEdit ? save : null} /></Box>
              <div className="min-w-0 space-y-4">
                <ClassResources ch={ch} d={d} save={canEdit ? save : null} />
                {ch.cls === "psion" && <Psionics ch={ch} d={d} save={save} canEdit={canEdit} />}
                <Box title={L("Resistances and immunities", "Resistenze e immunità")}><ResistChips resist={charResist(ch).resist} immune={charResist(ch).immune} locked={charResist(ch).auto} onChange={canEdit ? (v) => save({ extra: { ...ch.extra, resist: v.resist.filter((k) => !charResist(ch).auto.includes(k)), immune: v.immune.filter((k) => !charResist(ch).auto.includes(k)) } }) : null} /></Box>
              </div>
            </div>
          </TabsContent>
          {d.spell && <TabsContent value="spells"><Spells {...P} inv={inv} /></TabsContent>}
          <TabsContent value="gear"><Inventory ch={ch} comp={comp} byName={byName} setInv={setInv} setDetail={setDetail} L={L} N={N} /></TabsContent>
          <TabsContent value="features" className="grid gap-4 xl:grid-cols-2"><Features {...P} /></TabsContent>
          <TabsContent value="story" className="grid gap-4 xl:grid-cols-2"><Story {...P} />{inv && <Notebook ch={ch} cid={cid} gm={gm} save={canEdit ? save : null} />}</TabsContent>
        </Tabs>
      </div>

      {leveling && <LevelUp spells={comp.coreOff ? comp.spells.filter((x) => x.homebrew) : comp.spells} ch={ch} open onClose={() => setLeveling(false)} onApply={(body) => m.update.mutateAsync(body).then(() => { setLeveling(false); toast.success(`${L("Level", "Livello")} ${body.level}!`); })} />}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={L("Details", "Dettagli")}>{detail && <ItemDetail item={detail} />}{detail?.section === "spells" && canEdit && d.spell && <CastSpell key={detail.id} cid={cid} ch={ch} d={d} spell={detail} save={save} />}</Modal>
      {resting && <ShortRest ch={ch} d={d} open onClose={() => setResting(false)} save={save} />}
      {testing && <BuildTest ch={ch} comp={comp} onClose={() => setTesting(false)} />}
    </div>
  );
}
