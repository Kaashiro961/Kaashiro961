import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Crown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

const FREE = [["1 campaign and up to 4 players per campaign", "1 campagna e fino a 4 giocatori per campagna"], ["Up to 3 character sheets", "Fino a 3 schede personaggio"], ["1 personal PDF manual (max 15 MB)", "1 manuale PDF personale (max 15 MB)"], ["2 trial AI generations (one-off)", "2 generazioni IA di prova (una tantum)"], ["Basic tabletop and SRD 5.2.1 compendium", "Accesso base al Tabletop e compendio SRD 5.2.1"]];
const ADV = [["Up to 3 campaigns and unlimited character sheets", "Fino a 3 campagne e schede personaggio illimitate"], ["Up to 5 players per campaign", "Fino a 5 giocatori per campagna"], ["Up to 5 personal PDF manuals (max 25 MB per file, 100 MB in total)", "Fino a 5 manuali PDF personali (max 25 MB per file, 100 MB totali)"], ["10 AI generations a month (identikits, suspects, handouts)", "10 generazioni IA al mese (Identikit, Sospettati, Handout)"], ["Full customisation of 3D dice and pointer", "Personalizzazione completa di dadi 3D e puntatore"], ["Character sheets as PDF and Fog of War", "Esportazione schede in PDF e Nebbia di Guerra"], ["Benefits apply to your account only (not shared with the other players)", "I vantaggi valgono solo per il tuo account (non condivisi con gli altri giocatori)"]];
const PRO = [["Unlimited campaigns, character sheets and players", "Campagne, schede personaggio e giocatori illimitati"], ["Pro sharing: every player invited to your campaign unlocks the Pro features for free", "Condivisione Pro: tutti i giocatori invitati nella tua campagna sbloccano gratis le funzioni Pro"], ["Unlimited personal PDF manuals (max 50 MB per file, 500 MB in total), shared with your table", "Manuali PDF personali illimitati (max 50 MB per file, 500 MB totali), condivisi con il tuo tavolo"], ["40 AI generations a month", "40 generazioni IA al mese"], ["Shared investigation board with red threads", "Lavagna Investigativa condivisa con fili rossi"], ["Audio and webcam in the tabletop + Fog of War", "Audio/Webcam integrati nel Tabletop + Nebbia di Guerra"], ["Full campaign backup (JSON/PDF)", "Backup completo della campagna (JSON/PDF)"]];

export default function Plan() {
  const { L } = useL();
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const [busy, setBusy] = useState("");
  const [paying, setPaying] = useState(pathname.endsWith("/success") && sessionId ? "wait" : "");
  useEffect(() => {
    if (paying !== "wait") return undefined;
    let stop = false, n = 0;
    const tick = async () => {
      const r = await api.get(`/payments/status/${sessionId}`).catch(() => null);
      if (stop) return;
      if (r?.payment_status === "paid") { setPaying("paid"); qc.invalidateQueries({ queryKey: ["me"] }); return; }
      if (r?.status === "expired" || ++n > 15) { setPaying("failed"); return; }
      setTimeout(tick, 2000);
    };
    tick();
    return () => { stop = true; };
  }, [paying, sessionId, qc]);
  const buy = async (lookup_key) => {
    setBusy(lookup_key);
    try { const r = await api.post("/payments/checkout", { lookup_key, origin_url: window.location.origin }); window.location.assign(r.checkout_url); }
    catch { toast.error(L("Could not open the payment page", "Non riesco ad aprire la pagina di pagamento")); setBusy(""); }
  };
  const cancel = async () => {
    try { await api.post("/payments/cancel"); qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Renewal cancelled: the plan stays active until the end of the period.", "Rinnovo annullato: il piano resta attivo fino a fine periodo.")); }
    catch { toast.error(L("Could not cancel", "Annullamento non riuscito")); }
  };
  const until = me?.pro_until ? new Date(me.pro_until * 1000).toLocaleDateString() : "";
  const li = (items) => <ul className="space-y-2 text-sm">{items.map((x) => <li key={x[0]} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />{L(...x)}</li>)}</ul>;
  return (
    <div className="mx-auto max-w-6xl px-6 py-12" data-testid="plan-page">
      <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300" data-testid="plan-back">← {L("Campaigns", "Campagne")}</Link>
      <h1 className="mt-4 font-display text-4xl text-amber-100">{L("Plans", "Piani")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{L("With Pro the master pays and the invited players get the Pro features for free.", "Con Pro paga il master e i giocatori invitati hanno gratis le funzioni Pro.")}</p>
      {paying === "wait" && <p className="mt-6 rounded-md border border-amber-500/40 p-3 text-sm" data-testid="payment-wait">{L("Checking the payment…", "Sto controllando il pagamento…")}</p>}
      {paying === "paid" && <p className="mt-6 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-200" data-testid="payment-ok">{L("Payment received: your plan is active. Thank you!", "Pagamento ricevuto: il tuo piano è attivo. Grazie!")}</p>}
      {paying === "failed" && <p className="mt-6 rounded-md border border-red-500/50 p-3 text-sm text-red-200" data-testid="payment-failed">{L("The payment was not confirmed. If you were charged, reload this page in a minute.", "Il pagamento non risulta confermato. Se ti è stato addebitato, ricarica questa pagina tra un minuto.")}</p>}
      {pathname.endsWith("/cancel") && <p className="mt-6 rounded-md border p-3 text-sm text-muted-foreground" data-testid="payment-cancelled">{L("Payment cancelled, nothing was charged.", "Pagamento annullato, non è stato addebitato nulla.")}</p>}
      <p className="mt-2 text-xs text-muted-foreground"><Link to="/impostazioni" className="underline hover:text-amber-300" data-testid="plan-settings">{L("Manage or cancel subscription", "Gestisci o Annulla Abbonamento")}</Link></p>
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className={`panel p-6 ${me?.tier === "free" ? "border-amber-500/50" : ""}`} data-testid="plan-free">
          <div className="eyebrow">Free</div><div className="mt-1 font-display text-3xl">0 €</div>
          <div className="mt-5">{li(FREE)}</div>
          {me?.tier === "free" && <p className="mt-5 text-xs text-amber-200" data-testid="plan-current-free">{L("Your current plan", "Il tuo piano attuale")}</p>}
        </section>
        <section className={`panel p-6 ${me?.tier === "adv" ? "border-amber-500/50" : ""}`} data-testid="plan-adv">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="eyebrow text-amber-300">Adventurer</span><span className="chip chip-on normal-case" data-testid="plan-adv-badge">{L("Ideal for players", "Ideale per Giocatori")}</span></div>
          <div className="mt-1 font-display text-3xl">2,99 € <span className="text-base text-muted-foreground">/ {L("month", "mese")}</span></div>
          <div className="text-sm text-muted-foreground">{L("or 29 € a year", "oppure 29 € all'anno")}</div>
          <div className="mt-5">{li(ADV)}</div>
          {me?.tier === "adv" && <p className="mt-5 text-sm text-amber-200" data-testid="plan-adv-active">{me.trial ? L("Free Adventurer trial active until", "Prova gratuita Adventurer attiva fino al") : me.pro_cancelled ? L("Adventurer active until", "Adventurer attivo fino al") : L("Adventurer active, renews around", "Adventurer attivo, si rinnova intorno al")} {until}</p>}
          {me?.tier === "free" && !me.trial_used && <p className="mt-5 text-sm text-emerald-200" data-testid="plan-trial-offer">{L("14 days of Adventurer free: the trial starts by itself when you create a campaign.", "14 giorni di Adventurer gratis: la prova parte da sola quando crei una campagna.")}</p>}
          {me && (me.tier === "free" || me.trial) && <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={() => buy("adv_monthly")} data-testid="plan-buy-adv-monthly">{busy === "adv_monthly" ? "…" : L("Monthly · 2.99 €", "Mensile · 2,99 €")}</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => buy("adv_yearly")} data-testid="plan-buy-adv-yearly">{busy === "adv_yearly" ? "…" : L("Yearly · 29 €", "Annuale · 29 €")}</Button>
          </div>}
        </section>
        <section className={`panel p-6 ${me?.pro ? "border-amber-500/50" : ""}`} data-testid="plan-pro">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="eyebrow flex items-center gap-1 text-amber-300"><Crown className="h-4 w-4" />Pro / Master</span><span className="chip chip-on normal-case" data-testid="plan-pro-badge">{L("Most chosen · for Masters", "Più Scelto · Per Master")}</span></div>
          <div className="mt-1 font-display text-3xl">5,99 € <span className="text-base text-muted-foreground">/ {L("month", "mese")}</span></div>
          <div className="text-sm text-muted-foreground">{L("or 59 € a year", "oppure 59 € all'anno")}</div>
          <div className="mt-5">{li(PRO)}</div>
          {me?.pro_forever && <p className="mt-5 text-sm text-amber-200" data-testid="plan-forever">{L("You are the owner: Pro forever, free.", "Sei il proprietario: Pro per sempre, gratis.")}</p>}
          {me?.pro && !me.pro_forever && <div className="mt-5 space-y-2 text-sm" data-testid="plan-active"><p className="text-amber-200">{me.pro_cancelled ? L("Pro active until", "Pro attivo fino al") : L("Pro active, renews around", "Pro attivo, si rinnova intorno al")} {until}</p></div>}
          {me && !me.pro && <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={() => buy("pro_monthly")} data-testid="plan-buy-monthly">{busy === "pro_monthly" ? "…" : L("Monthly · 5.99 €", "Mensile · 5,99 €")}</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => buy("pro_yearly")} data-testid="plan-buy-yearly">{busy === "pro_yearly" ? "…" : L("Yearly · 59 €", "Annuale · 59 €")}</Button>
          </div>}
          {me?.tier === "adv" && !me.trial && <p className="mt-2 text-xs text-muted-foreground">{L("Upgrading replaces your Adventurer subscription.", "Passando a Pro l'abbonamento Adventurer viene sostituito.")}</p>}
        </section>
      </div>
      {me?.plus && !me.pro_forever && !me.trial && !me.pro_cancelled && <div className="mt-6"><Button size="sm" variant="outline" onClick={cancel} data-testid="plan-cancel">{L("Cancel renewal", "Annulla il rinnovo")}</Button></div>}
    </div>
  );
}
