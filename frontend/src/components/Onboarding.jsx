import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@clerk/react";
import { Crown, Dices, Swords } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UploadButton } from "@/components/common";
import { api, fileUrl } from "@/lib/api";
import { useL } from "@/lib/i18n";
import { reportConversion } from "@/lib/googleAds";

const PREFS = [["gm", Crown, "Game Master", "Master"], ["player", Swords, "Player", "Giocatore"], ["both", Dices, "Both", "Entrambi"]];

// Avatar + GM/player preference editor, reused in Settings.
export function ProfileExtras({ me }) {
  const { L } = useL();
  const qc = useQueryClient();
  const save = (patch) => api.put("/me/profile", { avatar: me.avatar || "", play_pref: me.play_pref || "", ...patch }).then(() => { qc.invalidateQueries({ queryKey: ["me"] }); toast.success(L("Profile saved", "Profilo salvato")); }, () => toast.error(L("Could not save", "Salvataggio non riuscito")));
  return (
    <div className="space-y-3 pt-3" data-testid="profile-extras">
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-amber-500/50 bg-slate-900">{me.avatar ? <img src={fileUrl(me.avatar)} alt="" className="h-full w-full object-cover" data-testid="settings-avatar" /> : <span className="flex h-full items-center justify-center font-display text-xl text-amber-200">{(me.name || "?").slice(0, 1).toUpperCase()}</span>}</div>
        <UploadButton onUploaded={(f) => save({ avatar: f.url })} testid="settings-avatar-upload">{L("Change avatar", "Cambia avatar")}</UploadButton>
        {me.avatar && <Button size="sm" variant="ghost" onClick={() => save({ avatar: "" })} data-testid="settings-avatar-remove">{L("Remove", "Rimuovi")}</Button>}
      </div>
      <div className="grid max-w-sm grid-cols-3 gap-2">{PREFS.map(([k, Icon, en, it]) => (
        <button key={k} onClick={() => save({ play_pref: k })} data-testid={`settings-pref-${k}`} className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs transition-colors ${me.play_pref === k ? "border-amber-400 bg-amber-500/15 text-amber-200" : "text-muted-foreground hover:border-amber-500/40"}`}><Icon className="h-4 w-4" />{L(en, it)}</button>))}</div>
    </div>
  );
}

// First login only: nickname, optional avatar and GM/player preference. Skipping also counts as done.
export function Onboarding() {
  const { L } = useL();
  const qc = useQueryClient();
  const { user } = useUser();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const [nick, setNick] = useState(null), [avatar, setAvatar] = useState(null), [pref, setPref] = useState(""), [busy, setBusy] = useState(false);
  const sent = useRef(false);
  if (!me || me.onboarded) return null;
  const name = nick ?? (user?.firstName || user?.username || "");
  const pic = avatar ?? "";
  const finish = async (skip) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.put("/me/profile", skip ? {} : { nickname: name.trim(), avatar: pic, play_pref: pref });
      if (!sent.current) { sent.current = true; reportConversion("SIGNUP"); }
      qc.invalidateQueries();
    } catch (e) {
      toast.error(e.response?.status === 409 ? L("This name is taken", "Questo nome è già in uso") : L("3 to 24 letters, numbers, spaces, . _ -", "Da 3 a 24 lettere, numeri, spazi, . _ -"));
    }
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) finish(true); }}>
      <DialogContent className="max-w-md border-amber-500/30 bg-[#101c29]" data-testid="onboarding">
        <DialogHeader>
          <div className="eyebrow text-amber-400/90">{L("Welcome to Grimvault", "Benvenuto in Grimvault")}</div>
          <DialogTitle className="font-display text-3xl">{L("Who sits at the table?", "Chi siede al tavolo?")}</DialogTitle>
          <DialogDescription>{L("Ten seconds and you're in. You can change it later in Settings.", "Dieci secondi e ci sei. Puoi cambiarlo dopo in Impostazioni.")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-amber-500/50 bg-slate-900" data-testid="onboarding-avatar">
            {pic ? <img src={fileUrl(pic)} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-display text-2xl text-amber-200">{(name || "?").slice(0, 1).toUpperCase()}</span>}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <label className="eyebrow">{L("Display name", "Nome utente")}</label>
            <Input value={name} maxLength={24} onChange={(e) => setNick(e.target.value)} placeholder={L("e.g. Morwen", "es. Morwen")} data-testid="onboarding-name" />
          </div>
        </div>
        <UploadButton onUploaded={(f) => setAvatar(f.url)} testid="onboarding-avatar-upload">{L("Add an avatar (optional)", "Aggiungi un avatar (facoltativo)")}</UploadButton>
        <div className="space-y-1.5">
          <label className="eyebrow">{L("You mostly…", "Di solito…")}</label>
          <div className="grid grid-cols-3 gap-2">{PREFS.map(([k, Icon, en, it]) => (
            <button key={k} onClick={() => setPref(k)} data-testid={`onboarding-pref-${k}`} className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-xs transition-colors ${pref === k ? "border-amber-400 bg-amber-500/15 text-amber-200" : "text-muted-foreground hover:border-amber-500/40"}`}>
              <Icon className="h-5 w-5" />{L(en, it)}
            </button>))}</div>
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <Button variant="ghost" disabled={busy} onClick={() => finish(true)} data-testid="onboarding-skip">{L("Skip", "Salta")}</Button>
          <Button disabled={busy || (name.trim().length > 0 && name.trim().length < 3)} onClick={() => finish(false)} data-testid="onboarding-save">{L("Enter the vault", "Entra nella cripta")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
