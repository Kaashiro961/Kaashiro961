import React from "react";
import { api } from "@/lib/api";

// A crash in one page never leaves a black screen: the error is shown, sent to the server log, and the user can go on.
export class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) {
    api.post("/client-error", { message: String(error?.message || error).slice(0, 600), stack: `${String(error?.stack || "").slice(0, 1400)} @@ ${String(info?.componentStack || "").slice(0, 1400)}`, url: window.location.pathname.slice(0, 300) }).catch(() => {});
  }

  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const en = localStorage.getItem("gv-lang") === "en", L = (a, b) => (en ? a : b);
    return (
      <div className="mx-auto max-w-xl p-8 text-center" data-testid="page-error">
        <h2 className="font-display text-2xl text-amber-200">{L("Something went wrong on this page", "Qualcosa è andato storto in questa pagina")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{L("The error has been logged. You can retry or go back: your data is safe.", "L'errore è stato registrato. Puoi riprovare o tornare indietro: i tuoi dati non sono andati persi.")}</p>
        <pre className="mt-4 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-background/60 p-3 text-left text-xs text-red-300" data-testid="page-error-text">{String(error?.message || error)}</pre>
        <div className="mt-4 flex justify-center gap-2">
          <button className="chip chip-on normal-case" onClick={() => this.setState({ error: null })} data-testid="page-error-retry">{L("Retry", "Riprova")}</button>
          <button className="chip normal-case" onClick={() => window.history.back()} data-testid="page-error-back">{L("Go back", "Torna indietro")}</button>
          <button className="chip normal-case" onClick={() => window.location.assign("/")} data-testid="page-error-home">{L("Your campaigns", "Le tue campagne")}</button>
        </div>
      </div>
    );
  }
}
