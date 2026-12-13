import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { MANUAL_IMPORT, ManualLibrary } from "@/components/ManualLibrary";
import { useL } from "@/lib/i18n";

const PRESENTATION = "https://customer-assets-m6fa6gv7.emergentagent.net/job_grimvault-codex--0auhwa69/artifacts/675d5685fdcc7230_Presentazione_Manuale_Investigatore.pdf";
const PACK = [["Download of the full Handbook as PDF", "Download del Manuale completo in PDF"], ["Permanent access to every chapter, class and rule of the Investigator's Handbook", "Accesso permanente a tutti i capitoli, classi e regole del Manuale dell'Investigatore"], ["Investigative campaigns and the Clue Board, forever", "Campagne investigative e Lavagna degli Indizi, per sempre"], ["Read the full Handbook inside the app", "Lettura del Manuale completo dentro l'app"]];

// Read-only handbook: pages arrive one at a time as images, never as a file; watermark, no menu, hidden when the window loses focus.
function Handbook({ me }) {
  const { L } = useL();
  const { data: info } = useQuery({ queryKey: ["handbook"], queryFn: () => api.get("/investigator/handbook") });
  const [page, setPage] = useState(1);
  const [src, setSrc] = useState("");
  const [away, setAway] = useState(false);
  const free = !info?.can_download;
  useEffect(() => { let url = "", off = false; setSrc(""); api.blob(`/investigator/handbook/page/${page}`).then((b) => { if (off) return; url = URL.createObjectURL(b); setSrc(url); }, () => toast.error(L("Page not available", "Pagina non disponibile"))); return () => { off = true; if (url) URL.revokeObjectURL(url); }; }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!free) return undefined;
    const hide = () => setAway(true), show = () => setAway(false), vis = () => setAway(document.hidden);
    const key = (e) => { if (e.key === "PrintScreen" || ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key.toLowerCase()))) { e.preventDefault(); setAway(true); navigator.clipboard?.writeText("").catch(() => {}); setTimeout(() => setAway(false), 1500); } };
    window.addEventListener("blur", hide); window.addEventListener("focus", show); document.addEventListener("visibilitychange", vis); window.addEventListener("keydown", key); window.addEventListener("keyup", key);
    return () => { window.removeEventListener("blur", hide); window.removeEventListener("focus", show); document.removeEventListener("visibilitychange", vis); window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); };
  }, [free]);
  const n = info?.pages || 1;
  return (
    <div className="space-y-3" data-testid="handbook-reader">
      {free && <style>{"@media print { [data-testid='handbook-reader'] { display: none !important; } }"}</style>}
      <div className="flex flex-wrap items-center gap-2 text-sm"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="handbook-prev">‹</Button><span data-testid="handbook-page">{L("Page", "Pagina")} {page} / {n}</span><Button size="sm" variant="secondary" disabled={page >= n} onClick={() => setPage(page + 1)} data-testid="handbook-next">›</Button>
        {info?.can_download ? <Button size="sm" onClick={() => api.blob("/investigator/handbook.pdf").then((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "Investigators-Handbook.pdf"; a.click(); }, () => toast.error(L("Download not available", "Download non disponibile")))} data-testid="handbook-download">{L("Download PDF", "Scarica PDF")}</Button> : <span className="text-xs text-muted-foreground" data-testid="handbook-readonly">{L("During the free trial the Handbook is read-only: subscribe or buy the Lifetime Pack to download it.", "Durante la prova gratuita il Manuale è in sola lettura: abbonati o acquista il Pacchetto a Vita per scaricarlo.")}</span>}</div>
      <div className="relative mx-auto max-w-3xl select-none overflow-hidden rounded-md border bg-slate-900" onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()} data-testid="handbook-view">
        {src ? <div role="img" aria-label="page" className="w-full bg-contain bg-top bg-no-repeat" style={{ backgroundImage: `url(${src})`, aspectRatio: "595 / 842", filter: away ? "blur(28px) brightness(0.3)" : "none" }} /> : <div style={{ aspectRatio: "595 / 842" }} className="grid place-items-center text-sm text-muted-foreground">…</div>}
        <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex justify-center" aria-hidden data-testid="handbook-mark"><span className="rounded-full bg-white/55 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.25em] text-black/70"><img src={`${process.env.PUBLIC_URL}/icon.svg`} alt="" className="mr-1.5 inline h-3.5 w-3.5 align-[-3px] opacity-80" />GRIMVAULT</span></div>
        <button type="button" aria-label="previous page" disabled={page <= 1} onClick={() => setPage(page - 1)} className="absolute inset-y-0 left-0 w-1/2 cursor-w-resize disabled:cursor-default" data-testid="handbook-click-prev" />
        <button type="button" aria-label="next page" disabled={page >= n} onClick={() => setPage(page + 1)} className="absolute inset-y-0 right-0 w-1/2 cursor-e-resize disabled:cursor-default" data-testid="handbook-click-next" />
        {away && <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-sm text-amber-100" data-testid="handbook-away">{L("Reading paused: come back to this window to continue.", "Lettura in pausa: torna su questa finestra per continuare.")}</div>}
      </div>
    </div>
  );
}

export default function Manuals() {
  const { L } = useL();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const [busy, setBusy] = useState(false);
  const buy = async () => { setBusy(true); try { const r = await api.post("/payments/checkout", { lookup_key: "inv_pack", origin_url: window.location.origin }); sessionStorage.setItem("gv-pack", r.session_id); window.location.href = r.checkout_url; } catch { setBusy(false); toast.error(L("Could not open the payment", "Non riesco ad aprire il pagamento")); } };
  return (
    <div className="mx-auto max-w-5xl px-6 py-12" data-testid="manuals-page">
      <Link to="/" className="eyebrow hover:text-amber-300">← {L("Your campaigns", "Le tue campagne")}</Link>
      <h1 className="mt-3 font-display text-4xl text-amber-100 sm:text-5xl">{L("Manuals", "Manuali")}</h1>
      <section className="panel mt-8 p-6" data-testid="manual-investigator">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="eyebrow text-amber-300">Investigator's Handbook · Manuale dell'Investigatore</span>
          {me?.inv_pack ? <span className="chip chip-on normal-case" data-testid="plan-pack-owned">{L("Owned", "Posseduto")}</span> : me?.inv ? <span className="chip chip-on normal-case" data-testid="manual-included">{L("Included in your plan", "Incluso nel tuo piano")}</span> : null}</div>
        <p className="mt-2 text-sm text-slate-300">{L("Dive into the investigative, industrial setting with dedicated investigation rules, original archetypes and detective tools.", "Immergiti nell'ambientazione investigativa e industriale con regole dedicate all'indagine, archetipi originali e strumenti da detective.")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a className="chip normal-case hover:text-amber-300" href={PRESENTATION} target="_blank" rel="noreferrer" data-testid="manual-presentation">{L("Presentation (PDF): what this campaign is", "Presentazione (PDF): cos'è questa campagna")}</a>
        </div>
        {me && !me.inv && <div className="mt-6 rounded-md border border-amber-500/30 p-4" data-testid="plan-pack">
          <div className="font-display text-2xl">Lifetime Pack · 9,99 € <span className="text-sm text-muted-foreground">{L("one-off", "una tantum")}</span></div>
          <ul className="mt-3 space-y-1 text-sm">{PACK.map(([en, it]) => <li key={en}>• {L(en, it)}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">{L("It does not include the monthly AI credits nor the extra cloud space of the Adventurer and Master plans. Any subscription also unlocks the Handbook while it is active.", "Non include i crediti IA mensili né lo spazio cloud extra dei piani Adventurer e Master. Anche un abbonamento sblocca il Manuale finché è attivo.")}</p>
          <div className="mt-4 flex flex-wrap gap-2"><Button disabled={busy} onClick={buy} data-testid="plan-buy-pack">{L("Buy for life — 9.99 €", "Acquista a Vita — 9,99 €")}</Button><Link to="/plan" className="chip normal-case hover:text-amber-300">{L("See the plans", "Vedi i piani")}</Link></div>
        </div>}
        {me?.inv && !me.inv_pack && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{L("Want it forever, even without a subscription?", "Lo vuoi per sempre, anche senza abbonamento?")}</span><Button size="sm" variant="outline" disabled={busy} onClick={buy} data-testid="plan-buy-pack">{L("Lifetime Pack — 9.99 €", "Pacchetto a Vita — 9,99 €")}</Button></div>}
        {me?.inv && <div className="mt-6"><Handbook me={me} /></div>}
      </section>
      <div className="mt-8" data-testid="manuals-library">
        <p className={`mb-3 text-sm text-muted-foreground ${MANUAL_IMPORT ? "" : "hidden"}`}>{L("Every manual you import lands here: open it to read it, then pick which ones to use in each campaign (button \"Add to a campaign\", or the Active manuals section inside the campaign).", "Ogni manuale che importi finisce qui: aprilo per leggerlo, poi scegli quali usare in ogni campagna (pulsante \"Aggiungi a una campagna\", oppure la sezione Manuali attivi dentro la campagna).")}</p>
        <ManualLibrary />
      </div>
    </div>
  );
}
