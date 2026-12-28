import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dices, Feather, Lock, ScrollText, Send, Waypoints } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DangerButton, Empty, Field, Modal, PageHead } from "@/components/common";
import { rulesOf } from "@/data/investigator";
import { api, useCamp, useList } from "@/lib/api";
import { derive } from "@/lib/charcalc";
import { roll3d } from "@/lib/dice3d";
import { useL } from "@/lib/i18n";

const ROLL = /\[ROLL:\s*([^|\]]{1,40})\|\s*(?:DC|CD)\s*(\d{1,2})\s*\]/i;
const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);

function Setup({ cid, camp, gm, onStart, onClose }) {
  const { L, N, lang } = useL();
  const { data: chars = [] } = useList(cid, "characters");
  const { data: entities = [] } = useList(cid, "entities");
  const skills = rulesOf(camp?.ruleset).skills;
  const [f, setF] = useState({ mode: "new", char: "", name: "", role: "", goal: "", key: [], scene: "", entity_id: "" });
  const [busy, setBusy] = useState(false);
  const set = (p) => setF((o) => ({ ...o, ...p }));
  const ch = chars.find((c) => c.id === f.char);
  const ready = f.mode === "char" ? !!ch : f.name.trim().length > 0;
  const start = () => {
    let body;
    if (f.mode === "char") {
      const d = derive(ch);
      body = { name: ch.name, role: [ch.species, d.cls ? N(d.cls.n) : ch.cls, `${L("level", "livello")} ${d.lvl}`].filter(Boolean).join(" · "), sheet: `PF ${d.hp}, CA ${d.ac}${ch.background ? `, background ${ch.background}` : ""}`, mods: Object.fromEntries(d.skills.map((s) => [N(s.n), s.bonus])) };
    } else body = { name: f.name.trim(), role: f.role, mods: Object.fromEntries(skills.map((s) => [N([s[1], s[2]]), f.key.includes(s[0]) ? 5 : 1])) };
    setBusy(true);
    api.post(`/campaigns/${cid}/solo`, { ...body, lang, goal: f.goal, scene: f.scene, entity_id: f.entity_id }).then(onStart, (e) => { setBusy(false); if (e.response?.status !== 402) toast.error(e.response?.data?.detail || L("Could not start", "Avvio non riuscito")); });
  };
  return (
    <Modal open onClose={onClose} title={L("New solo game", "Nuova partita in solitaria")} testid="solo-setup">
      <div className="space-y-4 text-sm">
        <p className="text-xs text-muted-foreground">{gm ? L("The AI master reads the World Codex of this campaign: places, characters, secrets and clues.", "Il master IA legge il Codex del mondo di questa campagna: luoghi, personaggi, segreti e indizi.") : L("The AI master only knows what your table can see of the World Codex, never the master's secrets. Your master can read this game.", "Il master IA conosce solo quello che il tuo tavolo vede del Codex del mondo, mai i segreti del master. Il tuo master potrà leggere questa partita.")}</p>
        <div className="flex gap-2">
          <button className={`chip normal-case ${f.mode === "new" ? "chip-on" : ""}`} onClick={() => set({ mode: "new" })} data-testid="solo-mode-new">{L("Quick character", "Personaggio rapido")}</button>
          <button className={`chip normal-case ${f.mode === "char" ? "chip-on" : ""}`} disabled={!chars.length} onClick={() => set({ mode: "char" })} data-testid="solo-mode-char">{L("Existing sheet", "Scheda esistente")} ({chars.length})</button>
        </div>
        {f.mode === "char" ? <Field label={L("Character", "Personaggio")}><select className="sel" value={f.char} onChange={(e) => set({ char: e.target.value })} data-testid="solo-char"><option value="">—</option>{chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          : <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={L("Name", "Nome")}><Input maxLength={60} value={f.name} onChange={(e) => set({ name: e.target.value })} data-testid="solo-name" /></Field>
              <Field label={L("Role / archetype", "Ruolo / archetipo")}><Input maxLength={120} value={f.role} placeholder={L("Private detective", "Investigatrice privata")} onChange={(e) => set({ role: e.target.value })} data-testid="solo-role" /></Field>
            </div>
            <Field label={`${L("Key skills (up to 4, +5; the others +1)", "Abilità chiave (fino a 4, +5; le altre +1)")}`}>
              <div className="flex flex-wrap gap-1.5" data-testid="solo-skills">{skills.map((s) => <button type="button" key={s[0]} className={`chip normal-case ${f.key.includes(s[0]) ? "chip-on" : ""}`} onClick={() => set({ key: f.key.includes(s[0]) ? f.key.filter((k) => k !== s[0]) : f.key.length < 4 ? [...f.key, s[0]] : f.key })} data-testid={`solo-skill-${s[0]}`}>{N([s[1], s[2]])}</button>)}</div>
            </Field>
          </>}
        <Field label={L("Starting goal", "Obiettivo iniziale")}><Input maxLength={300} value={f.goal} placeholder={L("Find out who stole the diary", "Scoprire chi ha rubato il diario")} onChange={(e) => set({ goal: e.target.value })} data-testid="solo-goal" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={L("Starting place (Codex)", "Luogo di partenza (Codex)")}><select className="sel" value={f.entity_id} onChange={(e) => set({ entity_id: e.target.value })} data-testid="solo-place"><option value="">{L("The master chooses", "Sceglie il master")}</option>{entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
          <Field label={L("…or describe the scene", "…oppure descrivi la scena")}><Input maxLength={300} value={f.scene} onChange={(e) => set({ scene: e.target.value })} data-testid="solo-scene" /></Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{L("Cancel", "Annulla")}</Button><Button disabled={!ready || busy} onClick={start} data-testid="solo-start">{busy ? "…" : L("Start the game", "Inizia la partita")}</Button></div>
      </div>
    </Modal>
  );
}

function Chat({ sid, info, setCredits, view }) {
  const { L } = useL();
  const [s, setS] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [clue, setClue] = useState(null);
  const [tool, setTool] = useState("");
  const end = useRef(null), started = useRef(false);
  const fail = (code) => toast.error(code === "plan_solo" ? L("You have used all your AI master turns.", "Hai finito i turni con il master IA del tuo piano.") : code === "budget" ? L("The AI balance of the app is exhausted. Try again later.", "Il credito IA dell'app è esaurito. Riprova più tardi.") : L("The master did not answer. Try again.", "Il master non ha risposto. Riprova."), code === "plan_solo" ? { action: { label: L("See plans", "Vedi i piani"), onClick: () => window.location.assign("/plan") } } : undefined);
  const send = async (body, local) => {
    setBusy(true);
    const before = msgs;
    setMsgs([...before, ...(local ? [local] : []), { role: "assistant", content: "" }]);
    try {
      const token = await window.Clerk?.session?.getToken();
      const res = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/solo/${sid}/turn`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "failed");
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "", done = false;
      while (!done) {
        const { value, done: over } = await reader.read();
        if (over) break;
        buf += dec.decode(value, { stream: true });
        const evs = buf.split("\n\n"); buf = evs.pop();
        for (const e of evs) {
          if (!e.startsWith("data: ")) continue;
          const m = JSON.parse(e.slice(6));
          if (m.delta) setMsgs((a) => [...a.slice(0, -1), { role: "assistant", content: a[a.length - 1].content + m.delta }]);
          if (m.error) throw new Error(m.error);
          if (m.done) { done = true; setCredits(m.credits); }
        }
      }
      if (!done) throw new Error("failed");
    } catch (e) { setMsgs(before); if (body.text) setText(body.text); fail(e.message); }
    setBusy(false);
  };
  useEffect(() => { api.get(`/solo/${sid}`).then((d) => { setS(d); setMsgs(d.messages); if (!view && !d.messages.length && !started.current) { started.current = true; send({}); } }); }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);
  const say = () => { const t = text.trim(); if (!t || busy) return; setText(""); send({ text: t }, { role: "user", content: t }); };
  const roll = async (skill, dc) => {
    const r = await roll3d("1d20");
    if (!r) return;
    const d20 = Math.max(1, Math.min(20, r.total)), mod = s?.mods?.[skill.toLowerCase()] ?? 0, total = d20 + mod;
    send({ roll: { d20 } }, { role: "user", content: "", roll: { skill, dc, d20, mod, total, ok: d20 === 20 || (d20 !== 1 && total >= dc) } });
  };
  const lastAi = [...msgs].reverse().find((m) => m.role === "assistant" && m.content);
  const summary = () => { setTool("summary"); api.post(`/solo/${sid}/summary`).then((r) => toast.success(L("Saved in the Timeline (hidden from players)", "Salvato nella Cronologia (nascosto ai giocatori)"), { description: r.text.slice(0, 220) }), (e) => e.response?.status !== 402 && toast.error(e.response?.data?.detail || L("Could not summarise", "Riassunto non riuscito"))).finally(() => setTool("")); };
  const saveClue = () => api.post(`/solo/${sid}/clue`, { text: clue.trim() }).then(() => { setClue(null); toast.success(L("Clue pinned on the board (master only until you reveal it)", "Indizio appuntato in bacheca (solo master finché non lo riveli)")); }, (e) => e.response?.status !== 402 && toast.error(e.response?.data?.detail || L("Could not save", "Salvataggio non riuscito")));
  const cr = info.credits;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_17rem]" data-testid="solo-chat">
      <div className="panel flex h-[70dvh] flex-col p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" data-testid="solo-messages">
          {msgs.map((m, i) => { const tag = m.role === "assistant" && m.content.match(ROLL), last = i === msgs.length - 1; return m.roll ? (
            <div key={i} className="mx-auto w-fit rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-1.5 font-mono text-xs text-amber-100" data-testid={`solo-roll-${i}`}><Dices className="mr-1.5 inline h-3.5 w-3.5" />{m.roll.skill}: d20 {m.roll.d20} {fmt(m.roll.mod)} = <b>{m.roll.total}</b> · {L("DC", "CD")} {m.roll.dc} · <b className={m.roll.ok ? "text-emerald-300" : "text-red-300"}>{m.roll.ok ? L("Success", "Successo") : L("Failure", "Fallimento")}</b></div>
          ) : m.role === "user" ? (
            <div key={i} className="ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-amber-500/15 px-4 py-2 text-sm text-amber-50" data-testid={`solo-user-${i}`}>{m.content}</div>
          ) : (
            <div key={i} className="max-w-[90%] rounded-2xl rounded-bl-sm border border-amber-200/10 bg-[#1b1a17] px-5 py-3 font-serif text-[15px] leading-relaxed text-amber-50/90" data-testid={`solo-ai-${i}`}>
              <p className="whitespace-pre-wrap">{m.content.replace(ROLL, "").trim() || "…"}</p>
              {tag && !view && <Button size="sm" className="mt-3" disabled={!last || busy} onClick={() => roll(tag[1].trim(), Number(tag[2]))} data-testid={`solo-roll-btn-${i}`}><Dices className="mr-1.5 h-4 w-4" />{L("Roll d20", "Tira d20")} · {tag[1].trim()} {fmt(s?.mods?.[tag[1].trim().toLowerCase()] ?? 0)} · {L("DC", "CD")} {tag[2]}</Button>}
            </div>); })}
          <div ref={end} />
        </div>
        {view ? <p className="border-t p-3 text-xs text-muted-foreground" data-testid="solo-readonly">{L("You are reading the game of", "Stai leggendo la partita di")} <b className="text-amber-200">{s?.who || L("a player", "un giocatore")}</b>: {L("only they can play it.", "solo lui o lei può giocarla.")}</p> : <div className="flex gap-2 border-t p-3">
          <textarea rows={2} maxLength={1200} className="flex-1 resize-none rounded-md border bg-background/60 p-2 text-sm" value={text} disabled={busy} placeholder={L("What do you do?", "Cosa fai?")} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); say(); } }} data-testid="solo-input" />
          <Button disabled={busy || !text.trim() || cr.left <= 0} onClick={say} data-testid="solo-send"><Send className="h-4 w-4" /></Button>
        </div>}
      </div>
      <aside className="space-y-4">
        <div className="panel p-4 text-sm" data-testid="solo-character"><div className="eyebrow mb-1">{view ? L("Character", "Personaggio") : L("Your character", "Il tuo personaggio")}</div><div className="font-display text-lg text-amber-100">{s?.name}</div><div className="text-xs text-muted-foreground">{s?.role}</div>{s?.goal && <p className="mt-2 text-xs"><b className="text-amber-200">{L("Goal", "Obiettivo")}:</b> {s.goal}</p>}</div>
        {info.gm && <div className="panel space-y-2 p-4 text-sm" data-testid="solo-tools">
          <div className="eyebrow">{L("After the session", "Dopo la sessione")} {!info.pro && <span className="chip ml-1"><Lock className="mr-1 inline h-3 w-3" />Master</span>}</div>
          {info.pro ? <>
            <Button size="sm" variant="secondary" className="w-full justify-start" disabled={!!tool || busy || msgs.length < 2} onClick={summary} data-testid="solo-summary"><ScrollText className="mr-2 h-4 w-4" />{tool === "summary" ? "…" : L("Summarise & save to log", "Riassumi e salva nel diario")}</Button>
            {info.board && <Button size="sm" variant="secondary" className="w-full justify-start" disabled={busy || !lastAi} onClick={() => setClue((window.getSelection()?.toString() || lastAi.content.replace(ROLL, "")).trim().slice(0, 700))} data-testid="solo-clue"><Waypoints className="mr-2 h-4 w-4" />{L("Extract clue to the board", "Estrai indizio in bacheca")}</Button>}
          </> : <p className="text-xs text-muted-foreground">{L("With the Master plan you can save an automatic summary in the campaign log and turn discoveries into clue cards.", "Con il piano Master salvi un riassunto automatico nel diario della campagna e trasformi le scoperte in indizi della bacheca.")} <Link to="/plan" className="text-amber-300 underline" data-testid="solo-upgrade">{L("See plans", "Vedi i piani")}</Link></p>}
        </div>}
      </aside>
      <Modal open={clue !== null} onClose={() => setClue(null)} title={L("Clue for the board", "Indizio per la bacheca")} testid="solo-clue-dialog">
        <textarea rows={5} maxLength={700} className="w-full rounded-md border bg-background/60 p-2 text-sm" value={clue || ""} onChange={(e) => setClue(e.target.value)} data-testid="solo-clue-text" />
        <p className="text-xs text-muted-foreground">{L("Tip: select a passage in the chat before pressing the button.", "Suggerimento: seleziona un passo nella chat prima di premere il pulsante.")}</p>
        <div className="mt-3 flex justify-end gap-2"><Button variant="ghost" onClick={() => setClue(null)}>{L("Cancel", "Annulla")}</Button><Button disabled={(clue || "").trim().length < 2} onClick={saveClue} data-testid="solo-clue-save">{L("Pin it", "Appunta")}</Button></div>
      </Modal>
    </div>
  );
}

export default function Solo() {
  const { cid } = useParams();
  const { L } = useL();
  const { camp, gm } = useCamp(cid);
  const qc = useQueryClient();
  const { data: info } = useQuery({ queryKey: ["solo", cid], queryFn: () => api.get(`/campaigns/${cid}/solo`), enabled: !!camp });
  const [sid, setSid] = useState(null);
  const [setup, setSetup] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["solo", cid] });
  const setCredits = (credits) => qc.setQueryData(["solo", cid], (o) => (o ? { ...o, credits } : o));
  if (!info) return null;
  const cr = info.credits, free = cr.tier === "free", view = sid && !info.sessions.some((x) => x.id === sid);
  return (
    <div className="mx-auto max-w-6xl" data-testid="solo-page">
      <PageHead eyebrow={L("Solo play", "Gioco in solitaria")} title={L("The AI is your master", "L'IA ti fa da master")} sub={gm ? L("Play your own campaign as a player: the AI narrates, plays the characters of your Codex and asks for dice rolls. You can also read your players' solo games.", "Gioca la tua campagna da giocatore: l'IA narra, interpreta i personaggi del tuo Codex e ti chiede i tiri di dado. Puoi anche leggere le partite in solitaria dei tuoi giocatori.") : L("Play between sessions: the AI narrates with what your table already knows. Your master can read your games to take notes.", "Gioca tra una sessione e l'altra: l'IA narra con quello che il tavolo conosce già. Il tuo master può leggere le tue partite per prendere appunti.")}>
        <span className={`chip normal-case ${cr.left > 0 ? "chip-on" : ""}`} data-testid="solo-turns">{L("Turns left", "Turni rimasti")}: {cr.left}/{cr.limit}{free ? ` · ${L("trial", "di prova")}` : ""}</span>
      </PageHead>
      {cr.left <= 0 && <div className="panel mb-4 border-amber-500/50 p-4 text-sm" data-testid="solo-upsell">{free ? L("You have used your 5 trial turns. Player and Adventurer give 40 turns a month, Master 150.", "Hai usato i 5 turni di prova. Giocatore e Avventuriero ne danno 40 al mese, Master 150.") : `${L("Monthly turns used up. They come back on", "Turni del mese finiti. Tornano il")} ${cr.renews}.`} <Link to="/plan" className="ml-1 text-amber-300 underline">{L("See plans", "Vedi i piani")}</Link></div>}
      {sid ? <>
        <button className="mb-3 text-sm text-muted-foreground hover:text-amber-300" onClick={() => { setSid(null); refresh(); }} data-testid="solo-back">← {L("All games", "Tutte le partite")}</button>
        <Chat key={sid} sid={sid} info={info} setCredits={setCredits} view={view} />
      </> : <>
        <Button className="mb-5" disabled={cr.left <= 0} onClick={() => setSetup(true)} data-testid="solo-new"><Feather className="mr-2 h-4 w-4" />{L("New game", "Nuova partita")}</Button>
        {!info.sessions.length ? <Empty icon={Feather} testid="solo-empty" title={L("No solo game yet", "Ancora nessuna partita")} desc={L("Choose a character and a starting scene: the master begins the story.", "Scegli un personaggio e una scena di partenza: il master comincia la storia.")} />
          : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="solo-list">{info.sessions.map((x) => (
            <div key={x.id} className="panel p-4" data-testid={`solo-card-${x.id}`}>
              <div className="font-display text-lg text-amber-100">{x.name}</div><div className="eyebrow mt-1">{x.role || "—"} · {x.turns} {L("turns", "turni")}</div>
              {x.goal && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{x.goal}</p>}
              <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => setSid(x.id)} data-testid={`solo-open-${x.id}`}>{L("Continue", "Continua")}</Button><DangerButton onConfirm={() => api.del(`/solo/${x.id}`).then(refresh)} testid={`solo-delete-${x.id}`}>{L("Delete", "Elimina")}</DangerButton></div>
            </div>))}</div>}
        {info.gm && info.table.length > 0 && <section className="mt-8" data-testid="solo-table">
          <div className="eyebrow mb-3">{L("Your players' solo games", "Partite in solitaria dei tuoi giocatori")}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{info.table.map((x) => (
            <div key={x.id} className="panel p-4" data-testid={`solo-table-card-${x.id}`}>
              <div className="font-display text-lg text-amber-100">{x.name}</div><div className="eyebrow mt-1">{x.who || "—"} · {x.turns} {L("turns", "turni")}</div>
              {x.goal && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{x.goal}</p>}
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => setSid(x.id)} data-testid={`solo-read-${x.id}`}>{L("Read", "Leggi")}</Button>
            </div>))}</div>
        </section>}
      </>}
      {setup && <Setup cid={cid} camp={camp} gm={gm} onClose={() => setSetup(false)} onStart={(d) => { setSetup(false); refresh(); setSid(d.id); }} />}
    </div>
  );
}
