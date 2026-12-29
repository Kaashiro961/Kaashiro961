import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Check, Crown, Gift, Minus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { Modal } from "@/components/common";
import { reportConversion } from "@/lib/googleAds";
import { PayModal } from "@/components/PayPalCheckout";

// [base, handbook-owner price, intro price for the first 3 months]
const PRICES = { player_monthly: ["0,99"], player_yearly: ["10"], adv_monthly: ["2,99", "1,99", "1,49"], adv_yearly: ["29", "19", "25,50"], pro_monthly: ["5,99", "4,99", "2,99"], pro_yearly: ["59", "49", "50"] };
const ORDER = ["free", "player", "adv", "pro"];

const CARDS = {
  free: { name: ["Free", "Free"], tag: null, pitch: ["To try Grimvault with your table.", "Per provare Grimvault con il tuo tavolo."],
    items: [["1 campaign, up to 4 players", "1 campagna, fino a 4 giocatori"], ["3 character sheets", "3 schede personaggio"], ["Tabletop and SRD 5.2.1 compendium", "Tavolo virtuale e compendio SRD 5.2.1"], ["2 AI generations and 5 solo turns to try", "2 generazioni IA e 5 turni in solitaria di prova"]] },
  player: { name: ["Player", "Giocatore"], tag: ["For players", "Per giocatori"], pitch: ["For those who play at someone else's table.", "Per chi gioca al tavolo di un altro."],
    items: [["Unlimited character sheets, also as PDF", "Schede personaggio illimitate, anche in PDF"], ["Your own 3D dice and pointer", "Dadi 3D e puntatore personalizzati"], ["AI character and portrait from a description", "Personaggio e ritratto creati dall'IA da una descrizione"], ["AI build test: advice and a practice fight", "Test IA della build: consigli e combattimento di prova"], ["Solo play with the AI master (40 turns a month), readable by your master", "Gioco in solitaria con il master IA (40 turni al mese), leggibile dal tuo master"], ["Investigator's Handbook to read as a player", "Manuale dell'Investigatore da leggere come giocatore"]] },
  adv: { name: ["Adventurer", "Avventuriero"], tag: ["For new masters", "Per i nuovi master"], pitch: ["Everything in Player, plus the tools to run small campaigns.", "Tutto del Giocatore, pi\u00f9 gli strumenti per guidare piccole campagne."],
    items: [["Up to 3 campaigns, 5 players each", "Fino a 3 campagne, 5 giocatori ciascuna"], ["Investigative campaigns and the clue board", "Campagne investigative e lavagna degli indizi"], ["Up to 5 PDF manuals, read by AI into rules and style", "Fino a 5 manuali PDF, letti dall'IA in regole e stile"], ["Fog of War", "Nebbia di Guerra"]] },
  pro: { name: ["Master", "Master"], tag: ["Most chosen", "Pi\u00f9 scelto"], pitch: ["Everything in Adventurer, without limits.", "Tutto dell'Avventuriero, senza limiti."],
    items: [["Unlimited campaigns, sheets and players", "Campagne, schede e giocatori illimitati"], ["Unlimited manuals, shared read-only with your table", "Manuali illimitati, condivisi in sola lettura con il tavolo"], ["40 AI generations and 150 solo turns a month", "40 generazioni IA e 150 turni in solitaria al mese"], ["Solo summaries in the log and clues to the board", "Riassunti della solitaria nel diario e indizi in bacheca"], ["Audio and webcam at the tabletop, full campaign backup", "Audio e webcam nel tavolo virtuale, backup completo della campagna"]] },
};

const Y = true, N = false;
const ROWS = [
  [["Campaigns you create", "Campagne che crei"], ["1", "1", "3", "\u221e"]],
  [["Players per campaign", "Giocatori per campagna"], ["4", "4", "5", "\u221e"]],
  [["Character sheets", "Schede personaggio"], ["3", "\u221e", "\u221e", "\u221e"]],
  [["Sheet as PDF", "Scheda in PDF"], [N, Y, Y, Y]],
  [["Custom dice and pointer", "Dadi e puntatore personalizzati"], [N, Y, Y, Y]],
  [["AI generations a month", "Generazioni IA al mese"], [["2 to try", "2 di prova"], "10", "10", "40"]],
  [["AI character, portrait and build test", "Personaggio, ritratto e test build con l'IA"], [N, Y, Y, Y]],
  [["Solo turns with the AI master", "Turni in solitaria con il master IA"], [["5 to try", "5 di prova"], "40", "40", "150"]],
  [["Investigator's Handbook to read", "Manuale dell'Investigatore da leggere"], [N, Y, Y, Y]],
  [["Investigative campaigns and clue board", "Campagne investigative e lavagna degli indizi"], [N, N, Y, Y]],
  [["Personal PDF manuals", "Manuali PDF personali"], [["1 \u00b7 15 MB", "1 \u00b7 15 MB"], ["1 \u00b7 15 MB", "1 \u00b7 15 MB"], ["5 \u00b7 100 MB", "5 \u00b7 100 MB"], ["\u221e \u00b7 500 MB", "\u221e \u00b7 500 MB"]]],
  [["AI reading of manuals (rules and style)", "Lettura IA dei manuali (regole e stile)"], [N, N, Y, Y]],
  [["Fog of War", "Nebbia di Guerra"], [N, N, Y, Y]],
  [["Manuals shared with the table", "Manuali condivisi con il tavolo"], [N, N, N, Y]],
  [["Solo summaries and clues to the board", "Riassunti solitaria e indizi in bacheca"], [N, N, N, Y]],
  [["Audio and webcam, campaign backup", "Audio e webcam, backup della campagna"], [N, N, N, Y]],
];

function Cell({ v, L }) {
  if (v === true) return <Check className="mx-auto h-4 w-4 text-amber-400" />;
  if (v === false) return <Minus className="mx-auto h-4 w-4 text-muted-foreground/50" />;
  return <span>{Array.isArray(v) ? L(...v) : v}</span>;
}

function Compare({ L, tier }) {
  return (
    <div className="mt-12 overflow-x-auto" data-testid="plan-compare">
      <h2 className="font-display text-2xl text-amber-100">{L("Compare the plans", "Confronta i piani")}</h2>
      <table className="mt-4 w-full min-w-[40rem] border-collapse text-sm">
        <thead><tr className="border-b border-amber-200/15 text-left"><th className="py-2 pr-4 font-normal text-muted-foreground">{L("What you get", "Cosa ottieni")}</th>
          {ORDER.map((t) => <th key={t} className={`px-3 py-2 text-center font-display text-base ${t === tier ? "text-amber-300" : "text-amber-100"}`}>{L(...CARDS[t].name)}</th>)}</tr></thead>
        <tbody>{ROWS.map(([label, vals], i) => (
          <tr key={i} className="border-b border-amber-200/5" data-testid={`plan-row-${i}`}><td className="py-2 pr-4">{L(...label)}</td>
            {vals.map((v, j) => <td key={j} className={`px-3 py-2 text-center ${ORDER[j] === tier ? "bg-amber-400/5" : ""}`}><Cell v={v} L={L} /></td>)}</tr>))}</tbody>
      </table>
    </div>
  );
}

function usePayment(ret, qc) {
  const [paying, setPaying] = useState(ret ? "wait" : "");
  const [starts, setStarts] = useState(0);
  useEffect(() => {
    if (paying !== "wait" || !ret) return undefined;
    let stop = false, n = 0;
    const tick = async () => {
      const r = await api.post("/paypal/confirm", ret).catch((e) => (e.response?.status === 404 ? { status: "failed" } : null));
      if (stop) return;
      if (r?.status === "paid" && r.queued) { setPaying("queued"); setStarts(r.starts); qc.invalidateQueries({ queryKey: ["me"] }); return; }
      if (r?.status === "paid") {
        const key = `ads_conv_${ret.id}`;
        if (!sessionStorage.getItem(key)) { reportConversion("PURCHASE", { value: Number(r.amount) || 0, currency: "EUR", transaction_id: ret.id }); sessionStorage.setItem(key, "1"); }
        setPaying("paid"); qc.invalidateQueries({ queryKey: ["me"] }); return; }
      if (r?.status === "scheduled") { setPaying("scheduled"); qc.invalidateQueries({ queryKey: ["me"] }); return; }
      if (["failed", "cancelled", "mismatch", "unknown"].includes(r?.status) || ++n > 20) { setPaying(r?.status === "cancelled" ? "cancelled" : "failed"); return; }
      setTimeout(tick, 2500);
    };
    tick();
    return () => { stop = true; };
  }, [paying, ret, qc]);
  return [paying, starts];
}

function Card({ t, me, L, busy, buy }) {
  const c = CARDS[t], cur = me?.tier === t, paid = me && me.tier !== "free" && !me.trial, loyal = me?.inv_pack && t !== "player";
  const [base, low, intro] = PRICES[`${t}_monthly`] || ["0"];
  const yearly = PRICES[`${t}_yearly`];
  const canBuy = me && t !== "free" && !me.pro_forever && !cur;
  const lower = paid && ORDER.indexOf(t) < ORDER.indexOf(me.tier);
  const until = me?.pro_until ? new Date((me.pro_mode === "auto" && !me.pro_cancelled && me.next_charge ? me.next_charge : me.pro_until) * 1000).toLocaleDateString() : "";
  return (
    <section className={`panel flex flex-col p-6 ${cur ? "border-amber-500/60" : ""}`} data-testid={`plan-${t}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="eyebrow flex items-center gap-1 text-amber-300">{t === "pro" && <Crown className="h-4 w-4" />}{L(...c.name)}</span>
        {c.tag && <span className="chip chip-on normal-case" data-testid={`plan-${t}-badge`}>{L(...c.tag)}</span>}
      </div>
      <div className="mt-2 font-display text-3xl" data-testid={`plan-${t}-price`}>{loyal ? <><s className="text-lg text-muted-foreground">{base} €</s> {low} €</> : <>{base} €</>}{t !== "free" && <span className="text-base text-muted-foreground"> / {L("month", "mese")}</span>}</div>
      {loyal && intro && me.pack_offer_days > 0 && <div className="text-sm text-emerald-300">{intro} € {L("for the first 3 months", "per i primi 3 mesi")}</div>}
      {yearly && <div className="text-sm text-muted-foreground">{L("or", "oppure")} {yearly[loyal ? 1 : 0]} € {L("a year", "all'anno")}</div>}
      {loyal && <span className="mt-1 inline-block w-fit rounded bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-slate-950" data-testid={`plan-${t}-loyal`}>{L("Handbook owner discount", "Sconto possessore del Manuale")}</span>}
      <p className="mt-3 text-sm text-muted-foreground">{L(...c.pitch)}</p>
      <ul className="mt-4 flex-1 space-y-2 text-sm">{c.items.map((x) => <li key={x[0]} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />{L(...x)}</li>)}</ul>
      {cur && <p className="mt-5 text-sm text-amber-200" data-testid={`plan-${t}-current`}>{t === "free" ? L("Your current plan", "Il tuo piano attuale") : me.pro_forever ? L("You are the owner: Master forever, free.", "Sei il proprietario: Master per sempre, gratis.") : me.trial ? `${L("Free trial until", "Prova gratuita fino al")} ${until}${me.pro_cancelled ? "" : ` · ${L("then it renews", "poi si rinnova")}`}` : me.pro_cancelled ? `${L("Active until", "Attivo fino al")} ${until}` : `${L("Active, renews around", "Attivo, si rinnova intorno al")} ${until}`}</p>}
      {canBuy && <div className="mt-5 flex flex-wrap gap-2">
        <Button disabled={!!busy} onClick={() => buy(t, "monthly")} data-testid={`plan-buy-${t}-monthly`}>{`${L("Monthly", "Mensile")} · ${loyal ? low : base} €`}</Button>
        <Button variant="secondary" disabled={!!busy} onClick={() => buy(t, "yearly")} data-testid={`plan-buy-${t}-yearly`}>{`${L("Yearly", "Annuale")} · ${yearly[loyal ? 1 : 0]} €`}</Button>
      </div>}
      {cur && t !== "free" && ["manual", "stripe"].includes(me.pro_mode) && me.pro_cancelled && <Button size="sm" variant="secondary" className="mt-3 w-fit" onClick={() => buy(t, String(me.pro_plan || "").includes("yearly") ? "yearly" : "monthly")} data-testid={`plan-renew-${t}`}>{me.pro_mode === "stripe" ? L("Continue with PayPal", "Continua con PayPal") : L("Renew now (days add up)", "Rinnova ora (i giorni si sommano)")}</Button>}
      {canBuy && paid && <p className="mt-2 text-xs text-muted-foreground" data-testid={`plan-change-note-${t}`}>{lower ? L(`Cheaper plan: it starts on ${new Date(me.pro_until * 1000).toLocaleDateString()}, when your current plan ends. Until then you keep everything you have now.`, `Piano meno costoso: parte il ${new Date(me.pro_until * 1000).toLocaleDateString()}, alla scadenza del piano attuale. Fino ad allora tieni tutto quello che hai ora.`) : L("Higher plan: it starts right away and replaces your current one.", "Piano superiore: parte subito e sostituisce quello attuale.")}</p>}
      {cur && me.next_plan && <p className="mt-2 text-xs text-amber-200" data-testid={`plan-next-${t}`}>{L("Next plan booked from", "Piano successivo prenotato dal")} {new Date(me.pro_until * 1000).toLocaleDateString()}: {me.next_plan.startsWith("player") ? L("Player", "Giocatore") : me.next_plan.startsWith("adv") ? L("Adventurer", "Avventuriero") : "Master"}</p>}
    </section>
  );
}

function Notices({ paying, starts, me, L, pathname }) {
  return <>
    {paying === "wait" && <p className="mt-6 rounded-md border border-amber-500/40 p-3 text-sm" data-testid="payment-wait">{L("Checking the payment with PayPal…", "Sto verificando il pagamento con PayPal…")}</p>}
    {paying === "queued" && <p className="mt-6 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-200" data-testid="payment-queued">{L(`Payment confirmed: your new plan is booked and starts on ${new Date(starts * 1000).toLocaleDateString()}, when the current one ends.`, `Pagamento confermato: il nuovo piano è prenotato e parte il ${new Date(starts * 1000).toLocaleDateString()}, alla scadenza di quello attuale.`)}</p>}
    {paying === "scheduled" && <p className="mt-6 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-200" data-testid="payment-scheduled">{me?.trial ? L("Automatic renewal active: your 14 free days have started, PayPal charges only when they end.", "Rinnovo automatico attivo: i tuoi 14 giorni gratis sono partiti, PayPal addebita solo alla loro fine.") : L("Automatic renewal active: PayPal charges at the end of the period you already paid.", "Rinnovo automatico attivo: PayPal addebita alla fine del periodo che hai già pagato.")}</p>}
    {paying === "paid" && <p className="mt-6 rounded-md border border-emerald-500/50 bg-emerald-500/10 p-3 text-sm text-emerald-200" data-testid="payment-ok">{L("Payment confirmed by PayPal: your plan is active. Thank you!", "Pagamento confermato da PayPal: il tuo piano è attivo. Grazie!")}</p>}
    {paying === "failed" && <p className="mt-6 rounded-md border border-red-500/50 p-3 text-sm text-red-200" data-testid="payment-failed">{L("PayPal has not confirmed the payment. If you were charged, reload this page in a minute.", "PayPal non ha confermato il pagamento. Se ti è stato addebitato, ricarica questa pagina tra un minuto.")}</p>}
    {(pathname.endsWith("/cancel") || paying === "cancelled") && <p className="mt-6 rounded-md border p-3 text-sm text-muted-foreground" data-testid="payment-cancelled">{L("Payment cancelled, nothing was charged.", "Pagamento annullato, non è stato addebitato nulla.")}</p>}
    {me?.pro_status === "past_due" && <p className="mt-6 rounded-md border border-red-500/50 p-3 text-sm text-red-200" data-testid="payment-past-due">{L("PayPal could not charge your renewal: the plan stays active while PayPal retries.", "PayPal non è riuscito ad addebitare il rinnovo: il piano resta attivo mentre PayPal riprova.")} {me.paypal_manage && <a href={me.paypal_manage} target="_blank" rel="noreferrer" className="underline">{L("Fix it on PayPal", "Sistemalo su PayPal")}</a>}</p>}
    {me && !me.pro_forever && !me.trial_used && me.tier === "free" && <p className="mt-6 flex gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-100" data-testid="plan-trial-offer"><Gift className="h-5 w-5 shrink-0" />{L("14 days free on any plan: with automatic renewal PayPal charges only after 14 days (cancel before and you pay nothing); with manual payment you start right away without paying.", "14 giorni gratis su qualsiasi piano: con il rinnovo automatico PayPal addebita solo dopo 14 giorni (se annulli prima non paghi nulla); con il pagamento manuale parti subito senza pagare.")}</p>}
    {me && <p className="mt-3 flex gap-2 rounded-md border border-amber-400/50 bg-amber-400/10 p-3 text-sm text-amber-100" data-testid="plan-pack-discount"><BookOpen className="h-5 w-5 shrink-0" /><span>{L("With the Investigator's Handbook (lifetime pack), for 30 days after buying it: half price for the first 3 months (Adventurer 1,49 € and Master 2,99 € a month) or a discounted first year (Adventurer 25,50 €, Master 50 €). After that, or if you subscribe later, 1 € less every month forever: Adventurer 1,99 €/month or 19 €/year, Master 4,99 €/month or 49 €/year.", "Con il Manuale dell'Investigatore (pacchetto a vita), nei 30 giorni dopo l'acquisto: metà prezzo per i primi 3 mesi (Avventuriero 1,49 € e Master 2,99 € al mese) oppure il primo anno scontato (Avventuriero 25,50 €, Master 50 €). Dopo, o se ti abboni più tardi, 1 € in meno ogni mese per sempre: Avventuriero 1,99 €/mese o 19 €/anno, Master 4,99 €/mese o 49 €/anno.")} {!me.inv_pack && <Link to="/manuali" className="underline" data-testid="plan-pack-link">{L("See the handbook", "Vedi il manuale")}</Link>}</span></p>}
    {me && !me.pro_forever && <p className="mt-3 rounded-md border p-3 text-sm text-muted-foreground" data-testid="plan-change-info">{L("You can change plan whenever you want, to a more expensive or a cheaper one: a higher plan starts right away, a cheaper one starts when your current plan ends, so you never lose days you paid for.", "Puoi cambiare piano quando vuoi, sia verso uno più costoso sia verso uno meno costoso: il piano superiore parte subito, quello meno costoso parte alla scadenza del piano attuale, così non perdi mai giorni già pagati.")}</p>}
    {me?.inv_pack && me.pack_offer_days > 0 && !me.plus && <p className="mt-6 rounded-md border border-amber-400/60 bg-amber-400/10 p-3 text-sm text-amber-100" data-testid="plan-pack-offer">{L(`Welcome offer: start an Adventurer or Master subscription within ${me.pack_offer_days} days to get 50% off the first 3 months, plus the handbook-owner price forever!`, `Offerta di benvenuto: attiva un abbonamento Avventuriero o Master entro ${me.pack_offer_days} giorni per avere il 50% di sconto sui primi 3 mesi, più il prezzo ridotto da possessore del Manuale per sempre!`)}</p>}
  </>;
}

export default function Plan() {
  const { L } = useL();
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const ret = useMemo(() => { const kind = params.get("kind"), id = kind === "sub" ? params.get("subscription_id") : params.get("token"); return pathname.endsWith("/paypal") && id ? { kind, id } : null; }, [params, pathname]);
  const sessionId = ret?.id;
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const [pay, setPay] = useState(null);
  const [paying, starts] = usePayment(ret, qc);
  const buy = (tier, period) => setPay({ tier, period });
  const busy = "";
  const cancel = async () => {
    try { await api.post("/payments/cancel"); qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Renewal cancelled: the plan stays active until the end of the period.", "Rinnovo annullato: il piano resta attivo fino a fine periodo.")); }
    catch { toast.error(L("Could not cancel", "Annullamento non riuscito")); }
  };
  const [welcome, setWelcome] = useState(false);
  useEffect(() => { if (paying === "paid" && me?.inv_pack && sessionStorage.getItem("gv-pack") === sessionId) { sessionStorage.removeItem("gv-pack"); setWelcome(true); } }, [paying, me?.inv_pack, sessionId]);
  return (
    <div className="mx-auto max-w-7xl px-6 py-12" data-testid="plan-page">
      <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300" data-testid="plan-back">← {L("Campaigns", "Campagne")}</Link>
      <h1 className="mt-4 font-display text-4xl text-amber-100">{L("Plans", "Piani")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{L("Every plan is personal: what you unlock is for your account. Players at a table each choose their own plan.", "Ogni piano è personale: quello che sblocchi vale per il tuo account. Al tavolo ogni giocatore sceglie il proprio piano.")}</p>
      <p className="mt-2 text-xs text-muted-foreground"><Link to="/impostazioni" className="underline hover:text-amber-300" data-testid="plan-settings">{L("Manage or cancel subscription", "Gestisci o annulla l'abbonamento")}</Link></p>
      <Notices paying={paying} starts={starts} me={me} L={L} pathname={pathname} />
      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">{ORDER.map((t) => <Card key={t} t={t} me={me} L={L} busy={busy} buy={buy} />)}</div>
      <Compare L={L} tier={me?.tier} />
      {pay && <PayModal tier={pay.tier} initial={pay.period} me={me} onClose={() => setPay(null)} />}
      <p className="mt-10 text-sm text-muted-foreground" data-testid="plan-manuals-link">{L("Looking for the Investigator's Handbook and its Lifetime Pack?", "Cerchi il Manuale dell'Investigatore e il suo Pacchetto a Vita?")} <Link to="/manuali" className="text-amber-300 underline">{L("Open the Manuals page", "Apri la pagina Manuali")}</Link></p>
      <Modal open={welcome} onClose={() => setWelcome(false)} title={L("Welcome to the investigation, Detective!", "Benvenuto nell'indagine, Detective!")} testid="pack-welcome">
        <div className="space-y-3 text-sm"><p>{L("The Investigator's Handbook and the Clue Board are now unlocked forever on your account.", "Il Manuale dell'Investigatore e la Clue Board sono ora sbloccati per sempre sul tuo account.")}</p>
          <p className="rounded-md border border-amber-400/50 bg-amber-400/10 p-3 text-amber-100">{L("Exclusive offer: within 30 days, 50% off your first 3 months on Adventurer (€1.49/mo) or Master (€2.99/mo), or the first year at €25.50 / €50; then the handbook-owner price forever (Adventurer €1.99/mo or €19/yr, Master €4.99/mo or €49/yr).", "Offerta esclusiva: entro 30 giorni, 50% di sconto sui primi 3 mesi di Avventuriero (1,49 €/mese) o Master (2,99 €/mese), oppure il primo anno a 25,50 € / 50 €; poi il prezzo da possessore del Manuale per sempre (Avventuriero 1,99 €/mese o 19 €/anno, Master 4,99 €/mese o 49 €/anno).")}</p>
          <div className="flex flex-wrap gap-2"><Link to="/manuali" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" data-testid="pack-welcome-pdf">{L("Read your Handbook", "Leggi il tuo Manuale")}</Link><Button variant="secondary" onClick={() => setWelcome(false)} data-testid="pack-welcome-claim">{L("Claim 50% off", "Richiedi il 50% di sconto")}</Button></div></div>
      </Modal>
      {me?.plus && me.has_subscription && !me.pro_forever && !me.pro_cancelled && <div className="mt-6"><Button size="sm" variant="outline" onClick={cancel} data-testid="plan-cancel">{me.trial ? L("Cancel before the trial ends", "Annulla prima della fine della prova") : L("Cancel renewal", "Annulla il rinnovo")}</Button></div>}
    </div>
  );
}
