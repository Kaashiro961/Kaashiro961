import { ARMOR, CONDITIONS, EQUIPMENT, FEATS, MAGIC_ITEMS, MONSTERS, SPELLS } from "@/data/catalog";
import { ABIL, BACKGROUNDS, CLASS, CLASSES, SPECIES } from "@/data/rules";

export const SECTIONS = [
  ["spells", "Spells", "Incantesimi"], ["equipment", "Equipment", "Equipaggiamento"], ["magic", "Magic Items", "Oggetti Magici"],
  ["monsters", "Monsters", "Mostri"], ["feats", "Feats", "Talenti"], ["conditions", "Conditions", "Condizioni"],
  ["species", "Species", "Specie"], ["classes", "Classes", "Classi"], ["backgrounds", "Backgrounds", "Background"],
];
const R = (en, it, v) => [en, it, v];
const it = (section, id, n, facet, sub, rows, desc, extra = {}) => ({ key: `${section}:${id}`, section, id, n, facet, sub, rows: rows.filter((r) => r[2] !== "" && r[2] != null), desc, ...extra });

const monster = (m, hb) => it("monsters", m.id, m.n, `CR ${m.cr}`, `${m.type} · CR ${m.cr}`,
  [R("Armor Class", "Classe Armatura", m.ac), R("Hit Points", "Punti Ferita", m.hp), R("Speed", "Velocità", m.speed), R("Traits", "Tratti", m.traits), R("Actions", "Azioni", m.actions)],
  m.desc || "", { abilities: m.abilities, hp: m.hp, ac: m.ac, homebrew: hb });

export function buildCompendium(homebrew = []) {
  const out = {
    spells: SPELLS.map((s) => it("spells", s.id, s.n, s.level === 0 ? "Cantrip" : `Lv ${s.level}`, `${s.level === 0 ? "Cantrip" : `Level ${s.level}`} · ${s.school}`,
      [R("Casting time", "Lancio", s.cast), R("Range", "Gittata", s.range), R("Duration", "Durata", s.duration), R("Classes", "Classi", s.classes.map((c) => CLASS[c].n))], s.desc)),
    equipment: EQUIPMENT.map((e) => it("equipment", e.id, e.n, e.category.split(" ")[0], e.category,
      [R("Cost", "Costo", e.cost), R("Damage", "Danni", e.damage), R("Properties", "Proprietà", e.properties), R("Mastery", "Maestria", e.mastery),
        R("Armor Class", "Classe Armatura", e.kind === "armor" ? (e.category === "Shield" ? "+2" : `${e.ac}${e.cap < 0 ? " + Des" : e.cap > 0 ? " + Des (max 2)" : ""}`) : "")], e.desc || e.notes || "")),
    magic: MAGIC_ITEMS.map((m) => it("magic", m.id, m.n, m.rarity, `${m.category} · ${m.rarity}`, [R("Attunement", "Sintonia", m.attunement ? ["Required", "Richiesta"] : ["No", "No"])], m.desc)),
    monsters: MONSTERS.map((m) => monster(m, false)),
    feats: FEATS.map((f) => it("feats", f.id, f.n, f.category, f.category, [], f.desc)),
    conditions: CONDITIONS.map((c) => it("conditions", c.id, c.n, "", "Condition", [], c.desc)),
    species: SPECIES.map((s) => it("species", s.id, s.n, s.group, s.group,
      [R("Size", "Taglia", s.size), R("Speed", "Velocità", `${s.speed} m`), R("Lineages", "Lignaggi", s.lin.join(", "))], s.desc)),
    classes: CLASSES.map((c) => it("classes", c.id, c.n, "", `d${c.hd} · ${c.caster ? "Caster" : "Martial"}`,
      [R("Hit die", "Dado vita", `d${c.hd}`), R("Primary ability", "Caratteristica primaria", c.prim.map((a) => ABIL[a])), R("Saving throws", "Tiri salvezza", c.saves.map((a) => ABIL[a])),
        R("Training", "Addestramento", c.train), R("Subclasses", "Sottoclassi", c.subs.join(", ")), R("Starting equipment", "Equipaggiamento iniziale", `${c.equip}, ${c.gold} GP`)],
      Object.entries(c.features).map(([l, f]) => `${l}. ${f.join(", ")}`).join("\n"))),
    backgrounds: BACKGROUNDS.map((b) => it("backgrounds", b.id, b.n, "", "Background",
      [R("Ability scores", "Caratteristiche", b.abil.map((a) => ABIL[a])), R("Feat", "Talento", b.feat), R("Tool", "Strumento", b.tool), R("Equipment", "Equipaggiamento", `${b.equip}, ${b.gold} GP`)], "")),
  };
  homebrew.forEach((h) => {
    const d = h.data || {}, n = [h.name, h.name];
    if (h.kind === "monster") out.monsters.push(monster({ id: h.id, n, cr: d.cr || "?", type: d.type || "Homebrew", ac: Number(d.ac) || 10, hp: Number(d.hp) || 1, speed: d.speed || "9 m", traits: d.traits, actions: d.actions, desc: d.desc, abilities: ["str", "dex", "con", "int", "wis", "cha"].map((k) => Number(d[k]) || 10) }, true));
    if (h.kind === "magic_item") out.magic.push(it("magic", h.id, n, d.rarity || "Homebrew", `${d.category || "Wondrous"} · ${d.rarity || "?"}`, [R("Attunement", "Sintonia", d.attunement ? ["Required", "Richiesta"] : ["No", "No"])], d.desc || "", { homebrew: true }));
    if (h.kind === "equipment") out.equipment.push(it("equipment", h.id, n, d.category || "Gear", d.category || "Gear", [R("Cost", "Costo", d.cost), R("Damage", "Danni", d.damage), R("Properties", "Proprietà", d.properties), R("Armor Class", "Classe Armatura", d.ac)], d.desc || "", { homebrew: true }));
  });
  return out;
}
export const armorByName = (name) => ARMOR.find((a) => a.id === name);
