import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ItemDetail } from "@/components/ItemDetail";
import { useList } from "@/lib/api";
import { buildCompendium, SECTIONS } from "@/lib/compendium";
import { ENTITY_TYPES } from "@/data/rules";
import { useL } from "@/lib/i18n";

export function SearchPalette({ cid, open, setOpen }) {
  const { L, N } = useL();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState(null);
  const { data: homebrew = [] } = useList(cid, "homebrew");
  const { data: entities = [] } = useList(cid, "entities");
  const { data: characters = [] } = useList(cid, "characters");
  const { data: events = [] } = useList(cid, "events");
  const { data: sessions = [] } = useList(cid, "sessions");

  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
  useEffect(() => { if (!open) { setQ(""); setPicked(null); } }, [open]);

  const index = useMemo(() => {
    const comp = buildCompendium(homebrew);
    const rules = SECTIONS.flatMap(([s, en, it]) => comp[s].map((item) => ({ key: item.key, label: N(item.n), alt: item.n[0], group: L(en, it), sub: item.sub, text: item.desc, item })));
    const typeName = Object.fromEntries(ENTITY_TYPES.map(([k, en, it]) => [k, L(en, it)]));
    const strip = (h) => (h || "").replace(/<[^>]+>/g, " ");
    return [
      ...entities.map((e) => ({ key: `e:${e.id}`, label: e.name, group: L("World", "Mondo"), sub: typeName[e.type] || e.type, text: `${e.summary} ${e.tags.join(" ")} ${strip(e.content)}`, to: `/c/${cid}/world/${e.id}` })),
      ...characters.map((c) => ({ key: `c:${c.id}`, label: c.name, group: L("Characters", "Personaggi"), sub: `${c.species} ${c.cls} ${c.level}`, text: c.backstory, to: `/c/${cid}/characters/${c.id}` })),
      ...events.map((e) => ({ key: `ev:${e.id}`, label: e.name, group: L("Timeline", "Cronologia"), sub: `${e.year} ${e.era}`, text: e.description, to: `/c/${cid}/timeline` })),
      ...sessions.map((s) => ({ key: `s:${s.id}`, label: s.name, group: L("Tabletop", "Tavolo"), sub: "", text: "", to: `/c/${cid}/tabletop/${s.id}` })),
      ...rules,
    ];
  }, [homebrew, entities, characters, events, sessions, cid, L, N]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const score = (r) => { const a = r.label.toLowerCase(), b = (r.alt || "").toLowerCase(); return a.startsWith(t) || b.startsWith(t) ? 0 : a.includes(t) || b.includes(t) ? 1 : (r.text || "").toLowerCase().includes(t) || (r.sub || "").toLowerCase().includes(t) ? 2 : 9; };
    return index.map((r) => [score(r), r]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).slice(0, 60).map(([, r]) => r);
  }, [q, index]);

  const choose = (r) => { if (r.to) { setOpen(false); nav(r.to); } else setPicked(r.item); };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent aria-describedby={undefined} data-testid="search-palette" className="max-w-2xl gap-0 p-0">
        <DialogTitle className="sr-only">{L("Search", "Ricerca")}</DialogTitle>
        {picked ? (
          <div className="max-h-[75vh] overflow-y-auto p-6">
            <button onClick={() => setPicked(null)} data-testid="search-back" className="mb-4 flex items-center gap-1 text-sm text-amber-400 hover:underline"><ArrowLeft className="h-4 w-4" />{L("Back to results", "Torna ai risultati")}</button>
            <ItemDetail item={picked} />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b px-4">
              <Search className="h-4 w-4 text-amber-400" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} data-testid="search-input"
                placeholder={L("Search rules, monsters, items, your world…", "Cerca regole, mostri, oggetti, il tuo mondo…")}
                className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" />
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2" data-testid="search-results">
              {!q.trim() && <p className="p-6 text-center text-sm text-muted-foreground">{L("Type to search everything in this campaign and the compendium.", "Scrivi per cercare in tutta la campagna e nel compendio.")}</p>}
              {q.trim() && !results.length && <p className="p-6 text-center text-sm text-muted-foreground" data-testid="search-empty">{L("Nothing found.", "Nessun risultato.")}</p>}
              {results.map((r) => (
                <button key={r.key} onClick={() => choose(r)} data-testid={`search-result-${r.key}`}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-accent">
                  <span><span className="text-sm">{r.label}</span><span className="ml-2 text-xs text-muted-foreground">{r.sub}</span></span>
                  <span className="chip shrink-0">{r.group}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
