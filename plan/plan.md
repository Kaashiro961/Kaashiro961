# Grimvault Codex: audit tecnico completo e preparazione al multi-sistema

Un rapporto di sola analisi che spiega come funziona oggi Grimvault Codex, quanto dipende da D&D 5.2.1 e quanto è pronto a diventare una piattaforma per più sistemi di gioco di ruolo.
Il progetto resta così com'è: nessun file, dato, prezzo, piano o permesso viene modificato.

## Per chi è
- Il proprietario del progetto, che deve decidere priorità e investimenti per l'espansione.
- Chi svilupperà in futuro la separazione tra motore della piattaforma e regolamenti.

## Cosa contiene il rapporto
Un documento scaricabile separato, in italiano, con queste sezioni:
1. **Sintesi generale del progetto**
2. **Architettura tecnica**: tecnologie, struttura di frontend e backend, servizi esterni, API, accesso e permessi, dipendenze critiche, con uno schema dell'architettura attuale.
3. **Struttura del database**: collezioni, modelli principali, relazioni tra utenti, campagne, personaggi, manuali, risorse, mappe e abbonamenti, con i modelli fortemente legati a D&D.
4. **Analisi delle funzionalità**, area per area:
   - Campagne: dove si definisce il regolamento, come si collegano le risorse, modalità investigativa, manuali aggiuntivi.
   - Personaggi: creazione, scheda, caratteristiche, abilità, competenze, classi, livelli, talenti, incantesimi, equipaggiamento.
   - Il problema degli aumenti di caratteristica che si sommano nei personaggi di livello alto: documentato con la causa probabile, senza correggerlo.
   - Compendio e manuali: contenuti predefiniti, caricamento dei PDF, estrazione con l'IA, archiviazione e uso nelle campagne.
   - Tavolo virtuale, la sezione più approfondita: multiplayer e sincronizzazione, sessioni, token, mappe, muri e porte, nebbia di guerra, effetti visivi e degli incantesimi, turni, reazioni, audio predefinito e personalizzato, audio e video.
   - IA: modelli, richieste, limiti e consumi, generazione, analisi dei manuali, personaggi, supporto al Master, gioco in solitaria.
   - Abbonamenti e permessi: Free, Giocatore, Avventuriero, Master, limiti d'uso, pagamenti PayPal e Stripe, vantaggi del proprietario.
5. **Dipendenze da D&D**: cosa è riutilizzabile e cosa è vincolato al regolamento.
6. **Problemi e debito tecnico**: codice duplicato, componenti troppo complessi, dipendenze circolari, parti fragili, prestazioni, sicurezza, funzioni incomplete e rischi di regressione. Ogni problema è marcato come **verificato** o **ipotesi**.
7. **Potenziale multi-sistema**: quanto il progetto è pronto per D&D 5.2.1, Pathfinder e altri sistemi ufficiali, sistemi creati dagli utenti e campagne senza regolamento. Descrive anche come si potrebbero separare motore, regolamento, scheda, combattimento, progressione, compendio e moduli, senza farlo davvero.
8. **Difficoltà e rischi dell'espansione**
9. **Priorità di intervento**
10. **Roadmap tecnica consigliata**

Ogni funzionalità riceve uno stato: COMPLETATA, PARZIALMENTE IMPLEMENTATA, INSTABILE, NON IMPLEMENTATA o DA VERIFICARE. Quando possibile cita i file, i componenti, i modelli e le funzioni responsabili, e spiega come funzionano all'interno.

## Come si svolge
1. Lettura del codice e della struttura del database, senza modificare nulla.
2. Osservazione delle pagine dell'anteprima, solo per confermare i punti dubbi o instabili. Non si salva nulla, non si creano personaggi né campagne e non si avviano pagamenti.
3. Stesura del rapporto e consegna come documento scaricabile.

## Fasi
- **Fase 1 (ora): l'audit completo** descritto sopra, consegnato come documento.
- **Fase 2 (in seguito, solo se approvata): gli interventi prioritari** indicati dal rapporto, come la correzione degli aumenti di caratteristica e i problemi di pagamento ancora aperti.
- **Fase 3 (in seguito, solo se approvata): la separazione tra motore e regolamenti**, partendo da D&D come primo sistema, poi altri sistemi ufficiali e regolamenti personalizzati.

## Ipotesi
- Il rapporto è scritto in italiano e consegnato come documento scaricabile, separato dall'app. È l'unico file creato.
- Si analizza solo l'anteprima. La versione pubblicata non è accessibile, quindi le differenze con la produzione vengono segnate come DA VERIFICARE.
- Si osserva l'anteprima solo da utente già esistente o nelle pagine pubbliche. Le funzioni che richiedono di salvare dati, come creare un personaggio o una sessione multiplayer reale, vengono valutate solo sul codice.
- Audio e video, e la sincronizzazione tra più giocatori, non si possono provare con due persone reali, quindi vengono valutati sul codice e segnati di conseguenza.
- I problemi di pagamento ancora aperti del controllo precedente rientrano nella sezione sul debito tecnico. Non vengono corretti.
