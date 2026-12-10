import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Crown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

const FREE = [["1 campaign as master", "1 campagna come master"], ["Up to 4 invited players", "Fino a 4 giocatori invitati"], ["Characters, compendium, virtual tabletop, 3D dice", "Schede, compendio, tavolo virtuale, dadi 3D"], ["Join other masters' campaigns for free", "Entri gratis nelle campagne di altri master"]];
const PRO = [["Unlimited campaigns", "Campagne illimitate"], ["Unlimited players", "Giocatori illimitati"], ["Webcam and microphone at the table", "Webcam e microfono al tavolo"], ["AI identikit in the investigator's notebook", "Identikit con l'IA nel taccuino dell'investigatore"], ["Shared investigation board with red threads", "Lavagna investigativa condivisa con fili rossi"], ["AI generator of suspects and period documents (40 generations a month)", "Generatore IA di sospettati e documenti d'epoca (40 generazioni al mese)"], ["Campaign export and backup", "Export e backup della campagna"], ["Custom dice and pointer", "Dadi e puntatore personalizzati"], ["Your players use the Pro features in your campaigns", "I tuoi giocatori usano le funzioni Pro nelle tue campagne"]];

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
    try { await api.post("/payments/cancel"); qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Renewal cancelled: Pro stays active until the end of the period.", "Rinnovo annullato: il Pro resta attivo fino a fine periodo.")); }
    catch { toast.error(L("Could not cancel", "Annullamento non riuscito")); }
  };
  const until = me?.pro_until ? new Date(me.pro_until * 1000).toLocaleDateString() : "";
  const li = (items) => <ul className="space-y-2 text-sm">{items.map((x) => <li key={x[0]} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />{L(...x)}</li>)}</ul>;
  return (
    <div className="mx-auto max-w-4xl px-6 py-12" data-testid="plan-page">
      <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300" data-testid="plan-back">← {L("Campaigns", "Campagne")}</Link>
      <h1 className="mt-4 font-display text-4xl text-amber-100">{L("Plans", "Piani")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{L("Only the master pays. Invited players always play for free.", "Paga solo il master. I giocatori invitati giocano sempre gratis.")}</p>
      {paying === "wait" && <p className="mt-6 rounded-md border border-amber-500/40 p-3 text-sm" data-testid="payment-wait">{L("Checking the payment…", "Sto controllando il pagamento…")}</p>}
      {paying === "paid" && <p className="mt-6 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-200" data-testid="payment-ok">{L("Payment received: you are Pro. Thank you!", "Pagamento ricevuto: sei Pro. Grazie!")}</p>}
      {paying === "failed" && <p className="mt-6 rounded-md border border-red-500/50 p-3 text-sm text-red-200" data-testid="payment-failed">{L("The payment was not confirmed. If you were charged, reload this page in a minute.", "Il pagamento non risulta confermato. Se ti è stato addebitato, ricarica questa pagina tra un minuto.")}</p>}
      {pathname.endsWith("/cancel") && <p className="mt-6 rounded-md border p-3 text-sm text-muted-foreground" data-testid="payment-cancelled">{L("Payment cancelled, nothing was charged.", "Pagamento annullato, non è stato addebitato nulla.")}</p>}
      <p className="mt-2 text-xs text-muted-foreground"><Link to="/impostazioni" className="underline hover:text-amber-300" data-testid="plan-settings">{L("Manage or cancel subscription", "Gestisci o Annulla Abbonamento")}</Link></p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section className={`panel p-6 ${me && !me.pro ? "border-amber-500/50" : ""}`} data-testid="plan-free">
          <div className="eyebrow">{L("Free", "Gratis")}</div><div className="mt-1 font-display text-3xl">0 €</div>
          <div className="mt-5">{li(FREE)}</div>
          {me && !me.pro && <p className="mt-5 text-xs text-amber-200" data-testid="plan-current-free">{L("Your current plan", "Il tuo piano attuale")}</p>}
        </section>
        <section className={`panel p-6 ${me?.pro ? "border-amber-500/50" : ""}`} data-testid="plan-pro">
          <div className="eyebrow flex items-center gap-1 text-amber-300"><Crown className="h-4 w-4" />Pro</div>
          <div className="mt-1 font-display text-3xl">4,99 € <span className="text-base text-muted-foreground">/ {L("month", "mese")}</span></div>
          <div className="text-sm text-muted-foreground">{L("or 49 € a year (two months free)", "oppure 49 € all'anno (due mesi gratis)")}</div>
          <div className="mt-5">{li(PRO)}</div>
          {me?.pro_forever && <p className="mt-5 text-sm text-amber-200" data-testid="plan-forever">{L("You are the owner: Pro forever, free.", "Sei il proprietario: Pro per sempre, gratis.")}</p>}
          {me?.pro && !me.pro_forever && <div className="mt-5 space-y-2 text-sm" data-testid="plan-active"><p className="text-amber-200">{me.trial ? L("Free Pro trial active until", "Prova gratuita Pro attiva fino al") : me.pro_cancelled ? L("Pro active until", "Pro attivo fino al") : L("Pro active, renews around", "Pro attivo, si rinnova intorno al")} {until}</p>
            {!me.pro_cancelled && !me.trial && <Button size="sm" variant="outline" onClick={cancel} data-testid="plan-cancel">{L("Cancel renewal", "Annulla il rinnovo")}</Button>}</div>}
          {me && !me.pro && !me.trial_used && <p className="mt-5 text-sm text-emerald-200" data-testid="plan-trial-offer">{L("14 days of Pro free: the trial starts by itself when you create a campaign.", "14 giorni di Pro gratis: la prova parte da sola quando crei una campagna.")}</p>}
          {me && (!me.pro || me.trial) && <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={() => buy("pro_monthly")} data-testid="plan-buy-monthly">{busy === "pro_monthly" ? "…" : L("Monthly · 4.99 €", "Mensile · 4,99 €")}</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => buy("pro_yearly")} data-testid="plan-buy-yearly">{busy === "pro_yearly" ? "…" : L("Yearly · 49 €", "Annuale · 49 €")}</Button>
          </div>}
        </section>
      </div>
    </div>
  );
}
