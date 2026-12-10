import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/common";
import { derive } from "@/lib/charcalc";
import { castGeometry, castLaw, hmFree, isMark, slotOptions, spellArea, spellRange, wardOf } from "@/lib/cast";
import { DMG_TYPES } from "@/components/ResistChips";
import { useL } from "@/lib/i18n";

const SHAPE = { circle: ["sphere", "sfera"], cone: ["cone", "cono"], square: ["cube", "cubo"], line: ["line", "linea"] };

export function CastPicker({ open, onClose, s, characters, spells, casters, tokenId, onPick, fallback }) {
  const { L, N } = useL();
  const [tid, setTid] = useState(tokenId || casters[0]?.id || "");
  const [q, setQ] = useState("");
  const token = casters.find((t) => t.id === tid) || casters[0];
  const ch = token?.kind === "character" ? characters.find((c) => c.id === token.ref) : !token ? fallback || null : null;
  const list = useMemo(() => {
    const known = ch ? new Set([...(ch.cantrips || []), ...(ch.spells || [])]) : null;
    if (known && derive(ch).parts.some((p) => p.id === "ranger")) { const hm = spells.find(isMark); if (hm) known.add(hm.id); }
    const t = q.trim().toLowerCase();
    return spells.filter((x) => (!known || known.has(x.id)) && (!t || x.n.some((n) => n.toLowerCase().includes(t)))).sort((a, b) => a.level - b.level || N(a.n).localeCompare(N(b.n))).slice(0, 150);
  }, [ch, spells, q, N]);
  const levels = [...new Set(list.map((x) => x.level))];
  return (
    <Modal open={open} onClose={onClose} title={L("Cast a spell", "Lancia un incantesimo")} testid="cast-picker">
      {casters.length > 0 ? <select className="sel" value={token?.id || ""} onChange={(e) => setTid(e.target.value)} data-testid="cast-caster">{casters.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        : <p className="text-sm text-muted-foreground">{L("No caster token on the map: the area can be placed freely.", "Nessun segnalino incantatore sulla mappa: l'area si piazza liberamente.")}</p>}
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Search spells…", "Cerca incantesimi…")} data-testid="cast-search" />
      <div className="max-h-80 space-y-3 overflow-y-auto" data-testid="cast-spell-list">
        {!list.length && <p className="text-sm text-muted-foreground">{ch ? L("This character knows no spells.", "Questo personaggio non conosce incantesimi.") : L("No spells found.", "Nessun incantesimo trovato.")}</p>}
        {levels.map((lv) => <div key={lv}>
          <div className="eyebrow mb-1">{lv === 0 ? L("Cantrips", "Trucchetti") : `${L("Level", "Livello")} ${lv}`}</div>
          <div className="flex flex-wrap gap-1.5">{list.filter((x) => x.level === lv).map((x) => { const a = spellArea(x); return (
            <button key={x.key} className="chip normal-case hover:text-amber-300" onClick={() => onPick(x, token?.id || "", ch)} data-testid={`cast-pick-${x.id}`}>{N(x.n)}{a && <span className="text-muted-foreground"> · {L(...SHAPE[a.shape])} {a.size * 1.5} m</span>}</button>); })}</div>
        </div>)}
      </div>
    </Modal>
  );
}

export function CastBar({ s, cast, setCast, onConfirm, onChange, canSpend }) {
  const { L, N } = useL();
  const geo = castGeometry(s, cast, cast.pin);
  const range = spellRange(cast.spell), a = spellArea(cast.spell);
  const d = cast.ch ? derive(cast.ch) : null;
  const rl = d?.parts.find((p) => p.id === "ranger")?.level || 0, freeLeft = isMark(cast.spell) && cast.ch ? hmFree(rl) - (cast.ch.extra?.hm_used || 0) : 0;
  const options = [...(canSpend && freeLeft > 0 ? [["free", `${L("Free use (Favored Enemy)", "Uso gratuito (Nemico Prescelto)")} ${freeLeft}/${hmFree(rl)}`]] : []), ...(canSpend && cast.ch ? slotOptions(cast.spell, d, cast.ch.extra?.slots_used || {}, L) : [])];
  const law = castLaw(cast.ch, cast.spell, L);
  const noSlot = canSpend && cast.ch && cast.spell.level > 0 && !options.length;
  const waiting = geo.needsPoint && !cast.pin;
  const ward = wardOf(cast.spell), IT = Object.fromEntries(DMG_TYPES);
  return (
    <div className="absolute left-1/2 top-3 z-10 w-[26rem] max-w-[90%] -translate-x-1/2 space-y-2 rounded-xl border border-amber-400/60 bg-card/95 p-3 shadow-xl backdrop-blur" data-testid="cast-bar">
      <div className="flex items-baseline justify-between gap-2"><span className="font-display text-amber-200" data-testid="cast-bar-name">{N(cast.spell.n)}</span><span className="eyebrow">{cast.spell.monster ? L("Creature attack", "Attacco di creatura") : cast.spell.level === 0 ? L("Cantrip", "Trucchetto") : `${L("Level", "Livello")} ${cast.spell.level}`}</span></div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="chip" data-testid="cast-bar-range">{L("Range", "Gittata")}: {range === null ? "—" : range === 0 ? L("self", "sé") : range === 1 ? L("touch", "contatto") : `${range * 1.5} m`}</span>
        {a && <span className="chip" data-testid="cast-bar-area">{L("Area", "Area")}: {L(...SHAPE[a.shape])} {a.size * 1.5} m</span>}
        {geo.out && <span className="chip border-red-500/60 text-red-300" data-testid="cast-bar-out">{L("Out of range", "Fuori gittata")}</span>}
      </div>
      {law.alerts.length > 0 && <ul className={`space-y-0.5 text-xs ${law.illegal ? "text-red-300" : "text-muted-foreground"}`} data-testid="cast-bar-law">{law.alerts.map((x) => <li key={x}>{law.illegal ? "⚠ " : ""}{x}</li>)}</ul>}
      {options.length > 0 && <select className="sel h-8" value={cast.slot || options[0][0]} onChange={(e) => setCast({ ...cast, slot: e.target.value })} data-testid="cast-bar-slot">{options.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>}
      {ward && <div className="space-y-1 rounded-md border border-emerald-500/40 bg-emerald-500/5 p-2" data-testid="cast-bar-ward">
        <div className="eyebrow">{L("Grants resistance to", "Dà resistenza a")} {ward.types ? (ward.types.length > 5 ? L("all damage", "tutti i danni") : ward.types.map((k) => L(k, IT[k].toLowerCase())).join(", ")) : ""}</div>
        <div className="flex gap-2">
          <select className="sel h-8" value={cast.wardTarget || cast.tokenId} onChange={(e) => setCast({ ...cast, wardTarget: e.target.value })} data-testid="cast-bar-ward-target">{s.tokens.filter((t) => !t.hidden || t.id === cast.tokenId).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          {ward.pick && <select className="sel h-8" value={cast.wardType || ward.pick[0]} onChange={(e) => setCast({ ...cast, wardType: e.target.value })} data-testid="cast-bar-ward-type">{ward.pick.map((k) => <option key={k} value={k}>{L(k, IT[k])}</option>)}</select>}
        </div>
      </div>}
      {noSlot && <p className="text-xs text-red-300" data-testid="cast-bar-noslot">{L("No spell slots left for this level.", "Nessuno slot disponibile per questo livello.")}</p>}
      <p className="text-xs text-muted-foreground">{isMark(cast.spell) ? L("Confirm, then click the creature to mark on the map.", "Conferma, poi clicca sulla mappa la creatura da marchiare.") : waiting ? L("Move the mouse to aim, click on the map to fix the point.", "Muovi il mouse per mirare, clicca sulla mappa per fissare il punto.") : geo.needsPoint ? L("Point fixed: click again to move it.", "Punto fissato: clicca di nuovo per spostarlo.") : L("Check the range, then confirm.", "Controlla la gittata, poi conferma.")}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => setCast(null)} data-testid="cast-bar-cancel">{L("Cancel", "Annulla")}</Button>
        <Button size="sm" variant="secondary" onClick={onChange} data-testid="cast-bar-change">{L("Change spell", "Cambia incantesimo")}</Button>
        <Button size="sm" disabled={waiting || noSlot} onClick={() => onConfirm(geo, options.length ? cast.slot || options[0][0] : "", law)} data-testid="cast-bar-confirm">{L("Confirm", "Conferma")}</Button>
      </div>
    </div>
  );
}
