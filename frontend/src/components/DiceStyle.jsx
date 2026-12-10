import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Crown, Dices } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Modal } from "@/components/common";
import { DICE_COLORS, DICE_THEMES, diceStyle, roll3d, setDiceStyle, setDicePro } from "@/lib/dice3d";
import { CURSOR_COLORS, CURSOR_SHAPES, applyCursor, cursorCss, cursorStyle, setCursorStyle } from "@/lib/cursor";
import { useL } from "@/lib/i18n";

const Dots = ({ colors, value, onPick, pre, disabled }) => <div className="flex flex-wrap items-center gap-2">
  {colors.map((c) => <button key={c} disabled={disabled} onClick={() => onPick(c)} aria-label={c} data-testid={`${pre}-${c}`} className={`h-9 w-9 rounded-full border-2 sm:h-7 sm:w-7 ${value === c ? "border-amber-300" : "border-transparent"}`} style={{ background: c }} />)}
  <input type="color" disabled={disabled} value={value} onChange={(e) => onPick(e.target.value)} className="h-9 w-12 rounded border bg-transparent sm:h-7 sm:w-10" data-testid={`${pre}-custom`} />
</div>;

// Dice and mouse pointer customisation: a Pro feature (free plan keeps the classic amber dice and the standard pointer).
export function DiceStyle({ pro }) {
  const { L } = useL();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(diceStyle);
  const [c, setC] = useState(cursorStyle);
  useEffect(() => { setDicePro(!!pro); setS(diceStyle()); applyCursor(!!pro); }, [pro]);
  const set = (patch) => { setDiceStyle(patch); setS(diceStyle()); };
  const cur = (patch) => { setCursorStyle(patch); setC(cursorStyle()); applyCursor(true); };
  const lock = !pro;
  const fg = s.fg || "#ffffff";
  return (
    <>
      <button onClick={() => setOpen(true)} title={L("Dice and pointer style", "Stile di dadi e puntatore")} aria-label="dice style" data-testid="dice-style-open" className="rounded-full border p-1.5 text-muted-foreground transition-colors hover:border-amber-500/50 hover:text-amber-300"><Dices className="h-4 w-4" /></button>
      <Modal open={open} onClose={() => setOpen(false)} title={L("Dice and pointer", "Dadi e puntatore")} testid="dice-style-dialog">
        <label className="flex items-center justify-between text-sm">{L("3D dice", "Dadi 3D")}<Switch checked={s.on} onCheckedChange={(on) => set({ on })} data-testid="dice-3d-switch" /></label>
        {lock && <p className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-100" data-testid="style-locked"><Crown className="h-4 w-4 shrink-0 text-amber-300" /><span>{L("Custom dice and pointer are part of Pro.", "Dadi e puntatore personalizzati fanno parte del Pro.")} <Link to="/plan" className="underline" data-testid="style-plan-link">{L("See plans", "Vedi i piani")}</Link></span></p>}
        <div className={`space-y-4 [&_.chip]:min-h-9 [&_.chip]:px-3 sm:[&_.chip]:min-h-0 ${lock ? "pointer-events-none opacity-40" : ""}`} data-testid="style-options">
          <div className="eyebrow text-amber-300">{L("Dice", "Dadi")}</div>
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center font-display text-xl" style={{ background: s.color, color: fg, clipPath: "polygon(50% 0, 100% 27%, 100% 73%, 50% 100%, 0 73%, 0 27%)", WebkitTextStroke: s.outline ? "1px #000" : undefined }} data-testid="dice-preview">20</div>
            <p className="text-xs text-muted-foreground">{L("At the table everyone sees your rolls with your dice.", "Al tavolo tutti vedono i tuoi tiri con i tuoi dadi.")}</p>
          </div>
          <div><div className="eyebrow mb-2">{L("Material", "Materiale")}</div>
            <div className="flex flex-wrap gap-2">{DICE_THEMES.map(([k, en, it]) => <button key={k} onClick={() => set({ theme: k })} data-testid={`dice-theme-${k}`} className={`chip normal-case ${s.theme === k ? "chip-on" : ""}`}>{L(en, it)}</button>)}</div></div>
          <div><div className="eyebrow mb-2">{L("Dice colour", "Colore dei dadi")}</div><Dots colors={DICE_COLORS} value={s.color} onPick={(color) => set({ color })} pre="dice-color" /></div>
          <div><div className="eyebrow mb-2">{L("Number colour", "Colore dei numeri")}</div>
            <div className="flex flex-wrap items-center gap-3"><Dots colors={["#ffffff", "#111827", "#fde68a", "#f87171"]} value={fg} onPick={(v) => set({ fg: v })} pre="dice-fg" />
              <button className="chip normal-case" onClick={() => set({ fg: "" })} data-testid="dice-fg-auto">{L("Automatic", "Automatico")}</button>
              <label className="flex items-center gap-2 text-xs">{L("Black outline", "Bordo nero")}<Switch checked={!!s.outline} onCheckedChange={(outline) => set({ outline })} data-testid="dice-outline" /></label></div></div>
          <div><div className="eyebrow mb-2">{L("Size and throw", "Grandezza e lancio")}</div>
            <div className="flex flex-wrap gap-2">{[["s", L("Small", "Piccoli")], ["m", L("Medium", "Medi")], ["l", L("Large", "Grandi")]].map(([k, l]) => <button key={k} onClick={() => set({ size: k })} data-testid={`dice-size-${k}`} className={`chip normal-case ${(s.size || "m") === k ? "chip-on" : ""}`}>{l}</button>)}
              <label className="ml-2 flex items-center gap-2 text-xs">{L("Sound", "Suono")}<Switch checked={!!s.sound} onCheckedChange={(sound) => set({ sound })} data-testid="dice-sound" /></label></div>
            <p className="mt-1 text-[11px] text-muted-foreground">{L("Size and sound apply after reloading the page.", "Grandezza e suono valgono dopo aver ricaricato la pagina.")}</p></div>
          <div className="flex justify-end"><Button variant="secondary" className="min-h-10 w-full sm:w-auto" disabled={!s.on} data-testid="dice-style-test" onClick={() => { setOpen(false); roll3d("1d20+2d6").then((r) => toast(`${L("Test roll", "Tiro di prova")}: ${r.total}`, { description: r.detail })); }}>{L("Try the dice", "Prova i dadi")}</Button></div>
          <div className="eyebrow border-t pt-4 text-amber-300">{L("Mouse pointer", "Puntatore del mouse")}</div>
          <div className="flex flex-wrap gap-2">{CURSOR_SHAPES.map(([k, en, it]) => <button key={k} onClick={() => cur({ shape: k })} data-testid={`cursor-shape-${k}`} className={`chip normal-case ${c.shape === k ? "chip-on" : ""}`} style={{ cursor: cursorCss({ ...c, shape: k })[1] }}>{L(en, it)}</button>)}</div>
          <Dots colors={CURSOR_COLORS} value={c.color} onPick={(color) => cur({ color })} pre="cursor-color" disabled={c.shape === "system"} />
          <label className="flex items-center justify-between text-sm">{L("White halo over clickable things", "Alone bianco sulle cose cliccabili")}<Switch checked={c.halo} onCheckedChange={(halo) => cur({ halo })} data-testid="cursor-halo" /></label>
        </div>
      </Modal>
    </>
  );
}
