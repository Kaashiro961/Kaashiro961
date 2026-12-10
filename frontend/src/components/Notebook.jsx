import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eraser, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, fileUrl, uid } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { ClueBoard } from "@/components/ClueBoard";

const PARTS = [["species", "Species (human, elf, dwarf…)", "Specie (umano, elfo, nano…)"], ["who", "Sex and age", "Sesso ed età"], ["shape", "Face shape", "Forma del viso"], ["hair", "Hair", "Capelli"], ["eyes", "Eyes and eyebrows", "Occhi e sopracciglia"], ["nose", "Nose", "Naso"], ["mouth", "Mouth, beard", "Bocca, barba"], ["marks", "Distinguishing marks", "Segni particolari"]];

function SketchPad({ pad, onDraw }) {
  const { L } = useL();
  const down = useRef(false);
  const clear = () => { const c = pad.current, x = c.getContext("2d"); x.fillStyle = "#f5f0e6"; x.fillRect(0, 0, c.width, c.height); onDraw(false); };
  useEffect(clear, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = (e) => { const r = pad.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * pad.current.width, ((e.clientY - r.top) / r.height) * pad.current.height]; };
  const start = (e) => { down.current = true; e.currentTarget.setPointerCapture(e.pointerId); const x = pad.current.getContext("2d"); x.strokeStyle = "#1f2937"; x.lineWidth = 2.5; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(...pos(e)); };
  const move = (e) => { if (!down.current) return; const x = pad.current.getContext("2d"); x.lineTo(...pos(e)); x.stroke(); onDraw(true); };
  return (
    <div className="space-y-1">
      <canvas ref={pad} width={320} height={400} className="w-full max-w-[320px] touch-none rounded-md border" style={{ cursor: "crosshair" }} onPointerDown={start} onPointerMove={move} onPointerUp={() => { down.current = false; }} data-testid="identikit-canvas" />
      <Button type="button" size="sm" variant="outline" onClick={clear} data-testid="identikit-clear"><Eraser className="mr-1 h-4 w-4" />{L("Clear", "Cancella")}</Button>
    </div>
  );
}

// Investigator's notebook: case notes and identikits (hand sketch and/or AI sketch from a description).
const poll = async (id) => { for (let i = 0; i < 80; i++) { await new Promise((r) => setTimeout(r, 2500)); const t = await api.get(`/identikit/${id}`); if (t.status === "done") return t; if (t.status === "error") throw new Error(t.error); } throw new Error("timeout"); };

// Pro AI tools: full suspect (text) and scene documents (image). Results are pinned to the shared campaign board.
export function AiTools({ cid, gm }) {
  const { L } = useL();
  const qc = useQueryClient();
  const { data: cr } = useQuery({ queryKey: ["ai-credits", cid], retry: false, queryFn: () => api.get(`/ai/credits?campaign_id=${cid}`).catch(() => null) });
  const [busy, setBusy] = useState("");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("letter");
  const [out, setOut] = useState(null);
  const run = async (kind) => {
    setBusy(kind); setOut(null);
    try { const { id } = await api.post("/ai/generate", { kind, campaign_id: cid, prompt, style }); setOut({ kind, ...(await poll(id)) }); toast.success(L("Done: pinned to the shared clue board.", "Fatto: appeso alla lavagna degli indizi condivisa.")); }
    catch (e) { const code = e.response?.data?.detail || e.message; if (e.response?.status !== 402) toast.error(code === "ai_credits" ? L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.") : code === "credits" ? L("Image credits (Universal Key) need a top-up.", "I crediti immagine (Universal Key) vanno ricaricati.") : L("Generation failed, the credit was returned.", "Generazione non riuscita, il credito è stato restituito.")); }
    finally { setBusy(""); qc.invalidateQueries({ queryKey: ["ai-credits"] }); }
  };
  return (
    <div className="space-y-3 rounded-md border border-amber-500/30 p-3" data-testid="ai-tools">
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-slate-200">{L("AI generator (Pro)", "Generatore IA (Pro)")}</span>
        <span className="text-xs text-muted-foreground" data-testid="ai-credits">{cr ? `${L("AI credits left", "Crediti IA rimasti")}: ${cr.left}/${cr.limit} · ${L("renew on", "si rinnovano il")} ${new Date(cr.renews).toLocaleDateString()}` : L("Part of the master's Pro plan", "Fa parte del piano Pro del master")}</span></div>
      <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={600} placeholder={L("Short prompt: the case, or what the document says…", "Breve spunto: il caso, oppure cosa dice il documento…")} data-testid="ai-prompt" />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={!!busy || !cr} onClick={() => run("suspect")} data-testid="ai-suspect"><Sparkles className="mr-1 h-4 w-4" />{busy === "suspect" ? "…" : L("Generate full suspect", "Genera Sospettato Completo")}</Button>
        {gm && <><select className="sel h-9 w-44" value={style} onChange={(e) => setStyle(e.target.value)} data-testid="ai-style">{[["letter", "Lettera strappata"], ["news", "Articolo di cronaca"], ["telegram", "Telegramma"], ["diary", "Pagina di diario"], ["free", "Immagine libera"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <Button size="sm" variant="secondary" disabled={!!busy || !cr || !prompt.trim()} onClick={() => run("handout")} data-testid="ai-handout">{busy === "handout" ? L("Drawing…", "Sto disegnando…") : L("Generate scene document", "Genera Documento di Scena")}</Button></>}
      </div>
      {out?.kind === "suspect" && out.data && <dl className="grid gap-1 rounded-md bg-background/60 p-3 text-sm sm:grid-cols-[110px_1fr]" data-testid="ai-suspect-result">{[["nome", "Nome"], ["occupazione", "Occupazione"], ["tratto", "Tratto distintivo"], ["alibi", "Alibi dichiarato"], ["segreto", "Segreto (solo master)"]].filter(([k]) => out.data[k]).map(([k, l]) => <div key={k} className="contents"><dt className="eyebrow">{l}</dt><dd className={k === "segreto" ? "text-red-300" : ""}>{out.data[k]}</dd></div>)}</dl>}
      {out?.kind === "handout" && out.url && <a href={fileUrl(out.url)} target="_blank" rel="noreferrer"><img src={fileUrl(out.url)} alt="" className="max-h-72 rounded-md border" data-testid="ai-handout-result" /></a>}
      <p className="text-xs text-muted-foreground">{gm ? L("Scene documents start as master-only on the board: reveal them or show them full screen from the tabletop.", "I documenti nascono come Solo Master sulla lavagna: rivelali o mostrali a schermo intero dal tavolo virtuale.") : L("The suspect's secret is visible only to the master.", "Il segreto del sospettato lo vede solo il master.")}</p>
    </div>
  );
}

export function Notebook({ ch, save, cid, gm }) {
  const { L } = useL();
  const nb = ch.extra?.notebook || {}, notes = nb.notes || [], faces = nb.faces || [];
  const put = (patch) => save({ extra: { ...ch.extra, notebook: { ...nb, ...patch } } });
  const [parts, setParts] = useState({});
  const [name, setName] = useState("");
  const [drawn, setDrawn] = useState(false);
  const [busy, setBusy] = useState("");
  const pad = useRef(null);
  const desc = PARTS.map(([k, en, itn]) => (parts[k]?.trim() ? `${L(en, itn)}: ${parts[k].trim()}` : "")).filter(Boolean).join("; ");
  const addFace = (url, kind) => { put({ faces: [...faces, { id: uid(), name: name.trim() || L("Unknown", "Ignoto"), url, desc, kind }] }); setName(""); };
  const saveSketch = () => {
    setBusy("save");
    pad.current.toBlob(async (blob) => {
      try { const f = await api.upload(new File([blob], "identikit.png", { type: "image/png" })); addFace(f.url, "hand"); toast.success(L("Sketch saved", "Schizzo salvato")); }
      catch { toast.error(L("Could not save the sketch", "Schizzo non salvato")); }
      setBusy("");
    }, "image/png");
  };
  const generate = async () => {
    setBusy("ai");
    try {
      const { id } = await api.post("/identikit", { campaign_id: cid || "", description: desc, sketch: drawn ? pad.current.toDataURL("image/jpeg", 0.85) : "" });
      for (let i = 0; i < 80; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const t = await api.get(`/identikit/${id}`);
        if (t.status === "done") { addFace(t.url, "ai"); toast.success(L("Identikit ready", "Identikit pronto")); return; }
        if (t.status === "error") throw new Error(t.error);
      }
      throw new Error("timeout");
    } catch (e) {
      const code = e.response?.data?.detail || e.message;
      if (code === "plan_identikit") return;
      if (code === "ai_credits") { toast.error(L("This month's AI generations are used up.", "Le generazioni IA di questo mese sono finite.")); return; }
      toast.error(code === "credits" ? L("The image credits (Universal Key) are used up for today or need a top-up.", "I crediti immagine (Universal Key) sono finiti per oggi o vanno ricaricati.") : code === "too_many" ? L("Too many identikits today, try again tomorrow.", "Troppi identikit oggi, riprova domani.") : L("The identikit could not be generated.", "Non sono riuscito a generare l'identikit."));
    } finally { setBusy(""); }
  };
  return (
    <section className="panel space-y-5 p-5" data-testid="notebook">
      <h3 className="eyebrow text-amber-400/90">{L("Investigator's notebook", "Taccuino dell'investigatore")}</h3>
      <div data-testid="notebook-notes">
        <div className="mb-2 flex items-center justify-between"><span className="text-sm text-slate-200">{L("Case notes", "Appunti sul caso")}</span>
          {save && <Button size="sm" variant="secondary" onClick={() => put({ notes: [{ id: uid(), title: "", text: "" }, ...notes] })} data-testid="notebook-add-note">{L("New note", "Nuovo appunto")}</Button>}</div>
        {!notes.length && <p className="text-xs text-muted-foreground">{L("Clues, suspects, places, open questions: write them here.", "Indizi, sospettati, luoghi, domande aperte: scrivili qui.")}</p>}
        <ul className="space-y-2">{notes.map((n) => <li key={n.id} className="rounded-md border bg-background/50 p-2" data-testid={`notebook-note-${n.id}`}>
          <div className="flex gap-2"><Input className="h-8" disabled={!save} defaultValue={n.title} placeholder={L("Title (clue, suspect, place…)", "Titolo (indizio, sospettato, luogo…)")} onBlur={(e) => e.target.value !== n.title && put({ notes: notes.map((x) => (x.id === n.id ? { ...x, title: e.target.value } : x)) })} data-testid={`notebook-note-title-${n.id}`} />
            {save && <button className="text-muted-foreground hover:text-red-400" onClick={() => put({ notes: notes.filter((x) => x.id !== n.id) })} aria-label="delete" data-testid={`notebook-note-del-${n.id}`}><Trash2 className="h-4 w-4" /></button>}</div>
          <Textarea rows={3} className="mt-2" disabled={!save} defaultValue={n.text} placeholder={L("What you found out…", "Cosa hai scoperto…")} onBlur={(e) => e.target.value !== n.text && put({ notes: notes.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)) })} data-testid={`notebook-note-text-${n.id}`} /></li>)}</ul>
      </div>
      <div data-testid="identikit">
        <div className="mb-2 text-sm text-slate-200">{L("Identikit", "Identikit")}</div>
        {save && <div className="grid gap-4 md:grid-cols-[320px_1fr]">
          <SketchPad pad={pad} onDraw={setDrawn} />
          <div className="space-y-2">
            <Input className="h-8" value={name} onChange={(e) => setName(e.target.value)} placeholder={L("Who is it? (name or nickname)", "Chi è? (nome o soprannome)")} data-testid="identikit-name" />
            {PARTS.map(([k, en, itn]) => <Input key={k} className="h-8" value={parts[k] || ""} onChange={(e) => setParts({ ...parts, [k]: e.target.value })} placeholder={L(en, itn)} data-testid={`identikit-part-${k}`} />)}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="secondary" disabled={!drawn || !!busy} onClick={saveSketch} data-testid="identikit-save-sketch">{busy === "save" ? "…" : L("Save my sketch", "Salva il mio schizzo")}</Button>
              <Button size="sm" disabled={(!drawn && !desc) || !!busy} onClick={generate} data-testid="identikit-generate"><Sparkles className="mr-1 h-4 w-4" />{busy === "ai" ? L("Drawing…", "Sto disegnando…") : L("Sketch the face with AI", "Fai lo schizzo del volto con l'IA")}</Button>
            </div>
            <p className="text-xs text-muted-foreground">{L("Draw on the left, describe the parts, or both: the AI only makes a pencil sketch of a face.", "Disegna a sinistra, descrivi le parti, o tutte e due: l'IA fa solo uno schizzo a matita di un volto.")}</p>
          </div>
        </div>}
        {faces.length > 0 && <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="identikit-list">{faces.map((f) => <li key={f.id} className="rounded-md border bg-background/50 p-2" data-testid={`identikit-face-${f.id}`}>
          <a href={fileUrl(f.url)} target="_blank" rel="noreferrer"><img src={fileUrl(f.url)} alt={f.name} className="aspect-[4/5] w-full rounded object-cover" /></a>
          <div className="mt-1 flex items-center justify-between gap-1 text-sm"><span className="truncate">{f.name}</span>{save && <button className="text-muted-foreground hover:text-red-400" onClick={() => put({ faces: faces.filter((x) => x.id !== f.id) })} aria-label="delete" data-testid={`identikit-del-${f.id}`}><Trash2 className="h-4 w-4" /></button>}</div>
          {f.desc && <p className="mt-0.5 line-clamp-3 text-[11px] text-muted-foreground">{f.desc}</p>}</li>)}</ul>}
      </div>
      {save && <AiTools cid={cid} gm={gm} />}
      <ClueBoard nb={nb} put={put} canEdit={!!save} />
    </section>
  );
}
