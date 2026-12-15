# Project memory

## Product intent & audience

- Gestionale di campagne TTRPG (migrato da un export Emergent AI): l'utente crea campagne con personaggi, voci del mondo (entità), mappe, eventi della timeline, sessioni, homebrew personale, manuali e una modalità gioco in solitario con un game master AI. Include ritratti personaggio via identikit, auto-import PDF di manuali e upload di file.
- Pubblico: giocatori di giochi da tavolo / master che gestiscono campagne e sessioni in solitario.

## Brand personality & voice

- (Non ancora inferito; nessuna indicazione di brand esplicita.)

## Visual design & UX direction

- Frontend originariamente Create React App, migrato a Vite. Schermate esistenti mantenute così come sono; nessun redesign effettuato.
- Due schermate di autenticazione dedicate (accesso, registrazione) con email/password; stato auth esposto tramite un contesto Supabase nell'app shell.

## Decisions, constraints & rationale

- Dipendenze piattaforma Emergent rimosse del tutto (auth Clerk, overlay/storage/LLM Emergent); vecchio backend FastAPI + MongoDB sostituito interamente con Bolt Database (Supabase). Il vecchio server Python/tests è obsoleto, candidati per eliminazione.
- Schema Supabase: profiles, campaigns, members, characters, world entries, maps, timeline events, sessions, homebrew, manuals, solo sessions; row-level security con helper di membership, regole di accesso owner/member.
- Data layer frontend è un'API Supabase che rispecchia le forme dei vecchi endpoint; env legge `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. Nessun segreto nel repo.
- Backend AI: due Supabase Edge Functions deployate, entrambe usano OpenAI direttamente (Gemini non serve):
  - **Solo AI master**: riceve personaggio, obiettivo, modificatori di abilità, World Codex, ultime 12 battute (gpt-4o-mini). Emette righe `[ROLL: Skill | DC n]` per esiti incerti; l'app le converte in pulsanti di tiro e riporta i risultati dei dadi. Le battute vengono persistite nella sessione solitaria.
  - **Generatore di ritratti** (identikit): stile matita forense via OpenAI images; supporta modalità image-edit così che le proporzioni di uno schizzo disegnato dall'utente siano preservate.
- Le funzioni sono chiamate dal frontend (Solo.jsx per il turno in solitaria in streaming; Notebook.jsx per l'identikit) con il token di sessione Supabase; header condivisi inlined in ogni funzione invece che in una cartella condivisa (il deployer tratta le cartelle come funzioni). Un file Clerk residuo nella chat screen è stato sostituito con auth Supabase reale; una cartella auth morta è stata eliminata.
- Richiede `OPENAI_API_KEY` nei segreti del progetto; finché non è impostata, le funzioni AI restituiscono un messaggio "non configurato". La build di produzione passa.
- Layout progetto: l'app vive in una sottocartella `frontend/`; un `package.json` wrapper a livello root passa through i comandi start/build al frontend così il dev server di Bolt (che gira dalla root) lo trova e lo lancia. Lo script dev del frontend si chiama `start` (non `dev`); il wrapper ne tiene conto. Il dev server compila pulito sulla porta 3000.
- Stabilità preview: una sessione precedente aveva svuotato la cartella dei pacchetti installati, causando "no preview available" (errore "craco not found" nel terminale, residuo di sessione passata). Gli script di avvio ora sono auto-riparanti: se i pacchetti mancano, vengono reinstallati automaticamente prima di avviare l'app, così il problema non si ripresenta anche se l'ambiente viene ripristinato.

## Open questions & assumptions

- Il pannello "AI generator (Pro)" (carte sospetti,场面 handouts — suspect cards, scene handouts) e lo strumento di riassunto in solitaria chiamano ancora il vecchio servizio discontinuato e danno errore; servono funzioni proprie se si vogliono ripristinare.
- Upload di file e import PDF dei manuali ancora non collegati; esiste un bucket pubblico Supabase Storage in attesa di connessione.
- Endpoint pagamenti Stripe disconnessi; in attesa di decisione dell'utente sul ripristino.
- In attesa di conferma prima di eliminare il vecchio backend/test Python.