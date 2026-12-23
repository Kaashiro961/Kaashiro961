import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Crown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { Modal } from "@/components/common";
import { reportConversion } from "@/lib/googleAds";

const FREE = [["1 campaign and up to 4 players per campaign", "1 campagna e fino a 4 giocatori per campagna"], ["Up to 3 character sheets", "Fino a 3 schede personaggio"], ["1 personal PDF manual (max 15 MB)", "1 manuale PDF personale (max 15 MB)"], ["2 trial AI generations (one-off)", "2 generazioni IA di prova (una tantum)"], ["Basic tabletop and SRD 5.2.1 compendium", "Accesso base al Tabletop e compendio SRD 5.2.1"]];
const ADV = [["Up to 3 campaigns and unlimited character sheets", "Fino a 3 campagne e schede personaggio illimitate"], ["Up to 5 players per campaign", "Fino a 5 giocatori per campagna"], ["Up to 5 personal PDF manuals (max 25 MB per file, 100 MB in total)", "Fino a 5 manuali PDF personali (max 25 MB per file, 100 MB totali)"], ["10 AI generations a month (identikits, suspects, handouts)", "10 generazioni IA al mese (Identikit, Sospettati, Handout)"], ["Full customisation of the 3D dice", "Personalizzazione completa dei dadi 3D"], ["Investigative campaigns and the Investigator's Handbook to read in the app", "Campagne investigative e Manuale dell'Investigatore consultabile nell'app"], ["Character sheets as PDF and Fog of War", "Esportazione schede in PDF e Nebbia di Guerra"], ["Benefits apply to your account only (not shared with the other players)", "I vantaggi valgono solo per il tuo account (non condivisi con gli altri giocatori)"]];
const PRO = [["Unlimited campaigns, character sheets and players", "Campagne, schede personaggio e giocatori illimitati"], ["Master sharing: every player invited to your campaign unlocks the Master features for free", "Condivisione Master: tutti i giocatori invitati nella tua campagna sbloccano gratis le funzioni Master"], ["Unlimited personal PDF manuals (max 50 MB per file, 500 MB in total), shared with your table", "Manuali PDF personali illimitati (max 50 MB per file, 500 MB totali), condivisi con il tuo tavolo"], ["40 AI generations a month", "40 generazioni IA al mese"], ["Custom pointer and 3D dice", "Puntatore personalizzato e dadi 3D"], ["Investigative campaigns and the Investigator's Handbook to read in the app", "Campagne investigative e Manuale dell'Investigatore consultabile nell'app"], ["Shared investigation board with red threads", "Lavagna Investigativa condivisa con fili rossi"], ["Audio and webcam in the tabletop + Fog of War", "Audio/Webcam integrati nel Tabletop + Nebbia di Guerra"], ["Full campaign backup (JSON/PDF)", "Backup completo della campagna (JSON/PDF)"]];

const PRICES = { adv_monthly: ["2,99", "1,99", "1,49"], adv_yearly: ["29", "19"], pro_monthly: ["5,99", "3,99", "2,49"], pro_yearly: ["59", "39"] };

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
      if (r?.payment_status === "paid") {
        const key = `ads_conv_${sessionId}`;
        if (!sessionStorage.getItem(key)) { reportConversion("PURCHASE", { value: Number(r.amount) || 0, currency: (r.currency || "eur").toUpperCase(), transaction_id: sessionId }); sessionStorage.setItem(key, "1"); }
        setPaying("paid"); qc.invalidateQueries({ queryKey: ["me"] }); return; }
      if (r?.status === "expired" || ++n > 15) { setPaying("failed"); return; }
      setTimeout(tick, 2000);
    };
    tick();
    return () => { stop = true; };
  }, [paying, sessionId, qc]);
  const buy = async (lookup_key) => {
    setBusy(lookup_key);
    try { const r = await api.post("/payments/checkout", { lookup_key, origin_url: window.location.origin }); if (lookup_key === "inv_pack") sessionStorage.setItem("gv-pack", r.session_id); window.location.assign(r.checkout_url); }
    catch { toast.error(L("Could not open the payment page", "Non riesco ad aprire la pagina di pagamento")); setBusy(""); }
  };
  const cancel = async () => {
    try { await api.post("/payments/cancel"); qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Renewal cancelled: the plan stays active until the end of the period.", "Rinnovo annullato: il piano resta attivo fino a fine periodo.")); }
    catch { toast.error(L("Could not cancel", "Annullamento non riuscito")); }
  };
  const [welcome, setWelcome] = useState(false);
  useEffect(() => { if (paying === "paid" && me?.inv_pack && sessionStorage.getItem("gv-pack") === sessionId) { sessionStorage.removeItem("gv-pack"); setWelcome(true); } }, [paying, me?.inv_pack, sessionId]);
  const price = (k, unit) => { const [base, loyal, intro] = PRICES[k]; return !me?.inv_pack ? <>{base} € <span className="text-base text-muted-foreground">/ {unit}</span></> : <><s className="text-lg text-muted-foreground">{base} €</s> {loyal} € <span className="text-base text-muted-foreground">/ {unit}</span>{intro && me.pack_offer_days > 0 && <span className="block text-sm text-emerald-300">{intro} € {L("for the first 3 months", "per i primi 3 mesi")}</span>}</>; };
  const gold = me?.inv_pack ? <span className="mt-1 inline-block rounded bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-slate-950" data-testid="plan-loyal-badge">{L("Handbook owner discount", "Sconto Possessore Manuale")}</span> : null;
  const until = me?.pro_until ? new Date(me.pro_until * 1000).toLocaleDateString() : "";
  const li = (items) => <ul className="space-y-2 text-sm">{items.map((x) => <li key={x[0]} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />{L(...x)}</li>)}</ul>;
  return (
    <div className="mx-auto max-w-6xl px-6 py-12" data-testid="plan-page">
      <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300" data-testid="plan-back">← {L("Campaigns", "Campagne")}</Link>
      <h1 className="mt-4 font-display text-4xl text-amber-100">{L("Plans", "Piani")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{L("With the Master plan the master pays and the invited players get its features for free.", "Con il piano Master paga il master e i giocatori invitati hanno gratis le sue funzioni.")}</p>
      {paying === "wait" && <p className="mt-6 rounded-md border border-amber-500/40 p-3 text-sm" data-testid="payment-wait">{L("Checking the payment…", "Sto controllando il pagamento…")}</p>}
      {paying === "paid" && <p className="mt-6 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-200" data-testid="payment-ok">{L("Payment received: your plan is active. Thank you!", "Pagamento ricevuto: il tuo piano è attivo. Grazie!")}</p>}
      {paying === "failed" && <p className="mt-6 rounded-md border border-red-500/50 p-3 text-sm text-red-200" data-testid="payment-failed">{L("The payment was not confirmed. If you were charged, reload this page in a minute.", "Il pagamento non risulta confermato. Se ti è stato addebitato, ricarica questa pagina tra un minuto.")}</p>}
      {pathname.endsWith("/cancel") && <p className="mt-6 rounded-md border p-3 text-sm text-muted-foreground" data-testid="payment-cancelled">{L("Payment cancelled, nothing was charged.", "Pagamento annullato, non è stato addebitato nulla.")}</p>}
      <p className="mt-2 text-xs text-muted-foreground"><Link to="/impostazioni" className="underline hover:text-amber-300" data-testid="plan-settings">{L("Manage or cancel subscription", "Gestisci o Annulla Abbonamento")}</Link></p>
      {me?.inv_pack && me.pack_offer_days > 0 && !me.plus && <p className="mt-6 rounded-md border border-amber-400/60 bg-amber-400/10 p-3 text-sm text-amber-100" data-testid="plan-pack-offer">{L(`Welcome offer: start a subscription within ${me.pack_offer_days} days to get 50% off the first 3 months, plus the handbook-owner price forever!`, `Offerta Benvenuto: attiva un abbonamento entro ${me.pack_offer_days} giorni per avere il 50% di sconto sui primi 3 mesi, più il prezzo ridotto da possessore del manuale per sempre!`)}</p>}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className={`panel p-6 ${me?.tier === "free" ? "border-amber-500/50" : ""}`} data-testid="plan-free">
          <div className="eyebrow">Free</div><div className="mt-1 font-display text-3xl">0 €</div>
          <div className="mt-5">{li(FREE)}</div>
          {me?.tier === "free" && <p className="mt-5 text-xs text-amber-200" data-testid="plan-current-free">{L("Your current plan", "Il tuo piano attuale")}</p>}
        </section>
        <section className={`panel p-6 ${me?.tier === "adv" ? "border-amber-500/50" : ""}`} data-testid="plan-adv">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="eyebrow text-amber-300">Adventurer</span><span className="chip chip-on normal-case" data-testid="plan-adv-badge">{L("Ideal for players", "Ideale per Giocatori")}</span></div>
          <div className="mt-1 font-display text-3xl" data-testid="plan-adv-price">{price("adv_monthly", L("month", "mese"))}</div>
          <div className="text-sm text-muted-foreground">{L("or", "oppure")} {PRICES.adv_yearly[me?.inv_pack ? 1 : 0]} € {L("a year", "all'anno")}</div>{gold}
          <div className="mt-5">{li(ADV)}</div>
          {me?.tier === "adv" && <p className="mt-5 text-sm text-amber-200" data-testid="plan-adv-active">{me.trial ? L("Free Adventurer trial active until", "Prova gratuita Adventurer attiva fino al") : me.pro_cancelled ? L("Adventurer active until", "Adventurer attivo fino al") : L("Adventurer active, renews around", "Adventurer attivo, si rinnova intorno al")} {until}</p>}
          {me?.tier === "free" && !me.trial_used && <p className="mt-5 text-sm text-emerald-200" data-testid="plan-trial-offer">{L("14 days of Adventurer free: the trial starts by itself when you create a campaign.", "14 giorni di Adventurer gratis: la prova parte da sola quando crei una campagna.")}</p>}
          {me && (me.tier === "free" || me.trial) && <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={() => buy("adv_monthly")} data-testid="plan-buy-adv-monthly">{busy === "adv_monthly" ? "…" : `Mensile · ${PRICES.adv_monthly[me?.inv_pack ? 1 : 0]} €`}</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => buy("adv_yearly")} data-testid="plan-buy-adv-yearly">{busy === "adv_yearly" ? "…" : `Annuale · ${PRICES.adv_yearly[me?.inv_pack ? 1 : 0]} €`}</Button>
          </div>}
        </section>
        <section className={`panel p-6 ${me?.pro ? "border-amber-500/50" : ""}`} data-testid="plan-pro">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="eyebrow flex items-center gap-1 text-amber-300"><Crown className="h-4 w-4" />Master</span><span className="chip chip-on normal-case" data-testid="plan-pro-badge">{L("Most chosen · for Masters", "Più Scelto · Per Master")}</span></div>
          <div className="mt-1 font-display text-3xl" data-testid="plan-pro-price">{price("pro_monthly", L("month", "mese"))}</div>
          <div className="text-sm text-muted-foreground">{L("or", "oppure")} {PRICES.pro_yearly[me?.inv_pack ? 1 : 0]} € {L("a year", "all'anno")}</div>{gold}
          <div className="mt-5">{li(PRO)}</div>
          {me?.pro_forever && <p className="mt-5 text-sm text-amber-200" data-testid="plan-forever">{L("You are the owner: Master forever, free.", "Sei il proprietario: Master per sempre, gratis.")}</p>}
          {me?.pro && !me.pro_forever && <div className="mt-5 space-y-2 text-sm" data-testid="plan-active"><p className="text-amber-200">{me.pro_cancelled ? L("Master active until", "Master attivo fino al") : L("Master active, renews around", "Master attivo, si rinnova intorno al")} {until}</p></div>}
          {me && !me.pro && <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={() => buy("pro_monthly")} data-testid="plan-buy-monthly">{busy === "pro_monthly" ? "…" : `Mensile · ${PRICES.pro_monthly[me?.inv_pack ? 1 : 0]} €`}</Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => buy("pro_yearly")} data-testid="plan-buy-yearly">{busy === "pro_yearly" ? "…" : `Annuale · ${PRICES.pro_yearly[me?.inv_pack ? 1 : 0]} €`}</Button>
          </div>}
          {me?.tier === "adv" && !me.trial && <p className="mt-2 text-xs text-muted-foreground">{L("Upgrading replaces your Adventurer subscription.", "Passando a Master l'abbonamento Adventurer viene sostituito.")}</p>}
        </section>
      </div>
      <p className="mt-10 text-sm text-muted-foreground" data-testid="plan-manuals-link">{L("Looking for the Investigator's Handbook and its Lifetime Pack?", "Cerchi il Manuale dell'Investigatore e il suo Pacchetto a Vita?")} <Link to="/manuali" className="text-amber-300 underline">{L("Open the Manuals page", "Apri la pagina Manuali")}</Link></p>
      <Modal open={welcome} onClose={() => setWelcome(false)} title="Welcome to the Investigation, Detective!" testid="pack-welcome">
        <div className="space-y-3 text-sm"><p>{L("The Investigator's Handbook and the Clue Board are now unlocked forever on your account.", "Il Manuale dell'Investigatore e la Clue Board sono ora sbloccati per sempre sul tuo account.")}</p>
          <p className="rounded-md border border-amber-400/50 bg-amber-400/10 p-3 text-amber-100">{L("Exclusive offer: 50% off your first 3 months on Adventurer (€1.49/mo) or Master (€2.49/mo) if activated within 30 days, then the handbook-owner price forever (Adventurer €1.99/mo or €19/yr, Master €3.99/mo or €39/yr).", "Offerta esclusiva: 50% di sconto sui primi 3 mesi di Adventurer (1,49 €/mese) o Master (2,49 €/mese) se ti abboni entro 30 giorni, poi il prezzo da possessore del manuale per sempre (Adventurer 1,99 €/mese o 19 €/anno, Master 3,99 €/mese o 39 €/anno).")}</p>
          <div className="flex flex-wrap gap-2"><Link to="/manuali" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" data-testid="pack-welcome-pdf">Read Your Handbook</Link><Button variant="secondary" onClick={() => setWelcome(false)} data-testid="pack-welcome-claim">Claim 50% Off Subscription</Button></div></div>
      </Modal>
      {me?.plus && !me.pro_forever && !me.trial && !me.pro_cancelled && <div className="mt-6"><Button size="sm" variant="outline" onClick={cancel} data-testid="plan-cancel">{L("Cancel renewal", "Annulla il rinnovo")}</Button></div>}
    </div>
  );
}
