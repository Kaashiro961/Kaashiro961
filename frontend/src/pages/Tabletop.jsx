import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Dices, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DangerButton, Empty, Field, Modal, PageHead, VisToggle } from "@/components/common";
import { useCamp, useList, useMutate } from "@/lib/api";
import { useL } from "@/lib/i18n";

export const DEFAULT_MAP = { image: "", grid: 50, cols: 30, rows: 20, gridColor: "#94a3b8", showGrid: true, bg: "#1b2433" };

export default function Tabletop() {
  const { cid } = useParams();
  const { L } = useL();
  const nav = useNavigate();
  const { data: list = [], isLoading } = useList(cid, "sessions");
  const m = useMutate("sessions", cid);
  const [name, setName] = useState(null);
  const [hidden, setHidden] = useState(false);
  const { gm } = useCamp(cid);
  const add = gm && <Button onClick={() => { setName(""); setHidden(false); }} data-testid="new-session-button"><Plus className="mr-1 h-4 w-4" />{L("New scene", "Nuova scena")}</Button>;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Virtual tabletop", "Tavolo virtuale")} title={L("Scenes", "Scene")} sub={L("One screen for the whole table: share it and play.", "Un solo schermo per tutto il tavolo: condividilo e gioca.")}>{list.length > 0 && add}</PageHead>
      {!isLoading && !list.length && <Empty icon={Dices} testid="sessions-empty" title={L("No scenes yet", "Nessuna scena")} desc={L("Create a scene, upload a battlemap and place your tokens.", "Crea una scena, carica una mappa tattica e posiziona i segnalini.")}>{add}</Empty>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((s) => (
          <div key={s.id} className="panel card-hover p-5" data-testid={`session-card-${s.id}`}>
            <Link to={s.id} className="font-display text-xl text-amber-100 hover:underline" data-testid={`open-session-${s.id}`}>{s.name}</Link>
            <div className="mt-2 flex gap-2"><span className="chip">{s.tokens.length} {L("tokens", "segnalini")}</span><span className="chip">{L("Round", "Round")} {s.round}</span></div>
            {gm && <div className="mt-4 flex flex-wrap justify-end gap-2"><VisToggle name="sessions" cid={cid} doc={s} /><DangerButton testid={`delete-session-${s.id}`} onConfirm={() => m.remove.mutate(s.id)}>{L("Delete", "Elimina")}</DangerButton></div>}
          </div>))}
      </div>
      <Modal open={name !== null} onClose={() => setName(null)} title={L("New scene", "Nuova scena")} testid="session-dialog">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) m.create.mutateAsync({ name: name.trim(), map: DEFAULT_MAP, hidden }).then((s) => nav(s.id)); }}>
          <Field label={L("Name", "Nome")}><Input autoFocus required value={name || ""} onChange={(e) => setName(e.target.value)} data-testid="session-name-input" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-500" checked={hidden} onChange={(e) => setHidden(e.target.checked)} data-testid="session-hidden" />{L("Hidden from players until I reveal it", "Nascosta ai giocatori finché non la rivelo")}</label>
          <div className="flex justify-end"><Button type="submit" data-testid="session-save-button">{L("Create", "Crea")}</Button></div>
        </form>
      </Modal>
    </div>
  );
}
