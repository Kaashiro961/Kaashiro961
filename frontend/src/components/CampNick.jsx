import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

// The name this account shows in one campaign only; empty = the account nickname.
export function CampNick({ camp }) {
  const { L } = useL();
  const qc = useQueryClient();
  const [v, setV] = useState(camp.my_nick ? camp.my_name : "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setV(camp.my_nick ? camp.my_name : ""); }, [camp.my_nick, camp.my_name]);
  const ok = !v.trim() || /^[A-Za-z0-9À-ÿ_\-. ]{3,24}$/.test(v.trim());
  const save = (nickname) => {
    setBusy(true);
    api.put(`/campaigns/${camp.id}/nickname`, { nickname }).then((r) => { qc.invalidateQueries({ queryKey: ["campaigns"] }); toast.success(`${L("In this campaign you are", "In questa campagna sei")} ${r.name}`); },
      () => toast.error(L("Use 3-24 letters, numbers, spaces, dots or dashes", "Usa 3-24 tra lettere, numeri, spazi, punti o trattini"))).finally(() => setBusy(false));
  };
  return (
    <div className="panel flex flex-wrap items-end gap-3 p-4 text-sm" data-testid="camp-nick">
      <div className="min-w-0 flex-1">
        <div className="eyebrow flex items-center gap-1"><UserRound className="h-3.5 w-3.5" />{L("Your name in this campaign", "Il tuo nome in questa campagna")}</div>
        <p className="mt-1 text-xs text-muted-foreground">{camp.my_nick ? L("Only this table sees it.", "Lo vede solo questo tavolo.") : `${L("Now you use your account nickname", "Ora usi il soprannome dell'account")}: ${camp.my_name}`}</p>
        <Input className="mt-2 max-w-xs" maxLength={24} value={v} placeholder={camp.my_name} onChange={(e) => setV(e.target.value)} data-testid="camp-nick-input" />
      </div>
      <Button size="sm" disabled={busy || !ok || v.trim() === (camp.my_nick ? camp.my_name : "")} onClick={() => save(v.trim())} data-testid="camp-nick-save">{L("Save", "Salva")}</Button>
      {camp.my_nick && <Button size="sm" variant="ghost" disabled={busy} onClick={() => save("")} data-testid="camp-nick-reset">{L("Use account nickname", "Usa il soprannome dell'account")}</Button>}
    </div>
  );
}
