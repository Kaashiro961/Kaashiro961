import { useEffect, useRef, useState } from "react";
import { FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/common";
import { registerDicePicker, setPickRolls } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

// Asks the result of every die when a test character rolls (mounted once in the app shell).
export function DicePicker() {
  const { L } = useL();
  const [ask, setAsk] = useState(null);
  const [vals, setVals] = useState([]);
  const done = useRef(null);
  useEffect(() => {
    registerDicePicker((expr, sides) => new Promise((res) => { done.current = res; setVals(sides.map(() => "")); setAsk({ expr, sides }); }));
    return () => registerDicePicker(null);
  }, []);
  const close = (out) => { done.current?.(out); done.current = null; setAsk(null); };
  const ok = ask && vals.every((v, i) => Number(v) >= 1 && Number(v) <= ask.sides[i]);
  return (
    <Modal open={!!ask} onClose={() => close(null)} title={L("Test character: choose the dice", "Personaggio di prova: scegli i dadi")} testid="dice-picker">
      {ask && <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">{L("Type the result of each die for", "Scrivi il risultato di ogni dado per")} <b className="font-mono text-amber-200">{ask.expr}</b>.</p>
        <div className="flex flex-wrap gap-2">{ask.sides.map((n, i) => (
          <label key={i} className="flex flex-col items-center gap-1 text-xs text-muted-foreground">d{n}
            <Input autoFocus={i === 0} type="number" min={1} max={n} className="h-10 w-16 text-center font-mono" value={vals[i]} onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))} onKeyDown={(e) => { if (e.key === "Enter" && ok) close(vals); }} data-testid={`dice-picker-${i}`} />
            <button type="button" className="text-[10px] hover:text-amber-300" onClick={() => setVals((v) => v.map((x, j) => (j === i ? String(n) : x)))} data-testid={`dice-picker-max-${i}`}>max</button>
          </label>))}</div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => close(null)} data-testid="dice-picker-cancel">{L("Cancel", "Annulla")}</Button><Button disabled={!ok} onClick={() => close(vals)} data-testid="dice-picker-ok">{L("Use these results", "Usa questi risultati")}</Button></div>
      </div>}
    </Modal>
  );
}

// While mounted with on=true, every roll asks for the results instead of rolling.
export function usePickRolls(key, on) {
  useEffect(() => { setPickRolls(key, !!on); return () => setPickRolls(key, false); }, [key, on]);
}

export const TestBadge = ({ className = "" }) => {
  const { L } = useL();
  return <span className={`inline-flex items-center gap-1 rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-fuchsia-200 ${className}`} title={L("Test character: you choose the dice results", "Personaggio di prova: scegli tu i risultati dei dadi")} data-testid="test-char-badge"><FlaskConical className="h-3 w-3" />{L("Test", "Prova")}</span>;
};
