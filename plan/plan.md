# Grimvault: da Stripe a PayPal

Grimvault incassa abbonamenti e Pacchetto Investigatore a Vita solo con PayPal. Per ogni piano l'utente sceglie tra rinnovo automatico e pagamento manuale.
Piani, prezzi, limiti, crediti IA e permessi restano quelli di oggi. Il piano si attiva solo dopo che il server ha verificato il pagamento con PayPal.

## Per chi è
- **Utenti paganti** (Giocatore, Avventuriero, Master): pagano con il conto PayPal o con una carta passando da PayPal, senza dover per forza attivare un rinnovo automatico.
- **Proprietario di Grimvault:** riceve i pagamenti sul proprio conto PayPal Business, con un registro di tutte le transazioni.

## Funzionalità ed esperienza
**Due modalità per ogni piano a pagamento**
- **Rinnovo automatico:** abbonamento PayPal, mensile o annuale. Ogni pagamento confermato da PayPal allunga l'accesso di un periodo.
- **Pagamento manuale:** un pagamento singolo che vale 1 mese (31 giorni) o 1 anno (366 giorni), come oggi. Pagando di nuovo prima della scadenza, i giorni si sommano a quelli che restano.
- Il Pacchetto Investigatore a Vita è un pagamento singolo, come oggi.

**Prezzi invariati, IVA inclusa**

| Piano | Mensile | Annuale |
|---|---|---|
| Giocatore | 0,99 € | 10 € |
| Avventuriero | 2,99 € | 29 € |
| Master | 5,99 € | 59 € |

- Chi possiede il Manuale paga Avventuriero 1,99 €/mese o 19 €/anno, Master 3,99 €/mese o 39 €/anno.
- L'offerta di benvenuto per i possessori del Pacchetto resta: 50% sui primi 3 mesi, cioè Avventuriero 1,49 € e Master 2,49 €. Con il rinnovo automatico è inclusa nell'abbonamento PayPal. Con il pagamento manuale vale per i primi 3 pagamenti mensili.
- Al pagamento non si aggiungono imposte.

**Sicurezza dei pagamenti**
- Il ritorno dalla pagina PayPal non attiva nulla. Il server chiede a PayPal lo stato del pagamento o dell'abbonamento e attiva il piano solo se è confermato.
- Importo e valuta vengono controllati: devono essere esattamente il prezzo del piano in euro.
- I prezzi sono decisi solo dal server, mai dal browser.
- Ogni notifica (webhook) di PayPal viene verificata con PayPal prima di essere usata.
- Ogni evento è registrato con il suo ID e viene elaborato una sola volta. Se l'elaborazione fallisce a metà, l'evento può essere riprovato.
- Gli eventi arrivati fuori ordine non sovrascrivono uno stato più recente.
- Grimvault non vede e non salva mai dati di carte: salva solo ID delle transazioni e degli abbonamenti PayPal, stati, importi e date.

**Stati dell'abbonamento**

| Evento PayPal | Cosa succede in Grimvault |
|---|---|
| Pagamento completato (primo pagamento e rinnovi) | Accesso attivato o allungato di un periodo |
| Pagamento non riuscito | L'accesso resta finché PayPal ritenta; l'utente riceve un'email con il link per sistemare il pagamento su PayPal |
| Abbonamento sospeso da PayPal dopo troppi tentativi falliti | Resta attivo fino alla fine del periodo già pagato, poi torna Free |
| Annullato dall'utente (in Grimvault o su PayPal) o scaduto | Il rinnovo si ferma; il piano resta attivo fino alla fine del periodo pagato |
| Pagamento negato o rifiutato | Nessun accesso concesso |
| Rimborso totale del pagamento | L'accesso dato da quel pagamento viene tolto |
| Rimborso parziale | Viene solo registrato, l'accesso resta |

- Quando un pagamento singolo viene rimborsato, la scadenza torna a quella di prima.
- Se viene rimborsato il Pacchetto, il Pacchetto viene disattivato.
- Gli aggiornamenti dell'abbonamento cambiano solo i campi del piano: campagne, personaggi, manuali e dati dell'utente non vengono toccati.

**Chi ha già un abbonamento Stripe**
- Il rinnovo Stripe viene fermato a fine periodo, così nessuno viene più addebitato da Stripe. L'utente tiene il piano fino alla scadenza già pagata.
- Circa 7 giorni prima della scadenza l'utente riceve un'email che lo invita a continuare con PayPal.
- I webhook Stripe restano attivi solo per chiudere correttamente questi abbonamenti e gestire eventuali rimborsi, poi vengono spenti.
- Nessun pagamento Stripe passato viene cancellato: resta nello storico.
- Restano invariati il proprietario (Master per sempre), chi possiede il Pacchetto e chi ha ancora la vecchia prova in corso.

**Promemoria per il pagamento manuale**
- 3 giorni prima della scadenza parte un'email con il link per rinnovare.
- Alla scadenza, senza un nuovo pagamento, il piano torna Free.

**Configurazione**
- Due ambienti separati:
  - **Sandbox** per l'anteprima e i test;
  - **Live** per i pagamenti reali, attivato solo dopo che tutti i test sono superati.
- Le credenziali (Client ID e Secret della tua app PayPal) le inserisci tu in una scheda sicura.
- ID del webhook e ID dei piani PayPal stanno nelle variabili d'ambiente, mai nel codice.
- Il webhook viene registrato su `https://grimvault-codex.it/api/paypal/webhook`.
- I piani PayPal (prezzi mensili e annuali, prezzi ridotti, offerta 50%) vengono creati in automatico dal catalogo dei prezzi di Grimvault, separatamente per Sandbox e per Live.

## Percorso dell'utente
1. Nella pagina Piani l'utente sceglie il piano, mensile o annuale.
2. Sotto "Scegli la modalità di pagamento" sceglie tra:
   - "Rinnovo automatico": PayPal addebita ogni mese o ogni anno, annullabile quando vuole;
   - "Pagamento manuale": paga una volta per 1 mese o 1 anno e rinnova quando vuole.
3. Un riepilogo mostra piano, prezzo, durata e modalità. Il pulsante "Paga con PayPal" porta alla pagina di PayPal.
4. L'utente approva su PayPal e torna su Grimvault, che mostra "Sto verificando il pagamento…". Il piano si attiva solo dopo la conferma del server.
5. In Impostazioni l'utente vede modalità, scadenza e stato del piano.
   - Con il rinnovo automatico può annullarlo; il piano resta attivo fino a fine periodo.
   - Con il pagamento manuale può rinnovare in anticipo.

## Aspetto ed esperienza
- La pagina Piani resta com'è oggi (schede e tabella di confronto), con l'aggiunta della scelta della modalità e del riepilogo prima del pulsante PayPal.
- Pulsante PayPal riconoscibile, testi chiari in italiano e in inglese.
- Stati visibili: in verifica, attivo, pagamento in sospeso, annullato (attivo fino al…), scaduto.

## Fasi
1. **Fase 1, MVP (realizzata ora): PayPal in Sandbox.**
   - Rinnovo automatico e pagamento manuale per tutti i piani, mensili e annuali, più il Pacchetto Investigatore e le offerte.
   - Verifica dei pagamenti dal server, webhook verificati, eventi elaborati una sola volta e nell'ordine giusto.
   - Gestione di pagamenti falliti, annullamenti, sospensioni e rimborsi.
   - Email di pagamento fallito.
   - Nuova scelta della modalità nella pagina Piani e stato del piano in Impostazioni.
   - Nuovi acquisti con Stripe disattivati, rinnovi Stripe esistenti fermati a fine periodo, storico conservato.
   - Test completi in Sandbox.
2. **Fase 2: passaggio al Live.**
   - Credenziali Live, piani Live, webhook Live.
   - Un acquisto reale di prova e il suo rimborso.
   - Email promemoria (pagamento manuale, ex abbonati Stripe).
   - Spegnimento definitivo del codice Stripe quando non ci sono più abbonamenti Stripe attivi.
3. **Fase 3: rifinitura.**
   - Ricevute PayPal collegate dalla pagina Impostazioni.
   - Cambio di piano con conguaglio dei giorni rimasti.
   - Eventuale riattivazione della prova gratuita.

## Assunzioni
- Hai, o crei, un conto PayPal Business e un'app REST nel PayPal Developer Dashboard, sia Sandbox sia Live.
- I prezzi sono IVA inclusa e Grimvault non calcola imposte: dichiarazione e versamento dell'IVA restano a te.
- Il pagamento manuale vale 31 giorni (mensile) o 366 giorni (annuale), come oggi con Stripe.
- Con il pagamento manuale l'offerta 50% vale per i primi 3 pagamenti mensili, solo per i possessori del Pacchetto, entro 30 giorni dall'acquisto del Pacchetto, come oggi.
- I tentativi di riaddebito seguono le impostazioni del piano PayPal: 2 tentativi falliti, poi PayPal sospende l'abbonamento.
- Dopo l'ultimo pagamento restano 2 giorni di margine, come oggi.
- Passando a un piano superiore, il nuovo pagamento parte subito e il vecchio rinnovo automatico viene annullato, senza conguaglio, come oggi. Il conguaglio è previsto in fase 3.
- La prova gratuita di 14 giorni resta spenta.
- In Sandbox le email partono solo verso gli account di test.
- Il conteggio di generazioni IA e turni in solitaria non cambia.
- Il conteggio "acquisto" su Google Ads parte solo dopo un pagamento verificato.
- Durante la fase 1 i pagamenti reali non vengono attivati e il codice Stripe non viene cancellato.
