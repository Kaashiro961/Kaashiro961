// Private content pack (non-SRD material and the owner's private class). Served by the backend only to the
// owner account and inside the owner's campaigns; merged into the rule tables at runtime and removed again.
import { FEATS, MAGIC_ITEMS, MONSTERS, SPELLS } from "@/data/catalog";
import { BACKGROUND, BACKGROUNDS, CLASS, CLASSES, SPECIE, SPECIES, SPECIES_GROUPS } from "@/data/rules";
import { DISCIPLINES, DISC_LEVELS, ORGANIC, ORGANIC_SUB, PSI_BASE, PSI_DICE, PSI_SUBCLASS, PSION_NEW_SPELLS, PSION_SPELLS } from "@/data/psion";

let current = null, version = 0, undo = [];
export const packVersion = () => version;
const push = (arr, items, map) => { arr.push(...items); if (map) items.forEach((x) => { map[x.id] = x; }); undo.push(() => { items.forEach((x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); if (map) delete map[x.id]; }); }); };

export function applyPack(pack) {
  pack = pack || null;
  if (pack === current) return;
  undo.reverse().forEach((f) => f()); undo = []; current = pack; version += 1;
  if (!pack) return;
  push(SPELLS, pack.spells); push(MONSTERS, pack.monsters); push(MAGIC_ITEMS, pack.magic); push(FEATS, pack.feats);
  push(SPECIES, pack.species, SPECIE); push(SPECIES_GROUPS, pack.groups); push(BACKGROUNDS, pack.backgrounds, BACKGROUND);
  Object.entries(pack.subs).forEach(([id, subs]) => CLASS[id] && push(CLASS[id].subs, subs));
  const p = pack.psion;
  push(CLASSES, [p.cls], CLASS); push(PSI_DICE, p.dice); push(DISC_LEVELS, p.discLevels); push(DISCIPLINES, p.disciplines); push(PSI_BASE, p.base); push(PSION_NEW_SPELLS, p.newSpells); push(ORGANIC, p.organic); push(ORGANIC_SUB, [p.organicSub]);
  Object.assign(PSI_SUBCLASS, p.subclass); p.spellList.forEach((x) => PSION_SPELLS.add(x));
  undo.push(() => { Object.keys(PSI_SUBCLASS).forEach((k) => delete PSI_SUBCLASS[k]); PSION_SPELLS.clear(); });
}


// Campaign homebrew (written by hand or read from a PDF manual): its classes and species become playable.
const ABK = [["str", /\b(str|for|forza|strength)/], ["dex", /\b(dex|des|destrezza|dexterity)/], ["con", /\b(con|cos|costituzione|constitution)/], ["int", /\b(int|intelligenza|intelligence)/], ["wis", /\b(wis|sag|saggezza|wisdom)/], ["cha", /\b(cha|car|carisma|charisma)/]];
const abil = (t) => { const x = String(t || "").toLowerCase(); return ABK.filter(([, re]) => re.test(x)).map(([k]) => k); };
let hbKey = "", hbUndo = [];
export function applyHomebrew(list) {
  const rows = (list || []).filter((h) => h.kind === "class" || h.kind === "species");
  const key = rows.map((h) => `${h.id}:${h.updated_at || ""}:${h.name}`).join("|");
  if (key === hbKey) return;
  hbUndo.reverse().forEach((f) => f()); hbUndo = []; hbKey = key; version += 1;
  const add = (arr, items, map) => { arr.push(...items); items.forEach((x) => { if (map) map[x.id] = x; }); hbUndo.push(() => { items.forEach((x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); if (map) delete map[x.id]; }); }); };
  const allSkills = CLASS.bard?.skills || [];
  add(CLASSES, rows.filter((h) => h.kind === "class").map((h) => {
    const d = h.data || {}, c = /compl|full/i.test(d.caster || "") ? "full" : /mezz|half/i.test(d.caster || "") ? "half" : null, saves = abil(d.saves).slice(0, 2);
    return { id: `hb_${h.id}`, n: [h.name, h.name], homebrew: true, hd: [6, 8, 10, 12].find((n) => String(d.hd || "").includes(String(n))) || 8, prim: abil(d.prim).slice(0, 2), saves: saves.length ? saves : ["con", "wis"], nSkills: 2, skills: allSkills, subs: [],
      caster: c, abil: c ? abil(d.abil)[0] || "int" : null, cantrips: c === "full" ? 3 : 0, prep: c === "full" ? CLASS.wizard?.prep : c ? CLASS.paladin?.prep : null, equip: "", gold: 0, altGold: 100, train: d.train || "", features: {}, desc: d.desc || "" };
  }), CLASS);
  const sp = rows.filter((h) => h.kind === "species").map((h) => { const d = h.data || {}, m = parseFloat(String(d.speed || "").replace(",", ".")); return { id: `hb_${h.id}`, group: "Homebrew", n: [h.name, h.name], homebrew: true, desc: d.desc || "", lin: [], size: /piccol|small/i.test(d.size || "") ? "S" : "M", speed: m > 0 && m < 40 ? m : 9 }; });
  add(SPECIES, sp, SPECIE);
  if (sp.length && !SPECIES_GROUPS.includes("Homebrew")) add(SPECIES_GROUPS, ["Homebrew"]);
}
// Homebrew spells belong to every list; homebrew caster classes may pick from all spells.
export const spellFits = (s, classes = []) => !!s.homebrew || classes.some((c) => String(c).startsWith("hb_") || (s.classes || []).includes(c));
