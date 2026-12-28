import { useCompendium } from "@/lib/compendium";
import { LegalFooter } from "@/components/LegalFooter";
import { Licenses, Privacy, Terms } from "@/pages/Legal";
import Settings from "@/pages/Settings";
import MyHomebrew from "@/pages/MyHomebrew";
import { applyCursor } from "@/lib/cursor";
import { setDicePro } from "@/lib/dice3d";
import Board from "@/pages/Board";
import { Waypoints } from "lucide-react";
import Plan from "@/pages/Plan";
import Manuals from "@/pages/Manuals";
import Solo from "@/pages/Solo";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import "@/lib/icons";
import { Feather } from "lucide-react";
import { useState } from "react";
import "@/App.css";
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { Show, SignIn, SignUp, UserButton, useAuth } from "@clerk/react";
import { Onboarding } from "@/components/Onboarding";
import { AuthSkeleton } from "@/components/auth/AuthSkeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { Button } from "@/components/ui/button";
import { BookOpen, ChevronLeft, Compass, Dices, History, Library, MapPin, Network, Search, Sparkles, Users } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { LangProvider, useL } from "@/lib/i18n";
import { api, fileUrl, useCamp, useLive, usePack } from "@/lib/api";
import { applyPack } from "@/lib/privatePack";
import { SearchPalette } from "@/components/SearchPalette";
import { DiceStyle } from "@/components/DiceStyle";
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
import { boardLabel, hasBoard, useAtmosphere } from "@/lib/atmo";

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
  const { camp, me, isError, can, gm } = useCamp(cid);
  useAtmosphere(camp);
  useCompendium(cid);
  useLive(cid);
  // In a Master's campaign the players get the Master extras too (dice style, custom pointer).
  const plus = !!me?.plus || !!camp?.pro, pro = !!me?.pro || !!camp?.pro;
  useEffect(() => { setDicePro(plus); applyCursor(pro); return () => { setDicePro(!!me?.plus); applyCursor(!!me?.pro); }; }, [plus, pro, me?.plus, me?.pro]);
  const slim = /\/tabletop\/.+/.test(loc.pathname);
  const nav = [
    ["", Compass, L("Overview", "Panoramica")], ["characters", Users, L("Characters", "Personaggi")], ["tabletop", Dices, L("Tabletop", "Tavolo virtuale")], ["solo", Feather, L("Solo play", "Gioco in solitaria")],
    ["world", BookOpen, L("World codex", "Codex del mondo")], ["maps", MapPin, L("Maps", "Mappe")], ["timeline", History, L("Timeline", "Cronologia")],
    ["graph", Network, L("Relationships", "Relazioni")], ["board", Waypoints, boardLabel(camp, L)], ["compendium", Library, L("Compendium", "Compendio")], ["homebrew", Sparkles, "Homebrew"],
  ].filter(([to]) => to !== "board" || hasBoard(camp)).filter(([to]) => ({ solo: gm, world: can("world"), graph: can("world"), maps: can("maps"), timeline: can("timeline"), tabletop: can("tabletop"), homebrew: can("homebrew") })[to] ?? true);
  if (isError && !camp) return (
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
            <div className="flex items-center gap-3"><DiceStyle pro={plus} /><LangSwitch /><UserButton /></div>
          </header>
        )}
        <main className={`min-h-0 flex-1 ${slim ? "" : "overflow-y-auto px-4 py-8 sm:px-8"}`}><ErrorBoundary resetKey={loc.pathname}><Outlet context={{ openSearch: () => setSearch(true) }} /></ErrorBoundary>{!slim && <LegalFooter />}</main>
        {slim && <LegalFooter compact />}
      </div>
      <SearchPalette cid={cid} open={search} setOpen={setSearch} />
    </div>
  );
}

function CursorSync() {
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  useEffect(() => { setDicePro(!!me?.plus); applyCursor(!!me?.pro); }, [me?.plus, me?.pro]);
  return null;
}

// Waits for the private content check, so rule tables are complete (or clean) before any page reads them.
function PackGate({ children }) {
  const { cid } = useParams();
  const { data, isFetched } = usePack(cid);
  if (!isFetched) return null;
  applyPack(data);
  return children;
}

function Protected({ children }) {
  const qc = useQueryClient();
  const loc = useLocation();
  const { isLoaded } = useAuth();
  if (!isLoaded) return <AuthSkeleton />;
  return (
    <>
      <Show when="signed-in"><CursorSync /><Onboarding />{children}</Show>
      <Show when="signed-out"><SignedOut onMount={() => { qc.clear(); if (loc.pathname !== "/") localStorage.setItem("gv-return", loc.pathname + loc.search); }} /></Show>
    </>
  );
}
function SignedOut({ onMount }) {
  useEffect(() => { onMount(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Navigate to="/sign-in" replace />;
}

function AuthPage({ children, mode }) {
  const { L } = useL();
  const pending = !!localStorage.getItem("gv-invite");
  return (
    <div className="auth-bg flex min-h-full flex-col items-center gap-6 overflow-y-auto px-4 py-10 sm:py-12" data-testid="auth-page">
      <div className="text-center">
        <img src="https://customer-assets-m6fa6gv7.emergentagent.net/job_grimvault-codex--0auhwa69/artifacts/5f7d9dcdf7cd1614_78f473aa-5b1e-408e-8f96-af0e93c880b8.png" alt="Grimvault" className="mx-auto mb-4 w-56 max-w-[70vw] rounded-2xl shadow-[0_0_60px_rgba(244,198,89,0.15)] sm:w-72" data-testid="auth-icon" />
        <div className="font-display text-5xl sm:text-6xl">Grimvault</div>
        <div className="eyebrow mt-2 text-amber-500/80">{L("Compatible with 5th Edition (5E)", "Compatibile con la 5ª Edizione (5E)")}</div>
        <p className="mt-2 text-sm text-muted-foreground" data-testid="auth-sub">{pending ? L("Sign in or create an account: you'll go straight into the campaign you were invited to.", "Accedi o crea un account: entrerai subito nella campagna a cui sei stato invitato.") : L("Sign in to open your campaigns or join a friend's.", "Accedi per aprire le tue campagne o unirti a quella di un amico.")}</p>
      </div>
      <div className="flex rounded-full border border-amber-500/30 bg-[#0f1e2d]/80 p-1 backdrop-blur" data-testid="auth-tabs">
        {[["in", "/sign-in", L("Log in", "Accedi")], ["up", "/sign-up", L("Sign up", "Registrati")]].map(([k, to, l]) => (
          <Link key={k} to={to} replace data-testid={`auth-tab-${k}`} className={`rounded-full px-6 py-2 text-sm font-semibold transition-colors ${mode === k ? "bg-amber-400 text-slate-950" : "text-muted-foreground hover:text-amber-200"}`}>{l}</Link>
        ))}
      </div>
      <div className="flex w-full justify-center">{children}</div>
      <LangSwitch />
      <LegalFooter compact />
    </div>
  );
}

function Join() {
  const { code } = useParams();
  const { L } = useL();
  const nav = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { localStorage.removeItem("gv-invite"); }, []);
  const { data, isError } = useQuery({ queryKey: ["invite", code], queryFn: () => api.get(`/invites/${code}`), retry: false });
  const join = () => api.post(`/invites/${code}/join`).then((r) => { qc.invalidateQueries({ queryKey: ["campaigns"] }); nav(`/c/${r.id}`); });
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div className="panel w-full max-w-md space-y-4 p-8 text-center" data-testid="join-page">
        {isError && <><p className="text-muted-foreground" data-testid="join-invalid">{L("This invite link is no longer valid. Ask the master for a new one.", "Questo link di invito non è più valido. Chiedine uno nuovo al master.")}</p><Button asChild variant="secondary"><Link to="/">{L("My campaigns", "Le mie campagne")}</Link></Button></>}
        {data && <>
          {data.image && <img src={fileUrl(data.image)} alt="" className="h-36 w-full rounded-xl border object-cover" />}
          <div className="eyebrow">{L("You are invited to", "Sei invitato a")}</div>
          <h1 className="text-3xl" data-testid="join-campaign-name">{data.name}</h1>
          {data.owner_name && <p className="text-sm text-muted-foreground">Master: {data.owner_name}</p>}
          <Button onClick={join} data-testid="join-button">{data.joined ? L("Open campaign", "Apri la campagna") : L("Join as player", "Unisciti come giocatore")}</Button>
        </>}
      </div>
    </div>
  );
}
function JoinGate() {
  const { code } = useParams();
  const qc = useQueryClient();
  return (
    <>
      <Show when="signed-in"><Onboarding /><Join /></Show>
      <Show when="signed-out"><SignedOut onMount={() => { qc.clear(); localStorage.setItem("gv-invite", code); }} /></Show>
    </>
  );
}

export default function App() {
  return (
    <LangProvider>
      <BrowserRouter>
        <ClerkAuthProvider>
        <Routes>
          <Route path="/sign-in/*" element={<AuthPage mode="in"><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthPage>} />
          <Route path="/sign-up/*" element={<AuthPage mode="up"><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthPage>} />
          <Route path="/join/:code" element={<JoinGate />} />
          <Route path="/" element={<Protected><Campaigns /></Protected>} />
          <Route path="/licenze" element={<Licenses />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/termini" element={<Terms />} />
          <Route path="/impostazioni" element={<Protected><Settings /></Protected>} />
          <Route path="/manuali" element={<Protected><Manuals /></Protected>} />
          <Route path="/homebrew-personale" element={<Protected><MyHomebrew /></Protected>} />
          {["/plan", "/payment/success", "/payment/cancel"].map((p) => <Route key={p} path={p} element={<Protected><Plan /></Protected>} />)}
          <Route path="/c/:cid" element={<Protected><PackGate><CampaignLayout /></PackGate></Protected>}>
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
            <Route path="board" element={<Board />} />
            <Route path="solo" element={<Solo />} />
          </Route>
        </Routes>
        </ClerkAuthProvider>
      </BrowserRouter>
      <Toaster theme="dark" position="bottom-right" />
    </LangProvider>
  );
}
