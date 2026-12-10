import { SPECIE } from "@/data/rules";
import { useL } from "@/lib/i18n";

export const DMG_TYPES = [["acid", "Acido"], ["bludgeoning", "Contundenti"], ["cold", "Freddo"], ["fire", "Fuoco"], ["force", "Forza"], ["lightning", "Fulmine"], ["necrotic", "Necrotici"], ["piercing", "Perforanti"], ["poison", "Veleno"], ["psychic", "Psichici"], ["radiant", "Radiosi"], ["slashing", "Taglienti"], ["thunder", "Tuono"]];
const DRAGON = { Black: "acid", Copper: "acid", Blue: "lightning", Bronze: "lightning", Brass: "fire", Gold: "fire", Red: "fire", Green: "poison", Silver: "cold", White: "cold" };
const FIEND = { Abyssal: "poison", Chthonic: "necrotic", Infernal: "fire" };

// Resistances a character has from species and lineage, plus the ones set by hand on the sheet.
export function charResist(ch) {
  const auto = (ch?.species === "Dwarf" ? ["poison"] : SPECIE[ch?.species]?.resist) || [];
  if (ch?.species === "Dragonborn" && DRAGON[ch.lineage]) auto.push(DRAGON[ch.lineage]);
  if (ch?.species === "Tiefling" && FIEND[ch.lineage]) auto.push(FIEND[ch.lineage]);
  const autoImmune = SPECIE[ch?.species]?.immune || [];
  return { auto: [...auto, ...autoImmune], resist: [...auto, ...(ch?.extra?.resist || [])], immune: [...autoImmune, ...(ch?.extra?.immune || [])] };
}

// Click cycles a damage type: none -> resistant -> immune -> none.
export function ResistChips({ resist = [], immune = [], locked = [], onChange, testid = "resist" }) {
  const { L } = useL();
  const cycle = (k) => {
    if (!onChange || locked.includes(k)) return;
    if (immune.includes(k)) onChange({ resist: resist.filter((x) => x !== k), immune: immune.filter((x) => x !== k) });
    else if (resist.includes(k)) onChange({ resist: resist.filter((x) => x !== k), immune: [...immune, k] });
    else onChange({ resist: [...resist, k], immune });
  };
  return (
    <div data-testid={`${testid}-chips`}>
      <div className="flex flex-wrap gap-1">{DMG_TYPES.map(([k, itn]) => { const im = immune.includes(k), re = resist.includes(k) || locked.includes(k); return (
        <button key={k} type="button" onClick={() => cycle(k)} data-testid={`${testid}-${k}`} data-state={im ? "immune" : re ? "resist" : "none"} title={im ? L("Immune", "Immune") : re ? L("Resistant (half)", "Resistente (metà)") : ""}
          className={`chip px-1.5 py-0.5 text-[10px] normal-case ${im ? "border-emerald-400 bg-emerald-500/20 text-emerald-200" : re ? "chip-on" : ""}`}>{L(k, itn)}{im ? " ✕" : re ? " ½" : ""}</button>); })}</div>
      {onChange && <p className="mt-1 text-[10px] text-muted-foreground">{L("Click: resistant (½) → immune (✕) → none.", "Clic: resistente (½) → immune (✕) → nessuna.")}</p>}
    </div>
  );
}
