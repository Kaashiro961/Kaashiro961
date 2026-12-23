import { UserButton } from "@clerk/react";
import { useQueryClient as useQC } from "@tanstack/react-query";
import { Input as NickInput } from "@/components/ui/input";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LegalFooter } from "@/components/LegalFooter";
import { Switch } from "@/components/ui/switch";
import { useIcons } from "@/lib/icons";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { ProfileExtras } from "@/components/Onboarding";

export default function Settings() {
  const { L } = useL();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const [busy, setBusy] = useState(false);
  const portal = async () => {
    setBusy(true);
    try { const r = await api.post("/payments/portal", { origin_url: window.location.origin }); window.location.assign(r.url); }
    catch (e) { toast.error(e.response?.status === 404 ? L("There is no paid subscription on this account.", "Su questo account non c'è un abbonamento a pagamento.") : L("Could not open the subscription page", "Non riesco ad aprire la pagina dell'abbonamento")); setBusy(false); }
  };
  const plan = !me ? "…" : me.pro_forever ? L("Master (owner, free forever)", "Master (proprietario, gratis per sempre)") : me.trial ? L("Adventurer trial", "Prova gratuita Adventurer") : me.pro ? "Master" : me.plus ? "Adventurer" : L("Free", "Gratuito");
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
        <p>{L("Current plan", "Piano attuale")}: <b className="text-amber-200" data-testid="settings-plan">{plan}</b>{me?.plus && !me.pro_forever && me.pro_until ? ` · ${me.pro_cancelled || me.trial ? L("until", "fino al") : L("renews around", "si rinnova intorno al")} ${new Date(me.pro_until * 1000).toLocaleDateString()}` : ""}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !me?.has_subscription} onClick={portal} data-testid="manage-subscription">{busy ? "…" : L("Manage or cancel subscription", "Gestisci o Annulla Abbonamento")}</Button>
          <Button asChild variant="secondary"><Link to="/plan" data-testid="settings-plans">{L("See plans", "Vedi i piani")}</Link></Button>
        </div>
        <p className="text-xs text-muted-foreground">{me?.has_subscription ? L("Opens the secure Stripe page: change card, download invoices, cancel.", "Apre la pagina sicura di Stripe: cambio carta, fatture, annullamento.") : L("The button becomes active once you have a paid subscription.", "Il pulsante si attiva quando hai un abbonamento a pagamento.")}</p>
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
