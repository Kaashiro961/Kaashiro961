import { Input } from "@/components/ui/input";
import { martialDie, resourcesOf } from "@/data/features";
import { useL } from "@/lib/i18n";

const REST = { short: ["short or long rest", "riposo breve o lungo"], short1: ["short rest +1, long rest all", "riposo breve +1, lungo tutti"], long: ["long rest", "riposo lungo"] };

// Per-rest class resources (Rage, Focus Points, Channel Divinity…): `extra.res[key]` = uses spent.
export function ClassResources({ ch, d, save, compact }) {
  const { L, N } = useL();
  const list = resourcesOf(d), used = ch.extra?.res || {};
  const monk = d.parts.find((p) => p.id === "monk");
  if (!list.length && !monk) return null;
  const set = (k, max, v) => save && save({ extra: { ...ch.extra, res: { ...used, [k]: Math.max(0, Math.min(max, v)) } } });
  return (
    <section className={compact ? "rounded-md border border-amber-500/30 p-2" : "panel p-5"} data-testid="class-resources">
      <h3 className="eyebrow mb-2 text-amber-300">{L("Class resources", "Risorse di classe")}</h3>
      <ul className="space-y-2">{list.map((r) => { const u = Math.min(r.max, used[r.k] || 0), left = r.max - u; return (
        <li key={r.k} data-testid={`res-${r.k}`}>
          <div className="flex items-center justify-between gap-2 text-sm"><span>{N(r.n)}</span><span className="font-mono text-xs text-muted-foreground" data-testid={`res-left-${r.k}`}>{left}/{r.max}</span></div>
          {r.max <= 10 && !compact ? <div className="mt-1 flex flex-wrap gap-1">{Array.from({ length: r.max }, (_, i) => <button key={i} disabled={!save} onClick={() => set(r.k, r.max, i < u ? i : i + 1)} aria-label={N(r.n)} data-testid={`res-pip-${r.k}-${i}`} className={`h-5 w-5 rounded-full border transition-colors ${i < u ? "border-slate-600 bg-transparent" : "border-amber-300 bg-amber-500/70"}`} />)}</div>
            : <div className="mt-1 flex items-center gap-1.5"><button className="chip" disabled={!save || !left} onClick={() => set(r.k, r.max, u + 1)} data-testid={`res-spend-${r.k}`}>{L("Spend 1", "Usa 1")}</button><button className="chip" disabled={!save || !u} onClick={() => set(r.k, r.max, u - 1)} data-testid={`res-back-${r.k}`}>+1</button>
              {!compact && <Input type="number" className="h-7 w-20" disabled={!save} value={left} onChange={(e) => set(r.k, r.max, r.max - (Number(e.target.value) || 0))} data-testid={`res-input-${r.k}`} />}</div>}
          {!compact && <p className="mt-0.5 text-[11px] text-muted-foreground">{L(...REST[r.rest])}</p>}
        </li>); })}</ul>
      {monk && <p className="mt-2 text-xs text-muted-foreground" data-testid="monk-die">{L("Martial arts die", "Dado delle arti marziali")}: <b className="text-amber-200">d{martialDie(monk.level)}</b> · {L("Feature DC", "CD dei privilegi")} <b className="text-amber-200">{8 + d.pb + d.mods.wis}</b></p>}
    </section>
  );
}
