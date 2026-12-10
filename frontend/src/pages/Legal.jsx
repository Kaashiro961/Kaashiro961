import { Link } from "react-router-dom";
import { Attribution, LegalFooter } from "@/components/LegalFooter";

const Page = ({ title, testid, children }) => (
  <div className="mx-auto max-w-3xl px-5 py-10" data-testid={testid}>
    <Link to="/" className="text-sm text-muted-foreground hover:text-amber-300">← Grimvault</Link>
    <h1 className="mt-4 font-display text-3xl text-amber-100 sm:text-4xl">{title}</h1>
    <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-300 [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-lg [&_h2]:text-amber-200 [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    <LegalFooter />
  </div>
);
const Draft = () => <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100" data-testid="legal-draft">Testo modello: prima di aprire gli abbonamenti al pubblico va completato con i dati del titolare (nome o ragione sociale, indirizzo, email di contatto) e fatto verificare da un professionista.</p>;

export function Licenses() {
  return (
    <Page title="Note Legali e Licenze" testid="licenses-page">
      <h2>System Reference Document 5.2.1</h2>
      <Attribution />
      <h2>Contenuti del compendio</h2>
      <p>Il compendio pubblico contiene soltanto regole, classi, sottoclassi, specie, background, talenti, incantesimi, mostri e oggetti presenti nell'SRD 5.2.1, riassunti e tradotti, oltre ai contenuti originali dell'autore (Manuale dell'Investigatore, armi e abilità aggiunte) e ai contenuti creati dagli utenti.</p>
      <h2>Contenuti degli utenti</h2>
      <p>L'homebrew, le note, le mappe e le immagini caricate restano di chi le ha create, che ne è responsabile. Non caricare materiale protetto da diritti altrui.</p>
      <h2>Immagini</h2>
      <p>Le illustrazioni del compendio sono generate con strumenti di intelligenza artificiale e non riproducono illustrazioni ufficiali.</p>
    </Page>
  );
}

export function Privacy() {
  return (
    <Page title="Privacy Policy" testid="privacy-page">
      <Draft />
      <h2>Quali dati trattiamo</h2>
      <ul><li>Dati dell'account: nome, indirizzo email e immagine del profilo forniti dall'accesso (Google o email).</li><li>Contenuti che crei: campagne, personaggi, note, mappe, messaggi del tavolo, file caricati.</li><li>Dati di pagamento: gestiti da Stripe. Noi non vediamo né conserviamo il numero della carta; conserviamo solo lo stato dell'abbonamento.</li><li>Dati tecnici: registri di accesso e di errore necessari al funzionamento e alla sicurezza.</li></ul>
      <h2>Perché li trattiamo</h2>
      <p>Per fornire il servizio (esecuzione del contratto), gestire gli abbonamenti, garantire la sicurezza e rispondere alle richieste. Non vendiamo i dati e non li usiamo per pubblicità.</p>
      <h2>Con chi li condividiamo</h2>
      <ul><li>Clerk (autenticazione), Stripe (pagamenti), il fornitore di hosting e archiviazione dell'applicazione.</li><li>Servizi di generazione immagini, solo per il testo o lo schizzo che invii quando usi l'identikit.</li><li>Gli altri partecipanti alle tue campagne vedono ciò che condividi al tavolo.</li></ul>
      <h2>Webcam e microfono</h2>
      <p>Le chiamate al tavolo avvengono direttamente tra i browser dei partecipanti. Audio e video non vengono registrati né conservati da noi.</p>
      <h2>Conservazione</h2>
      <p>I dati restano finché l'account è attivo. Puoi chiedere la cancellazione dell'account e dei contenuti in qualsiasi momento.</p>
      <h2>I tuoi diritti</h2>
      <p>Hai diritto di accesso, rettifica, cancellazione, limitazione, portabilità e opposizione, e di reclamo all'autorità di controllo (in Italia il Garante per la protezione dei dati personali).</p>
      <h2>Cookie</h2>
      <p>Usiamo solo cookie e memorie locali tecniche: sessione di accesso, lingua, preferenze di dadi e puntatore.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Termini di Servizio" testid="terms-page">
      <Draft />
      <h2>Il servizio</h2>
      <p>Grimvault Codex è uno strumento per gestire campagne di gioco di ruolo compatibili con la 5ª Edizione (5E). È un prodotto indipendente.</p>
      <h2>Account</h2>
      <p>Devi avere almeno 16 anni, o il consenso di un genitore. Sei responsabile di ciò che avviene con il tuo account.</p>
      <h2>Piani e pagamenti</h2>
      <ul><li>Il piano gratuito ha dei limiti indicati nella pagina Piani.</li><li>Il piano Pro è un abbonamento mensile o annuale che si rinnova automaticamente fino all'annullamento. I pagamenti sono gestiti da Stripe.</li><li>Puoi gestire o annullare l'abbonamento in qualsiasi momento da Impostazioni → "Gestisci o Annulla Abbonamento". L'annullamento vale dalla fine del periodo già pagato.</li><li>Se sei un consumatore nell'Unione Europea hai i diritti di recesso previsti dalla legge.</li></ul>
      <h2>I tuoi contenuti</h2>
      <p>I contenuti che crei restano tuoi. Ci concedi solo il permesso di conservarli e mostrarli a te e alle persone con cui li condividi. Non caricare materiale illegale o protetto da diritti altrui.</p>
      <h2>Uso corretto</h2>
      <p>Non usare il servizio per molestare, per violare la legge o per comprometterne la sicurezza. Possiamo sospendere gli account che violano queste regole.</p>
      <h2>Disponibilità e responsabilità</h2>
      <p>Il servizio è fornito "così com'è". Facciamo il possibile per mantenerlo attivo e proteggere i dati, ma non garantiamo l'assenza di interruzioni. Nei limiti di legge, la responsabilità è limitata a quanto pagato negli ultimi dodici mesi.</p>
      <h2>Modifiche</h2>
      <p>Se cambiamo questi termini in modo rilevante lo comunichiamo nell'applicazione.</p>
    </Page>
  );
}
