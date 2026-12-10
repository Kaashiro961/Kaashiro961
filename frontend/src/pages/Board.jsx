import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { ClueBoard } from "@/components/ClueBoard";
import { PageHead } from "@/components/common";
import { api, useCamp, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";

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
  useEffect(() => {
    let stop = false;
    const pull = () => Date.now() > hold.current && api.get(`/campaigns/${cid}/board`).then((b) => !stop && Date.now() > hold.current && setBoard(b), () => {});
    pull();
    const iv = setInterval(pull, 4000);
    return () => { stop = true; clearInterval(iv); };
  }, [cid]);
  const put = ({ board: next }) => { hold.current = Date.now() + 3000; setBoard(next); api.put(`/campaigns/${cid}/board`, next).catch(() => toast.error(L("Could not save the board", "Bacheca non salvata"))); };
  return (
    <div data-testid="shared-board-page">
      {!embedded && <PageHead title={L("Clue board", "Bacheca degli indizi")} sub={L("Shared by the master and the whole group: everyone sees the same cards and threads.", "Condivisa tra master e gruppo: tutti vedono gli stessi cartellini e gli stessi fili.")} />}
      {board ? <ClueBoard nb={{ board }} put={put} canEdit shared gm={gm} onShow={onShow} faces={faces} entities={entities} cid={cid} /> : <p className="text-sm text-muted-foreground" data-testid="board-locked">{camp?.pro === false ? L("The shared clue board is part of the master's Pro plan.", "La lavagna degli indizi condivisa fa parte del piano Pro del master.") : "…"}</p>}
      {board && <CaseTimeline cards={board.cards} L={L} />}
    </div>
  );
}

// The clues in the order they reached the table, one block per day of play.
function CaseTimeline({ cards, L }) {
  const KIND = { clue: ["Clue", "Indizio", "#eab308"], suspect: ["Suspect", "Sospettato", "#ef4444"], place: ["Place", "Luogo", "#22c55e"], image: ["Image", "Immagine", "#94a3b8"], face: ["Identikit", "Identikit", "#94a3b8"], entity: ["Codex", "Codex", "#94a3b8"], note: ["Note", "Nota", "#fde047"] };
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
