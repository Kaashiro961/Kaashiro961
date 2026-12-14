import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { useL } from "@/lib/i18n";

// The account chip: shows the user's nickname/email and a sign-out button,
// replacing the old Clerk account menu.
export default function UserChip() {
  const { L } = useL();
  const { user } = useAuth();
  const [name, setName] = useState("");

  useEffect(() => {
    if (!user) return;
    let live = true;
    supabase.from("profiles").select("nickname,email").eq("id", user.id).maybeSingle()
      .then(({ data }) => { if (live) setName(data?.nickname || data?.email || user.email || ""); });
    return () => { live = false; };
  }, [user]);

  if (!user) return null;
  return (
    <div className="flex items-center gap-2" data-testid="user-chip">
      <span className="hidden max-w-[10rem] truncate text-xs text-muted-foreground md:block">{name}</span>
      <Button asChild variant="ghost" size="sm" data-testid="user-signout" onClick={() => supabase.auth.signOut()}>
        <Link to="/sign-in">{L("Sign out", "Esci")}</Link>
      </Button>
    </div>
  );
}
