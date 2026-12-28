import { useState } from "react";
import { Link } from "react-router-dom";
import { FlaskConical, Sparkles, Swords, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/common";
import { api } from "@/lib/api";
import { attacksOf, derive, fmt } from "@/lib/charcalc";
import { useL } from "@/lib/i18n";

const ABS = ["str", "dex", "con", "int", "wis", "cha"];
const ARRAY = [15, 14, 13, 12, 10, 8];
const aiError = (e, L) => {
  const s = e.response?.status, code = e.response?.data?.detail;
  if (s === 402) return; // the plan toast is shown by the api layer
  toast.error(s === 429 || code === "ai_credits" ? L("You have used this month's AI credits.", "Hai finito i crediti IA del mese.") : code === "credits" ? L("The AI service is busy, try again later.", "Il servizio IA è occupato, riprova più tardi.") : L("The AI did not answer. Try again: the credit was given back.", "L'IA non ha risposto. Riprova: il credito ti è stato restituito."));
};

// Allowed choices for the AI, from the campaign's own rules (base, manuals, total conversion).
export function aiOptions(R, coreOff, N) {
  const ok = (x) => !coreOff || x.homebrew;
  const sp = R.species.filter((s) => ok(s) || !R.species.some((y) => y.homebrew)).map((s) => `${s.id}: ${N(s.n)}${s.lin?.length ? ` (lignaggi: ${s.lin.join("; ")})` : ""}`);
  const cl = R.classes.filter(ok).map((c) => `${c.id}: ${N(c.n)} · abilità ${c.skills.join(",")} (scegline ${c.nSkills}) · sottoclassi: ${(c.subs || []).join("; ") || "—"}`);
  const bg = R.backgrounds.map((b) => `${b.id}: ${N(b.n)} (caratteristiche ${(b.abil || []).join(",")}; abilità date ${(b.skills || []).join(",")})`);
  return `SPECIE:\n${sp.join("\n")}\n\nCLASSI:\n${cl.join("\n")}\n\nBACKGROUND:\n${bg.join("\n")}`.slice(0, 24000);
}

// Turns the AI answer into a valid creator state: unknown ids are dropped, abilities forced to the standard array.
export function applyAi(ch, a, R) {
  const cls = R.CLASS[a.cls], bg = R.BACKGROUND[a.background], sp = R.SPECIE[a.species];
  const vals = ABS.map((k) => a.abilities?.[k]);
  const abilities = [...vals].sort((x, y) => y - x).join() === ARRAY.join() ? Object.fromEntries(ABS.map((k, i) => [k, vals[i]])) : ch.abilities;
  const allowed = bg?.abil || [];
  const bonus = Object.fromEntries(Object.entries(a.bg_bonus || {}).filter(([k, v]) => allowed.includes(k) && (v === 1 || v === 2)));
  const skills = cls ? [...new Set(a.skills || [])].filter((k) => cls.skills.includes(k) && !(bg?.skills || []).includes(k)).slice(0, cls.nSkills) : [];
  return { ...ch, name: a.name || ch.name, species: sp ? a.species : ch.species, lineage: sp?.lin?.includes(a.lineage) ? a.lineage : "", cls: cls ? a.cls : ch.cls,
    subclass: cls && ch.level >= 3 && cls.subs.includes(a.subclass) ? a.subclass : "", background: bg ? a.background : ch.background, alignment: a.alignment || ch.alignment,
    abilities, bg_bonus: Object.values(bonus).reduce((s, v) => s + v, 0) === 3 ? bonus : ch.bg_bonus, skills, cantrips: [], spells: [], appearance: a.appearance || ch.appearance, backstory: a.backstory || ch.backstory,
    extra: { ...ch.extra, method: "standard", concept: a.concept || ch.extra.concept, motivation: a.motivation || ch.extra.motivation, likes: a.likes || ch.extra.likes, dislikes: a.dislikes || ch.extra.dislikes } };
}

export function AiCharacter({ cid, ch, R, coreOff, onApply, onClose }) {
  const { L, N, lang } = useL();
  const [text, setText] = useState("");
  const [pic, setPic] = useState(true);
  const [busy, setBusy] = useState("");
  const go = async () => {
    setBusy("char");
    try {
      const a = await api.post("/ai/character", { campaign_id: cid, prompt: text.trim(), options: aiOptions(R, coreOff, N), level: Math.max(1, Number(ch.level) || 1), lang });
      let next = applyAi(ch, a, R);
      if (pic) {
        setBusy("pic");
        const p = await api.post("/ai/portrait", { campaign_id: cid, prompt: `${a.portrait_prompt || a.appearance || text}`.slice(0, 1200) }).catch((e) => { aiError(e, L); return null; });
        if (p?.url) next = { ...next, portrait: p.url };
      }
      onApply(next);
      toast.success(L("Character ready: check every step, change what you like and save.", "Personaggio pronto: controlla ogni passo, cambia quello che vuoi e salva."));
    } catch (e) { aiError(e, L); }
    setBusy("");
  };
  return (
    <Modal open onClose={onClose} title={L("Create with AI", "Crea con l'IA")} testid="ai-char-dialog">
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">{L("Describe who you want to play: the AI chooses species, class, abilities, background, skills and story among the rules of this campaign. You review everything before saving.", "Descrivi chi vuoi giocare: l'IA sceglie specie, classe, caratteristiche, background, abilità e storia tra le regole di questa campagna. Controlli tutto prima di salvare.")}</p>
        <Textarea rows={5} maxLength={1200} value={text} onChange={(e) => setText(e.target.value)} placeholder={L("A grumpy dwarf blacksmith who left the mountain to find his missing brother…", "Una nana fabbra brontolona che ha lasciato la montagna per cercare il fratello scomparso…")} data-testid="ai-char-prompt" />
        <label className="flex items-center gap-2"><input type="checkbox" checked={pic} onChange={(e) => setPic(e.target.checked)} data-testid="ai-char-portrait" />{L("Also paint the portrait (1 more AI credit)", "Disegna anche il ritratto (1 credito IA in più)")}</label>
        <p className="text-xs text-muted-foreground">{L("It uses 1 AI credit of your plan (2 with the portrait). It replaces what you have filled in so far.", "Usa 1 credito IA del tuo piano (2 con il ritratto). Sostituisce quello che hai compilato finora.")}</p>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>{L("Cancel", "Annulla")}</Button>
          <Button disabled={text.trim().length < 3 || !!busy} onClick={go} data-testid="ai-char-go"><Wand2 className="mr-1.5 h-4 w-4" />{busy === "char" ? L("Creating the character…", "Creo il personaggio…") : busy === "pic" ? L("Painting the portrait…", "Disegno il ritratto…") : L("Create", "Crea")}</Button></div>
      </div>
    </Modal>
  );
}

function sheetText(ch, d, N, comp) {
  const spells = [...(ch.cantrips || []), ...(ch.spells || [])].map((id) => comp.spells.find((x) => x.id === id)).filter(Boolean).map((x) => `${N(x.n)} (${x.level || "trucchetto"})`);
  return [`${ch.name}, livello ${d.lvl}: ${d.sp ? N(d.sp.n) : ch.species} · ${d.parts.map((p) => `${p.id} ${p.level}`).join(" / ")}${ch.subclass ? ` (${ch.subclass})` : ""}${d.bg ? ` · background ${N(d.bg.n)}` : ""}`,
    `PF ${d.hp}, CA ${d.ac}, iniziativa ${fmt(d.init)}, velocità ${d.speed} m, competenza ${fmt(d.pb)}`,
    `Caratteristiche: ${ABS.map((k) => `${k} ${d.scores[k]} (${fmt(d.mods[k])})`).join(", ")}`,
    `Tiri salvezza con competenza: ${d.saves.filter((s) => s.prof).map((s) => s.k).join(", ") || "—"}`,
    `Abilità: ${d.skills.filter((s) => s.prof).map((s) => `${N(s.n)} ${fmt(s.bonus)}`).join(", ") || "—"}`,
    `Attacchi: ${attacksOf(ch, d).map((a) => `${N(a.n)} ${fmt(a.hit)} ${a.dmg} ${a.type}`).join("; ") || "—"}`,
    d.spell ? `Incantesimi (CD ${d.spell.dc}, attacco ${fmt(d.spell.atk)}): ${spells.join(", ") || "—"}` : "",
    `Talenti: ${d.feats.join(", ") || "—"}`, `Privilegi: ${d.features.map((f) => (Array.isArray(f.name) ? N(f.name) : f.name)).join(", ")}`,
    `Oggetti equipaggiati: ${(ch.inventory || []).filter((i) => i.equipped).map((i) => i.name).join(", ") || "—"}`].filter(Boolean).join("\n").slice(0, 8000);
}

export function BuildTest({ ch, comp, onClose }) {
  const { L, N, lang } = useL();
  const [busy, setBusy] = useState("");
  const [out, setOut] = useState(null);
  const run = (mode) => { setBusy(mode); api.post("/ai/build", { character_id: ch.id, mode, sheet: sheetText(ch, derive(ch), N, comp), lang }).then((r) => setOut({ mode, ...r }), (e) => aiError(e, L)).finally(() => setBusy("")); };
  return (
    <Modal open onClose={onClose} title={L("AI build test", "Test IA della build")} testid="ai-build-dialog">
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">{L("The AI reads this sheet. Each test uses 1 AI credit of your plan.", "L'IA legge questa scheda. Ogni test usa 1 credito IA del tuo piano.")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" disabled={!!busy} onClick={() => run("advice")} data-testid="ai-build-advice"><Sparkles className="mr-1.5 h-4 w-4" />{busy === "advice" ? "…" : L("Build advice", "Analisi e consigli")}</Button>
          <Button variant="secondary" disabled={!!busy} onClick={() => run("fight")} data-testid="ai-build-fight"><Swords className="mr-1.5 h-4 w-4" />{busy === "fight" ? "…" : L("Practice fight", "Combattimento di prova")}</Button>
        </div>
        {busy && <p className="text-xs text-amber-200" data-testid="ai-build-wait">{L("The AI is studying the sheet, it takes a few seconds…", "L'IA sta studiando la scheda, ci vuole qualche secondo…")}</p>}
        {out && <div className="max-h-[55dvh] overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-background/60 p-3 font-serif text-[15px] leading-relaxed" data-testid="ai-build-result">{out.text}</div>}
        {out?.credits && <p className="text-xs text-muted-foreground" data-testid="ai-build-credits">{L("AI credits left", "Crediti IA rimasti")}: {out.credits.left}/{out.credits.limit}</p>}
      </div>
    </Modal>
  );
}

export const AiLocked = () => {
  const { L } = useL();
  return <p className="text-xs text-muted-foreground"><FlaskConical className="mr-1 inline h-3 w-3" />{L("AI character tools come with the Player plan.", "Gli strumenti IA del personaggio sono inclusi dal piano Giocatore.")} <Link to="/plan" className="text-amber-300 underline">{L("See plans", "Vedi i piani")}</Link></p>;
};
