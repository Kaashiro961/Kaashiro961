import { useRef, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api, useMutate } from "@/lib/api";
import { useL } from "@/lib/i18n";

export function Modal({ open, onClose, title, children, wide, testid }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent aria-describedby={undefined} data-testid={testid} className={`max-h-[88dvh] w-[calc(100vw-1.25rem)] overflow-y-auto p-4 sm:p-6 ${wide ? "max-w-3xl" : "max-w-lg"}`}>
        <DialogHeader><DialogTitle className="font-display text-xl text-amber-100">{title}</DialogTitle></DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function Empty({ icon: Icon, title, desc, children, testid }) {
  return (
    <div data-testid={testid} className="rise flex flex-col items-center rounded-lg border border-dashed border-amber-500/25 bg-card/40 px-6 py-16 text-center">
      {Icon && <div className="mb-4 rounded-full border border-amber-500/30 bg-amber-500/10 p-4"><Icon className="h-7 w-7 text-amber-400" /></div>}
      <h2 className="text-xl text-amber-100">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{desc}</p>
      {children && <div className="mt-6 flex max-w-full flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function Field({ label, children, className = "" }) {
  return <label className={`block space-y-1 ${className}`}><span className="eyebrow">{label}</span>{children}</label>;
}

export function PageHead({ eyebrow, title, sub, children }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="eyebrow mb-1 text-amber-500/80">{eyebrow}</div>}
        <h1 className="text-3xl font-semibold text-amber-50 sm:text-4xl" data-testid="page-title">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function UploadButton({ accept = "image/*", onUploaded, children, testid, variant = "secondary", size = "sm", big = false }) {
  const [pct, setPct] = useState(0);
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const { L } = useL();
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    if (big && file.size > 100 * 1024 * 1024) return toast.error(L("The file is over 100 MB", "Il file supera i 100 MB"));
    setBusy(true); setPct(0);
    try { onUploaded(big && file.size > 20 * 1024 * 1024 ? await api.uploadBig(file, setPct) : await api.upload(file), file); }
    catch (err) { toast.error(err.response?.data?.detail || L("Upload failed", "Caricamento non riuscito")); }
    finally { setBusy(false); }
  };
  return (
    <>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={pick} data-testid={`${testid}-input`} />
      <Button type="button" variant={variant} size={size} disabled={busy} onClick={() => ref.current.click()} data-testid={testid}>
        {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{busy && pct > 0 ? `${pct}% ` : ""}{children}
      </Button>
    </>
  );
}

export function VisToggle({ name, cid, doc }) {
  const m = useMutate(name, cid);
  const { L } = useL();
  return (
    <Button type="button" size="sm" variant={doc.hidden ? "default" : "outline"} data-testid={`vis-toggle-${doc.id}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); m.update.mutate({ ...doc, hidden: !doc.hidden }); }}>
      {doc.hidden ? <EyeOff className="mr-1 h-4 w-4" /> : <Eye className="mr-1 h-4 w-4" />}{doc.hidden ? L("Hidden from players", "Nascosto ai giocatori") : L("Visible to players", "Visibile ai giocatori")}
    </Button>
  );
}

export function DangerButton({ onConfirm, children, testid, size = "sm" }) {
  const [armed, setArmed] = useState(false);
  const { L } = useL();
  return (
    <Button type="button" size={size} variant={armed ? "destructive" : "outline"} data-testid={testid}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else { setArmed(true); setTimeout(() => setArmed(false), 3000); } }}>
      {armed ? L("Confirm?", "Confermi?") : children}
    </Button>
  );
}
