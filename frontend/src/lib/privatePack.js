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
