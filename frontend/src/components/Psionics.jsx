import { toast } from "sonner";
import { DISCIPLINES, PSI_BASE, PSI_SUBCLASS, disciplineCount, psiDice } from "@/data/psion";
import { roll3d } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

export function Psionics({ ch, d, save, canEdit }) {
  const { L } = useL();
  const { n, die } = psiDice(d.parts[0].level), used = Math.min(n, ch.extra?.psi_used || 0), left = n - used;
  const max = disciplineCount(d.parts[0].level), picked = ch.extra?.disciplines || [];
  const sub = PSI_SUBCLASS[ch.subclass];
  const setUsed = (v) => canEdit && save({ extra: { ...ch.extra, psi_used: Math.max(0, Math.min(n, v)) } });
  const roll = async (spend) => {
    const r = await roll3d(`1d${die}`);
    if (!r) return;
    if (spend) setUsed(used + 1);
    toast(`${L("Psionic Energy Die", "Dado di energia psionica")}: ${r.total}`, { description: spend ? L("Die spent", "Dado consumato") : L("Die kept", "Dado non consumato") });
  };
  const toggle = (name) => {
    if (!canEdit) return;
    if (picked.includes(name)) save({ extra: { ...ch.extra, disciplines: picked.filter((x) => x !== name) } });
    else if (picked.length < max) save({ extra: { ...ch.extra, disciplines: [...picked, name] } });
    else toast.error(L("No more disciplines at this level", "Non puoi scegliere altre discipline a questo livello"));
  };
  const always = sub ? Object.entries(sub.spells).filter(([l]) => d.lvl >= Number(l)).flatMap(([, s]) => s) : [];
  return (
    <section className="panel p-5" data-testid="psionics-box">
      <div className="mb-3 flex items-center justify-between"><h3 className="eyebrow text-violet-300">{L("Psionics", "Psionica")}</h3><span className="font-mono text-xs text-muted-foreground" data-testid="psi-dice-count">{left}/{n} d{die}</span></div>
      <div className="flex flex-wrap items-center gap-1.5" data-testid="psi-dice">
        {Array.from({ length: n }, (_, i) => <button key={i} onClick={() => setUsed(i < used ? i : i + 1)} data-testid={`psi-die-${i}`} aria-label="psionic die" className={`h-6 w-6 rotate-45 rounded-sm border transition-colors ${i < used ? "border-slate-600 bg-transparent" : "border-violet-300 bg-violet-500/70"}`} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="chip chip-on normal-case" disabled={!left || !canEdit} onClick={() => roll(true)} data-testid="psi-roll-spend">{L("Roll and spend", "Tira e consuma")} d{die}</button>
        <button className="chip normal-case" disabled={!left} onClick={() => roll(false)} data-testid="psi-roll-keep">{L("Roll without spending", "Tira senza consumare")}</button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{L("Short rest: 1 die back. Long rest: all dice back.", "Riposo breve: recuperi 1 dado. Riposo lungo: li recuperi tutti.")}{d.lvl >= 5 ? ` ${L("Psionic Restoration (1 minute, once per long rest): all dice back; reset them by hand.", "Psionic Restoration (1 minuto, una volta per riposo lungo): recuperi tutti i dadi; azzerali a mano.")}` : ""}</p>
      <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">{PSI_BASE.map(([name, text]) => <li key={name}><b className="text-slate-200">{name}.</b> {text}</li>)}</ul>
      {max > 0 && <div className="mt-4" data-testid="psi-disciplines">
        <div className="eyebrow mb-1.5">{L("Disciplines", "Discipline")} {picked.length}/{max}</div>
        <div className="flex flex-wrap gap-1.5">{DISCIPLINES.map(([name, text]) => <button key={name} title={text} onClick={() => toggle(name)} data-testid={`psi-discipline-${name}`} className={`chip normal-case ${picked.includes(name) ? "chip-on" : ""}`}>{name}</button>)}</div>
        <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">{DISCIPLINES.filter(([name]) => picked.includes(name)).map(([name, text]) => <li key={name}><b className="text-slate-200">{name}.</b> {text}</li>)}</ul>
      </div>}
      {sub && d.lvl >= 3 && <div className="mt-4" data-testid="psi-subclass">
        <div className="eyebrow mb-1.5">{ch.subclass}</div>
        {always.length > 0 && <p className="mb-2 text-xs text-slate-300"><b>{L("Always prepared", "Sempre preparati")}:</b> {always.join(", ")}</p>}
        <ul className="space-y-1.5 text-xs text-muted-foreground">{sub.features.filter(([l]) => d.lvl >= l).map(([l, name, text]) => <li key={name}><b className="text-slate-200">{name}</b> <span className="font-mono">({L("lv", "liv")} {l})</span>. {text}</li>)}</ul>
      </div>}
    </section>
  );
}
