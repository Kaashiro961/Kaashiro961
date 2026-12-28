import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { featureDesc, resourcesOf } from "@/data/features";
import { CLASS_TRAITS, SPECIES_TRAITS } from "@/data/traitMeta";
import { INV_TRAITS } from "@/data/invClasses";
import { rulesOf } from "@/data/investigator";
import { roll3d } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

const SKIP = ["ASI", "Subclass", "Subclass feature", "Epic Boon"];
const DICE = /\b(\d{1,2})d(\d{1,3})(\s*[+-]\s*\d+)?/;
const ACTIONS = { action: ["Action", "Azione"], bonus: ["Bonus action", "Azione bonus"], reaction: ["Reaction", "Reazione"], passive: ["Passive", "Passivo"], special: ["Special", "Speciale"] };
const RESETS = { none: ["No recharge", "Nessuna ricarica"], short: ["Short rest", "Riposo breve"], long: ["Long rest", "Riposo lungo"], daily: ["Daily", "Giornaliero"] };
const actionOf = (t) => (/azione bonus|bonus action/i.test(t) ? "bonus" : /reazione|reaction/i.test(t) ? "reaction" : /(un'|come |con un'|usare l'|as an? |use an? )?(azione|action)\b/i.test(t) ? "action" : "passive");
const resetOf = (t) => (/riposo breve|short rest/i.test(t) ? "short" : /riposo lungo|long rest/i.test(t) ? "long" : "none");
const usesOf = (t) => { const m = t.match(/(\d+|una|due|tre|once|twice)\s+(volt[ae]|times?|usi|uses)/i); return !m ? (/una volta|once/i.test(t) ? 1 : 0) : ({ una: 1, once: 1, due: 2, twice: 2, tre: 3 }[m[1].toLowerCase()] || Math.min(20, Number(m[1]) || 0)); };
const speciesTraits = (sp) => String(sp?.desc || "").split(/(?<=[.;])\s+(?=[A-ZÀ-Ý])/).map((t) => t.trim()).filter((t) => t.length > 3).map((text) => { const i = text.indexOf(":"); return { title: i > 0 && i < 40 ? text.slice(0, i) : text.split(" ").slice(0, 4).join(" ").replace(/[.,;]$/, ""), desc: i > 0 && i < 40 ? text.slice(i + 1).trim() : text }; });
const make = (key, source, tag, title, desc) => { const reset = resetOf(desc), max = reset === "none" ? 0 : usesOf(desc) || 1; const act = actionOf(desc); return { id: key, key, source, tag, title, desc, action: act === "passive" && max > 0 ? "special" : act, max, used: 0, reset }; };

const clean = (k) => String(k || "").replace(/ \(\d\)$/, "");
// Numbers, functions of the character, "pb", or templates such as "{pb}d4" and "1d4+{con}" (private pack traits are plain JSON).
const fill = (v, x) => String(v).replace(/\+?\{(\w+)\}/g, (m, k) => { const n = k in x ? x[k] : x.mods?.[k] ?? 0; return m[0] === "+" ? (n < 0 ? `${n}` : `+${n}`) : `${n}`; });
const num = (v, x) => (typeof v === "function" ? v(x) : v === "pb" ? x.pb : typeof v === "string" ? fill(v, x) : v || 0);
// Base classes and species: action, uses and recharge come from the hand-set table, unless the player edited the trait.
const precise = (t, m, x, res, used, opt = {}, lin = "") => {
  if (!m || t.manual) return t;
  const r = m.res && res[m.res], max = r ? r.max : Number(num(m.max, x)) || 0;
  const o = m.opts ? m.opts.find((p) => p[0] === opt[t.key]) || m.opts.find((p) => lin && (p[0].toLowerCase().includes(lin) || lin.includes(p[0].toLowerCase()))) : null;
  return { ...t, opts: m.opts, opt: o?.[0] || "", desc: o ? `${m.desc || t.desc}\n▸ ${o[0]}: ${o[1]}` : m.opts ? `${m.desc || t.desc}\n${m.opts.map((p) => `• ${p[0]}: ${p[1]}`).join("\n")}` : t.desc, action: m.a || "passive", max, reset: r ? (r.rest === "long" ? "long" : "short") : m.reset || "none", used: Math.min(max, r ? used[m.res] || 0 : t.used || 0), res: r ? m.res : undefined, cost: m.cost || 1, dice: m.dice ? num(m.dice, x) : undefined };
};

// Stored traits (extra.traits) plus anything new from class level or species that is not there yet.
export function traitsOf(ch, d, N = (n) => n[1] || n[0]) {
  const R = rulesOf(ch.extra?.ruleset), sp = R.SPECIE[ch.species], gone = new Set(ch.extra?.traits_gone || []);
  const res = Object.fromEntries(resourcesOf(d).map((r) => [r.k, r])), used = ch.extra?.res || {};
  const x = (cls) => ({ lvl: d.lvl, cl: d.parts.find((p) => p.id === cls)?.level || d.lvl, pb: d.pb, mods: d.mods });
  const packed = Array.isArray(sp?.traits) ? sp.traits : null;
  const metaOf = (t) => { const [kind, a, ...rest] = String(t.key || "").split(":"); return kind === "sp" && packed ? [packed.find((s) => s.t === rest.join(":")), x()] : kind === "cl" ? [CLASS_TRAITS[`${a}:${rest.join(":")}`] || INV_TRAITS[`${a}:${rest.join(":")}`] || CLASS_TRAITS[`${a}:${clean(rest.join(":"))}`], x(a)] : kind === "sp" ? [SPECIES_TRAITS[a]?.find((s) => s.t === rest.join(":")), x()] : [null, x()]; };
  const tag = sp ? N(sp.n) : "", known = packed || SPECIES_TRAITS[ch.species];
  const gen = [
    ...(known ? known.filter((s) => !s.min || d.lvl >= s.min).map((s) => ({ id: `sp:${ch.species}:${s.t}`, key: `sp:${ch.species}:${s.t}`, source: "species", tag, title: s.t, desc: s.desc, action: "passive", max: 0, used: 0, reset: "none" }))
      : speciesTraits(sp).map((t) => make(`sp:${ch.species}:${t.title}`, "species", tag, t.title, t.desc))),
    ...d.features.filter((f) => f.key && !SKIP.includes(f.key) && !(clean(f.key) !== f.key && CLASS_TRAITS[`${f.cls}:${clean(f.key)}`]?.res)).map((f) => make(`cl:${f.cls}:${f.key}`, "class", `${N((R.CLASS[f.cls] || { n: [f.cls, f.cls] }).n)} ${f.level}`, Array.isArray(f.name) ? N(f.name) : String(f.name || f.key), String(featureDesc(f.cls, f.key) || (Array.isArray(f.text) ? N(f.text) : f.text) || ""))),
  ].filter((t, i, a) => a.findIndex((o) => o.key === t.key) === i);
  const live = new Set(gen.map((t) => t.key)), stored = (Array.isArray(ch.extra?.traits) ? ch.extra.traits : []).filter((t) => t && typeof t === "object" && t.id).map((t) => ({ ...t, key: t.key || t.id, title: String(t.title || "—"), desc: String(t.desc || ""), max: Number(t.max) || 0, used: Number(t.used) || 0 })).filter((t) => t.source === "custom" || t.manual || live.has(t.key)), have = new Set(stored.map((t) => t.key));
  return [...stored, ...gen.filter((t) => !have.has(t.key) && !gone.has(t.key))].map((t) => precise(t, ...metaOf(t), res, used, ch.extra?.trait_opt || {}, String(ch.lineage || "").toLowerCase()));
}
// Charges back after a rest: short rest -> "short"; long rest -> short, long and daily.
export const restTraits = (ch, d, long) => traitsOf(ch, d).map((t) => ((long ? ["short", "long", "daily"] : ["short"]).includes(t.reset) ? { ...t, used: 0 } : t));

export function Traits({ ch, d, save, say, announce, compact, gate }) {
  const { L, N } = useL();
  const [edit, setEdit] = useState(null);
  const list = traitsOf(ch, d, N);
  const put = (traits, more = {}) => save && save({ extra: { ...ch.extra, traits, ...more } });
  const patch = (id, p) => { const t = list.find((o) => o.id === id); return t?.res && "used" in p ? save && save({ extra: { ...ch.extra, res: { ...(ch.extra?.res || {}), [t.res]: p.used } } }) : put(list.map((o) => (o.id === id ? { ...o, ...p } : o))); };
  const use = async (t) => {
    if (gate && !gate(t.action)) return;
    const cost = t.cost || 1, m = t.dice ? [String(t.dice)] : t.desc.match(DICE), r = m ? await roll3d(m[0].replace(/\s/g, "")) : null;
    if (m && !r) return;
    if (t.max > 0) patch(t.id, { used: Math.min(t.max, t.used + cost) });
    const left = t.max > 0 ? ` (${t.max - t.used - cost}/${t.max})` : "";
    if (r && say) say(`${t.title}${left}${t.desc ? ` — ${t.desc.slice(0, 220)}` : ""}`, r);
    else if (announce) announce(`${L("uses", "usa")} ${t.title}${left}${r ? ` · ${m[0]} = ${r.total}` : ""}${t.desc ? ` — ${t.desc.slice(0, 280)}` : ""}`);
    toast.success(`${t.title}${r ? `: ${r.total}` : ""}${left}`, { description: t.desc.slice(0, 200) });
  };
  const move = (i, by) => { const j = i + by, a = [...list]; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; put(a); };
  const saveEdit = () => { const t = { ...edit, manual: true, title: edit.title.trim() || "—", max: Math.max(0, Math.min(20, Number(edit.max) || 0)) }; t.used = Math.min(t.used || 0, t.max); put(list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t]); setEdit(null); };
  const card = (t) => { const i = list.indexOf(t), spent = t.max > 0 && t.max - t.used < (t.cost || 1), passive = t.action === "passive"; return (
    <li key={t.id} className="rounded-md border bg-background/40 px-2 py-1.5" data-testid={`trait-${i}`} data-source={t.source}>
      <div className="flex items-center justify-between gap-2">
        <details className="min-w-0 flex-1"><summary className="cursor-pointer list-none hover:text-amber-200"><span className="font-medium">{t.title}{t.opt ? ` (${t.opt})` : ""}</span> <span className="ml-1 text-[10px] text-muted-foreground">{t.tag}</span>
          <span className={`ml-2 rounded px-1 text-[10px] ${passive ? "bg-slate-700 text-slate-300" : "bg-amber-500/20 text-amber-200"}`} data-testid={`trait-action-${i}`}>{L(...ACTIONS[t.action] || ACTIONS.special)}</span></summary>
          {t.opts && save && <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">{L("Chosen option", "Opzione scelta")}<select className="sel h-7 w-48" value={t.opt} onChange={(e) => save({ extra: { ...ch.extra, trait_opt: { ...(ch.extra?.trait_opt || {}), [t.key]: e.target.value } } })} data-testid={`trait-opt-${i}`}><option value="">—</option>{t.opts.map((o) => <option key={o[0]} value={o[0]}>{o[0]}</option>)}</select></label>}
          {t.desc && <p className="mt-1 whitespace-pre-wrap border-l border-amber-500/40 pl-2 text-xs leading-relaxed text-muted-foreground">{t.desc}</p>}
          {save && !compact && <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-muted-foreground"><button className="underline" onClick={() => setEdit({ ...t })} data-testid={`trait-edit-${i}`}>{L("Edit", "Modifica")}</button><button className="underline" onClick={() => move(i, -1)}>↑</button><button className="underline" onClick={() => move(i, 1)}>↓</button>{t.max > 0 && <button className="underline" onClick={() => patch(t.id, { used: 0 })} data-testid={`trait-reset-${i}`}>{L("Recharge", "Ricarica")}</button>}<button className="underline hover:text-red-300" onClick={() => put(list.filter((x) => x.id !== t.id), { traits_gone: [...(ch.extra?.traits_gone || []), t.key].slice(-200) })} data-testid={`trait-delete-${i}`}>{L("Delete", "Elimina")}</button></div>}
        </details>
        {t.max > 0 && <div className="flex shrink-0 items-center gap-1" data-testid={`trait-pips-${i}`} title={`${t.max - t.used}/${t.max} · ${L(...(RESETS[t.reset] || RESETS.none))}`}>{t.max <= 6 ? Array.from({ length: t.max }, (_, k) => <button key={k} disabled={!save} aria-label="charge" onClick={() => patch(t.id, { used: k < t.max - t.used ? t.max - k - 1 : t.max - k })} className={`h-3.5 w-3.5 rounded-full border border-amber-400 ${k < t.max - t.used ? "bg-amber-400" : ""}`} />) : <span className="font-mono text-xs">{t.max - t.used}/{t.max}</span>}</div>}
        {!passive && <button className={`chip shrink-0 normal-case ${spent ? "opacity-50" : "chip-on"}`} disabled={!save || spent} onClick={() => use(t)} data-testid={`trait-use-${i}`}>{spent ? L("Expended", "Esaurito") : t.dice || DICE.test(t.desc) ? L("Use & roll", "Usa e tira") : L("Use", "Usa")}</button>}
      </div>
    </li>); };
  const section = (src, title) => { const rows = list.filter((t) => t.source === src); return rows.length > 0 && <div data-testid={`traits-${src}`}><div className="eyebrow mb-1 mt-2 text-amber-400/90">{title}</div><ul className="space-y-1 text-sm">{rows.map(card)}</ul></div>; };
  return (
    <div data-testid="traits">
      {section("class", L("Class features", "Tratti di classe"))}
      {section("species", L("Species traits", "Tratti di specie"))}
      {section("custom", L("Other traits", "Altri tratti"))}
      {save && !compact && <button className="chip mt-2 normal-case hover:text-amber-300" onClick={() => setEdit({ id: `c${Date.now()}`, key: `custom:${Date.now()}`, source: "custom", tag: "", title: "", desc: "", action: "action", max: 0, used: 0, reset: "none" })} data-testid="trait-add">+ {L("Add trait", "Aggiungi tratto")}</button>}
      {edit && <div className="mt-2 space-y-2 rounded-md border border-amber-500/40 p-3" data-testid="trait-editor">
        <Input value={edit.title} maxLength={80} placeholder={L("Title", "Titolo")} onChange={(e) => setEdit({ ...edit, title: e.target.value })} data-testid="trait-edit-title" />
        <textarea rows={3} maxLength={3000} className="w-full rounded-md border bg-background/60 p-2 text-sm" placeholder={L("Description", "Descrizione")} value={edit.desc} onChange={(e) => setEdit({ ...edit, desc: e.target.value })} data-testid="trait-edit-desc" />
        <div className="grid grid-cols-3 gap-2 text-xs"><select className="sel h-8" value={edit.action} onChange={(e) => setEdit({ ...edit, action: e.target.value })} data-testid="trait-edit-action">{Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{L(...v)}</option>)}</select>
          <Input type="number" min={0} max={20} className="h-8" value={edit.max} onChange={(e) => setEdit({ ...edit, max: e.target.value })} title={L("Uses (0 = unlimited)", "Usi (0 = illimitati)")} data-testid="trait-edit-max" />
          <select className="sel h-8" value={edit.reset} onChange={(e) => setEdit({ ...edit, reset: e.target.value })} data-testid="trait-edit-reset">{Object.entries(RESETS).map(([k, v]) => <option key={k} value={k}>{L(...v)}</option>)}</select></div>
        <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>{L("Cancel", "Annulla")}</Button><Button size="sm" onClick={saveEdit} data-testid="trait-edit-save">{L("Save", "Salva")}</Button></div>
      </div>}
      {!compact && <p className="mt-2 text-[11px] text-muted-foreground">{L("Base classes and species come with action, uses and recharge already set; for imported manuals they are guessed from the text (fix them with Edit). Traits tied to a class resource share its counter.", "Classi e specie base hanno già azione, usi e ricarica impostati; per i manuali importati sono dedotti dal testo (correggili con Modifica). I tratti legati a una risorsa di classe ne condividono il contatore.")}</p>}
    </div>
  );
}
