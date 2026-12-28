import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { FilePlus2, Lock, RotateCcw } from "lucide-react";
import { ClueBoard } from "@/components/ClueBoard";
import { Modal, PageHead } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, useCamp, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { boardLabel } from "@/lib/atmo";

// One clue board for the whole campaign: master and players see and edit the same cards and threads.
export default function Board({ embedded, onShow }) {
  const { cid } = useParams();
  const { L } = useL();
  const { gm, camp } = useCamp(cid);
  const [board, setBoard] = useState(null);
  const hold = useRef(0);
  const { data: chars = [] } = useList(cid, "characters");
  const { data: entities = [] } = useList(cid, "entities");
  const faces = chars.flatMap((c) => (c.extra?.notebook?.faces || []).map((f) => ({ ...f, name: `${f.name} (${c.name})` })));
  const [cases, setCases] = useState(null);
  const refresh = () => api.get(`/campaigns/${cid}/cases`).then(setCases, () => {});
  useEffect(() => {
    let stop = false;
    const pull = () => { if (Date.now() > hold.current) { api.get(`/campaigns/${cid}/board`).then((b) => !stop && Date.now() > hold.current && setBoard(b), () => {}); api.get(`/campaigns/${cid}/cases`).then((c) => !stop && setCases(c), () => {}); } };
    pull();
    const iv = setInterval(pull, 4000);
    return () => { stop = true; clearInterval(iv); };
  }, [cid]);
  const put = ({ board: next }) => { hold.current = Date.now() + 3000; setBoard(next); api.put(`/campaigns/${cid}/board`, next).catch((e) => { if (e.response?.status === 409) { hold.current = 0; toast.error(L("The board was switched to another case: reloaded.", "La bacheca è passata a un altro caso: ricaricata.")); api.get(`/campaigns/${cid}/board`).then(setBoard, () => {}); } else toast.error(L("Could not save the board", "Bacheca non salvata")); }); };
  const act = (body, done) => api.post(`/campaigns/${cid}/cases`, body).then(() => { hold.current = 0; api.get(`/campaigns/${cid}/board`).then(setBoard); refresh(); toast.success(done); }, () => toast.error(L("Could not update the case", "Caso non aggiornato")));
  return (
    <div data-testid="shared-board-page">
      {!embedded && <PageHead title={boardLabel(camp, L)} sub={L("Shared by the master and the whole group: everyone sees the same cards and threads.", "Condivisa tra master e gruppo: tutti vedono gli stessi cartellini e gli stessi fili.")} />}
      {board && <CaseHeader board={board} put={put} act={act} L={L} />}
      {board ? <ClueBoard nb={{ board }} put={put} canEdit shared gm={gm} onShow={onShow} faces={faces} entities={entities} cid={cid} /> : <p className="text-sm text-muted-foreground" data-testid="board-locked">{camp?.pro === false ? L("The shared clue board is part of the master's Pro plan.", "La lavagna degli indizi condivisa fa parte del piano Pro del master.") : "…"}</p>}
      {board && cases && <CaseHistory cases={cases} act={act} L={L} />}
      {board && <CaseTimeline cards={board.cards} L={L} />}
    </div>
  );
}

// Active case: editable title, Close Case (with an outcome) and New Clue Board; closed cases can be reopened.
function CaseHeader({ board, put, act, L }) {
  const [dlg, setDlg] = useState(""), [txt, setTxt] = useState("");
  const closed = board.status === "closed";
  const title = board.title || L("Untitled case", "Caso senza titolo");
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/25 bg-[#1a1209]/60 px-3 py-2" data-testid="case-header">
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${closed ? "bg-slate-600 text-slate-100" : "bg-emerald-700 text-emerald-50"}`} data-testid="case-status">{closed ? L("Closed", "Chiuso") : L("Active", "Attivo")}</span>
      <Input key={board.case_id || "case"} defaultValue={board.title || ""} placeholder={title} maxLength={80} onBlur={(e) => { if ((board.title || "") !== e.target.value.trim()) put({ board: { ...board, title: e.target.value.trim() } }); }} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="h-9 min-w-0 flex-1 border-transparent bg-transparent font-display text-xl text-amber-100 hover:border-amber-500/30 focus:border-amber-500/50" data-testid="case-title" />
      {closed ? <Button size="sm" onClick={() => act({ action: "reopen" }, L("Case reopened", "Caso riaperto"))} data-testid="case-reopen"><RotateCcw className="mr-1 h-4 w-4" />{L("Reopen case", "Riapri caso")}</Button>
        : <Button size="sm" variant="outline" onClick={() => { setTxt(""); setDlg("close"); }} data-testid="case-close"><Lock className="mr-1 h-4 w-4" />{L("Close case", "Chiudi caso")}</Button>}
      <Button size="sm" variant="secondary" onClick={() => { setTxt(""); setDlg("new"); }} data-testid="case-new"><FilePlus2 className="mr-1 h-4 w-4" />{L("New clue board", "Nuova bacheca")}</Button>
      <Modal open={!!dlg} onClose={() => setDlg("")} title={dlg === "close" ? L("Close the case", "Chiudi il caso") : L("New clue board", "Nuova bacheca")} testid="case-dialog">
        <p className="mb-2 text-sm text-muted-foreground">{dlg === "close" ? L("The board is saved, with every card and thread, in the Case History. A fresh board opens for the next case.", "La bacheca viene salvata con tutti i cartellini e i fili nella Cronologia dei casi. Si apre una bacheca nuova per il prossimo caso.") : L("The current board stays saved in the Case History, where you can reopen it anytime.", "La bacheca attuale resta salvata nella Cronologia dei casi, da dove puoi riaprirla quando vuoi.")}</p>
        <Input value={txt} maxLength={dlg === "close" ? 300 : 80} onChange={(e) => setTxt(e.target.value)} placeholder={dlg === "close" ? L("Outcome (optional): who did it?", "Esito (facoltativo): chi è stato?") : L("Title of the new case", "Titolo del nuovo caso")} data-testid="case-dialog-input" />
        <div className="mt-3 flex justify-end"><Button onClick={() => { act(dlg === "close" ? { action: "close", note: txt } : { action: "new", title: txt }, dlg === "close" ? L("Case closed and saved", "Caso chiuso e salvato") : L("New board ready", "Nuova bacheca pronta")); setDlg(""); }} data-testid="case-dialog-confirm">{dlg === "close" ? L("Close & start fresh", "Chiudi e ricomincia") : L("Create board", "Crea bacheca")}</Button></div>
      </Modal>
    </div>
  );
}

// Every case of the campaign: click one to load it onto the board (the current one is kept in the history).
function CaseHistory({ cases, act, L }) {
  const all = [cases.active, ...[...cases.cases].reverse()];
  return (
    <section className="mt-8" data-testid="case-history">
      <h2 className="eyebrow mb-3">{L("Case history", "Cronologia dei casi")}</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{all.map((c, i) => { const closed = c.status === "closed", date = c.closed_at || c.opened_at; return (
        <button key={c.id || i} disabled={c.current} onClick={() => act({ action: "open", id: c.id }, L("Case loaded on the board", "Caso caricato sulla bacheca"))} data-testid={`case-item-${c.current ? "current" : c.id}`}
          className={`rounded-lg border p-3 text-left transition-colors ${c.current ? "border-amber-400/60 bg-amber-500/10" : "hover:border-amber-500/40 hover:bg-accent"}`}>
          <div className="flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${closed ? "bg-slate-600 text-slate-100" : "bg-emerald-700 text-emerald-50"}`}>{closed ? L("Closed", "Chiuso") : L("Active", "Attivo")}</span>{c.current && <span className="eyebrow text-amber-300">{L("On the board", "In bacheca")}</span>}</div>
          <div className="mt-1 truncate font-semibold text-amber-100">{c.title || L("Untitled case", "Caso senza titolo")}</div>
          <div className="text-xs text-muted-foreground">{date ? new Date(date).toLocaleDateString() : "—"} · {c.count} {L("cards", "cartellini")}</div>
          {c.note && <div className="mt-1 line-clamp-2 text-xs italic text-slate-300">{c.note}</div>}
        </button>); })}</div>
    </section>
  );
}

// The clues in the order they reached the table, one block per day of play.
function CaseTimeline({ cards, L }) {
  const KIND = { clue: ["Clue", "Indizio", "#15803d"], suspect: ["Person", "Persona", "#b91c1c"], place: ["Place", "Luogo", "#d97706"], image: ["Image", "Immagine", "#94a3b8"], face: ["Identikit", "Identikit", "#94a3b8"], entity: ["Codex", "Codex", "#94a3b8"], note: ["Note", "Nota", "#fde047"] };
  const shown = cards.filter((c) => c.at && !c.hidden).sort((a, b) => a.at.localeCompare(b.at));
  const days = [...new Set(shown.map((c) => new Date(c.at).toLocaleDateString()))];
  return (
    <section className="mt-8" data-testid="case-timeline">
      <h2 className="eyebrow mb-3">{L("Case timeline", "Cronologia del caso")}</h2>
      {!shown.length && <p className="text-sm text-muted-foreground">{L("Revealed clues will line up here, session after session.", "Gli indizi rivelati si metteranno in fila qui, sessione dopo sessione.")}</p>}
      <ol className="space-y-5 border-l border-amber-500/30 pl-5">{days.map((d, i) => (
        <li key={d} className="relative" data-testid={`timeline-day-${i}`}>
          <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full bg-amber-400" />
          <div className="text-sm font-semibold text-amber-200">{L("Session", "Sessione")} {i + 1} · {d}</div>
          <ul className="mt-2 space-y-1.5">{shown.filter((c) => new Date(c.at).toLocaleDateString() === d).map((c) => { const k = KIND[c.kind] || KIND.clue; return (
            <li key={c.id} className="flex items-start gap-2 text-sm" data-testid={`timeline-item-${c.id}`}>
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: k[2] }} />
              <span className="w-12 shrink-0 text-xs text-muted-foreground">{new Date(c.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              <span className="min-w-0 break-words"><span className="eyebrow mr-2">{L(k[0], k[1])}</span>{c.text || L("Untitled", "Senza titolo")}{c.note && <span className="block whitespace-pre-wrap text-xs text-muted-foreground">{c.note}</span>}</span>
            </li>); })}</ul>
        </li>))}</ol>
    </section>
  );
}
