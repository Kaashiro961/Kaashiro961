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
  push(SPECIES, pack.species, SPECIE); push(SPECIES_GROUPS, pack.groups); push(BACKGROUNDS, pack.backgrounds.filter((b) => !BACKGROUND[b.id]), BACKGROUND);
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
export function applyHomebrew(list, coreOff = false) {
  const rows = (list || []).filter((h) => ["class", "species", "subclass", "background", "skill"].includes(h.kind));
  const key = `${coreOff}|` + rows.map((h) => `${h.id}:${JSON.stringify(h.data || {}).length}:${h.name}`).join("|");
  if (key === hbKey) return;
  hbUndo.reverse().forEach((f) => f()); hbUndo = []; hbKey = key; version += 1;
  const add = (arr, items, map) => { arr.push(...items); items.forEach((x) => { if (map) map[x.id] = x; }); hbUndo.push(() => { items.forEach((x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); if (map) delete map[x.id]; }); }); };
  const allSkills = CLASS.bard?.skills || [];
  const bookOf = (h) => (list || []).find((m) => m.kind === "manual" && m.id === h.data?.manual)?.name || "Homebrew";
  // levels: [{ level, name, text }] -> { features: { 3: [names] }, text: { name: text } }
  const table = (levels) => { const features = {}, text = {}; (Array.isArray(levels) ? levels : []).forEach((x) => { const l = Number(x.level) || 1; (features[l] = features[l] || []).push(x.name); text[x.name] = x.text || ""; }); return { features, text }; };
  add(CLASSES, rows.filter((h) => h.kind === "class").map((h) => {
    const d = h.data || {}, c = /compl|full/i.test(d.caster || "") ? "full" : /mezz|half/i.test(d.caster || "") ? "half" : null, saves = abil(d.saves).slice(0, 2), t = table(d.levels);
    return { id: `hb_${h.id}`, n: [h.name, h.name], homebrew: true, book: bookOf(h), hd: [6, 8, 10, 12].find((n) => String(d.hd || "").includes(String(n))) || 8, prim: abil(d.prim).slice(0, 2), saves: saves.length ? saves : ["con", "wis"], nSkills: 2, skills: allSkills, subs: [],
      caster: c, abil: c ? abil(d.abil)[0] || "int" : null, cantrips: c === "full" ? 3 : 0, prep: c === "full" ? CLASS.wizard?.prep : c ? CLASS.paladin?.prep : null, equip: "", gold: 0, altGold: 100, train: d.train || "", features: t.features, hbText: t.text, hbSubs: {}, desc: d.desc || "" };
  }), CLASS);
  // Subclasses attach to the class named in data.class (a homebrew one or a standard one).
  const norm = (x) => String(x || "").trim().toLowerCase();
  rows.filter((h) => h.kind === "subclass").forEach((h) => {
    const want = norm(h.data?.class), cls = CLASSES.find((c) => c.n.some((n) => norm(n) === want)) || CLASSES.find((c) => want && c.n.some((n) => norm(n).includes(want) || want.includes(norm(n))));
    if (!cls || cls.subs.includes(h.name)) return;
    const t = table(h.data?.levels), had = cls.hbSubs, at = Math.min(3, ...Object.keys(t.features).map(Number).filter((n) => n > 0), 3);
    cls.subs.push(h.name); cls.hbSubs = { ...(cls.hbSubs || {}), [h.name]: { ...t, desc: h.data?.desc || "" } };
    const added = cls.homebrew && !Object.values(cls.features).some((f) => f.includes("Subclass"));
    if (added) cls.features[at] = [...(cls.features[at] || []), "Subclass"];
    hbUndo.push(() => { const i = cls.subs.indexOf(h.name); if (i >= 0) cls.subs.splice(i, 1); cls.hbSubs = had; if (added) cls.features[at] = cls.features[at].filter((f) => f !== "Subclass"); });
  });
  const sp = rows.filter((h) => h.kind === "species").map((h) => { const d = h.data || {}, m = parseFloat(String(d.speed || "").replace(",", ".")); return { id: `hb_${h.id}`, group: "Homebrew", n: [h.name, h.name], homebrew: true, book: bookOf(h), desc: [d.traits, d.desc].filter(Boolean).join("\n\n"), lin: [], size: /piccol|small/i.test(d.size || "") ? "S" : "M", speed: m > 0 && m < 40 ? m : 9 }; });
  add(SPECIES, sp, SPECIE);
  if (sp.length && !SPECIES_GROUPS.includes("Homebrew")) add(SPECIES_GROUPS, ["Homebrew"]);
  // Skills and backgrounds of the manuals: read by rulesOf() through HB_RULES.
  const slug = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "");
  const sk = rows.filter((h) => h.kind === "skill");
  HB_RULES.hide = new Set(sk.filter((h) => h.data?.hide).map((h) => slug(h.name)));
  HB_RULES.skills = sk.filter((h) => !h.data?.hide).map((h) => [`hbk_${slug(h.name).slice(0, 24) || h.id}`, h.name, h.name, abil(h.data?.abil)[0] || "int", h.data?.desc || "", true]);
  HB_RULES.only = coreOff && HB_RULES.skills.length >= 6;  // a Total Conversion with its own full skill list
  HB_RULES.backgrounds = rows.filter((h) => h.kind === "background").map((h) => {
    const d = h.data || {}, ab = abil(d.abil);
    return { id: `hb_${h.id}`, n: [h.name, h.name], homebrew: true, book: bookOf(h), note: [d.desc, d.equip && `• ${d.equip}`].filter(Boolean).join("\n"), skillNames: String(d.skills || ""),
      abil: [...new Set([...ab, "str", "dex", "con", "int", "wis", "cha"])].slice(0, Math.max(3, ab.length)), feat: d.feat || "", tool: d.tool || "", equip: "", gold: 0 };
  });
  HB_RULES.coreOff = coreOff;
  hbUndo.push(() => { Object.assign(HB_RULES, { skills: [], hide: new Set(), backgrounds: [], only: false, coreOff: false }); });
}
export const HB_RULES = { skills: [], hide: new Set(), backgrounds: [], only: false, coreOff: false };
// The rules of a campaign: its manuals' skills and backgrounds join (or, in Total Conversion, replace) the base ones.
export function withManuals(p) {
  const slug = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "");
  const base = HB_RULES.only ? p.skills.filter(([k]) => k === "perception") : p.skills.filter(([k, en, it]) => k === "perception" || !(HB_RULES.hide.has(slug(en)) || HB_RULES.hide.has(slug(it)) || HB_RULES.hide.has(k)));
  const skills = [...base, ...HB_RULES.skills.filter(([k]) => !base.some((s) => s[0] === k))];
  const find = (name) => { const n = slug(name); return skills.find(([k, en, it]) => slug(en) === n || slug(it) === n || k === n)?.[0]; };
  const bgs = HB_RULES.backgrounds.map((b) => ({ ...b, skills: b.skillNames.split(/[,;]| e | and /).map(find).filter(Boolean) }));
  const backgrounds = [...(HB_RULES.coreOff && bgs.length ? [] : p.backgrounds), ...bgs];
  // Imported classes: the skills named in their proficiencies ("choose two from ..."), else any skill of the campaign; never the hidden ones.
  const ids = skills.map((s) => s[0]), WORDS = { un: 1, una: 1, one: 1, due: 2, two: 2, tre: 3, three: 3, quattro: 4, four: 4, cinque: 5, five: 5 };
  const fix = (c) => {
    if (!c.homebrew) return c;
    const t = String(c.train || ""), low = slug(t), named = ids.filter((k) => { const s = skills.find((x) => x[0] === k); return [s[1], s[2]].some((n) => slug(n).length > 3 && low.includes(slug(n))); });
    const m = t.match(/(?:scegli(?:ne)?|choose|any|a scelta|pick)\s*(\d|un[ao]?|one|due|two|tre|three|quattro|four|cinque|five)/i) || t.match(/(\d|due|two|tre|three|quattro|four)\s*(?:abilit|skill)/i);
    const n = m ? Number(m[1]) || WORDS[m[1].toLowerCase()] || 2 : 2;
    return { ...c, skills: named.length >= n ? named : ids, nSkills: n };
  };
  const classes = p.classes.map(fix);
  return { ...p, skills, backgrounds, classes, CLASS: { ...p.CLASS, ...Object.fromEntries(classes.filter((c) => c.homebrew).map((c) => [c.id, c])) }, BACKGROUND: { ...p.BACKGROUND, ...Object.fromEntries(bgs.map((b) => [b.id, b])) } };
}
// Homebrew spells belong to every list; homebrew caster classes may pick from all spells.
export const spellFits = (s, classes = []) => !!s.homebrew || classes.some((c) => String(c).startsWith("hb_") || (s.classes || []).includes(c));
