import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";
import { dark } from "@clerk/ui/themes";
import { itIT } from "@clerk/localizations";
import { useL } from "@/lib/i18n";
import { AuthSkeleton } from "@/components/auth/AuthSkeleton";

const D20 = `${window.location.origin}/icon.svg`;
const appearance = {
  theme: dark,
  captcha: { theme: "dark" },
  layout: { logoImageUrl: D20, logoPlacement: "inside" },
  options: { logoImageUrl: D20, logoPlacement: "inside" },
  elements: { logoBox: { height: "76px", justifyContent: "center" }, logoImage: { height: "76px", width: "76px" } },
  variables: { colorPrimary: "#f4c659", colorPrimaryForeground: "#0c1b29", colorBackground: "#132333", colorForeground: "#f3ead8", colorInput: "#0d1a27", colorInputForeground: "#f3ead8", colorBorder: "#5c4a2a", fontFamily: "Outfit, system-ui, sans-serif", borderRadius: "0.9rem" },
};

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

// Starts Clerk from the backend's runtime config, so deploy's live keys need no rebuild.
// Must render inside <BrowserRouter> (see step 3) so Clerk navigates without reloading.
export default function ClerkAuthProvider({ children }) {
  const navigate = useNavigate();
  const { lang } = useL();
  const [config, setConfig] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  // Retries while the backend restarts (e.g. right after provisioning): the app's
  // Clerk components crash if they ever render without <ClerkProvider>.
  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const cfg = await (await fetch(`${BACKEND_URL}/api/clerk/config`)).json();
        if (cfg.enabled) return cancelled || setConfig(cfg);
      } catch {}
      if (cancelled) return;
      if (attempt >= 20) return setUnavailable(true);
      setTimeout(() => load(attempt + 1), 1500);
    };
    load();
    return () => { cancelled = true; };
  }, []);

  if (unavailable) return <p style={{ padding: 24 }}>Sign-in is unavailable right now. Refresh the page to try again.</p>;
  if (!config) return <AuthSkeleton />;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      localization={lang === "it" ? itIT : undefined}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
