import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { featureDesc } from "@/data/features";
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

// Stored traits (extra.traits) plus anything new from class level or species that is not there yet.
export function traitsOf(ch, d, N = (n) => n[1] || n[0]) {
  const sp = rulesOf(ch.extra?.ruleset).SPECIE[ch.species], stored = ch.extra?.traits || [], gone = new Set(ch.extra?.traits_gone || []), have = new Set(stored.map((t) => t.key));
  const gen = [
    ...speciesTraits(sp).map((t) => make(`sp:${ch.species}:${t.title}`, "species", sp ? N(sp.n) : "", t.title, t.desc)),
    ...d.features.filter((f) => !SKIP.includes(f.key)).map((f) => make(`cl:${f.cls}:${f.key}`, "class", `${d.parts.find((p) => p.id === f.cls) ? N((rulesOf(ch.extra?.ruleset).CLASS[f.cls] || { n: [f.cls, f.cls] }).n) : f.cls} ${f.level}`, f.name, featureDesc(f.cls, f.key) || f.text || "")),
  ];
  return [...stored, ...gen.filter((t) => !have.has(t.key) && !gone.has(t.key))];
}
// Charges back after a rest: short rest -> "short"; long rest -> short, long and daily.
export const restTraits = (ch, d, long) => traitsOf(ch, d).map((t) => ((long ? ["short", "long", "daily"] : ["short"]).includes(t.reset) ? { ...t, used: 0 } : t));

export function Traits({ ch, d, save, say, announce, compact }) {
  const { L, N } = useL();
  const [edit, setEdit] = useState(null);
  const list = traitsOf(ch, d, N);
  const put = (traits, more = {}) => save && save({ extra: { ...ch.extra, traits, ...more } });
  const patch = (id, p) => put(list.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const use = async (t) => {
    const m = t.desc.match(DICE), r = m ? await roll3d(m[0].replace(/\s/g, "")) : null;
    if (m && !r) return;
    if (t.max > 0) patch(t.id, { used: Math.min(t.max, t.used + 1) });
    const left = t.max > 0 ? ` (${t.max - t.used - 1}/${t.max})` : "";
    if (r && say) say(`${t.title}${left}${t.desc ? ` — ${t.desc.slice(0, 220)}` : ""}`, r);
    else if (announce) announce(`${L("uses", "usa")} ${t.title}${left}${r ? ` · ${m[0]} = ${r.total}` : ""}${t.desc ? ` — ${t.desc.slice(0, 280)}` : ""}`);
    toast.success(`${t.title}${r ? `: ${r.total}` : ""}${left}`, { description: t.desc.slice(0, 200) });
  };
  const move = (i, by) => { const j = i + by, a = [...list]; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; put(a); };
  const saveEdit = () => { const t = { ...edit, title: edit.title.trim() || "—", max: Math.max(0, Math.min(20, Number(edit.max) || 0)) }; t.used = Math.min(t.used || 0, t.max); put(list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t]); setEdit(null); };
  const card = (t) => { const i = list.indexOf(t), spent = t.max > 0 && t.used >= t.max, passive = t.action === "passive"; return (
    <li key={t.id} className="rounded-md border bg-background/40 px-2 py-1.5" data-testid={`trait-${i}`} data-source={t.source}>
      <div className="flex items-center justify-between gap-2">
        <details className="min-w-0 flex-1"><summary className="cursor-pointer list-none hover:text-amber-200"><span className="font-medium">{t.title}</span> <span className="ml-1 text-[10px] text-muted-foreground">{t.tag}</span>
          <span className={`ml-2 rounded px-1 text-[10px] ${passive ? "bg-slate-700 text-slate-300" : "bg-amber-500/20 text-amber-200"}`} data-testid={`trait-action-${i}`}>{L(...ACTIONS[t.action] || ACTIONS.special)}</span></summary>
          {t.desc && <p className="mt-1 whitespace-pre-wrap border-l border-amber-500/40 pl-2 text-xs leading-relaxed text-muted-foreground">{t.desc}</p>}
          {save && !compact && <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-muted-foreground"><button className="underline" onClick={() => setEdit({ ...t })} data-testid={`trait-edit-${i}`}>{L("Edit", "Modifica")}</button><button className="underline" onClick={() => move(i, -1)}>↑</button><button className="underline" onClick={() => move(i, 1)}>↓</button>{t.max > 0 && <button className="underline" onClick={() => patch(t.id, { used: 0 })} data-testid={`trait-reset-${i}`}>{L("Recharge", "Ricarica")}</button>}<button className="underline hover:text-red-300" onClick={() => put(list.filter((x) => x.id !== t.id), { traits_gone: [...(ch.extra?.traits_gone || []), t.key].slice(-200) })} data-testid={`trait-delete-${i}`}>{L("Delete", "Elimina")}</button></div>}
        </details>
        {t.max > 0 && <div className="flex shrink-0 items-center gap-1" data-testid={`trait-pips-${i}`} title={`${t.max - t.used}/${t.max} · ${L(...RESETS[t.reset])}`}>{t.max <= 6 ? Array.from({ length: t.max }, (_, k) => <button key={k} disabled={!save} aria-label="charge" onClick={() => patch(t.id, { used: k < t.max - t.used ? t.max - k - 1 : t.max - k })} className={`h-3.5 w-3.5 rounded-full border border-amber-400 ${k < t.max - t.used ? "bg-amber-400" : ""}`} />) : <span className="font-mono text-xs">{t.max - t.used}/{t.max}</span>}</div>}
        {!passive && <button className={`chip shrink-0 normal-case ${spent ? "opacity-50" : "chip-on"}`} disabled={!save || spent} onClick={() => use(t)} data-testid={`trait-use-${i}`}>{spent ? L("Expended", "Esaurito") : DICE.test(t.desc) ? L("Use & roll", "Usa e tira") : L("Use", "Usa")}</button>}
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
      {!compact && <p className="mt-2 text-[11px] text-muted-foreground">{L("Uses and recharge are guessed from the text: correct them with Edit. Short and long rests recharge the matching traits.", "Usi e ricarica sono dedotti dal testo: correggili con Modifica. I riposi brevi e lunghi ricaricano i tratti corrispondenti.")}</p>}
    </div>
  );
}
