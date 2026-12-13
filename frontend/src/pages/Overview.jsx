import { Feather } from "lucide-react";
import { ActiveBooks } from "@/components/ActiveBooks";
import { api as xApi, fileUrl as xFile } from "@/lib/api";
import { toast as xToast } from "sonner";

const esc = (v) => String(v ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
// Pro: JSON download, or a printable page (the browser's "Save as PDF").
async function exportBackup(cid, kind) {
  const save = (blob, ext) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `backup-campagna.${ext}`; a.click(); };
  if (kind === "pdf") {
    const t = xToast.loading("Preparo il PDF…");
    try { save(await xApi.blob(`/campaigns/${cid}/export.pdf`), "pdf"); xToast.success("PDF scaricato", { id: t }); } catch (e) { xToast.dismiss(t); if (e.response?.status !== 402) xToast.error("Esportazione non riuscita"); }
    return;
  }
  const win = null;
  let d;
  try { d = await xApi.get(`/campaigns/${cid}/export`); } catch (e) { win?.close(); if (e.response?.status !== 402) xToast.error("Esportazione non riuscita"); return; }
  if (kind === "json") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); a.download = `${d.campaign.name || "campagna"}-backup.json`; a.click(); return; }
  if (!win) return xToast.error("Consenti le finestre pop-up per il PDF");
  const img = (u) => (u ? `<img src="${esc(xFile(u))}" style="max-width:160px;max-height:200px;display:block">` : "");
  win.document.write(`<html><head><title>${esc(d.campaign.name)}</title><style>body{font-family:Georgia,serif;margin:32px;color:#111}h2{border-bottom:1px solid #999;margin-top:28px}.g{display:flex;flex-wrap:wrap;gap:14px}.c{border:1px solid #bbb;padding:8px;width:210px;font-size:12px;break-inside:avoid}</style></head><body><h1>${esc(d.campaign.name)}</h1><p>Backup del ${esc(new Date(d.exported_at).toLocaleString())}</p>
<h2>Personaggi</h2><div class="g">${d.characters.map((c) => `<div class="c"><b>${esc(c.name)}</b><br>${esc(c.species)} · ${esc(c.cls)} ${esc(c.subclass || "")} · livello ${esc(c.level)}<br>PF ${esc(c.hp_current ?? "")}<br>${esc((c.notes || "").slice(0, 300))}</div>`).join("")}</div>
<h2>Identikit</h2><div class="g">${d.identikits.map((f) => `<div class="c">${img(f.url)}<b>${esc(f.name)}</b> (${esc(f.character)})<br>${esc(f.desc)}</div>`).join("")}</div>
<h2>Lavagna degli indizi</h2><div class="g">${d.board.cards.map((c) => `<div class="c">${img(c.img)}<b>${esc(c.text)}</b><br><i>${esc(c.kind)}${c.hidden ? " · solo master" : ""}</i><br>${esc(c.note || "")}${c.secret ? `<br>Segreto: ${esc(c.secret)}` : ""}</div>`).join("")}</div>
<h2>Collegamenti</h2><ul>${d.board.links.map((l) => { const n = (id) => esc(d.board.cards.find((c) => `c:${c.id}` === id)?.text || id); return `<li>${n(l.a)} — ${n(l.b)}${l.label ? `: ${esc(l.label)}` : ""}</li>`; }).join("")}</ul></body></html>`);
  win.document.close(); setTimeout(() => win.print(), 800);
}
import { Link, useParams } from "react-router-dom";
import { BookOpen, Dices, History, Library, MapPin, Sparkles, Users, Network, Waypoints } from "lucide-react";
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
        {new Set(camp.members.map((m) => m.name)).size < camp.members.length && <p className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-amber-100" data-testid="member-duplicates">{L("Two players with the same name are two different accounts of the same person (for example one with Google and one with email). Keep the one with characters and remove the other with ×.", "Due giocatori con lo stesso nome sono due account diversi della stessa persona (per esempio uno con Google e uno con email). Tieni quello che ha i personaggi e rimuovi l'altro con la ×.")}</p>}
        <ul className="space-y-1" data-testid="member-list">{camp.members.map((m) => (
          <li key={m.user_id} className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-1.5 text-sm"><span className="min-w-0"><span className="block truncate">{m.name}</span><span className="block text-[11px] text-muted-foreground" data-testid={`member-info-${m.user_id}`}>{m.chars || 0} {L("characters", "personaggi")}{m.joined_at ? ` · ${L("joined", "entrato il")} ${new Date(m.joined_at).toLocaleDateString()}` : ""}</span></span>
            <button aria-label="remove" title={L("Remove from the campaign", "Rimuovi dalla campagna")} data-testid={`member-remove-${m.user_id}`} onClick={() => window.confirm(`${L("Remove", "Rimuovere")} ${m.name} ${L("from the campaign? Their characters stay.", "dalla campagna? I suoi personaggi restano.")}`) && api.del(`/campaigns/${camp.id}/members/${m.user_id}`).then(refresh)}><X className="h-4 w-4 text-muted-foreground hover:text-red-400" /></button></li>))}</ul>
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
    ["characters", Users, L("Characters", "Personaggi"), counts.characters, L("Build heroes step by step with the 5E rules.", "Crea eroi passo passo con le regole 5E.")],
    ["tabletop", Dices, L("Tabletop", "Tavolo virtuale"), counts.sessions, L("Maps, tokens, fog, dice and soundtrack on one screen.", "Mappe, segnalini, nebbia, dadi e colonna sonora su un solo schermo.")],
    ["world", BookOpen, L("World codex", "Codex del mondo"), counts.entities, L("People, places, gods and legends, all linked.", "Persone, luoghi, divinità e leggende, tutti collegati.")],
    ["maps", MapPin, L("Maps", "Mappe"), counts.maps, L("Upload a map and pin your world onto it.", "Carica una mappa e appunta sopra il tuo mondo.")],
    ["timeline", History, L("Timeline", "Cronologia"), counts.events, L("Ages, wars and the events of your story.", "Ere, guerre e gli eventi della tua storia.")],
    ["graph", Network, L("Relationships", "Relazioni"), null, L("Who is tied to whom: the web of your world.", "Chi è legato a chi: la rete del tuo mondo.")],
    ["solo", Feather, L("Solo play", "Gioco in solitaria"), null, L("Play your own campaign: the AI is the master.", "Gioca la tua campagna: il master è l'IA.")],
    ["board", Waypoints, L("Clue board", "Bacheca indizi"), null, L("Clues, suspects and places joined by threads.", "Indizi, sospettati e luoghi collegati dai fili.")],
    ["compendium", Library, L("Compendium", "Compendio"), null, L("Spells, monsters, items, feats and conditions.", "Incantesimi, mostri, oggetti, talenti e condizioni.")],
    ["homebrew", Sparkles, "Homebrew", counts.homebrew, L("Create your own monsters, magic items and gear.", "Crea mostri, oggetti magici ed equipaggiamento tuoi.")],
  ].filter(([to]) => to !== "solo" || gm).filter(([to]) => to !== "board" || camp?.ruleset === "investigator").filter(([to]) => can(to === "characters" ? "x" : to === "graph" ? "world" : to) || ["characters", "compendium", "board", "solo"].includes(to));
  return (
    <div className="mx-auto max-w-6xl">
      {camp?.image && <img src={fileUrl(camp.image)} alt="" data-testid="overview-cover" className="mb-8 h-44 w-full rounded-2xl border object-cover sm:h-56" />}
      <PageHead eyebrow={camp?.setting || L("Campaign", "Campagna")} title={camp?.name || "…"} sub={camp?.description} />
      {camp?.role === "master" && <div className="mb-6 flex flex-wrap gap-2" data-testid="export-box">
        <button className="chip normal-case hover:text-amber-300" onClick={() => exportBackup(cid, "json")} data-testid="export-json">{L("Export backup (JSON)", "Esporta Backup (JSON)")}</button>
        <button className="chip normal-case hover:text-amber-300" onClick={() => exportBackup(cid, "pdf")} data-testid="export-pdf">{L("Export backup (PDF)", "Esporta Backup (PDF)")}</button>
      </div>}
      {camp && <div className="mb-6 flex flex-wrap items-center gap-3 text-sm" data-testid="ruleset-row">
        <span className="eyebrow">{L("Character creation", "Creazione dei personaggi")}</span>
        {gm ? <select className="sel h-8 w-64" value={camp.ruleset} disabled={counts.characters > 0} data-testid="ruleset-select"
          onChange={(e) => api.put(`/campaigns/${camp.id}`, { ...camp, ruleset: e.target.value }).then(() => qc.invalidateQueries({ queryKey: ["campaigns"] }), () => toast.error(L("There are already characters in this campaign", "Ci sono già personaggi in questa campagna")))}>
          {RULESETS.map(([k, n]) => <option key={k} value={k}>{L(...n)}</option>)}</select>
          : <span className="chip chip-on" data-testid="ruleset-name">{L(...RULESETS.find((r) => r[0] === camp.ruleset)[1])}</span>}
        {gm && counts.characters > 0 && <span className="text-xs text-muted-foreground">{L("Locked: the campaign already has characters.", "Bloccata: la campagna ha già dei personaggi.")}</span>}
      </div>}
      {gm && camp && <SharePanel camp={camp} />}
      {gm && camp && <ActiveBooks cid={cid} />}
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
