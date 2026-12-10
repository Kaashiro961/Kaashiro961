import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { ClueBoard } from "@/components/ClueBoard";
import { PageHead } from "@/components/common";
import { api, useList } from "@/lib/api";
import { useL } from "@/lib/i18n";

// One clue board for the whole campaign: master and players see and edit the same cards and threads.
export default function Board() {
  const { cid } = useParams();
  const { L } = useL();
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
      <PageHead title={L("Clue board", "Bacheca degli indizi")} sub={L("Shared by the master and the whole group: everyone sees the same cards and threads.", "Condivisa tra master e gruppo: tutti vedono gli stessi cartellini e gli stessi fili.")} />
      {board ? <ClueBoard nb={{ board }} put={put} canEdit shared faces={faces} entities={entities} cid={cid} /> : <p className="text-sm text-muted-foreground">…</p>}
    </div>
  );
}
