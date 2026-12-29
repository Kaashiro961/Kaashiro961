import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/common";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

// Display prices only: the server decides and checks the real amount.
export const PP_PRICES = { player_monthly: ["0,99"], player_yearly: ["10"], adv_monthly: ["2,99", "1,99", "1,49"], adv_yearly: ["29", "19", "25,50"], pro_monthly: ["5,99", "4,99", "2,99"], pro_yearly: ["59", "49", "50"] };
const NAMES = { player: ["Player", "Giocatore"], adv: ["Adventurer", "Avventuriero"], pro: ["Master", "Master"] };

export async function startPayPal(lookup_key, mode, L) {
  try {
    const r = await api.post("/paypal/checkout", { lookup_key, mode, origin_url: window.location.origin });
    if (lookup_key === "inv_pack") sessionStorage.setItem("gv-pack", r.id);
    window.location.assign(r.approve_url);
    return true;
  } catch (e) {
    const d = e.response?.data?.detail;
    toast.error(d === "already_plan" ? L("You already have this plan with automatic renewal.", "Hai già questo piano con il rinnovo automatico.") : d === "next_pending" ? L("You already booked a different plan for when the current one ends.", "Hai già prenotato un altro piano per quando scade quello attuale.") : L("Could not open PayPal, try again in a moment.", "Non riesco ad aprire PayPal, riprova tra un momento."));
    return false;
  }
}

const PayPalMark = () => <span className="font-bold italic tracking-tight"><span className="text-[#003087]">Pay</span><span className="text-[#009cde]">Pal</span></span>;

export function PayPalButton({ busy, onClick, testid, children }) {
  return (
    <button type="button" disabled={busy} onClick={onClick} data-testid={testid}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#ffc439] px-5 text-sm font-semibold text-slate-900 transition-[filter,transform] hover:brightness-95 active:scale-[0.98] disabled:opacity-60">
      {busy ? "…" : <>{children} <PayPalMark /></>}
    </button>
  );
}

export function PayModal({ tier, me, onClose, initial = "monthly", initialMode = "auto" }) {
  const { L } = useL();
  const [period, setPeriod] = useState(initial);
  const [mode, setMode] = useState(initialMode);
  const [busy, setBusy] = useState(false);
  const key = `${tier}_${period}`, p = PP_PRICES[key], loyal = me?.inv_pack && tier !== "player";
  const [quote, setQuote] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => { let on = true; setQuote(null); api.post("/paypal/quote", { lookup_key: key, mode, origin_url: window.location.origin }).then((q) => on && setQuote(q), () => on && setQuote({ error: true })); return () => { on = false; }; }, [key, mode, retry]);
  const intro = quote?.intro;
  const price = quote?.amount ? quote.amount.replace(".", ",").replace(",00", "") : "…";
  const days = period === "monthly" ? L("1 month (31 days)", "1 mese (31 giorni)") : L("1 year (366 days)", "1 anno (366 giorni)");
  const go = async () => { setBusy(true); if (!(await startPayPal(key, mode, L))) setBusy(false); };
  const qc = useQueryClient();
  const freeTrial = async () => {
    setBusy(true);
    try { await api.post("/paypal/trial", { lookup_key: key }); await qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Your 14 free days have started!", "I tuoi 14 giorni gratis sono partiti!")); onClose(); }
    catch (e) { toast.error(e.response?.data?.detail === "trial_used" ? L("The free trial was already used on this account.", "La prova gratuita è già stata usata su questo account.") : L("Could not start the trial, try again in a moment.", "Non riesco ad avviare la prova, riprova tra un momento.")); setBusy(false); }
  };
  const day = (t) => new Date(t * 1000).toLocaleDateString();
  const opt = (on, set, testid, title, desc) => (
    <button type="button" onClick={set} data-testid={testid} className={`rounded-md border p-3 text-left transition-colors ${on ? "border-amber-500/70 bg-amber-500/10" : "border-border hover:border-amber-500/40"}`}>
      <div className="font-medium text-amber-100">{title}</div><div className="mt-0.5 text-xs text-muted-foreground">{desc}</div>
    </button>);
  return (
    <Modal open onClose={onClose} title={`${L("Plan", "Piano")} ${L(...NAMES[tier])}`} testid="pay-dialog">
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-2" data-testid="pay-period">
          {opt(period === "monthly", () => setPeriod("monthly"), "pay-period-monthly", L("Monthly", "Mensile"), `${PP_PRICES[`${tier}_monthly`][loyal ? 1 : 0]} € / ${L("month", "mese")}`)}
          {opt(period === "yearly", () => setPeriod("yearly"), "pay-period-yearly", L("Yearly", "Annuale"), `${PP_PRICES[`${tier}_yearly`][loyal ? 1 : 0]} € / ${L("year", "anno")}`)}
        </div>
        <div><div className="eyebrow mb-2">{L("Choose how to pay", "Scegli la modalità di pagamento")}</div>
          <div className="grid gap-2 sm:grid-cols-2" data-testid="pay-mode">
            {opt(mode === "auto", () => setMode("auto"), "pay-mode-auto", L("Automatic renewal", "Rinnovo automatico"), period === "monthly" ? L("PayPal charges every month; cancel whenever you want.", "PayPal addebita ogni mese; annulli quando vuoi.") : L("PayPal charges every year; cancel whenever you want.", "PayPal addebita ogni anno; annulli quando vuoi."))}
            {opt(mode === "manual", () => setMode("manual"), "pay-mode-manual", L("Manual payment", "Pagamento manuale"), L(`You pay once for ${period === "monthly" ? "1 month" : "1 year"} and renew when you want.`, `Paghi una volta per ${period === "monthly" ? "1 mese" : "1 anno"} e rinnovi quando vuoi.`))}
          </div></div>
        <div className="rounded-md border bg-background/60 p-3" data-testid="pay-summary">
          <div className="flex justify-between gap-2"><span>{L(...NAMES[tier])} · {period === "monthly" ? L("monthly", "mensile") : L("yearly", "annuale")}</span><b className="font-mono text-amber-200" data-testid="pay-summary-price">{price} €</b></div>
          <div className="mt-1 text-xs text-muted-foreground">{mode === "auto" ? (period === "monthly" ? L("Renews every month until you cancel", "Si rinnova ogni mese finché non annulli") : L("Renews every year until you cancel", "Si rinnova ogni anno finché non annulli")) : `${L("Lasts", "Dura")} ${days} · ${L("no automatic renewal", "nessun rinnovo automatico")}`}</div>
          {quote?.error && <div className="mt-1 text-xs text-red-300" data-testid="pay-quote-error">{L("Price not available right now.", "Prezzo non disponibile in questo momento.")} <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)} data-testid="pay-quote-retry">{L("Try again", "Riprova")}</button></div>}
          {quote?.lower && <div className="mt-1 text-xs text-amber-200" data-testid="pay-summary-lower">{L(`Cheaper plan: it starts on ${day(quote.start || me.pro_until)}, when your current plan ends; until then you keep your current plan.`, `Piano meno costoso: parte il ${day(quote.start || me.pro_until)}, alla scadenza del piano attuale; fino ad allora tieni il piano attuale.`)}</div>}
          {quote?.trial && <div className="mt-1 text-xs text-emerald-300" data-testid="pay-summary-trial">{L(`14 days free: the first charge is on ${day(quote.start)}. Cancel before then and you pay nothing.`, `14 giorni gratis: il primo addebito è il ${day(quote.start)}. Se annulli prima non paghi nulla.`)}</div>}
          {quote?.start > 0 && !quote.trial && !quote.lower && <div className="mt-1 text-xs text-emerald-300" data-testid="pay-summary-start">{L(`No double payment: the first charge is on ${day(quote.start)}, when your current plan ends.`, `Nessun doppio pagamento: il primo addebito è il ${day(quote.start)}, alla scadenza del piano attuale.`)}</div>}
          {intro && <div className="mt-1 text-xs text-emerald-300" data-testid="pay-summary-offer">{period === "yearly" ? L(`Welcome offer: the first year at ${price} €, then ${p[1]} € a year.`, `Offerta di benvenuto: il primo anno a ${price} €, poi ${p[1]} € all'anno.`) : mode === "auto" ? L(`Welcome offer: ${price} € for the first 3 months, then ${p[1]} €.`, `Offerta di benvenuto: ${price} € per i primi 3 mesi, poi ${p[1]} €.`) : L("Welcome offer: valid on your first 3 monthly payments.", "Offerta di benvenuto: vale sui tuoi primi 3 pagamenti mensili.")}</div>}
          <div className="mt-1 text-xs text-muted-foreground">{L("VAT included. You can pay with your PayPal account or a card through PayPal.", "IVA inclusa. Puoi pagare con il conto PayPal o con una carta tramite PayPal.")}</div>
        </div>
        <PayPalButton busy={busy || !quote?.amount} onClick={go} testid="pay-paypal">{L("Pay with", "Paga con")}</PayPalButton>
        {mode === "manual" && quote?.trial_free && <Button variant="outline" className="w-full" disabled={busy} onClick={freeTrial} data-testid="pay-free-trial">{L("Try 14 days free, without paying", "Prova 14 giorni gratis, senza pagare")}</Button>}
      </div>
    </Modal>
  );
}
