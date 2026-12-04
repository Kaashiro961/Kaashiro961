import { useState } from "react";
import { Dices } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Modal } from "@/components/common";
import { DICE_COLORS, DICE_THEMES, diceStyle, roll3d, setDiceStyle } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

export function DiceStyle() {
  const { L } = useL();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(diceStyle);
  const set = (patch) => { setDiceStyle(patch); setS(diceStyle()); };
    return (
    <>
      <button onClick={() => setOpen(true)} title={L("Dice style", "Stile dei dadi")} aria-label="dice style" data-testid="dice-style-open" className="rounded-full border p-1.5 text-muted-foreground transition-colors hover:border-amber-500/50 hover:text-amber-300"><Dices className="h-4 w-4" /></button>
      <Modal open={open} onClose={() => setOpen(false)} title={L("Dice style", "Stile dei dadi")} testid="dice-style-dialog">
        <p className="text-xs text-muted-foreground">{L("At the table everyone sees your rolls with your dice.", "Al tavolo tutti vedono i tuoi tiri con i tuoi dadi.")}</p>
        <label className="flex items-center justify-between text-sm">{L("3D dice", "Dadi 3D")}<Switch checked={s.on} onCheckedChange={(on) => set({ on })} data-testid="dice-3d-switch" /></label>
        <div>
          <div className="eyebrow mb-2">{L("Material", "Materiale")}</div>
          <div className="flex flex-wrap gap-2">{DICE_THEMES.map(([k, en, it]) => <button key={k} onClick={() => set({ theme: k })} data-testid={`dice-theme-${k}`} className={`chip normal-case ${s.theme === k ? "chip-on" : ""}`}>{L(en, it)}</button>)}</div>
        </div>
        <div>
          <div className="eyebrow mb-2">{L("Colour", "Colore")}</div>
          <div className="flex flex-wrap items-center gap-2">
            {DICE_COLORS.map((c) => <button key={c} onClick={() => set({ color: c })} aria-label={c} data-testid={`dice-color-${c}`} className={`h-7 w-7 rounded-full border-2 ${s.color === c ? "border-amber-300" : "border-transparent"}`} style={{ background: c }} />)}
            <input type="color" value={s.color} onChange={(e) => set({ color: e.target.value })} className="h-7 w-10 cursor-pointer rounded border bg-transparent" data-testid="dice-color-custom" />
          </div>
        </div>
        <div className="flex justify-end"><Button variant="secondary" disabled={!s.on} data-testid="dice-style-test" onClick={() => { setOpen(false); roll3d("1d20+2d6").then((r) => toast(`${L("Test roll", "Tiro di prova")}: ${r.total}`, { description: r.detail })); }}>{L("Try it", "Prova")}</Button></div>
      </Modal>
    </>
  );
}
