import { Link, useParams } from "react-router-dom";
import { BookOpen, Dices, History, Library, MapPin, Sparkles, Users } from "lucide-react";
import { PageHead } from "@/components/common";
import { fileUrl, useDoc, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";

export default function Overview() {
  const { cid } = useParams();
  const { L } = useL();
  const { data: camp } = useDoc("campaigns", cid);
  const counts = {
    characters: useList(cid, "characters").data?.length ?? 0, sessions: useList(cid, "sessions").data?.length ?? 0,
    entities: useList(cid, "entities").data?.length ?? 0, maps: useList(cid, "maps").data?.length ?? 0,
    events: useList(cid, "events").data?.length ?? 0, homebrew: useList(cid, "homebrew").data?.length ?? 0,
  };
  const cards = [
    ["characters", Users, L("Characters", "Personaggi"), counts.characters, L("Build heroes step by step with the 2024 rules.", "Crea eroi passo passo con le regole 2024.")],
    ["tabletop", Dices, L("Tabletop", "Tavolo virtuale"), counts.sessions, L("Maps, tokens, fog, dice and soundtrack on one screen.", "Mappe, segnalini, nebbia, dadi e colonna sonora su un solo schermo.")],
    ["world", BookOpen, L("World codex", "Codex del mondo"), counts.entities, L("People, places, gods and legends, all linked.", "Persone, luoghi, divinità e leggende, tutti collegati.")],
    ["maps", MapPin, L("Maps", "Mappe"), counts.maps, L("Upload a map and pin your world onto it.", "Carica una mappa e appunta sopra il tuo mondo.")],
    ["timeline", History, L("Timeline", "Cronologia"), counts.events, L("Ages, wars and the events of your story.", "Ere, guerre e gli eventi della tua storia.")],
    ["homebrew", Sparkles, "Homebrew", counts.homebrew, L("Create your own monsters, magic items and gear.", "Crea mostri, oggetti magici ed equipaggiamento tuoi.")],
    ["compendium", Library, L("Compendium", "Compendio"), null, L("Spells, monsters, items, feats and conditions.", "Incantesimi, mostri, oggetti, talenti e condizioni.")],
  ];
  return (
    <div className="mx-auto max-w-6xl">
      {camp?.image && <img src={fileUrl(camp.image)} alt="" data-testid="overview-cover" className="mb-8 h-44 w-full rounded-2xl border object-cover sm:h-56" />}
      <PageHead eyebrow={camp?.setting || L("Campaign", "Campagna")} title={camp?.name || "…"} sub={camp?.description} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([to, Icon, label, count, desc], i) => (
          <Link key={to} to={to} data-testid={`overview-card-${to}`} className="panel card-hover rise p-6" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="flex items-start justify-between">
              <span className="medal" style={{ "--m": ["#f4c659", "#f87171", "#34d399", "#60a5fa", "#2dd4bf", "#c084fc", "#fbbf24"][i] }}><Icon className="h-5 w-5" /></span>
              {count !== null && <span className="font-mono text-2xl text-amber-100" data-testid={`overview-count-${to}`}>{count}</span>}
            </div>
            <h3 className="mt-5 text-lg font-semibold">{label}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
