import { useState } from "react";
import { Button } from "@/components/ui/button";
import { makeMsg } from "@/components/vtt/VttPanels";
import { ABILITIES } from "@/data/rules";
import { fmt, mod } from "@/lib/charcalc";
import { roll3d } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

const clean = (s) => s.replace(/\*\*/g, "");
// Splits a block of monster text into named entries and finds what can be rolled.
export function parseActions(text) {
  if (!text) return [];
  const srd = /\n|Attack Roll:|Saving Throw:/.test(text) || /^[A-Z][^.;:]{1,60}\. [A-Z]/.test(text);
  const parts = srd ? text.split(/\n(?=[A-Z][^\n.:]{1,60}\. )/) : text.split(/;\s*/);
  return parts.map((raw) => raw.trim()).filter(Boolean).map((raw) => {
    const dot = raw.match(/^([^.:(]{2,60}?)(?: \([^)]*\))?\. /);
    if (!srd) {
      const hitM = raw.match(/ ([+-]\d+) \(/), saveM = raw.match(/TS (\w+) CD (\d+)/);
      return { name: raw.split(/ [+-]\d+ \(| \(|: /)[0].slice(0, 60), text: raw, hit: hitM ? Number(hitM[1]) : null, save: saveM ? [saveM[1], Number(saveM[2])] : null,
        dmg: [...raw.matchAll(/(\d+d\d+(?:[+-]\d+)?)(?: ([a-zà-ù]+))?/g)].map((m) => [m[1], m[2] || ""]) };
    }
    const hit = raw.match(/(?:Attack Roll|to hit)[:,]? ?([+-]\d+)|([+-]\d+) to hit/i);
    const dmg = [...raw.matchAll(/\((\d+d\d+(?: ?[+-] ?\d+)?)\) ?([A-Za-z]+)? ?(?:damage|danni)?/g)].map((m) => [m[1].replace(/ /g, ""), m[2] || ""]);
    const save = raw.match(/([A-Z][a-z]+) Saving Throw: DC (\d+)/);
    return { name: dot ? dot[1] : raw.split(/[.:]/)[0].slice(0, 40), text: clean(dot ? raw.slice(dot[0].length) : raw), hit: hit ? Number(hit[1] || hit[2]) : null, dmg, save: save ? [save[1], Number(save[2])] : null };
  });
}

export function MonsterSheet({ token, monster, update }) {
  const { L, N } = useL();
  const [mode, setMode] = useState("normal");
  if (!monster) return <p className="text-sm text-muted-foreground" data-testid="monster-sheet-empty">{token ? L("This token has no creature sheet in the compendium.", "Questo segnalino non ha una scheda creatura nel compendio.") : L("Select a monster token to see its attacks and reactions.", "Seleziona il segnalino di un mostro per vedere attacchi e reazioni.")}</p>;
  const say = (label, r) => r && update((p) => ({ chat: [...p.chat, makeMsg(`${token.name} · ${label}`, "", r)].slice(-200) }));
  const blocks = [["traits", L("Traits", "Tratti")], ["actions", L("Actions", "Azioni")], ["bonus", L("Bonus actions", "Azioni bonus")], ["reactions", L("Reactions", "Reazioni")], ["legendary", L("Legendary actions", "Azioni leggendarie")]];
  return (
    <div className="space-y-4" data-testid="monster-sheet">
      <div className="flex gap-3">
        {monster.image && <img src={monster.image} alt="" className="h-20 w-20 rounded-lg border object-cover" />}
        <div className="min-w-0"><div className="font-display text-lg text-amber-100" data-testid="monster-sheet-name">{token.name}</div><div className="eyebrow">{monster.sub}</div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs"><span className="chip">CA {monster.ac}</span><span className="chip">PF {token.hp}/{token.hp_max}</span>{monster.raw.speed && <span className="chip normal-case">{N(monster.raw.speed)}</span>}</div></div>
      </div>
      <div className="grid grid-cols-6 gap-1">{ABILITIES.map(([k, en, itn], i) => { const m = mod(monster.abilities[i]); return (
        <button key={k} className="rounded-md border bg-background/60 py-1 text-center transition-colors hover:border-amber-500/60" title={L("Roll check", "Tira la prova")} data-testid={`monster-ability-${k}`} onClick={async () => say(L(en, itn), await roll3d(`1d20${fmt(m)}`, mode))}>
          <div className="eyebrow">{L(en, itn).slice(0, 3)}</div><div className="font-mono text-sm text-amber-300">{fmt(m)}</div></button>); })}</div>
      <div className="flex gap-1">{[["normal", L("Normal", "Normale")], ["adv", L("Advantage", "Vantaggio")], ["dis", L("Disadvantage", "Svantaggio")]].map(([k, l]) => <button key={k} onClick={() => setMode(k)} data-testid={`monster-mode-${k}`} className={`chip flex-1 justify-center normal-case ${mode === k ? "chip-on" : ""}`}>{l}</button>)}</div>
      {blocks.map(([key, label]) => { const list = parseActions(N(monster.raw[key])); return list.length > 0 && (
        <div key={key} data-testid={`monster-${key}`}>
          <div className="eyebrow mb-1.5 text-amber-300/90">{label}</div>
          <ul className="space-y-2">{list.map((a, i) => (
            <li key={`${a.name}${i}`} className="rounded-md border bg-background/50 p-2 text-sm" data-testid={`monster-action-${key}-${i}`}>
              <div className="font-medium text-slate-100">{a.name}</div>
              <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{a.text}</p>
              {(a.hit !== null || a.dmg.length > 0 || a.save) && <div className="mt-1.5 flex flex-wrap gap-1.5">
                {a.hit !== null && <Button size="sm" className="h-7 px-2 text-xs" data-testid={`monster-hit-${key}-${i}`} onClick={async () => say(`${a.name} · ${L("attack", "attacco")}`, await roll3d(`1d20${fmt(a.hit)}`, mode))}>{L("Hit", "Colpire")} {fmt(a.hit)}</Button>}
                {a.dmg.map(([dice, type], j) => <Button key={j} size="sm" variant="outline" className="h-7 px-2 font-mono text-xs" data-testid={`monster-dmg-${key}-${i}-${j}`} onClick={async () => say(`${a.name} · ${L("damage", "danni")} ${type}`, await roll3d(dice))}>{dice} {type}</Button>)}
                {a.save && <span className="chip border-violet-400/50 text-violet-200" data-testid={`monster-save-${key}-${i}`}>{L("Save", "TS")} {a.save[0].slice(0, 3)} · CD {a.save[1]}</span>}
              </div>}
            </li>))}</ul>
        </div>); })}
    </div>
  );
}
