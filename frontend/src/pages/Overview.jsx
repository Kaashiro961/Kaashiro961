import { Link, useParams } from "react-router-dom";
import { BookOpen, Dices, History, Library, MapPin, Sparkles, Users } from "lucide-react";
import { PageHead } from "@/components/common";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api, fileUrl, useCamp, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { RULESETS } from "@/data/investigator";

function SharePanel({ camp }) {
  const { L } = useL();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["campaigns"] });
  const link = `${window.location.origin}/join/${camp.invite_code}`;
  const sections = [["characters", L("Other players' characters", "Personaggi degli altri giocatori")], ["tabletop", L("Tabletop scenes", "Scene del tavolo")], ["world", L("World codex and relationships", "Codex del mondo e relazioni")], ["maps", L("World maps", "Mappe del mondo")], ["timeline", L("Timeline", "Cronologia")], ["homebrew", "Homebrew"]];
  const toggle = (k, on) => api.put(`/campaigns/${camp.id}`, { ...camp, player_sections: on ? [...camp.player_sections, k] : camp.player_sections.filter((s) => s !== k) }).then(refresh);
  return (
    <section className="panel mb-8 grid gap-6 p-6 lg:grid-cols-3" data-testid="share-panel">
      <div className="space-y-3">
        <h2 className="text-xl">{L("Invite friends", "Invita gli amici")}</h2>
        <p className="text-sm text-muted-foreground">{L("Anyone who opens this link and signs in joins as a player.", "Chi apre questo link e accede entra come giocatore.")}</p>
        <input readOnly value={link} className="sel font-mono text-xs" data-testid="invite-link" onFocus={(e) => e.target.select()} />
        <div className="flex gap-2">
          <Button size="sm" data-testid="invite-copy" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success(L("Link copied", "Link copiato")), () => toast.error(L("Copy it manually from the field", "Copialo a mano dal campo")))}><Copy className="mr-1 h-4 w-4" />{L("Copy", "Copia")}</Button>
          <Button size="sm" variant="outline" data-testid="invite-rotate" onClick={() => api.post(`/campaigns/${camp.id}/invite`).then(() => { refresh(); toast.success(L("New link created, the old one no longer works", "Nuovo link creato, quello vecchio non funziona più")); })}><RefreshCw className="mr-1 h-4 w-4" />{L("New link", "Nuovo link")}</Button>
        </div>
      </div>
      <div className="space-y-2">
        <h2 className="text-xl">{L("What players see", "Cosa vedono i giocatori")}</h2>
        {sections.map(([k, label]) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">{label}<Switch checked={camp.player_sections.includes(k)} onCheckedChange={(on) => toggle(k, on)} data-testid={`section-switch-${k}`} /></label>
        ))}
        <p className="text-xs text-muted-foreground">{L("Inside open sections you can still hide single entries, maps, events, scenes and homebrew. Players always see their own characters and the compendium.", "Nelle sezioni aperte puoi comunque nascondere singole voci, mappe, eventi, scene e homebrew. I giocatori vedono sempre i propri personaggi e il compendio.")}</p>
      </div>
      <div className="space-y-2">
        <h2 className="text-xl">{L("Players", "Giocatori")} <span className="count">{camp.members.length}</span></h2>
        {!camp.members.length && <p className="text-sm text-muted-foreground">{L("Nobody has joined yet.", "Ancora nessuno si è unito.")}</p>}
        <ul className="space-y-1" data-testid="member-list">{camp.members.map((m) => (
          <li key={m.user_id} className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-1.5 text-sm"><span>{m.name}<span className="ml-2 text-xs text-muted-foreground">{m.email}</span></span>
            <button aria-label="remove" data-testid={`member-remove-${m.user_id}`} onClick={() => api.del(`/campaigns/${camp.id}/members/${m.user_id}`).then(refresh)}><X className="h-4 w-4 text-muted-foreground hover:text-red-400" /></button></li>))}</ul>
      </div>
    </section>
  );
}

export default function Overview() {
  const { cid } = useParams();
  const { L } = useL();
  const { camp, gm, can } = useCamp(cid);
  const qc = useQueryClient();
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
  ].filter(([to]) => can(to === "characters" ? "x" : to) || ["characters", "compendium"].includes(to));
  return (
    <div className="mx-auto max-w-6xl">
      {camp?.image && <img src={fileUrl(camp.image)} alt="" data-testid="overview-cover" className="mb-8 h-44 w-full rounded-2xl border object-cover sm:h-56" />}
      <PageHead eyebrow={camp?.setting || L("Campaign", "Campagna")} title={camp?.name || "…"} sub={camp?.description} />
      {camp && <div className="mb-6 flex flex-wrap items-center gap-3 text-sm" data-testid="ruleset-row">
        <span className="eyebrow">{L("Character creation", "Creazione dei personaggi")}</span>
        {gm ? <select className="sel h-8 w-64" value={camp.ruleset} disabled={counts.characters > 0} data-testid="ruleset-select"
          onChange={(e) => api.put(`/campaigns/${camp.id}`, { ...camp, ruleset: e.target.value }).then(() => qc.invalidateQueries({ queryKey: ["campaigns"] }), () => toast.error(L("There are already characters in this campaign", "Ci sono già personaggi in questa campagna")))}>
          {RULESETS.map(([k, n]) => <option key={k} value={k}>{L(...n)}</option>)}</select>
          : <span className="chip chip-on" data-testid="ruleset-name">{L(...RULESETS.find((r) => r[0] === camp.ruleset)[1])}</span>}
        {gm && counts.characters > 0 && <span className="text-xs text-muted-foreground">{L("Locked: the campaign already has characters.", "Bloccata: la campagna ha già dei personaggi.")}</span>}
      </div>}
      {gm && camp && <SharePanel camp={camp} />}
      {camp && !gm && <p className="mb-6 text-sm text-muted-foreground" data-testid="player-banner">{L("You are a player in this campaign. Master:", "Sei un giocatore in questa campagna. Master:")} {camp.owner_name}</p>}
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
