import { toast } from "sonner";
import { featureDesc } from "@/data/features";
import { rulesOf } from "@/data/investigator";
import { roll3d } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

const SKIP = ["ASI", "Subclass", "Subclass feature", "Epic Boon"];
const DICE = /\b(\d{1,2})d(\d{1,3})(\s*[+-]\s*\d+)?/;
// Species text -> single traits ("Name: what it does" or one sentence each).
export const speciesTraits = (sp) => String(sp?.desc || "").split(/(?<=[.;])\s+(?=[A-ZÀ-Ý])/).map((t) => t.trim()).filter((t) => t.length > 3).map((text) => { const i = text.indexOf(":"); return { name: i > 0 && i < 40 ? text.slice(0, i) : text.split(" ").slice(0, 4).join(" ").replace(/[.,;]$/, ""), text }; });

// Class features and species traits you can actually use: announce to the table, roll their dice, count the uses.
export function Traits({ ch, d, save, say, announce, compact }) {
  const { L, N } = useL();
  const sp = rulesOf(ch.extra?.ruleset).SPECIE[ch.species], used = ch.extra?.trait_used || {};
  const rows = [
    ...speciesTraits(sp).map((t) => ({ ...t, key: `sp:${t.name}`, tag: sp ? N(sp.n) : "" })),
    ...d.features.filter((f) => !SKIP.includes(f.key)).map((f) => ({ name: f.name, text: featureDesc(f.cls, f.key) || f.text || "", key: `cl:${f.cls}:${f.key}`, tag: `${L("lv", "liv")} ${f.level}` })),
  ];
  const use = async (t) => {
    const m = t.text.match(DICE), r = m ? await roll3d(m[0].replace(/\s/g, "")) : null;
    if (m && !r) return;
    if (save) save({ extra: { ...ch.extra, trait_used: { ...used, [t.key]: (used[t.key] || 0) + 1 } } });
    if (r && say) say(`${t.name}${t.text ? ` — ${t.text.slice(0, 240)}` : ""}`, r);
    else if (announce) announce(`${L("uses", "usa")} ${t.name}${r ? ` (${m[0]} = ${r.total})` : ""}${t.text ? ` — ${t.text.slice(0, 300)}` : ""}`);
    else toast.success(`${t.name}${r ? `: ${r.total}` : ""}`, { description: t.text.slice(0, 300) });
  };
  if (!rows.length) return null;
  return (
    <div data-testid="traits">
      <ul className="space-y-1 text-sm">{rows.map((t, i) => (
        <li key={t.key + i} className="rounded-md border bg-background/40 px-2 py-1" data-testid={`trait-${i}`}>
          <div className="flex items-center justify-between gap-2"><details className="min-w-0 flex-1"><summary className="cursor-pointer list-none truncate hover:text-amber-200">{t.name} <span className="ml-1 text-[10px] text-muted-foreground">{t.tag}</span></summary>{t.text && <p className="mt-1 border-l border-amber-500/40 pl-2 text-xs leading-relaxed text-muted-foreground">{t.text}</p>}</details>
            {used[t.key] > 0 && <button className="font-mono text-[10px] text-muted-foreground hover:text-red-300" title={L("Uses since the last long rest: click to remove one", "Usi dall'ultimo riposo lungo: clicca per toglierne uno")} disabled={!save} onClick={() => save({ extra: { ...ch.extra, trait_used: { ...used, [t.key]: used[t.key] - 1 } } })} data-testid={`trait-used-${i}`}>×{used[t.key]}</button>}
            <button className="chip chip-on shrink-0 normal-case" disabled={!save} onClick={() => use(t)} data-testid={`trait-use-${i}`}>{DICE.test(t.text) ? L("Use & roll", "Usa e tira") : L("Use", "Usa")}</button></div>
        </li>))}</ul>
      {!compact && <p className="mt-2 text-[11px] text-muted-foreground">{L("\"Use\" announces the trait, rolls its dice if it has any and counts the use; a long rest resets the counters.", "\"Usa\" annuncia il tratto, tira i suoi dadi se ne ha e conta l'uso; il riposo lungo azzera i contatori.")}</p>}
    </div>
  );
}
