import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, PageHead } from "@/components/common";
import { fileUrl, useList } from "@/lib/api";
import { derive } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";

export function Portrait({ src, name, className = "h-16 w-16" }) {
  const [bad, setBad] = useState("");
  return src && bad !== src
    ? <img src={fileUrl(src)} alt={name} onError={() => setBad(src)} className={`${className} gv-icon rounded-md border object-cover`} />
    : <div className={`${className} gv-icon flex items-center justify-center rounded-md border bg-amber-500/10 font-display text-xl text-amber-300`}>{(name || "?").slice(0, 1).toUpperCase()}</div>;
}

export default function Characters() {
  const { cid } = useParams();
  const { L, N } = useL();
  const { data: list = [], isLoading } = useList(cid, "characters");
  const add = <Button asChild data-testid="new-character-button"><Link to="new"><Plus className="mr-1 h-4 w-4" />{L("New character", "Nuovo personaggio")}</Link></Button>;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow={L("Party", "Gruppo")} title={L("Characters", "Personaggi")} sub={L("Guided creation with the 5E rules.", "Creazione guidata con le regole 5E.")}>{list.length > 0 && add}</PageHead>
      {!isLoading && !list.length && <Empty icon={Users} testid="characters-empty" title={L("No characters yet", "Nessun personaggio creato")} desc={L("Forge your first adventurer with the step-by-step creator.", "Forgia il tuo primo avventuriero con la procedura guidata.")}>{add}</Empty>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => {
          const d = derive(c);
          return (
            <Link key={c.id} to={c.id} className="panel card-hover flex items-start gap-4 p-4" data-testid={`character-card-${c.id}`}>
              <Portrait src={c.portrait} name={c.name} />
              <div className="min-w-0">
                <h3 className="truncate font-display text-lg text-amber-100">{c.name}</h3>
                <div className="text-sm text-muted-foreground">{d.sp ? N(d.sp.n) : ""} · {d.cls ? N(d.cls.n) : ""} {c.level}</div>
                <div className="mt-2 flex gap-2"><span className="chip">CA {d.ac}</span><span className="chip">PF {d.hp}</span></div>
                {(c.summary || c.appearance) && <p className="mt-2 line-clamp-3 text-xs text-slate-300" data-testid={`character-summary-${c.id}`}>{c.summary || c.appearance}</p>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
