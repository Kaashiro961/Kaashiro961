import { AlertTriangle } from "lucide-react";
import { ABIL, CLASS } from "@/data/rules";
import { multiclassIssues } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";

export function MulticlassWarn({ ids, scores }) {
  const { L, N } = useL();
  const issues = multiclassIssues(ids, scores);
  if (!issues.length) return null;
  return (
    <ul className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-200" data-testid="multiclass-warning">
      {issues.map((i) => <li key={i.id} className="flex items-start gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span><b>{N(CLASS[i.id].n)}</b>: {L("needs 13+ in", "richiede 13+ in")} {i.prim.map((a) => `${N(ABIL[a])} (${scores[a]})`).join(i.any ? L(" or ", " o ") : L(" and ", " e "))}</span></li>)}
      <li className="text-amber-200/70">{L("Just a warning: you can save anyway.", "È solo un avviso: puoi salvare comunque.")}</li>
    </ul>
  );
}
