import { featureDesc } from "@/data/features";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useList, usePack, useDoc } from "@/lib/api";
import { applyPack, applyHomebrew } from "@/lib/privatePack";
import { ARMOR, CONDITIONS, EQUIPMENT, FEATS, MAGIC_ITEMS, MONSTERS, SPELLS } from "@/data/catalog";
import { ABIL, BACKGROUNDS, CLASS, CLASSES, SKILLS, SPECIES } from "@/data/rules";
import { rulesOf } from "@/data/investigator";
import { PSION_NEW_SPELLS, PSION_SPELLS } from "@/data/psion";

export const SECTIONS = [
  ["spells", "Spells", "Incantesimi"], ["equipment", "Equipment", "Equipaggiamento"], ["magic", "Magic Items", "Oggetti Magici"],
  ["monsters", "Monsters", "Mostri"], ["feats", "Feats", "Talenti"], ["conditions", "Conditions", "Condizioni"],
  ["skills", "Skills", "Abilità"], ["species", "Species", "Specie"], ["classes", "Classes", "Classi"], ["backgrounds", "Backgrounds", "Background"],
];
const R = (en, it, v) => [en, it, v];
const SKILL_DESC = {"acrobatics": ["Stay on your feet in tricky situations: balance, tumbles, dives.", "Restare in piedi in situazioni difficili: equilibrio, capriole, tuffi."], "animal": ["Calm, control or read the intentions of an animal.", "Calmare, controllare o intuire le intenzioni di un animale."], "arcana": ["Recall lore about spells, magic items, planes and arcane symbols.", "Ricordare nozioni su incantesimi, oggetti magici, piani e simboli arcani."], "athletics": ["Climb, jump, swim, grapple and shove.", "Scalare, saltare, nuotare, afferrare e spingere."], "deception": ["Hide the truth convincingly with words or actions.", "Nascondere la verità in modo convincente con parole o azioni."], "history": ["Recall lore about historical events, people, nations and cultures.", "Ricordare eventi storici, persone, nazioni e culture."], "insight": ["Discern a creature's mood and true intentions.", "Capire l'umore e le vere intenzioni di una creatura."], "intimidation": ["Awe or threaten someone into doing what you want.", "Incutere timore o minacciare qualcuno perché faccia ciò che vuoi."], "investigation": ["Find obscure information, deduce how something works, spot clues.", "Trovare informazioni nascoste, dedurre come funziona qualcosa, collegare indizi."], "medicine": ["Diagnose an illness, stabilise the dying, determine a cause of death.", "Diagnosticare una malattia, stabilizzare un morente, capire la causa di una morte."], "nature": ["Recall lore about terrain, plants, animals and weather.", "Ricordare nozioni su terreni, piante, animali e clima."], "perception": ["Notice something easy to miss using your senses.", "Notare con i sensi qualcosa che sfugge facilmente."], "performance": ["Act, tell a story, play music or dance.", "Recitare, raccontare, suonare o danzare."], "persuasion": ["Honestly and graciously convince someone of something.", "Convincere qualcuno con onestà e garbo."], "religion": ["Recall lore about gods, rites, holy symbols and cults.", "Ricordare nozioni su divinità, riti, simboli sacri e culti."], "sleight": ["Pick a pocket, conceal an object, perform a trick of the hand.", "Borseggiare, nascondere un oggetto, eseguire un gioco di mano."], "stealth": ["Escape notice by moving quietly and hiding.", "Passare inosservati muovendosi in silenzio e nascondendosi."], "survival": ["Follow tracks, forage, find a trail, avoid natural hazards.", "Seguire tracce, procurarsi cibo, orientarsi, evitare pericoli naturali."]};
const it = (section, id, n, facet, sub, rows, desc, extra = {}) => ({ key: `${section}:${id}`, section, id, n, facet, sub, rows: rows.filter((r) => r[2] !== "" && r[2] != null && !(Array.isArray(r[2]) && (!r[2].length || (r[2][0] === "" && !r[2][1])))), desc, ...extra });

const P = (en, itv) => [en || "", itv || en || ""];
const monster = (m, hb, c) => it("monsters", m.id, c?.n || m.n || [m.id, m.id], `CR ${m.cr}`, `${m.type} · CR ${m.cr}`,
  [R("Armor Class", "Classe Armatura", m.ac), R("Hit Points", "Punti Ferita", m.hp), R("Speed", "Velocità", P(m.speed, c?.speed)), R("Languages", "Linguaggi", m.languages),
    R("Immunities", "Immunità", m.immune), R("Resistances", "Resistenze", m.resist), R("Traits", "Tratti", P(m.traits, c?.traits)), R("Actions", "Azioni", P(m.actions, c?.actions)),
    R("Bonus actions", "Azioni bonus", m.bonus), R("Reactions", "Reazioni", m.reactions), R("Legendary actions", "Azioni leggendarie", m.legendary)],
  m.desc || "", { abilities: m.abilities, hp: m.hp, ac: m.ac, init: m.init, homebrew: hb, cr: m.cr, kind: m.type,
    raw: { immune: m.immune || "", resist: m.resist || "", speed: P(m.speed, c?.speed), traits: P(m.traits, c?.traits), actions: P(m.actions, c?.actions), bonus: P(m.bonus), reactions: P(m.reactions), legendary: P(m.legendary) } });
const spell = (s, c) => it("spells", s.id, c?.n || s.n || [s.id, s.id], s.level === 0 ? "Cantrip" : `Lv ${s.level}`, `${s.level === 0 ? "Cantrip" : `Level ${s.level}`} · ${s.school}${s.ritual ? " · Ritual" : ""}`,
  [R("Casting time", "Lancio", P(s.cast, c?.cast)), R("Range", "Gittata", P(s.range, c?.range)), R("Duration", "Durata", P(`${s.conc ? "Concentration, " : ""}${s.duration}`, c?.duration)),
    R("Components", "Componenti", s.comp), R("Classes", "Classi", s.classes.filter((k) => CLASS[k]).map((k) => CLASS[k].n))],
  P(s.desc, c?.desc), { level: s.level, classes: s.classes, school: s.school, cast: [].concat(P(s.cast, c?.cast) || "").join(" "), range: P(s.range, c?.range) });
const merge = (base, full, make) => {
  if (!full) return base.map((b) => make(b));
  const by = Object.fromEntries(base.map((b) => [b.id, b])), seen = new Set(full.map((e) => e.id));
  return [...full.map((e) => make(e, by[e.id])), ...base.filter((b) => !seen.has(b.id)).map((b) => make(b))];
};

export function buildCompendium(homebrew = [], srd = null) {
  const out = {
    spells: [...merge(SPELLS, srd?.spells, spell), ...PSION_NEW_SPELLS.filter((x) => !srd?.spells.some((y) => y.id === x.id)).map((x) => spell(x))].map((x) => (PSION_SPELLS.has(x.id) && !x.classes.includes("psion") ? { ...x, classes: [...x.classes, "psion"] } : x)),
    equipment: EQUIPMENT.map((e) => it("equipment", e.id, e.n, e.category.split(" ")[0], e.category,
      [R("Cost", "Costo", e.cost), R("Damage", "Danni", e.damage), R("Properties", "Proprietà", e.properties), R("Mastery", "Maestria", e.mastery),
        R("Armor Class", "Classe Armatura", e.kind === "armor" ? (e.category === "Shield" ? "+2" : `${e.ac}${e.cap < 0 ? " + Des" : e.cap > 0 ? " + Des (max 2)" : ""}`) : "")], e.desc || e.notes || "")),
    magic: merge(MAGIC_ITEMS.filter((m) => !srd?.magic || !["Weapon +1", "Armor +1", "Vorpal Sword"].includes(m.id)), srd?.magic, (m, c) => it("magic", m.id, c?.n || m.n || [m.id, m.id], m.rarity, `${m.category} · ${m.rarity}`,
      [R("Category", "Categoria", m.category), R("Rarity", "Rarità", m.rarity), R("Attunement", "Sintonia", m.attunement ? [`Required${m.att_detail ? ` (${m.att_detail})` : ""}`, `Richiesta${m.att_detail ? ` (${m.att_detail})` : ""}`] : ["No", "No"])],
      c ? P(m.desc, c.desc) : m.n ? m.desc : P(m.desc))),
    monsters: merge(MONSTERS, srd?.monsters, (m, c) => monster(m, false, c)),
    feats: FEATS.map((f) => it("feats", f.id, f.n, f.category, f.category, [], f.desc)),
    conditions: CONDITIONS.map((c) => it("conditions", c.id, c.n, "", "Condition", [], c.desc)),
    species: SPECIES.map((s) => it("species", s.id, s.n, s.group, s.group,
      [R("Size", "Taglia", s.size), R("Speed", "Velocità", `${s.speed} m`), R("Lineages", "Lignaggi", s.lin.join(", "))], s.desc)),
    classes: CLASSES.map((c) => it("classes", c.id, c.n, "", `d${c.hd} · ${c.caster ? "Caster" : "Martial"}`,
      [R("Hit die", "Dado vita", `d${c.hd}`), R("Primary ability", "Caratteristica primaria", c.prim.map((a) => ABIL[a])), R("Saving throws", "Tiri salvezza", c.saves.map((a) => ABIL[a])),
        R("Training", "Addestramento", c.train), R("Subclasses", "Sottoclassi", c.subs.join(", ")), R("Starting equipment", "Equipaggiamento iniziale", `${c.equip}, ${c.gold} GP`)],
      Object.entries(c.features).map(([l, f]) => `${l}° — ${f.join(", ")}${f.map((x) => (featureDesc(c.id, x) && !["ASI", "Subclass", "Subclass feature", "Epic Boon"].includes(x) ? `\n   • ${x}: ${featureDesc(c.id, x)}` : "")).join("")}`).join("\n\n"))),
    skills: [...SKILLS.map((k) => [k, ""]), ...rulesOf("investigator").skills.filter((k) => !SKILLS.some((x) => x[0] === k[0])).map((k) => [k, "inv"])].map(([[id, en, itn, ab], inv]) => {
      const tip = rulesOf("investigator").skills.find((x) => x[0] === id)?.[4], d = SKILL_DESC[id];
      const only = inv ? "Investigator" : tip ? "" : "5E";
      return it("skills", id, [en, itn], ABIL[ab][0], `${ABIL[ab][0]}${only ? ` · ${only}` : ""}`, [R("Ability", "Caratteristica", ABIL[ab]), R("Investigator's Handbook", "Manuale dell'Investigatore", tip ? ["", tip] : "")], d ? [d[0], d[1]] : ["", tip || ""]);
    }),
    backgrounds: BACKGROUNDS.map((b) => it("backgrounds", b.id, b.n, "", "Background",
      [R("Ability scores", "Caratteristiche", b.abil.map((a) => ABIL[a])), R("Feat", "Talento", b.feat), R("Tool", "Strumento", b.tool), R("Equipment", "Equipaggiamento", `${b.equip}, ${b.gold} GP`)], "")),
  };
  out.rules = [];
  const L2 = (en) => en;
  homebrew.forEach((h) => {
    const d = h.data || {}, n = [h.name, h.name];
    if (h.kind === "monster") out.monsters.push(monster({ id: h.id, n, cr: d.cr || "?", type: d.type || "Homebrew", ac: Number(d.ac) || 10, hp: Number(d.hp) || 1, speed: d.speed || "9 m", traits: d.traits, actions: d.actions, desc: d.desc, abilities: ["str", "dex", "con", "int", "wis", "cha"].map((k) => Number(d[k]) || 10) }, true));
    if (h.kind === "magic_item") out.magic.push(it("magic", h.id, n, d.rarity || "Homebrew", `${d.category || "Wondrous"} · ${d.rarity || "?"}`, [R("Attunement", "Sintonia", d.attunement ? ["Required", "Richiesta"] : ["No", "No"])], d.desc || "", { homebrew: true }));
    if (h.kind === "spell") out.spells.push({ ...spell({ id: h.id, n, level: Math.max(0, Math.min(9, parseInt(d.level, 10) || 0)), school: d.school || "Homebrew", cast: d.cast || "", range: d.range || "", duration: d.duration || "", comp: d.comp || "", classes: [], desc: d.desc || "" }), homebrew: true });
    if (h.kind === "class") out.classes.push(it("classes", `hbc-${h.id}`, n, "Homebrew", `Homebrew${d.hd ? ` · ${d.hd}` : ""}`, [R("Hit die", "Dado vita", d.hd), R("Primary ability", "Caratteristica primaria", d.prim), R("Saving throws", "Tiri salvezza", d.saves), R("Training", "Addestramento", d.train)], d.desc || "", { homebrew: true }));
    if (h.kind === "species") out.species.push(it("species", `hbs-${h.id}`, n, "Homebrew", "Homebrew", [R("Size", "Taglia", d.size), R("Speed", "Velocità", d.speed)], d.desc || "", { homebrew: true }));
    if (h.kind === "rule") out.rules.push(it("rules", h.id, n, "Homebrew", L2("Rule", "Regola"), [], d.desc || "", { homebrew: true }));
    if (h.kind === "equipment") out.equipment.push(it("equipment", h.id, n, d.category || "Gear", d.category || "Gear", [R("Cost", "Costo", d.cost), R("Damage", "Danni", [d.damage, d.damage_type].filter(Boolean).join(" ")), R("Properties", "Proprietà", d.properties), R("Armor Class", "Classe Armatura", d.ac), R("Weight", "Peso", d.weight)], d.desc || "", { homebrew: true }));
    if (h.kind === "background") out.backgrounds.push(it("backgrounds", `hb_${h.id}`, n, "Homebrew", "Background", [R("Skills", "Abilità", d.skills), R("Ability scores", "Caratteristiche", d.abil), R("Feat", "Talento", d.feat), R("Tool", "Strumento", d.tool), R("Equipment", "Equipaggiamento", d.equip)], d.desc || "", { homebrew: true }));
    if (h.kind === "skill" && !d.hide) out.skills.push(it("skills", `hbk_${h.id}`, n, "Homebrew", "Homebrew", [R("Ability", "Caratteristica", d.abil)], d.desc || "", { homebrew: true }));
  });
  return out;
}
export function useCompendium(cid) {
  const { data: homebrew } = useList(cid, "homebrew");
  const { data: srd } = useQuery({ queryKey: ["srd"], staleTime: Infinity, queryFn: () => fetch(`${process.env.PUBLIC_URL}/data/srd.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null) });
  const { data: art } = useQuery({ queryKey: ["art"], staleTime: Infinity, queryFn: () => fetch(`${process.env.PUBLIC_URL}/art/index.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) });
  const { data: pack } = usePack(cid);
  applyPack(pack);
  const { data: camp } = useDoc("campaigns", cid);
  const offKey = (camp?.books_off || []).join(",");
  // Manuals switched off for the campaign give nothing to builders, pickers and lists.
  const active = useMemo(() => { const off = offKey ? offKey.split(",") : []; return homebrew && homebrew.filter((h) => !off.includes(h.kind === "manual" ? h.id : h.data?.manual)); }, [homebrew, offKey]);
  applyHomebrew(active, offKey.split(",").includes("core"));
  return useMemo(() => {
    const out = buildCompendium(active || [], srd || null);
    out.coreOff = offKey.split(",").includes("core");
    if (art) ["monsters", "equipment", "spells", "skills"].forEach((k) => out[k].forEach((i) => { if (art[i.key]) i.image = art[i.key]; }));
    return out;
  }, [active, offKey, srd, art, pack]); // eslint-disable-line react-hooks/exhaustive-deps
}
export const armorByName = (name) => ARMOR.find((a) => a.id === name);
