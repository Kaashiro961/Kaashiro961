import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useL } from "@/lib/i18n";
import { LangSwitch } from "@/App";
import { LegalFooter } from "@/components/LegalFooter";

export default function AuthPage({ mode }) {
  const { L } = useL();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = mode === "up"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    if (error) setErr(error.message);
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
      <form onSubmit={submit} className="panel w-full max-w-md space-y-4 p-6 sm:scale-110 sm:pb-8" data-testid="auth-form">
        <label className="block space-y-1">
          <span className="eyebrow">Email</span>
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="auth-email" />
        </label>
        <label className="block space-y-1">
          <span className="eyebrow">{L("Password", "Password")}</span>
          <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} data-testid="auth-password" />
        </label>
        {err && <p className="text-sm text-red-400" data-testid="auth-error">{err}</p>}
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
