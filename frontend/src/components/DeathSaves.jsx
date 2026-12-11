import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { roll3d } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

// At 0 HP: d20, 10+ success, below failure; 1 = two failures, 20 = two successes. Three of a kind decide.
export function DeathSaves({ ch, hp, save, say, notify, turn }) {
  const { L } = useL();
  const dz = ch.extra?.death || {}, s = Math.min(3, dz.s || 0), f = Math.min(3, dz.f || 0);
  const set = (death) => save && save({ extra: { ...ch.extra, death } });
  useEffect(() => { if (hp > 0 && (s || f) && save) save({ extra: { ...ch.extra, death: null } }); }, [hp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hp > 0) return null;
  const over = s >= 3 || f >= 3;
  const roll = async () => {
    const r = await roll3d("1d20");
    if (!r) return;
    const n = r.total, ok = n >= 10, w = n === 1 || n === 20 ? 2 : 1;
    const next = ok ? { s: Math.min(3, s + w), f } : { s, f: Math.min(3, f + w) };
    if (next.s >= 3) next.h = 1 + Math.floor(Math.random() * 4);
    const verdict = n === 20 ? L("critical success: 2 successes", "successo critico: 2 successi") : n === 1 ? L("critical failure: 2 failures", "fallimento critico: 2 fallimenti") : ok ? L("success", "successo") : L("failure", "fallimento");
    say?.(`${L("Death save", "Tiro salvezza contro morte")} · ${verdict}${next.s >= 3 ? ` · ${L("stable", "stabile")}` : next.f >= 3 ? ` · ${L("dead", "morto")}` : ""}`, r);
    set(next);
    turn?.done();
  };
  const Pips = ({ n, color, id }) => <div className="flex gap-1.5" data-testid={`death-${id}`} data-count={n}>{[0, 1, 2].map((i) => <button key={i} type="button" disabled={!save} aria-label={id} onClick={() => set(id === "success" ? { s: i < n ? i : i + 1, f } : { s, f: i < n ? i : i + 1 })} className="h-5 w-5 rounded-full border-2 transition-colors" style={{ borderColor: color, background: i < n ? color : "transparent" }} data-testid={`death-${id}-${i}`} />)}</div>;
  return (
    <div className="space-y-2 rounded-md border border-red-500/50 bg-red-500/5 p-3" data-testid="death-saves">
      <div className="eyebrow text-red-300">{L("At 0 hit points: death saves", "A 0 punti ferita: tiri salvezza contro morte")}</div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        <span className="flex items-center gap-2">{L("Successes", "Successi")}<Pips n={s} color="#10b981" id="success" /></span>
        <span className="flex items-center gap-2">{L("Failures", "Fallimenti")}<Pips n={f} color="#ef4444" id="failure" /></span>
      </div>
      {s >= 3 && f < 3 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/5 p-2 text-xs" data-testid="death-recover-box">
        <span>{dz.left != null ? `${L("Recovers 1 HP in", "Si riprende con 1 PF tra")} ${Math.floor(dz.left / 60)} h ${dz.left % 60} min` : <>{L("Recovers 1 HP after", "Si riprende con 1 PF dopo")} {dz.h ? `${dz.h} ${L(dz.h > 1 ? "hours" : "hour", dz.h > 1 ? "ore" : "ora")}` : L("1d4 hours", "1d4 ore")}</>}</span>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={!save} data-testid="death-recover" onClick={() => { save({ hp_current: 1, extra: { ...ch.extra, death: null } }); notify?.(`${ch.name} ${L("comes round with 1 HP", "riprende conoscenza con 1 PF")}${dz.h ? ` (${L("after", "dopo")} ${dz.h} ${L("h", "h")})` : ""}`); }}>{L("Time has passed: back to 1 HP", "Tempo trascorso: torna a 1 PF")}</Button>
      </div>}
      {over ? <p className="text-sm font-semibold" style={{ color: s >= 3 ? "#6ee7b7" : "#fca5a5" }} data-testid="death-result">{s >= 3 ? L("Stable: unconscious but out of danger.", "Stabile: privo di sensi ma fuori pericolo.") : L("Dead.", "Morto.")}</p>
        : <Button size="sm" disabled={!save || !!turn?.block} title={turn?.block || ""} onClick={roll} data-testid="death-roll">{L("Roll death save", "Tira il tiro salvezza contro morte")}</Button>}
      {!over && turn?.block && <p className="text-xs text-amber-200" data-testid="death-wait">{turn.block}</p>}
      <p className="text-[11px] text-muted-foreground">{L("10 or more is a success, less a failure; 1 counts as two failures, 20 as two successes. Healing clears them.", "10 o più è un successo, meno un fallimento; l'1 vale due fallimenti, il 20 due successi. Una cura li azzera.")}</p>
    </div>
  );
}
