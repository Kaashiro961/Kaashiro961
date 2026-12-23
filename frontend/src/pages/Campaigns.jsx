import { ImportCampaign } from "@/components/CampaignIO";
import { LegalFooter } from "@/components/LegalFooter";
import { DiceStyle } from "@/components/DiceStyle";
import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { NicknameBox } from "@/pages/Settings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Pencil, Plus, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DangerButton, Empty, Field, Modal, UploadButton } from "@/components/common";
import { LangSwitch } from "@/App";
import { api, fileUrl } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { RULESETS } from "@/data/investigator";

export default function Campaigns() {
  const { L } = useL();
  const qc = useQueryClient();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const [form, setForm] = useState(null);
  const { data: list = [], isLoading } = useQuery({ queryKey: ["campaigns", "all"], queryFn: () => api.get("/campaigns") });
  const done = () => { qc.invalidateQueries({ queryKey: ["campaigns"] }); setForm(null); };
  const save = useMutation({ mutationFn: (b) => (b.id ? api.put(`/campaigns/${b.id}`, b) : api.post("/campaigns", b)), onSuccess: done, onError: (e) => e?.response?.status !== 402 && toast.error(e?.response?.status === 409 ? L("The rules can only change while the campaign has no characters", "Le regole si possono cambiare solo finché la campagna non ha personaggi") : L("Could not save", "Salvataggio non riuscito")) });
  const remove = useMutation({ mutationFn: (id) => api.del(`/campaigns/${id}`), onSuccess: done });
  const { data: allManuals = [] } = useQuery({ queryKey: ["my-manuals"], queryFn: () => api.get("/my/manuals") });
  const myManuals = allManuals.filter((m) => m.status === "ready");
  const blank = { name: "", setting: "", description: "", image: "", ruleset: "dnd2024" };

  const pending = localStorage.getItem("gv-invite");
  if (pending) return <Navigate to={`/join/${pending}`} replace />;
  const back = localStorage.getItem("gv-return");
  if (back) { localStorage.removeItem("gv-return"); if (back.startsWith("/") && !back.startsWith("//")) return <Navigate to={back} replace />; }
  return (
    <div className="mx-auto min-h-full max-w-6xl px-4 py-10 sm:px-8">
      <header className="mb-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="medal"><Swords className="h-5 w-5" /></div>
          <span className="font-display text-xl tracking-wide text-amber-100" data-testid="app-name">Grimvault</span>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3"><Link to="/manuali" className="chip normal-case hover:text-amber-300" data-testid="manuals-link">{L("Manuals", "Manuali")}</Link><Link to="/homebrew-personale" className="chip normal-case hover:text-amber-300" data-testid="my-homebrew-link">{L("Personal homebrew", "Homebrew Personale")}</Link><Link to="/impostazioni" className="chip normal-case hover:text-amber-300" data-testid="settings-link">{L("Settings", "Impostazioni")}</Link><Link to="/plan" className="chip normal-case hover:text-amber-300" data-testid="plan-link">{me?.pro ? "Master" : me?.plus ? "Adventurer" : L("Free plan · upgrade", "Piano gratuito · cambia piano")}</Link><DiceStyle pro={!!me?.pro} /><LangSwitch /><UserButton /></div>
      </header>
      {me && !me.nickname && !me.onboarded && <div className="panel mb-8 max-w-md p-4" data-testid="nickname-first"><NicknameBox me={me} first /></div>}
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow mb-2 text-amber-500/80">{L("Compatible with 5th Edition (5E)", "Compatibile con la 5ª Edizione (5E)")}</div>
          <h1 className="text-4xl font-semibold text-amber-50 sm:text-5xl">{L("Your campaigns", "Le tue campagne")}</h1>
          <p className="mt-3 max-w-xl text-muted-foreground">{L("Everything lives inside a campaign: characters, world, tabletop and homebrew.", "Tutto vive dentro una campagna: personaggi, mondo, tavolo e homebrew.")}</p>
        </div>
        <div className="flex flex-wrap gap-2"><ImportCampaign />{list.length > 0 && <Button onClick={() => setForm(blank)} data-testid="create-campaign-button"><Plus className="mr-1 h-4 w-4" />{L("New campaign", "Nuova campagna")}</Button>}</div>
      </div>

      {!isLoading && !list.length && (
        <Empty icon={Swords} testid="campaigns-empty" title={L("No campaigns yet", "Nessuna campagna")}
          desc={L("Create your first campaign to start building heroes, maps and stories.", "Crea la tua prima campagna per iniziare a gestire eroi, mappe e storie.")}>
          <Button onClick={() => setForm(blank)} data-testid="create-first-campaign-button"><Plus className="mr-1 h-4 w-4" />{L("Create campaign", "Crea campagna")}</Button>
        </Empty>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c, i) => (
          <div key={c.id} className="panel card-hover rise group flex flex-col p-6" style={{ animationDelay: `${i * 50}ms` }} data-testid={`campaign-card-${c.id}`}>
            {c.image && <img src={fileUrl(c.image)} alt="" data-testid={`campaign-cover-${c.id}`} className="-mx-6 -mt-6 mb-5 h-36 w-[calc(100%+3rem)] max-w-none rounded-t-2xl object-cover" />}
            <div className="flex items-center justify-between gap-2"><span className="eyebrow">{c.setting || L("Campaign", "Campagna")}</span><span className={`chip ${c.role === "master" ? "chip-on" : ""}`} data-testid={`campaign-role-${c.id}`}>{c.role === "master" ? "Master" : L("Player", "Giocatore")}</span></div>
            <h2 className="mt-2 text-2xl text-amber-100">{c.name}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5" data-testid={`campaign-books-${c.id}`}>{(c.books || []).map((b) => <span key={b} className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-950" style={{ background: { srd: "#f59e0b", investigator: "#38bdf8", pdf: "#a78bfa" }[b] }}>{{ srd: "5E Classic", investigator: "Investigator", pdf: "Custom PDF" }[b]}</span>)}</div>
            <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted-foreground">{c.description}</p>
            <div className="mt-6 flex items-center justify-between">
              <Link to={`/c/${c.id}`} data-testid={`open-campaign-${c.id}`} className="flex items-center gap-1 text-sm font-medium text-amber-400 hover:underline">{L("Enter", "Entra")}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>
              {c.role === "master" && <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setForm(c)} data-testid={`edit-campaign-${c.id}`} aria-label="edit"><Pencil className="h-4 w-4" /></Button>
                <DangerButton onConfirm={() => remove.mutate(c.id)} testid={`delete-campaign-${c.id}`}>{L("Delete", "Elimina")}</DangerButton>
              </div>}
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} testid="campaign-dialog" title={form?.id ? L("Edit campaign", "Modifica campagna") : L("New campaign", "Nuova campagna")}>
        {form && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (form.name.trim()) save.mutate({ ...form, name: form.name.trim() }); }}>
            <Field label={L("Name", "Nome")}><Input autoFocus required maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="campaign-name-input" /></Field>
            <Field label={L("Setting", "Ambientazione")}><Input value={form.setting} onChange={(e) => setForm({ ...form, setting: e.target.value })} data-testid="campaign-setting-input" /></Field>
            <Field label={L("Description", "Descrizione")}><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="campaign-description-input" /></Field>
            <Field label={L("Choose the manuals of the campaign", "Scegli i Manuali della Campagna")}>
              <div className="grid gap-2 sm:grid-cols-2" data-testid="campaign-ruleset">{RULESETS.map(([k, n, d]) => (
                <button type="button" key={k} onClick={() => setForm({ ...form, ruleset: k })} data-testid={`ruleset-${k}`} className={`rounded-md border p-3 text-left text-sm transition-colors ${(form.ruleset || "dnd2024") === k ? "border-amber-500/70 bg-amber-500/10 text-amber-200" : "hover:border-amber-500/40"}`}>
                  <div className="font-medium">{L(...n)}</div><div className="mt-1 text-xs text-muted-foreground">{L(...d)}</div>
                </button>))}</div>
              <p className="mt-1 text-xs text-muted-foreground">{L("You can change it later, as long as the campaign has no characters.", "Puoi cambiarla anche dopo, finché la campagna non ha personaggi.")}</p>
            </Field>
            {!form.id && myManuals.length > 0 && <Field label={L("Your manuals (personal PDFs & homebrew)", "I tuoi Manuali (PDF Personali & Homebrew)")}>
              <div className="space-y-1" data-testid="campaign-manuals">{myManuals.map((m) => <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm"><input type="checkbox" className="accent-amber-500" checked={(form.manuals || []).includes(m.id)} onChange={(e) => setForm({ ...form, manuals: e.target.checked ? [...(form.manuals || []), m.id] : (form.manuals || []).filter((x) => x !== m.id) })} data-testid={`campaign-manual-${m.id}`} />{m.name}<span className="text-xs text-muted-foreground">{Object.values(m.counts || {}).reduce((a, b) => a + b, 0)} {L("entries", "contenuti")}</span></label>)}</div>
              <p className="mt-1 text-xs text-muted-foreground">{L("Classes, species, spells, monsters and rules of the chosen manuals will be playable in this campaign.", "Classi, specie, incantesimi, mostri e regole dei manuali scelti saranno giocabili in questa campagna.")}</p>
            </Field>}
            <div className="flex flex-wrap items-center gap-3">
              {form.image && <img src={fileUrl(form.image)} alt="" className="h-16 w-28 rounded-lg border object-cover" data-testid="campaign-cover-preview" />}
              <UploadButton testid="campaign-cover-upload" onUploaded={(f) => setForm((p) => ({ ...p, image: f.url }))}>{L("Cover image", "Immagine di copertina")}</UploadButton>
              {form.image && <Button type="button" size="sm" variant="ghost" onClick={() => setForm({ ...form, image: "" })} data-testid="campaign-cover-remove">{L("Remove", "Rimuovi")}</Button>}
            </div>
            <div className="flex justify-end"><Button type="submit" disabled={save.isPending} data-testid="campaign-save-button">{L("Save", "Salva")}</Button></div>
          </form>
        )}
      </Modal>
      <LegalFooter />
    </div>
  );
}
