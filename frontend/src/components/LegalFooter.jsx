import { Link } from "react-router-dom";
import { useL } from "@/lib/i18n";

export const SRD_URL = "https://www.dndbeyond.com/srd";
export const CC_URL = "https://creativecommons.org/licenses/by/4.0/legalcode";

// Official attribution statement required by the SRD 5.2.1 (CC-BY-4.0), kept in English as published.
export function Attribution() {
  const { L } = useL();
  return (
    <div className="space-y-2" data-testid="srd-attribution">
      <p>This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <a className="underline hover:text-amber-300" href={SRD_URL} target="_blank" rel="noreferrer">{SRD_URL}</a>. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at <a className="underline hover:text-amber-300" href={CC_URL} target="_blank" rel="noreferrer">{CC_URL}</a>.</p>
      <p>{L("Grimvault Codex is an independent product, compatible with 5th Edition (5E). It is not affiliated with, endorsed, sponsored, or approved by Wizards of the Coast LLC. Rule texts were summarised and translated: these are changes to the original material. The Investigator's Handbook and the other original content belong to their author.",
        "Grimvault Codex è un prodotto indipendente, compatibile con la 5ª Edizione (5E). Non è affiliato, approvato, sponsorizzato o autorizzato da Wizards of the Coast LLC. I testi delle regole sono stati riassunti e tradotti: sono modifiche rispetto al materiale originale. Il Manuale dell'Investigatore e gli altri contenuti originali appartengono al loro autore.")}</p>
    </div>
  );
}

export function LegalFooter({ compact }) {
  const { L } = useL();
  const links = <span className="flex flex-wrap gap-x-4 gap-y-1"><Link to="/licenze" className="hover:text-amber-300" data-testid="footer-licenses">{L("Legal notes & licences", "Note Legali e Licenze")}</Link><Link to="/privacy" className="hover:text-amber-300" data-testid="footer-privacy">Privacy Policy</Link><Link to="/termini" className="hover:text-amber-300" data-testid="footer-terms">{L("Terms of Service", "Termini di Servizio")}</Link></span>;
  if (compact) return <footer className="flex h-6 shrink-0 items-center justify-center border-t px-3 text-[10px] text-muted-foreground" data-testid="legal-footer">{links}</footer>;
  return (
    <footer className="mx-auto mt-16 max-w-5xl border-t px-1 pb-6 pt-5 text-[11px] leading-relaxed text-muted-foreground" data-testid="legal-footer">
      <div className="eyebrow mb-2">{L("Legal notes & licences", "Note Legali e Licenze")}</div>
      <Attribution />
      <div className="mt-3">{links}</div>
    </footer>
  );
}
