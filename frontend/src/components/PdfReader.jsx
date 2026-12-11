import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fileUrl } from "@/lib/api";
import { useL } from "@/lib/i18n";

pdfjs.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL}/pdf.worker.min.js`;

// In-app PDF reader: page navigation, zoom, text search and quick bookmarks.
export function PdfReader({ manual, onBookmarks }) {
  const { L } = useL();
  const canvas = useRef(null), texts = useRef({});
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1.2);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState(L("Loading…", "Caricamento…"));
  const [label, setLabel] = useState("");
  useEffect(() => {
    let off = false; texts.current = {}; setDoc(null); setPage(1); setMsg(L("Loading…", "Caricamento…"));
    fetch(fileUrl(manual.file)).then((r) => r.arrayBuffer()).then((data) => pdfjs.getDocument({ data }).promise).then((d) => { if (!off) { setDoc(d); setMsg(""); } }, () => !off && setMsg(L("Could not open this PDF", "Non riesco ad aprire questo PDF")));
    return () => { off = true; };
  }, [manual.file]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!doc || !canvas.current) return undefined;
    let task = null, off = false;
    doc.getPage(page).then((p) => { if (off) return; const vp = p.getViewport({ scale: zoom }), c = canvas.current; c.width = vp.width; c.height = vp.height; task = p.render({ canvasContext: c.getContext("2d"), viewport: vp }); task.promise.catch(() => {}); });
    return () => { off = true; task?.cancel(); };
  }, [doc, page, zoom]);
  const go = (n) => doc && setPage(Math.max(1, Math.min(doc.numPages, Number(n) || 1)));
  const textOf = async (n) => (texts.current[n] ??= (await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(" ").toLowerCase());
  const search = async () => {
    const t = q.trim().toLowerCase();
    if (!doc || !t) return;
    setMsg(L("Searching…", "Cerco…"));
    for (let i = 1; i <= doc.numPages; i++) { const n = ((page + i - 1) % doc.numPages) + 1; if ((await textOf(n)).includes(t)) { setPage(n); setMsg(`${L("Found on page", "Trovato a pagina")} ${n}`); return; } }
    setMsg(L("Not found", "Nessun risultato"));
  };
  const marks = manual.bookmarks || [];
  return (
    <div className="flex h-full min-h-0 flex-col gap-2" data-testid="pdf-reader">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Button size="sm" variant="secondary" className="h-8 px-2" onClick={() => go(page - 1)} data-testid="pdf-prev">‹</Button>
        <Input className="h-8 w-14 px-1 text-center" value={page} onChange={(e) => go(e.target.value)} data-testid="pdf-page" /><span className="text-muted-foreground">/ {doc?.numPages || "…"}</span>
        <Button size="sm" variant="secondary" className="h-8 px-2" onClick={() => go(page + 1)} data-testid="pdf-next">›</Button>
        <Button size="sm" variant="secondary" className="h-8 px-2" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))} data-testid="pdf-zoom-out">−</Button>
        <Button size="sm" variant="secondary" className="h-8 px-2" onClick={() => setZoom((z) => Math.min(3, z + 0.2))} data-testid="pdf-zoom-in">+</Button>
        <form className="flex flex-1 gap-1" onSubmit={(e) => { e.preventDefault(); search(); }}><Input className="h-8 min-w-24 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Search in the text…", "Cerca nel testo…")} data-testid="pdf-search" /><Button size="sm" className="h-8" type="submit" data-testid="pdf-search-go">{L("Find", "Trova")}</Button></form>
      </div>
      {msg && <p className="text-xs text-amber-200" data-testid="pdf-msg">{msg}</p>}
      <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="pdf-bookmarks">
        {marks.map((b, i) => <span key={i} className="chip normal-case"><button onClick={() => go(b.page)} data-testid={`pdf-mark-${i}`}>{b.label} · p. {b.page}</button>{onBookmarks && <button className="ml-1 text-muted-foreground hover:text-red-300" aria-label="remove" onClick={() => onBookmarks(marks.filter((_, j) => j !== i))}>×</button>}</span>)}
        {onBookmarks && <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (label.trim()) { onBookmarks([...marks, { page, label: label.trim().slice(0, 80) }]); setLabel(""); } }}><Input className="h-7 w-40" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} placeholder={L("Bookmark this page as…", "Segnalibro per questa pagina…")} data-testid="pdf-mark-label" /><Button size="sm" variant="outline" className="h-7 px-2" type="submit" data-testid="pdf-mark-add">+</Button></form>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-md border bg-slate-900"><canvas ref={canvas} className="mx-auto block" data-testid="pdf-canvas" /></div>
    </div>
  );
}
