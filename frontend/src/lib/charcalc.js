import { ABILITIES, CLASS, FULL_SLOTS, PACT_SLOTS, PREPARED } from "@/data/rules";
import { rulesOf } from "@/data/investigator";
import { ARMOR, EQUIPMENT } from "@/data/catalog";
import { uid } from "@/lib/api";

export const mod = (s) => Math.floor((s - 10) / 2);
export const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
export const profBonus = (lvl) => 2 + Math.floor((lvl - 1) / 4);

export function parseEquip(str) {
  return str.split(",").map((raw) => {
    const m = raw.trim().match(/^(\d+)\s+(.*)$/);
    const name = m ? m[2] : raw.trim();
    const armor = ARMOR.find((a) => a.id === name);
    return { id: uid(), name, qty: m ? Number(m[1]) : 1, equipped: !!armor, ref: EQUIPMENT.some((e) => e.id === name) ? name : "" };
  });
}

export function spellLimits(ch) {
  const cls = CLASS[ch.cls];
  if (!cls?.caster) return null;
  const lvl = ch.level;
  const maxLevel = cls.caster === "full" ? Math.min(9, Math.ceil(lvl / 2)) : cls.caster === "half" ? Math.min(5, Math.ceil(lvl / 4)) : Math.min(5, Math.ceil(lvl / 2));
  const cantrips = cls.cantrips ? cls.cantrips + (lvl >= 4 ? 1 : 0) + (lvl >= 10 ? 1 : 0) : 0;
  const slots = cls.caster === "pact" ? { pact: PACT_SLOTS[lvl - 1], level: maxLevel } : { list: FULL_SLOTS[(cls.caster === "half" ? Math.ceil(lvl / 2) : lvl) - 1] };
  return { maxLevel, cantrips, prepared: PREPARED[cls.prep][lvl - 1], slots };
}

export function featSlots(ch) {
  const cls = CLASS[ch.cls];
  let n = ch.species === "Human" ? 1 : 0;
  if (cls) for (let l = 1; l <= ch.level; l++) (cls.features[l] || []).forEach((f) => { if (f === "ASI" || f === "Fighting Style" || f === "Epic Boon") n++; });
  return n;
}

export function derive(ch) {
  const R = rulesOf(ch.extra?.ruleset);
  const cls = R.CLASS[ch.cls], sp = R.SPECIE[ch.species], bg = R.BACKGROUND[ch.background];
  const lvl = ch.level || 1, pb = profBonus(lvl);
  const scores = {}, mods = {};
  ABILITIES.forEach(([k]) => { scores[k] = Math.min(20, (ch.abilities?.[k] ?? 10) + (ch.bg_bonus?.[k] ?? 0)); mods[k] = mod(scores[k]); });
  const feats = [...(bg ? [bg.feat] : []), ...(ch.feats || [])];
  let hp = cls ? cls.hd + mods.con + (lvl - 1) * (cls.hd / 2 + 1 + mods.con) : 0;
  if (ch.species === "Dwarf") hp += lvl;
  if (feats.includes("Tough")) hp += 2 * lvl;
  hp += ch.extra?.hp_bonus || 0;
  hp = Math.max(hp, cls ? 1 : 0);
  const worn = (ch.inventory || []).filter((i) => i.equipped).map((i) => ARMOR.find((a) => a.id === (i.as || i.name))).filter(Boolean);
  const body = worn.find((a) => a.category !== "Shield"), shield = worn.find((a) => a.category === "Shield");
  let ac = 10 + mods.dex;
  if (body) ac = body.ac + (body.cap < 0 ? mods.dex : Math.min(mods.dex, body.cap));
  else if (ch.cls === "barbarian") ac = 10 + mods.dex + mods.con;
  else if (ch.cls === "monk" && !shield) ac = 10 + mods.dex + mods.wis;
  if (shield) ac += 2;
  const skillSet = new Set([...(ch.skills || []), ...(bg ? bg.skills : [])]);
  const skills = R.skills.map(([k, en, it, ab]) => ({ k, n: [en, it], ab, prof: skillSet.has(k), bonus: mods[ab] + (skillSet.has(k) ? pb : 0) }));
  const saves = ABILITIES.map(([k]) => ({ k, prof: !!cls?.saves.includes(k), bonus: mods[k] + (cls?.saves.includes(k) ? pb : 0) }));
  const features = [];
  if (cls) for (let l = 1; l <= lvl; l++) (cls.features[l] || []).forEach((f) => features.push({ level: l, name: f }));
  const sl = spellLimits(ch);
  return {
    cls, sp, bg, lvl, pb, scores, mods, hp, ac, feats, skills, saves, features,
    init: mods.dex + (feats.includes("Alert") ? pb : 0),
    speed: sp?.speed ?? 9,
    passive: 10 + skills.find((s) => s.k === "perception").bonus,
    spell: sl && { ...sl, dc: 8 + pb + mods[cls.abil], atk: pb + mods[cls.abil], abil: cls.abil },
  };
}
