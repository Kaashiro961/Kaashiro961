import { ABILITIES, CLASS, FULL_SLOTS, PACT_SLOTS, PREPARED } from "@/data/rules";
import { WEAPONS } from "@/data/catalog";
import { rulesOf } from "@/data/investigator";
import { ARMOR, EQUIPMENT, MAGIC_ITEMS } from "@/data/catalog";
import { uid } from "@/lib/api";
import { ORGANIC, ORGANIC_SUB } from "@/data/psion";
import { martialDie, monkSpeed } from "@/data/features";

export const mod = (s) => Math.floor((s - 10) / 2);
export const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
export const profBonus = (lvl) => 2 + Math.floor((lvl - 1) / 4);

export function parseEquip(str) {
  return str.split(",").map((raw) => {
    const m = raw.trim().match(/^(\d+)\s+(.*)$/);
    const name = m ? m[2] : raw.trim();
    const armor = ARMOR.find((a) => a.id === name || a.n[0] === name);
    return { id: uid(), name, qty: m ? Number(m[1]) : 1, equipped: !!armor, ref: EQUIPMENT.some((e) => e.id === name) ? name : "" };
  });
}

// Classes of a character: the main one first, then the multiclass entries. `ch.level` is the total level.
export function classesOf(ch) {
  const total = Number(ch.level) || 1;
  let left = total - 1;
  const extra = (ch.extra?.multiclass || []).filter((m) => CLASS[m.cls] && m.cls !== ch.cls).map((m) => { const level = Math.max(0, Math.min(left, Number(m.level) || 0)); left -= level; return { id: m.cls, level, subclass: m.subclass || "" }; }).filter((m) => m.level > 0);
  return [{ id: ch.cls, level: total - extra.reduce((n, m) => n + m.level, 0), subclass: ch.subclass || "", main: true }, ...extra];
}

function limitsFor(cls, lvl) {
  const maxLevel = cls.caster === "full" ? Math.min(9, Math.ceil(lvl / 2)) : cls.caster === "half" ? Math.min(5, Math.ceil(lvl / 4)) : Math.min(5, Math.ceil(lvl / 2));
  const cantrips = cls.cantrips ? cls.cantrips + (lvl >= 4 ? 1 : 0) + (lvl >= 10 ? 1 : 0) : 0;
  return { maxLevel, cantrips, prepared: (PREPARED[cls.prep] || PREPARED.full || Object.values(PREPARED)[0] || [])[Math.min(20, lvl) - 1] ?? lvl + 1 };
}

export function spellLimits(ch) {
  const parts = classesOf(ch).map((c) => ({ cls: CLASS[c.id], lvl: c.level })).filter((p) => p.cls?.caster);
  if (!parts.length) return null;
  const each = parts.map((p) => limitsFor(p.cls, p.lvl)), abil = parts[0].cls.abil, classes = parts.map((p) => p.cls.id);
  const sum = (k) => each.reduce((n, e) => n + e[k], 0), maxLevel = Math.max(...each.map((e) => e.maxLevel));
  const pact = parts.find((p) => p.cls.caster === "pact"), other = parts.filter((p) => p.cls.caster !== "pact");
  if (pact && !other.length) return { maxLevel, cantrips: sum("cantrips"), prepared: sum("prepared"), abil, classes, slots: { pact: (PACT_SLOTS[Math.min(20, pact.lvl) - 1] ?? 1), level: maxLevel } };
  const casterLevel = other.reduce((n, p) => n + (p.cls.caster === "half" ? Math.ceil(p.lvl / 2) : p.lvl), 0);
  const list = [...FULL_SLOTS[Math.min(20, casterLevel) - 1]];
  if (pact) { const pl = Math.min(5, Math.ceil(pact.lvl / 2)); while (list.length < pl) list.push(0); list[pl - 1] += (PACT_SLOTS[Math.min(20, pact.lvl) - 1] ?? 1); }
  return { maxLevel: parts.length > 1 ? Math.max(maxLevel, list.length) : maxLevel, cantrips: sum("cantrips"), prepared: sum("prepared"), abil, classes, slots: { list } };
}

// What a class grants when it is NOT the first one (multiclassing): [training, extra skill list or null].
export const MC_TRAIN = {
  barbarian: ["Shields, Martial weapons"], bard: ["Light armor, 1 Musical Instrument", "any"], cleric: ["Light/Medium armor, Shields"], druid: ["Light armor, Shields"],
  fighter: ["Light/Medium armor, Shields, Martial weapons"], monk: [""], paladin: ["Light/Medium armor, Shields, Martial weapons"],
  ranger: ["Light/Medium armor, Shields, Martial weapons", "cls"], rogue: ["Light armor, Thieves' Tools", "cls"], sorcerer: [""], warlock: ["Light armor"], wizard: [""], psion: [""],
};
// Extra skill picks granted by the secondary classes, with the list they can be taken from.
export function multiclassSkills(ch) {
  const got = classesOf(ch).slice(1).filter((c) => MC_TRAIN[c.id]?.[1]);
  return { n: got.length, list: [...new Set(got.flatMap((c) => CLASS[c.id].skills))] };
}

// Multiclass prerequisites: 13+ in the primary abilities of every class (Fighter: Strength or Dexterity).
export function multiclassIssues(ids, scores) {
  if (ids.length < 2) return [];
  return ids.map((id) => { const prim = CLASS[id]?.prim || []; const ok = id === "fighter" ? prim.some((a) => scores[a] >= 13) : prim.every((a) => scores[a] >= 13); return ok ? null : { id, prim, any: id === "fighter" }; }).filter(Boolean);
}

export function featSlots(ch) {
  let n = ch.species === "Human" ? 1 : 0;
  classesOf(ch).forEach((c) => { const cls = CLASS[c.id]; if (cls) for (let l = 1; l <= c.level; l++) (cls.features[l] || []).forEach((f) => { if (f === "ASI" || f === "Fighting Style" || f === "Epic Boon") n++; }); });
  return n;
}

// Mechanical bonuses of equipped magic items, read from their description.
export function magicFx(ch) {
  const out = { ac: 0, acBare: 0, save: 0, set: {}, items: [] };
  (ch.inventory || []).filter((i) => i.equipped).forEach((i) => {
    const m = MAGIC_ITEMS.find((x) => x.id === i.name || x.id === i.ref || (x.n || []).includes(i.name));
    if (!m) return;
    const t = [].concat(m.desc || "").join(" "), plus = t.match(/\+(\d)\s*(?:bonus\s*)?(?:alla|to|a)?\s*(?:la\s)?(?:CA|AC|Armor Class|Classe Armatura)\b/i) || ((/armor|armatura|shield|scudo/i.test(m.category || "") || /^(Armor|Armatura|Shield|Scudo)\b/i.test(m.id)) && m.id.match(/\+(\d)/));
    if (plus) { if (/senza armatura|no armor|not wearing armor|without armor/i.test(t)) out.acBare += Number(plus[1]); else out.ac += Number(plus[1]); }
    const sv = t.match(/\+(\d)[^.]*?(?:tiri salvezza|saving throws)/i);
    if (sv) out.save += Number(sv[1]);
    ABILITIES.forEach(([k, en, itn]) => { const s = t.match(new RegExp(`(?:${en}|${itn})[^.]{0,25}?(?:diventa|score is|score becomes|becomes|changes to)(?: da)? (\\d+)`, "i")); if (s) out.set[k] = Math.max(out.set[k] || 0, Number(s[1])); });
    if (plus || sv || ABILITIES.some(([k]) => out.set[k])) out.items.push(m.id);
  });
  return out;
}

export function derive(ch) {
  const R = rulesOf(ch.extra?.ruleset);
  const cls = R.CLASS[ch.cls], sp = R.SPECIE[ch.species], bg = R.BACKGROUND[ch.background];
  const lvl = Number(ch.level) || 1, pb = profBonus(lvl);
  const scores = {}, mods = {};
  const mf = magicFx(ch);
  ABILITIES.forEach(([k]) => { scores[k] = Math.min(20, (Number(ch.abilities?.[k] ?? 10) || 0) + (ch.bg_bonus?.[k] ?? 0)); if (mf.set[k] > scores[k]) scores[k] = mf.set[k]; mods[k] = mod(scores[k]); });
  const feats = [...(bg ? [ch.extra?.bg_feat || bg.feat] : []), ...(ch.feats || [])];
  const parts = classesOf(ch);
  let hp = cls ? cls.hd + mods.con + (parts[0].level - 1) * (cls.hd / 2 + 1 + mods.con) : 0;
  if (cls) parts.slice(1).forEach((c) => { hp += c.level * ((CLASS[c.id]?.hd || 8) / 2 + 1 + mods.con); });
  if (ch.species === "Dwarf") hp += lvl;
  if (feats.includes("Tough")) hp += 2 * lvl;
  hp += ch.extra?.hp_bonus || 0;
  const hpAuto = Math.max(hp, cls ? 1 : 0);
  hp = Number(ch.extra?.hp_manual) > 0 ? Math.floor(Number(ch.extra.hp_manual)) : hpAuto;
  const worn = (ch.inventory || []).filter((i) => i.equipped).map((i) => ARMOR.find((a) => a.id === i.name || a.n[0] === i.name) || ARMOR.find((a) => a.id === i.as)).filter(Boolean);
  const body = worn.find((a) => a.category !== "Shield"), shield = worn.find((a) => a.category === "Shield");
  let ac = 10 + mods.dex;
  if (body) ac = body.ac + (body.cap < 0 ? mods.dex : Math.min(mods.dex, body.cap));
  else if (ch.cls === "barbarian") ac = 10 + mods.dex + mods.con;
  else if (ch.cls === "monk" && !shield) ac = 10 + mods.dex + mods.wis;
  if (shield) ac += 2;
  ac += mf.ac + (!body && !shield ? mf.acBare : 0);
  const features = [], always = [];
  if (cls) parts.forEach((c) => { const k = c.main ? cls : CLASS[c.id]; if (!k) return; for (let l = 1; l <= c.level; l++) (k.features?.[l] || []).filter((f) => typeof f === "string" && f).forEach((f) => features.push({ level: l, cls: c.id, key: f, text: k.hbText?.[f], fx: k.fx?.[f], name: c.main ? f : `${f === "Subclass" && c.subclass ? c.subclass : f} (${k.n[1]})` }));
    const sn = c.main ? ch.subclass : c.subclass, sub = k.hbSubs?.[sn], label = sub?.n || [sn, sn];
    if (sub) Object.entries(sub.features || {}).forEach(([l, names]) => { if (Number(l) <= c.level) names.filter((f) => typeof f === "string" && f).forEach((f) => features.push({ level: Number(l), cls: c.id, key: f, text: sub.text?.[f], fx: sub.fx?.[f], name: sub.names?.[f] ? [`${sub.names[f][0]} (${label[0]})`, `${sub.names[f][1]} (${label[1]})`] : `${f} (${sn})` })); });
    if (sub?.spells) Object.entries(sub.spells).forEach(([l, list]) => { if (c.level >= Number(l)) always.push(...list); }); });
  const fx = features.map((f) => f.fx).filter(Boolean);
  const skillSet = new Set([...(ch.skills || []), ...(bg ? bg.skills : []), ...fx.flatMap((e) => [...(e.prof || []), ...(e.exp || [])])]);
  const expert = new Set([...(ch.extra?.expertise || []), ...fx.flatMap((e) => e.exp || [])]);
  const alt = (k) => fx.flatMap((e) => e.abil?.[k] || []);
  const skills = R.skills.map(([k, en, it, ab]) => { const use = [ab, ...alt(k)].reduce((b, a) => (mods[a] > mods[b] ? a : b)), prof = skillSet.has(k), exp = prof && expert.has(k); return { k, n: [en, it], ab: use, prof, exp, bonus: mods[use] + (prof ? pb : 0) + (exp ? pb : 0) }; });
  const saveProf = new Set([...(cls?.saves || []), ...fx.flatMap((e) => e.saves || [])]);
  const saves = ABILITIES.map(([k]) => ({ k, prof: saveProf.has(k), bonus: mods[k] + (saveProf.has(k) ? pb : 0) + mf.save }));
  const sl = spellLimits(ch), lvlOf = (id) => parts.find((p) => p.id === id)?.level || 0;
  return {
    cls, sp, bg, lvl, pb, parts, scores, mods, hp, hpAuto, ac, always: [...new Set(always)],
    train: cls ? [{ id: ch.cls, text: cls.train }, ...parts.slice(1).map((c) => ({ id: c.id, text: MC_TRAIN[c.id]?.[0] || "" })).filter((x) => x.text)] : [], feats, skills, saves, features,
    init: mods.dex + (feats.includes("Alert") ? pb : 0),
    speed: (sp?.speed ?? 9) + (lvlOf("monk") && !body && !shield ? monkSpeed(lvlOf("monk")) : 0) + (lvlOf("barbarian") >= 5 && body?.category !== "Heavy" ? 3 : 0) + (lvlOf("ranger") >= 6 && body?.category !== "Heavy" ? 3 : 0),
    passive: 10 + skills.find((s) => s.k === "perception").bonus,
    spell: sl && { ...sl, dc: 8 + pb + mods[sl.abil], atk: pb + mods[sl.abil] },
  };
}

// Weapon attacks from the inventory, plus subclass weapons from the private pack.
export function attacksOf(ch, d) {
  const monk = d.parts.find((p) => p.id === "monk")?.level || 0, md = martialDie(monk), best = Math.max(d.mods.str, d.mods.dex);
  const out = (ch.inventory || []).map((i) => WEAPONS.find((w) => w.id === i.name || w.n[0] === i.name)).filter((w, i, a) => w && a.indexOf(w) === i).map((w) => {
    const monkW = monk && (w.category === "Simple Melee" || (w.category === "Martial Melee" && /Light/.test(w.properties)));
    const am = (w.category || "").includes("Ranged") ? d.mods.dex : monkW || /Finesse/.test(w.properties) ? best : d.mods.str;
    const dice = w.damage.split(" ")[0], die = dice.match(/^1d(\d+)$/);
    return { id: w.id, n: w.n, props: w.properties, hit: am + d.pb, dmg: `${monkW && die && Number(die[1]) < md ? `1d${md}` : dice}${am ? fmt(am) : ""}`, type: w.damage.split(" ")[1] || "", types: w.alt ? [w.damage.split(" ")[1] || "", ...w.alt] : null };
  });
  if (monk) out.unshift({ id: "Unarmed Strike", n: ["Unarmed Strike", "Colpo Senz'Armi"], props: `Arti marziali d${md} · un colpo extra come azione bonus${monk >= 6 ? " · contundenti o forza" : ""}`, hit: best + d.pb, dmg: `1d${md}${best ? fmt(best) : ""}`, type: "contundenti" });
  if (ch.cls === "psion" && ORGANIC.length && ch.subclass === ORGANIC_SUB[0] && d.parts[0].level >= 3) {
    const m = d.mods.int, mk = (id, itn, die, type, props) => ({ id, n: [id, itn], props, hit: m + d.pb, dmg: `${die}${m ? fmt(m) : ""}`, type });
    out.push(...ORGANIC.map((o) => mk(...o)));
  }
  return out;
}
