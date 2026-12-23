import { FORBIDDEN, SCHOOL_IT } from "@/data/investigator";
import { CONDITIONS } from "@/data/catalog";

// Condition ids on a token (legacy tokens may hold translated names).
export const condsOf = (t) => new Set((t?.conditions || []).map((c) => CONDITIONS.find((x) => x.id === c || x.n.includes(c))?.id || c));
const ATK_DIS = ["Blinded", "Frightened", "Poisoned", "Prone", "Restrained"], TGT_ADV = ["Blinded", "Paralyzed", "Petrified", "Restrained", "Stunned", "Unconscious"];
const adjacent = (a, b, g) => { const r = (((a.size || 1) + (b.size || 1)) / 2) * g + 1, c = (t) => [t.x + ((t.size || 1) * g) / 2, t.y + ((t.size || 1) * g) / 2]; const [ax, ay] = c(a), [bx, by] = c(b); return Math.abs(ax - bx) <= r && Math.abs(ay - by) <= r; };
// Advantage/disadvantage on an attack roll from the conditions of attacker and target; they cancel out.
export function attackMode(attacker, target, grid, manual = "normal") {
  const a = condsOf(attacker), t = condsOf(target), adv = [], dis = [];
  ATK_DIS.forEach((c) => a.has(c) && dis.push([c, attacker.name]));
  if (a.has("Invisible")) adv.push(["Invisible", attacker.name]);
  if (target) {
    TGT_ADV.forEach((c) => t.has(c) && adv.push([c, target.name]));
    if (t.has("Invisible")) dis.push(["Invisible", target.name]);
    if (t.has("Prone")) (adjacent(attacker, target, grid) ? adv : dis).push(["Prone", target.name]);
  }
  const A = adv.length > 0 || manual === "adv", D = dis.length > 0 || manual === "dis";
  return { mode: A && D ? "normal" : A ? "adv" : D ? "dis" : "normal", adv, dis, cancel: A && D };
}
export function modeNote(m, L, N) {
  const nm = (id) => N(CONDITIONS.find((c) => c.id === id)?.n || [id, id]), list = (x) => x.map(([c, who]) => `${who} ${nm(c)}`).join(", ");
  const parts = [m.adv.length && `${L("advantage", "vantaggio")}: ${list(m.adv)}`, m.dis.length && `${L("disadvantage", "svantaggio")}: ${list(m.dis)}`].filter(Boolean);
  return parts.length ? ` (${parts.join("; ")}${m.cancel ? ` → ${L("they cancel out", "si annullano")}` : ""})` : "";
}
// Saving throws: automatic failure on Str/Dex when helpless, disadvantage on Dex when Restrained.
export function saveMode(token, ab) {
  const c = condsOf(token), body = ab === "str" || ab === "dex";
  return { auto: body && ["Paralyzed", "Petrified", "Stunned", "Unconscious"].some((x) => c.has(x)), dis: ab === "dex" && c.has("Restrained") };
}
export function rollSave(token, ab, bonus, dc) {
  const m = saveMode(token, ab), r = () => 1 + Math.floor(Math.random() * 20), d = m.dis ? Math.min(r(), r()) : r();
  return { d, b: bonus, auto: m.auto, dis: m.dis, ok: !m.auto && d + bonus >= dc };
}

const num = (v) => Number(String(v).replace(",", "."));
const texts = (x) => (Array.isArray(x) ? x : [x]).filter(Boolean).join(" ");

// Area template in squares (1 square = 1.5 m = 5 ft), read from the spell text.
export function spellArea(spell) {
  const d = texts(spell.desc);
  const ft = [["circle", /(\d+)-foot-radius[^.]{0,40}?(?:sphere|cylinder|circle)/i], ["cone", /(\d+)-foot cone/i], ["square", /(\d+)-foot cube/i], ["line", /line (\d+) feet long/i], ["line", /(\d+)-foot-long[^.]{0,30}?line/i], ["circle", /(\d+)-foot emanation/i], ["circle", /(\d+)-foot-radius/i]];
  const m = [["circle", /(?:sfera|raggio|emanazione|cilindro)[^.\d]{0,12}?(\d+(?:,\d+)?) m/i], ["cone", /cono (?:di )?(\d+(?:,\d+)?) m/i], ["square", /cubo (?:di )?(\d+(?:,\d+)?) m/i], ["line", /linea[^.\d]{0,20}?(\d+(?:,\d+)?) m/i]];
  for (const [shape, re] of ft) { const hit = d.match(re); if (hit) return { shape, size: Math.max(1, Math.round(num(hit[1]) / 5)) }; }
  for (const [shape, re] of m) { const hit = d.match(re); if (hit) return { shape, size: Math.max(1, Math.round(num(hit[1]) / 1.5)) }; }
  return null;
}

// Range in squares: 0 = self, 1 = touch, null = unlimited or unknown.
export function spellRange(spell) {
  const r = texts(spell.range);
  if (!r) return null;
  if (/self|incantatore|personale/i.test(r)) return 0;
  if (/touch|contatto/i.test(r)) return 1;
  let hit = r.match(/(\d+(?:[.,]\d+)?)\s*(?:feet|foot|ft)/i);
  if (hit) return Math.round(num(hit[1]) / 5);
  hit = r.match(/(\d+(?:[.,]\d+)?)\s*m\b/i);
  if (hit) return Math.round(num(hit[1]) / 1.5);
  return null;
}

export function slotOptions(spell, d, used, L) {
  if (!d?.spell || spell.level === 0) return [];
  if (d.spell.slots.pact) return d.spell.slots.level >= spell.level && (used.pact || 0) < d.spell.slots.pact ? [["pact", `${L("Pact slot, level", "Slot del patto, livello")} ${d.spell.slots.level}`]] : [];
  return d.spell.slots.list.map((n, i) => [String(i + 1), `${L("Level", "Livello")} ${i + 1} (${n - Math.min(used[i + 1] || 0, n)}/${n})`, n - (used[i + 1] || 0)]).filter(([k, , free]) => Number(k) >= spell.level && free > 0);
}

export function castLaw(ch, spell, L) {
  if (ch?.extra?.ruleset !== "investigator") return { alerts: [], illegal: false, tag: "" };
  const ban = FORBIDDEN[spell.school], permit = !!ch.extra?.magic_permit;
  const alerts = [
    ban === "world" && L("Necromancy is forbidden everywhere: casting it is a crime.", "La Necromanzia è proibita in tutto il mondo: lanciarla è un crimine."),
    ban === "city" && `${L("Forbidden school in town", "Scuola proibita in città")}: ${SCHOOL_IT[spell.school]}.`,
    !permit && L("No magic permit: casting any spell is illegal.", "Senza porto di magia: lanciare qualsiasi incantesimo è illegale."),
    permit && !ban && L("Remember: you still need a just cause.", "Ricorda: serve comunque una giusta causa."),
  ].filter(Boolean);
  const tag = [ban && `${L("forbidden school", "scuola proibita")}: ${SCHOOL_IT[spell.school]}`, !permit && L("no magic permit", "senza porto di magia")].filter(Boolean).join(", ");
  return { alerts, illegal: !!(ban || !permit), tag };
}

const ENERGY = ["acid", "cold", "fire", "lightning", "thunder"];
const WARDS = {
  "Protection from Energy": { pick: ENERGY, conc: true }, "Absorb Elements": { pick: ENERGY, rounds: 1 }, "Fire Shield": { pick: ["fire", "cold"] },
  Stoneskin: { types: ["bludgeoning", "piercing", "slashing"], conc: true }, "Intellect Fortress": { types: ["psychic"], conc: true }, "Protection from Poison": { types: ["poison"] },
  "Primordial Ward": { types: ENERGY, conc: true, rounds: 10 }, "Warding Bond": { types: ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"] },
};
// Spells that grant damage resistance: fixed `types`, or one to `pick`.
export const wardOf = (spell) => (spell && !spell.monster ? WARDS[[].concat(spell.n)[0]] || null : null);

export const isConc = (spell) => !!spell && !spell.monster && (!!spell.conc || !!wardOf(spell)?.conc || /^conc/i.test(String(spell.duration || "")));
// A caster concentrates on one spell: drop the resistances it was holding up.
export const dropConc = (tokens, by) => (by ? tokens.map((t) => (t.wards?.some((w) => w.conc && w.by === by) ? { ...t, wards: t.wards.filter((w) => !(w.conc && w.by === by)) } : t)) : tokens);
export const addWard = (tokens, tokenId, w) => (w.conc ? dropConc(tokens, w.by) : tokens).map((t) => (t.id === tokenId && !t.wards?.some((x) => x.id === w.id) ? { ...t, wards: [...(t.wards || []), w] } : t));
export const holdsConc = (tokens, by) => tokens.some((t) => t.wards?.some((w) => w.conc && w.by === by));

// Hunter's Mark: a concentration "ward" with no resistances, flagged `mark`, laid on the target by the caster's token.
export const isMark = (spell) => !!spell && !spell.monster && [].concat(spell.n)[0] === "Hunter's Mark";
export const markedBy = (tokens, by) => tokens.find((t) => t.wards?.some((w) => w.mark && w.by === by)) || null;
export const hasMark = (t, by) => !!t?.wards?.some((w) => w.mark && w.by === by);
export const hmFree = (lv) => (lv >= 17 ? 6 : lv >= 13 ? 5 : lv >= 9 ? 4 : lv >= 5 ? 3 : lv >= 1 ? 2 : 0);
export const markDie = (lv) => (lv >= 20 ? "1d10" : "1d6");

export const castMessage = (who, spell, slotKey, law, L, N) =>
  `${who} ${L("casts", "lancia")} ${N(spell.n)}${slotKey && slotKey !== "pact" ? ` (${L("level", "livello")} ${slotKey})` : ""}${law.illegal ? ` ⚠ ${law.tag}` : ""}`;

// Vision radius in squares granted by the species' darkvision, or dim light otherwise.
export const DIM_VISION = 4;
export function visionOf(species) { const m = (species?.desc || "").match(/Scurovisione (\d+) m/i); return m ? Math.round(Number(m[1]) / 1.5) : DIM_VISION; }
export function darkvisionOf(species) { const m = (species?.desc || "").match(/Scurovisione (\d+) m/i); return m ? Math.round(Number(m[1]) / 1.5) : 0; }
export const tokenVision = (t) => t.vision ?? (t.kind === "character" ? 12 : 0);
export const tokenLight = (t) => (t.light || 0) + (t.dim || 0);
export const tokenDark = (t) => t.darkvision ?? (t.kind === "character" && tokenVision(t) > DIM_VISION ? tokenVision(t) : 0);
export const isAlly = (t) => (t.side || (t.kind === "character" ? "ally" : "enemy")) === "ally";
// Walls and closed doors are segments on grid lines; an open door lets sight through.
export const blocking = (s) => (s.walls || []).filter((w) => !(w.door && w.open));
const hits = (ax, ay, bx, by, w) => {
  const ex = bx - ax, ey = by - ay, fx = w.x2 - w.x1, fy = w.y2 - w.y1, d = ex * fy - ey * fx;
  if (!d) return false;
  const t = ((w.x1 - ax) * fy - (w.y1 - ay) * fx) / d, u = ((w.x1 - ax) * ey - (w.y1 - ay) * ex) / d;
  return t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6;
};
// Calls fn(cell, distance in squares) for every cell within v squares of t that it has line of sight to.
const scan = (s, t, v, walls, fn) => {
  const g = s.map.grid, size = t.size || 1, tx = t.x / g + size / 2, ty = t.y / g + size / 2, r = v + size / 2;
  for (let cy = Math.max(0, Math.floor(ty - r) - 1); cy < Math.min(s.map.rows, Math.floor(ty + r) + 2); cy++)
    for (let cx = Math.max(0, Math.floor(tx - r) - 1); cx < Math.min(s.map.cols, Math.floor(tx + r) + 2); cx++) {
      const d2 = (cx + 0.5 - tx) ** 2 + (cy + 0.5 - ty) ** 2;
      if (d2 <= r * r && !walls.some((w) => hits(tx * g, ty * g, (cx + 0.5) * g, (cy + 0.5) * g, w))) fn(`${cx},${cy}`, Math.sqrt(d2) - size / 2);
    }
};
const addCircle = (s, t, v, cells) => scan(s, t, v, blocking(s), (c) => cells.add(c));
// Darkness cells that can be seen: light sources on any token, darkvision of allied tokens.
export function litCells(s) {
  const cells = new Set();
  s.tokens.forEach((t) => { const v = Math.max(tokenLight(t), isAlly(t) ? tokenDark(t) : 0); if (v > 0 && !t.hidden) addCircle(s, t, v, cells); });
  return cells;
}
// 5E sight for the viewing tokens: lit areas within sight range, darkness only where a light source reaches
// (bright or dim) or within darkvision (seen in grey). Everything respects walls and closed doors.
// 5E: in light you see as far as line of sight allows (capped at 36 m for speed); darkness needs light or darkvision.
export const LIT_SIGHT = 24;
export function sightOf(s, viewers) {
  const walls = blocking(s), dark = new Set(s.dark || []), light = new Map(), seen = new Set(), dv = new Set(), dim = new Set();
  s.tokens.forEach((t) => { const b = t.light || 0, all = tokenLight(t); if (!t.hidden && all > 0) scan(s, t, all, walls, (c, d) => { if (d <= b || light.get(c) !== "bright") light.set(c, d <= b ? "bright" : "dim"); }); });
  viewers.forEach((t) => {
    if (t.hidden) return;
    const sight = Math.max(tokenVision(t), LIT_SIGHT), dvR = tokenDark(t);
    scan(s, t, Math.max(sight, dvR), walls, (c, d) => {
      if (!dark.has(c)) { if (d <= sight) { seen.add(c); dv.delete(c); } return; }
      const l = light.get(c);
      if (l && d <= sight) { seen.add(c); dv.delete(c); if (l === "dim") dim.add(c); else dim.delete(c); } else if (d <= dvR && !seen.has(c)) { seen.add(c); dv.add(c); }
    });
  });
  return { seen, dv, dim };
}
// Party members whose eyes a viewer uses: their own characters' tokens, or every ally if they have none.
export const viewersOf = (s, mine) => { const allies = s.tokens.filter(isAlly), own = mine ? allies.filter((t) => t.kind === "character" && mine.has(t.ref)) : []; return own.length ? own : allies; };
export const tokenSpeed = (t) => t.speed ?? 6;

export function visionCells(s) {
  const cells = new Set();
  s.tokens.forEach((t) => { const v = tokenVision(t); if (v > 0 && !t.hidden) addCircle(s, t, v, cells); });
  return cells;
}
export const turnKey = (s) => `${s.round}:${s.turn}`;
export const activeToken = (s) => { const o = [...s.initiative].sort((a, b) => b.init - a.init); return o.length ? o[s.turn % o.length].tokenId : ""; };
// Empty squares between two tokens (0 = adjacent).
export const edgeCells = (a, b, g) => { const c = (t) => [t.x + ((t.size || 1) * g) / 2, t.y + ((t.size || 1) * g) / 2], [ax, ay] = c(a), [bx, by] = c(b); return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) / g - ((a.size || 1) + (b.size || 1)) / 2; };
const RANGED = { Shortbow: [80, 320], Longbow: [150, 600], "Light Crossbow": [80, 320], "Heavy Crossbow": [100, 400], "Hand Crossbow": [30, 120], Sling: [30, 120], Dart: [20, 60], Blowgun: [25, 100], Musket: [40, 120], Pistol: [30, 90], Javelin: [30, 120] };
// Attack reach in squares [normal, long] from a weapon (id + properties) or a monster action text.
export function attackRange({ id = "", props = "", text = "" }) {
  const sq = (n, unit) => Math.max(1, Math.round(Number(String(n).replace(",", ".")) / (unit === "m" ? 1.5 : 5)));
  const src = `${props} ${text}`, thrown = /Thrown/.test(props);
  const r = src.match(/(?:range|gittata)\s*(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+(?:[.,]\d+)?))?\s*(m|ft|feet|foot)?/i);
  if (r) { const u = /^m$/i.test(r[3] || "") ? "m" : "ft"; return [sq(r[1], u), sq(r[2] || r[1], u)]; }
  if (RANGED[id] && !thrown) return RANGED[id].map((n) => sq(n, "ft"));
  const reach = src.match(/(?:reach|portata)\s*(\d+(?:[.,]\d+)?)\s*(m|ft|feet|foot)?/i);
  const melee = reach ? sq(reach[1], /^m$/i.test(reach[2] || "") ? "m" : "ft") : /Reach/.test(props) ? 2 : 1;
  if (thrown) return [melee, (RANGED[id] || [20, 60])[1] / 5];
  return /Ammunition|Firearm/.test(props) || (!reach && /\b(arco|bow|balestra|crossbow|fionda|sling|dardo|dart|giavellotto|javelin|ranged|a distanza)/i.test(text)) ? [16, 64] : [melee, melee];
}
export const actsOf = (s) => (s.acts?.key === turnKey(s) ? s.acts : { key: turnKey(s) });
// Conditions with a duration: token.cond_meta[cond] = { until: round | null, ab, dc }.
const sameCond = (c, id) => c === id || CONDITIONS.find((x) => x.id === id)?.n.includes(c);
export const addCond = (t, cond, meta) => ({ ...t, conditions: [...(t.conditions || []).filter((c) => !sameCond(c, cond)), cond], cond_meta: { ...(t.cond_meta || {}), [cond]: meta || {} } });
export const dropCond = (t, cond) => { const m = { ...(t.cond_meta || {}) }; delete m[cond]; return { ...t, conditions: (t.conditions || []).filter((c) => !sameCond(c, cond)), cond_meta: m }; };
export const condMeta = (s, fx, rounds, repeat) => ({ until: rounds > 0 && s.initiative.length ? s.round + Number(rounds) : null, ab: repeat ? fx.ability || "" : "", dc: fx.dc || 10 });
export const movedOf = (s, id) => (s.moved?.key === turnKey(s) ? s.moved[id] || 0 : 0);

// Where the spell would land: origin = caster, point = aimed spot (map pixels).
export function castGeometry(s, cast, point) {
  const g = s.map.grid, t = s.tokens.find((x) => x.id === cast.tokenId);
  const origin = t ? [t.x + ((t.size || 1) * g) / 2, t.y + ((t.size || 1) * g) / 2] : null;
  const range = spellRange(cast.spell), a = spellArea(cast.spell);
  const far = (p) => !!origin && range !== null && range > 0 && Math.hypot(p[0] - origin[0], p[1] - origin[1]) > range * g + g / 2;
  const snap = (v) => Math.round(v / (g / 2)) * (g / 2);
  let area = null, out = false, needsPoint = false;
  if (a) {
    const len = a.size * g, half = a.shape === "square" ? len / 2 : 0;
    if (a.shape === "cone" || a.shape === "line") {
      const o = origin || point; needsPoint = true;
      if (o) area = { ...a, x: o[0], y: o[1], rot: origin && point ? Math.round((Math.atan2(point[1] - o[1], point[0] - o[0]) * 180) / Math.PI) : 0 };
    } else if (range === 0 && origin) area = { ...a, x: origin[0] - half, y: origin[1] - half, rot: 0 };
    else { needsPoint = true; if (point) { area = { ...a, x: snap(point[0]) - half, y: snap(point[1]) - half, rot: 0 }; out = far(point); } }
  } else if (point) out = far(point);
  return { origin, rangePx: origin && range ? range * g : 0, area, out, needsPoint, target: !a && point ? point : null };
}
