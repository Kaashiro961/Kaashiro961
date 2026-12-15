import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useL } from "@/lib/i18n";
import { LangSwitch } from "@/App";
import { LegalFooter } from "@/components/LegalFooter";

const ERRORS = {
  "invalid login credentials": ["Invalid email or password.", "Email o password non validi."],
  "user already registered": ["An account with this email already exists.", "Esiste già un account con questa email."],
  "email not confirmed": ["Please confirm your email first.", "Conferma prima la tua email."],
  "password should be at least 6 characters": ["The password must be at least 6 characters.", "La password deve essere di almeno 6 caratteri."],
  "signups not allowed": ["Sign-ups are currently disabled.", "Le registrazioni sono al momento disattive."],
  "rate limit reached": ["Too many attempts, try again later.", "Troppi tentativi, riprova più tardi."],
};

function friendly(message, lang) {
  if (!message) return "";
  const key = Object.keys(ERRORS).find((k) => message.toLowerCase().includes(k));
  if (key) return ERRORS[key][lang === "it" ? 1 : 0];
  return message;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage({ mode }) {
  const { L, lang } = useL();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fieldErr, setFieldErr] = useState({});

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    const fe = {};
    if (!EMAIL_RE.test(email.trim())) fe.email = L("Enter a valid email.", "Inserisci un'email valida.");
    if (password.length < 6) fe.password = L("The password must be at least 6 characters.", "La password deve essere di almeno 6 caratteri.");
    setFieldErr(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const { error } = mode === "up"
      ? await supabase.auth.signUp({ email: email.trim(), password })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setErr(friendly(error.message, lang));
    setBusy(false);
  };

  return (
    <div className="flex min-h-full flex-col items-center gap-7 overflow-y-auto px-4 py-10 sm:justify-center sm:py-14" data-testid="auth-page">
      <div className="text-center">
        <img src="/icon.svg" alt="Grimvault" className="mx-auto mb-4 w-72 max-w-[85vw] rounded-2xl sm:w-96" data-testid="auth-icon" />
        <div className="font-display text-5xl sm:text-6xl">Grimvault</div>
        <div className="eyebrow mt-2 text-amber-500/80">{L("Compatible with 5th Edition (5E)", "Compatibile con la 5ª Edizione (5E)")}</div>
        <p className="mt-2 text-sm text-muted-foreground">{L("Sign in to open your campaigns or join a friend's.", "Accedi per aprire le tue campagne o unirti a quella di un amico.")}</p>
      </div>
      <form onSubmit={submit} className="panel w-full max-w-md space-y-4 p-6 sm:scale-110 sm:pb-8" data-testid="auth-form" noValidate>
        <label className="block space-y-1">
          <span className="eyebrow">Email</span>
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="auth-email" />
          {fieldErr.email && <span className="text-xs text-red-400">{fieldErr.email}</span>}
        </label>
        <label className="block space-y-1">
          <span className="eyebrow">{L("Password", "Password")}</span>
          <span className="relative block">
            <Input type={show ? "text" : "password"} autoComplete={mode === "up" ? "new-password" : "current-password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="pr-14" data-testid="auth-password" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground" data-testid="auth-toggle-password">
              {show ? L("Hide", "Nascondi") : L("Show", "Mostra")}
            </button>
          </span>
          {fieldErr.password && <span className="text-xs text-red-400">{fieldErr.password}</span>}
        </label>
        {err && <p className="text-sm text-red-400" role="alert" data-testid="auth-error">{err}</p>}
        <Button type="submit" className="w-full" disabled={busy} data-testid="auth-submit">
          {busy ? "…" : mode === "up" ? L("Create account", "Crea account") : L("Sign in", "Accedi")}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          {mode === "up"
            ? <>{L("Already have an account?", "Hai già un account?")} <Link to="/sign-in" className="text-amber-300 underline" data-testid="auth-to-signin">{L("Sign in", "Accedi")}</Link></>
            : <>{L("New here?", "Nuovo qui?")} <Link to="/sign-up" className="text-amber-300 underline" data-testid="auth-to-signup">{L("Create an account", "Crea un account")}</Link></>}
        </p>
      </form>
      <LangSwitch />
      <LegalFooter compact />
    </div>
  );
}
