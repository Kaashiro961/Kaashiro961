// Shown while the session is being checked, so protected pages never flash a broken state.
export function AuthSkeleton() {
  return (
    <div className="mx-auto min-h-full max-w-6xl animate-pulse px-4 py-10 sm:px-8" data-testid="auth-skeleton" aria-busy="true">
      <div className="mb-14 flex items-center justify-between">
        <div className="flex items-center gap-3"><div className="h-10 w-10 rounded-full bg-amber-500/15" /><div className="h-5 w-32 rounded bg-slate-700/50" /></div>
        <div className="flex gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-8 w-24 rounded-full bg-slate-700/40" />)}</div>
      </div>
      <div className="mb-8 h-9 w-72 rounded bg-slate-700/50" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-56 rounded-xl border border-amber-500/10 bg-slate-800/40" />)}</div>
    </div>
  );
}
