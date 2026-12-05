import { useState } from "react";
import { Button } from "@/components/ui/button";
import { makeMsg } from "@/components/vtt/VttPanels";
import { ABILITIES } from "@/data/rules";
import { fmt, mod } from "@/lib/charcalc";
import { roll3d } from "@/lib/dice3d";
import { spellArea } from "@/lib/cast";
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

const areaSpell = (a) => {
  if (!spellArea({ desc: a.text })) return null;
  const within = a.text.match(/within (\d+) feet/i), self = /emanation|emanazione/i.test(a.text);
  return { id: a.name, n: [a.name, a.name], level: 0, monster: true, desc: a.text, range: self ? "Self" : within ? `${within[1]} feet` : "" };
};

export function MonsterSheet({ token, monster, update, tokens = [], onArea }) {
  const [target, setTarget] = useState("");
  const [last, setLast] = useState(null);
  const { L, N } = useL();
  const [mode, setMode] = useState("normal");
  if (!monster) return <p className="text-sm text-muted-foreground" data-testid="monster-sheet-empty">{token ? L("This token has no creature sheet in the compendium.", "Questo segnalino non ha una scheda creatura nel compendio.") : L("Select a monster token to see its attacks and reactions.", "Seleziona il segnalino di un mostro per vedere attacchi e reazioni.")}</p>;
  const say = (label, r) => r && update((p) => ({ chat: [...p.chat, makeMsg(`${token.name} · ${label}`, "", r)].slice(-200) }));
  const apply = (f) => {
    const n = Math.floor(last.total * Math.abs(f)) * Math.sign(f);
    update((p) => { const t = p.tokens.find((x) => x.id === target); if (!t) return {}; const hp = Math.max(0, Math.min(t.hp_max || t.hp - n, t.hp - n));
      return { tokens: p.tokens.map((x) => (x.id === target ? { ...x, hp } : x)), chat: [...p.chat, makeMsg("DM", `${t.name}: ${n >= 0 ? `-${n}` : `+${-n}`} ${L("HP", "PF")} (${hp}/${t.hp_max})${hp === 0 ? ` · ${L("down!", "a terra!")}` : ""}`)].slice(-200) }; });
  };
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
      {last && <div className="sticky top-0 z-10 space-y-2 rounded-md border border-red-400/50 bg-card p-2 text-sm shadow-lg" data-testid="damage-apply">
        <div className="flex items-center justify-between gap-2"><span className="truncate">{last.label}: <b className="font-mono text-red-300" data-testid="damage-total">{last.total}</b></span><button className="text-xs text-muted-foreground" onClick={() => setLast(null)} data-testid="damage-dismiss">✕</button></div>
        <select className="sel h-8" value={target} onChange={(e) => setTarget(e.target.value)} data-testid="damage-target"><option value="">{L("Choose the target…", "Scegli il bersaglio…")}</option>{tokens.filter((t) => t.id !== token.id).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.hp}/{t.hp_max})</option>)}</select>
        <div className="grid grid-cols-4 gap-1">{[["full", L("Apply", "Applica"), 1], ["half", L("Half", "Metà"), 0.5], ["double", L("Double", "Doppi"), 2], ["heal", L("Heal", "Cura"), -1]].map(([k, l, f]) => <Button key={k} size="sm" variant={k === "full" ? "default" : "outline"} className="h-7 px-1 text-xs" disabled={!target} data-testid={`damage-${k}`} onClick={() => apply(f)}>{l}</Button>)}</div>
      </div>}
      {blocks.map(([key, label]) => { const list = parseActions(N(monster.raw[key])); return list.length > 0 && (
        <div key={key} data-testid={`monster-${key}`}>
          <div className="eyebrow mb-1.5 text-amber-300/90">{label}</div>
          <ul className="space-y-2">{list.map((a, i) => (
            <li key={`${a.name}${i}`} className="rounded-md border bg-background/50 p-2 text-sm" data-testid={`monster-action-${key}-${i}`}>
              <div className="font-medium text-slate-100">{a.name}</div>
              <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{a.text}</p>
              {(a.hit !== null || a.dmg.length > 0 || a.save || areaSpell(a)) && <div className="mt-1.5 flex flex-wrap gap-1.5">
                {a.hit !== null && <Button size="sm" className="h-7 px-2 text-xs" data-testid={`monster-hit-${key}-${i}`} onClick={async () => say(`${a.name} · ${L("attack", "attacco")}`, await roll3d(`1d20${fmt(a.hit)}`, mode))}>{L("Hit", "Colpire")} {fmt(a.hit)}</Button>}
                {a.dmg.map(([dice, type], j) => <Button key={j} size="sm" variant="outline" className="h-7 px-2 font-mono text-xs" data-testid={`monster-dmg-${key}-${i}-${j}`} onClick={async () => { const r = await roll3d(dice); say(`${a.name} · ${L("damage", "danni")} ${type}`, r); if (r) setLast({ total: r.total, label: `${a.name} ${type}` }); }}>{dice} {type}</Button>)}
                {onArea && areaSpell(a) && <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" data-testid={`monster-area-${key}-${i}`} onClick={() => onArea(areaSpell(a))}>{L("Show area", "Mostra area")}</Button>}
                {a.save && <span className="chip border-violet-400/50 text-violet-200" data-testid={`monster-save-${key}-${i}`}>{L("Save", "TS")} {a.save[0].slice(0, 3)} · CD {a.save[1]}</span>}
              </div>}
            </li>))}</ul>
        </div>); })}
    </div>
  );
}
