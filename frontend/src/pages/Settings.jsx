import { UserButton } from "@clerk/react";
import { useQueryClient as useQC, useQuery } from "@tanstack/react-query";
import { Input as NickInput } from "@/components/ui/input";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PayModal } from "@/components/PayPalCheckout";

const ME_TIER = (me) => ({ player: "player", adv: "adv", pro: "pro" })[String(me?.pro_plan || "").split("_")[0]];
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LegalFooter } from "@/components/LegalFooter";
import { Switch } from "@/components/ui/switch";
import { useIcons } from "@/lib/icons";
import { api, planName } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { ProfileExtras } from "@/components/Onboarding";

export default function Settings() {
  const { L } = useL();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const qc = useQC();
  const [busy, setBusy] = useState(false);
  const [switchTo, setSwitchTo] = useState(false);
  const portal = async () => {
    setBusy(true);
    try { const r = await api.post("/payments/portal", { origin_url: window.location.origin }); window.location.assign(r.url); }
    catch (e) { toast.error(e.response?.status === 404 ? L("There is no paid subscription on this account.", "Su questo account non c'è un abbonamento a pagamento.") : L("Could not open the subscription page", "Non riesco ad aprire la pagina dell'abbonamento")); setBusy(false); }
  };
  const plan = planName(me, L);
  const cancel = async () => {
    setBusy(true);
    try { await api.post("/payments/cancel"); await qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Automatic renewal stopped: you are now on manual payment, the plan stays active until the end of the paid period.", "Rinnovo automatico fermato: ora sei con il pagamento manuale, il piano resta attivo fino alla fine del periodo pagato.")); }
    catch { toast.error(L("Could not cancel, try again in a moment.", "Annullamento non riuscito, riprova tra un momento.")); }
    setBusy(false);
  };
  const mode = me?.pro_mode, until = me?.pro_until ? new Date((mode === "auto" && !me.pro_cancelled && me.next_charge ? me.next_charge : me.pro_until) * 1000).toLocaleDateString() : "";
  const state = !me?.plus || me.pro_forever ? "" : me.pro_status === "past_due" ? L("payment pending: PayPal is retrying", "pagamento in sospeso: PayPal sta riprovando") : me.pro_status === "suspended" ? `${L("suspended by PayPal, active until", "sospeso da PayPal, attivo fino al")} ${until}` : mode === "auto" && !me.pro_cancelled ? `${L("active, renews around", "attivo, si rinnova intorno al")} ${until}` : `${L("active until", "attivo fino al")} ${until}`;
  return (
    <div className="mx-auto max-w-3xl px-5 py-10" data-testid="settings-page">
      <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300" data-testid="settings-back">← {L("Campaigns", "Campagne")}</Link>
      <h1 className="mt-4 font-display text-3xl text-amber-100 sm:text-4xl">{L("Settings", "Impostazioni")}</h1>
      <section className="panel mt-6 space-y-1 p-5 text-sm" data-testid="settings-account">
        <div className="eyebrow mb-2">{L("Account", "Account")}</div>
        <NicknameBox me={me} />
        {me && <ProfileExtras me={me} />}
        <p className="pt-2 text-xs text-muted-foreground">{L("Sign-in email (only you see it)", "Email di accesso (la vedi solo tu)")}: {me?.email}</p>
        <p className="text-xs text-muted-foreground">{L("To add a password or connect Google to this account, open the account menu (your avatar) → Manage account.", "Per aggiungere una password o collegare Google a questo account apri il menu dell'account (il tuo avatar) → Gestisci account.")}</p>
        <UserButton />
      </section>
      <section className="panel mt-4 space-y-3 p-5 text-sm" data-testid="settings-subscription">
        <div className="eyebrow">{L("Subscription", "Abbonamento")}</div>
        <p>{L("Current plan", "Piano attuale")}: <b className="text-amber-200" data-testid="settings-plan">{plan}</b>{state && <span data-testid="settings-plan-state"> · {state}</span>}</p>
        {me?.plus && !me.pro_forever && <p className="text-xs text-muted-foreground" data-testid="settings-plan-mode">{L("Payment", "Pagamento")}: {mode === "auto" ? L("PayPal automatic renewal", "rinnovo automatico PayPal") : mode === "manual" ? L("PayPal manual payment (no renewal)", "pagamento manuale PayPal (nessun rinnovo)") : mode === "stripe" ? L("old Stripe subscription: it will not renew, continue with PayPal from the Plans page", "vecchio abbonamento Stripe: non si rinnova, continua con PayPal dalla pagina Piani") : L("trial", "prova")}</p>}
        {me?.next_plan && <p className="text-xs text-amber-200" data-testid="settings-next-plan">{L("Booked plan", "Piano prenotato")}: <b>{me.next_plan.startsWith("player") ? L("Player", "Giocatore") : me.next_plan.startsWith("adv") ? L("Adventurer", "Avventuriero") : "Master"}</b> {L("from", "dal")} {new Date(me.pro_until * 1000).toLocaleDateString()}{me.next_until ? ` ${L("to", "al")} ${new Date(me.next_until * 1000).toLocaleDateString()}` : ""}</p>}

        <div className="flex flex-wrap gap-2">
          {mode === "auto" && !me.pro_cancelled && <Button disabled={busy} onClick={cancel} data-testid="manage-subscription">{busy ? "…" : L("Switch to manual payment", "Passa al pagamento manuale")}</Button>}
          {me?.plus && !me.pro_forever && me.pro_cancelled && ME_TIER(me) && <Button disabled={busy} onClick={() => setSwitchTo(true)} data-testid="settings-switch-auto">{L("Switch to automatic renewal", "Passa al rinnovo automatico")}</Button>}
          {me?.paypal_manage && <Button asChild variant="outline"><a href={me.paypal_manage} target="_blank" rel="noreferrer" data-testid="settings-paypal">{L("Manage on PayPal", "Gestisci su PayPal")}</a></Button>}
          {mode === "stripe" && <Button variant="outline" disabled={busy} onClick={portal} data-testid="settings-stripe-portal">{L("Old Stripe invoices", "Vecchie fatture Stripe")}</Button>}
          <Button asChild variant="secondary"><Link to="/plan" data-testid="settings-plans">{mode === "manual" ? L("Renew now", "Rinnova ora") : L("See plans", "Vedi i piani")}</Link></Button>
        </div>
        <p className="text-xs text-muted-foreground">{L("Payments go through PayPal: Grimvault never sees your card. Switching mode never charges twice: automatic renewal starts when your current period ends, manual payment keeps the days you already paid.", "I pagamenti passano da PayPal: Grimvault non vede mai la tua carta. Cambiare modalità non fa mai pagare due volte: il rinnovo automatico parte alla scadenza del periodo attuale, il pagamento manuale tiene i giorni già pagati.")}</p>
        {switchTo && <PayModal tier={ME_TIER(me)} me={me} initial={String(me.pro_plan || "").includes("yearly") ? "yearly" : "monthly"} initialMode="auto" onClose={() => setSwitchTo(false)} />}
      </section>
      <section className="panel mt-4 space-y-2 p-5 text-sm" data-testid="settings-look">
        <div className="eyebrow">{L("Look", "Aspetto")}</div>
        <IconsSwitch />
        <p className="text-xs text-muted-foreground">{L("When off, portraits and pictures of characters, Codex entries, monsters, items and clue cards are hidden for a text-only layout. It applies to this device.", "Quando è spento, ritratti e immagini di personaggi, voci del Codex, mostri, oggetti e indizi vengono nascosti per una vista di solo testo. Vale per questo dispositivo.")}</p>
      </section>
      <section className="panel mt-4 space-y-2 p-5 text-sm" data-testid="settings-legal">
        <div className="eyebrow">{L("Documents", "Documenti")}</div>
        <div className="flex flex-wrap gap-4"><Link className="underline hover:text-amber-300" to="/privacy" data-testid="settings-privacy">Privacy Policy</Link><Link className="underline hover:text-amber-300" to="/termini" data-testid="settings-terms">{L("Terms of Service", "Termini di Servizio")}</Link><Link className="underline hover:text-amber-300" to="/licenze" data-testid="settings-licenses">{L("Legal notes & licences", "Note Legali e Licenze")}</Link></div>
      </section>
      <LegalFooter />
    </div>
  );
}


export function IconsSwitch({ compact }) {
  const { L } = useL();
  const [on, set] = useIcons();
  return <label className={`flex items-center gap-3 ${compact ? "text-xs text-muted-foreground" : "justify-between"}`}>{L("Show icons", "Mostra icone")}<Switch checked={on} onCheckedChange={set} data-testid="icons-switch" /></label>;
}

export function NicknameBox({ me, first }) {
  const { L } = useL();
  const qc = useQC();
  const [v, setV] = useState(null);
  const val = v ?? me?.nickname ?? "";
  const save = () => api.put("/me/nickname", { nickname: val }).then(() => { qc.invalidateQueries(); toast.success(L("Nickname saved", "Nickname salvato")); }, (e) => toast.error(e.response?.status === 409 ? L("This nickname is taken", "Questo nickname è già in uso") : L("3 to 24 letters, numbers, spaces, . _ -", "Da 3 a 24 lettere, numeri, spazi, . _ -")));
  return (
    <div className="space-y-1" data-testid="nickname-box">
      <label className="eyebrow">{first ? L("Choose your nickname", "Scegli il tuo nickname") : "Nickname"}</label>
      <div className="flex gap-2"><NickInput value={val} maxLength={24} onChange={(e) => setV(e.target.value)} placeholder={me?.name || ""} data-testid="nickname-input" /><Button disabled={val.trim().length < 3 || val === me?.nickname} onClick={save} data-testid="nickname-save">{L("Save", "Salva")}</Button></div>
      <p className="text-xs text-muted-foreground">{L("It is the name the table sees, instead of your email.", "È il nome che vede il tavolo, al posto della tua email.")}</p>
    </div>
  );
}
