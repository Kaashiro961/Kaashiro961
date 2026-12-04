import { useState } from "react";
import "@/App.css";
import { BrowserRouter, Link, NavLink, Outlet, Route, Routes, useLocation, useParams } from "react-router-dom";
import { BookOpen, ChevronLeft, Compass, Dices, History, Library, MapPin, Network, Search, Sparkles, Users } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { LangProvider, useL } from "@/lib/i18n";
import { useDoc } from "@/lib/api";
import { SearchPalette } from "@/components/SearchPalette";
import Campaigns from "@/pages/Campaigns";
import Overview from "@/pages/Overview";
import Characters from "@/pages/Characters";
import CharacterCreator from "@/pages/CharacterCreator";
import CharacterSheet from "@/pages/CharacterSheet";
import World from "@/pages/World";
import EntityPage from "@/pages/EntityPage";
import { WorldGraph, WorldMaps, WorldTimeline } from "@/pages/WorldExtras";
import Tabletop from "@/pages/Tabletop";
import TabletopSession from "@/pages/TabletopSession";
import Compendium from "@/pages/Compendium";
import Homebrew from "@/pages/Homebrew";

export function LangSwitch() {
  const { lang, setLang } = useL();
  return (
    <div className="flex shrink-0 overflow-hidden rounded-full border text-xs font-mono" data-testid="lang-switch">
      {["it", "en"].map((l) => (
        <button key={l} onClick={() => setLang(l)} data-testid={`lang-${l}`}
          className={`px-2.5 py-1 uppercase transition-colors ${lang === l ? "bg-amber-500 text-slate-950" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>
      ))}
    </div>
  );
}

function CampaignLayout() {
  const { cid } = useParams();
  const { L } = useL();
  const loc = useLocation();
  const [search, setSearch] = useState(false);
  const { data: camp, isError } = useDoc("campaigns", cid);
  const slim = /\/tabletop\/.+/.test(loc.pathname);
  const nav = [
    ["", Compass, L("Overview", "Panoramica")], ["characters", Users, L("Characters", "Personaggi")], ["tabletop", Dices, L("Tabletop", "Tavolo virtuale")],
    ["world", BookOpen, L("World codex", "Codex del mondo")], ["maps", MapPin, L("Maps", "Mappe")], ["timeline", History, L("Timeline", "Cronologia")],
    ["graph", Network, L("Relationships", "Relazioni")], ["compendium", Library, L("Compendium", "Compendio")], ["homebrew", Sparkles, "Homebrew"],
  ];
  if (isError) return (
    <div className="flex h-full flex-col items-center justify-center gap-4" data-testid="campaign-missing">
      <p className="text-muted-foreground">{L("This campaign does not exist.", "Questa campagna non esiste.")}</p>
      <Link to="/" className="text-amber-400 underline">{L("Back to campaigns", "Torna alle campagne")}</Link>
    </div>
  );
  return (
    <div className="flex h-full">
      <aside className={`flex shrink-0 flex-col border-r bg-card/60 ${slim ? "w-14" : "w-14 md:w-60"}`}>
        <Link to="/" data-testid="back-to-campaigns" className="flex h-14 items-center gap-2 border-b px-4 text-muted-foreground transition-colors hover:text-amber-400">
          <ChevronLeft className="h-4 w-4 shrink-0" />
          {!slim && <span className="font-display hidden truncate text-sm text-amber-100 md:block" data-testid="campaign-name">{camp?.name}</span>}
        </Link>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {nav.map(([to, Icon, label]) => (
            <NavLink key={to} to={`/c/${cid}/${to}`} end={to === ""} title={label} data-testid={`nav-${to || "overview"}`}
              className={({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${isActive ? "bg-amber-500/10 text-amber-300" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}>
              <Icon className="h-4 w-4 shrink-0" />{!slim && <span className="hidden md:block">{label}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {!slim && (
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-8">
            <button onClick={() => setSearch(true)} data-testid="open-search"
              className="flex h-9 w-full min-w-0 max-w-md items-center gap-2 rounded-full border bg-background/60 px-3 text-sm text-muted-foreground transition-colors hover:border-amber-500/50">
              <Search className="h-4 w-4" /><span className="flex-1 text-left">{L("Search everything…", "Cerca ovunque…")}</span><kbd className="hidden font-mono text-[10px] sm:block">Ctrl K</kbd>
            </button>
            <LangSwitch />
          </header>
        )}
        <main className={`min-h-0 flex-1 ${slim ? "" : "overflow-y-auto px-4 py-8 sm:px-8"}`}><Outlet context={{ openSearch: () => setSearch(true) }} /></main>
      </div>
      <SearchPalette cid={cid} open={search} setOpen={setSearch} />
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Campaigns />} />
          <Route path="/c/:cid" element={<CampaignLayout />}>
            <Route index element={<Overview />} />
            <Route path="characters" element={<Characters />} />
            <Route path="characters/new" element={<CharacterCreator />} />
            <Route path="characters/:id" element={<CharacterSheet />} />
            <Route path="characters/:id/edit" element={<CharacterCreator />} />
            <Route path="world" element={<World />} />
            <Route path="world/:eid" element={<EntityPage />} />
            <Route path="maps" element={<WorldMaps />} />
            <Route path="timeline" element={<WorldTimeline />} />
            <Route path="graph" element={<WorldGraph />} />
            <Route path="tabletop" element={<Tabletop />} />
            <Route path="tabletop/:sid" element={<TabletopSession />} />
            <Route path="compendium" element={<Compendium />} />
            <Route path="compendium/:section" element={<Compendium />} />
            <Route path="homebrew" element={<Homebrew />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster theme="dark" position="bottom-right" />
    </LangProvider>
  );
}
