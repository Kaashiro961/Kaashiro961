import { useState } from "react";
import { Search, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/common";
import { api, uid } from "@/lib/api";
import { useL } from "@/lib/i18n";

// Glowing magnifying-glass marker for a clue pin (GM secret pins are drawn dashed and violet).
export function PinMarker({ p, g, gm, onOpen }) {
  const cx = p.x + g / 2, cy = p.y + g / 2, r = g * 0.32, col = p.secret ? "#a78bfa" : "#facc15";
  return (
    <g className="cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); onOpen(p); }} data-testid={`vtt-pin-${p.id}`} data-secret={p.secret ? "yes" : "no"}>
      <circle cx={cx} cy={cy} r={r * 1.9} fill={col} fillOpacity="0.16" filter="url(#vtt-pin-glow)"><animate attributeName="fill-opacity" values="0.1;0.3;0.1" dur="2.4s" repeatCount="indefinite" /></circle>
      <circle cx={cx} cy={cy} r={r * 1.15} fill="#0b1220" fillOpacity="0.85" stroke={col} strokeWidth="2" strokeDasharray={p.secret && gm ? "4 3" : undefined} />
      <circle cx={cx - r * 0.18} cy={cy - r * 0.18} r={r * 0.45} fill="none" stroke={col} strokeWidth="2.4" />
      <line x1={cx + r * 0.15} y1={cy + r * 0.15} x2={cx + r * 0.6} y2={cy + r * 0.6} stroke={col} strokeWidth="3" strokeLinecap="round" />
      {gm && p.title && <title>{p.title}</title>}
    </g>
  );
}

// GM: create or edit a pin.
export function PinEditor({ pin, onSave, onDelete, onClose }) {
  const { L } = useL();
  const [f, setF] = useState({ title: "", desc: "", check: "", secret: false, ...pin });
  return (
    <Modal open onClose={onClose} title={pin.id ? L("Clue pin", "Pin indizio") : L("Place clue pin", "Piazza pin indizio")} testid="pin-editor">
      <div className="space-y-3">
        <Input value={f.title} maxLength={80} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={L("Title (e.g. Bloodied letter)", "Titolo (es. Lettera insanguinata)")} data-testid="pin-title" />
        <Textarea rows={4} value={f.desc} maxLength={600} onChange={(e) => setF({ ...f, desc: e.target.value })} placeholder={L("What the investigators find", "Cosa trovano gli investigatori")} data-testid="pin-desc" />
        <Input value={f.check} maxLength={60} onChange={(e) => setF({ ...f, check: e.target.value })} placeholder={L("Skill check (e.g. Investigation DC 13)", "Prova (es. Indagare CD 13)")} data-testid="pin-check" />
        <div className="grid grid-cols-2 gap-2" data-testid="pin-visibility">{[[false, L("Visible when fog is cleared", "Visibile a nebbia rivelata")], [true, L("GM secret", "Segreto del Master")]].map(([v, l]) => (
          <button key={String(v)} onClick={() => setF({ ...f, secret: v })} data-testid={`pin-vis-${v ? "secret" : "fog"}`} className={`rounded-md border px-2 py-2 text-xs transition-colors ${f.secret === v ? "border-amber-400 bg-amber-500/15 text-amber-200" : "text-muted-foreground hover:border-amber-500/40"}`}>{l}</button>))}</div>
        <div className="flex justify-between gap-2">
          {pin.id ? <Button variant="ghost" className="text-red-300" onClick={onDelete} data-testid="pin-delete"><Trash2 className="mr-1 h-4 w-4" />{L("Delete", "Elimina")}</Button> : <span />}
          <Button disabled={!f.title.trim()} onClick={() => onSave({ ...f, id: pin.id || uid(), title: f.title.trim() })} data-testid="pin-save">{L("Save pin", "Salva pin")}</Button>
        </div>
      </div>
    </Modal>
  );
}

// Inspection card: the server checks the reader is close enough before returning the text.
export function PinInspect({ sid, clue, board, onClose }) {
  const { L } = useL();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { const r = await api.post(`/sessions/${sid}/pins/${clue.id}/board`); toast.success(r.already ? L("Already on the Clue Board", "Già sulla Bacheca Indizi") : L("Sent to the Clue Board", "Inviato alla Bacheca Indizi")); }
    catch (e) { toast.error(e.response?.status === 402 ? L("The Clue Board needs the Investigator's Handbook", "La Bacheca Indizi richiede il Manuale dell'Investigatore") : L("Could not send it", "Invio non riuscito")); }
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={clue.title || L("Clue", "Indizio")} testid="pin-inspect">
      <div className="space-y-3 rounded-lg border border-amber-500/25 bg-[#f5ecd7] p-4 text-slate-900">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-800"><Search className="h-4 w-4" />{L("Clue", "Indizio")}</div>
        <p className="whitespace-pre-wrap text-sm" data-testid="pin-inspect-desc">{clue.desc || L("Nothing more to see here.", "Nient'altro da vedere qui.")}</p>
        {clue.check && <span className="inline-block rounded bg-slate-900/10 px-2 py-0.5 text-xs font-semibold" data-testid="pin-inspect-check">{clue.check}</span>}
      </div>
      {board && <Button className="mt-3 w-full bg-emerald-700 text-white hover:bg-emerald-600" disabled={busy} onClick={send} data-testid="pin-send-board"><Send className="mr-1.5 h-4 w-4" />{L("Send to Clue Board", "Invia alla Bacheca Indizi")}</Button>}
    </Modal>
  );
}
