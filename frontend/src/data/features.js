// Class feature summaries (own words, Italian) and per-rest class resources.
const rows = (s) => Object.fromEntries(s.trim().split("\n").map((l) => { const [k, ...r] = l.trim().split("|"); return [k, r.join("|")]; }));

const COMMON = rows(`
ASI|Aumento dei punteggi di caratteristica: +2 a una caratteristica o +1 a due (massimo 20), oppure un talento a scelta.
Subclass|Scegli la sottoclasse: ti dà privilegi propri a questo livello e ai livelli indicati come "Subclass feature".
Subclass feature|Ottieni il privilegio di questo livello della tua sottoclasse.
Epic Boon|Ottieni un Dono Epico (o un altro talento a scelta). Il Dono può portare una caratteristica fino a 30.
Extra Attack|Quando usi l'azione di Attacco puoi attaccare due volte invece di una.
Weapon Mastery|Usi le proprietà di maestria di alcuni tipi di arma a tua scelta; dopo un riposo lungo puoi cambiarne uno.
Fighting Style|Ottieni un talento Stile di Combattimento a scelta.
Spellcasting|Lanci incantesimi della lista della classe: trucchetti, incantesimi preparati e slot secondo il livello. Dopo un riposo lungo puoi cambiare gli incantesimi preparati.
Expertise|Scegli due abilità in cui hai competenza: il bonus di competenza vale doppio per quelle prove.
Evasion|Sui TS di Destrezza per dimezzare i danni: nessun danno se riesci, metà se fallisci. Non funziona se sei Incapacitato.
`);

const BY_CLASS = {
  barbarian: rows(`
Rage|Azione bonus (senza armatura pesante): resistenza a danni contundenti, perforanti e taglienti, bonus ai danni con la Forza (+2, +3 dal 9°, +4 dal 16°), vantaggio a prove e TS di Forza; niente incantesimi né concentrazione. Dura fino alla fine del tuo prossimo turno e si prolunga se attacchi, costringi a un TS o spendi un'azione bonus, fino a 10 minuti. Usi: 2, poi 3 (3°), 4 (6°), 5 (12°), 6 (17°); riposo breve +1, riposo lungo tutti.
Unarmored Defense|Senza armatura la tua CA è 10 + Destrezza + Costituzione; puoi usare lo scudo.
Danger Sense|Vantaggio ai TS di Destrezza, se non sei Incapacitato.
Reckless Attack|Al primo attacco del turno puoi attaccare con vantaggio usando la Forza; fino al tuo prossimo turno gli attacchi contro di te hanno vantaggio.
Primal Knowledge|Una competenza in più tra le abilità del Barbaro. In Ira puoi usare la Forza per Acrobazia, Intimidire, Percezione, Furtività e Sopravvivenza.
Fast Movement|Velocità +3 m se non indossi armatura pesante.
Feral Instinct|Vantaggio ai tiri di Iniziativa.
Instinctive Pounce|Quando entri in Ira puoi muoverti fino a metà della tua velocità.
Brutal Strike|Con Attacco Irruento puoi rinunciare al vantaggio: se colpisci, +1d10 danni e un effetto a scelta, Colpo Violento (spingi di 4,5 m) o Colpo ai Tendini (velocità del bersaglio -4,5 m).
Relentless Rage|In Ira, se scendi a 0 PF, TS Costituzione CD 10: se riesci torni a un numero di PF pari al doppio del tuo livello. La CD sale di 5 a ogni uso fino a un riposo.
Improved Brutal Strike|Al 13° nuovi effetti: Colpo Sconcertante (svantaggio al prossimo TS, niente attacchi di opportunità) e Colpo Devastante (+5 al prossimo tiro per colpire contro il bersaglio). Al 17° il danno extra è 2d10 e puoi usare due effetti.
Persistent Rage|Quando tiri l'iniziativa recuperi tutti gli usi di Ira (una volta per riposo lungo). L'Ira dura 10 minuti senza doverla prolungare.
Indomitable Might|Se il totale di una prova o TS di Forza è inferiore al tuo punteggio di Forza, usi il punteggio.
Primal Champion|Forza e Costituzione +4, fino a un massimo di 25.
`),
  bard: rows(`
Bardic Inspiration|Azione bonus: una creatura entro 18 m riceve un dado (d6; d8 al 5°, d10 al 10°, d12 al 15°) da sommare entro un'ora a un d20 fallito. Usi pari al modificatore di Carisma, recuperati con un riposo lungo.
Jack of All Trades|Aggiungi metà bonus di competenza alle prove di abilità in cui non hai competenza.
Font of Inspiration|Recuperi l'Ispirazione Bardica anche con un riposo breve; puoi spendere uno slot per recuperarne un uso.
Countercharm|Reazione: quando tu o un alleato entro 9 m fallite un TS contro Affascinato o Spaventato, il tiro si ripete con vantaggio.
Magical Secrets|I tuoi incantesimi preparati possono venire anche dalle liste di Chierico, Druido e Mago.
Superior Inspiration|Quando tiri l'iniziativa, se hai meno di due usi di Ispirazione Bardica torni a due.
Words of Creation|Hai sempre preparati Parola del Potere Guarire e Parola del Potere Uccidere, e puoi colpire una seconda creatura entro 3 m dalla prima.
`),
  cleric: rows(`
Divine Order|Scegli: Protettore (armi da guerra e armature pesanti) o Taumaturgo (un trucchetto in più e bonus di Saggezza a Arcano e Religione).
Channel Divinity|Incanali energia divina: Scintilla Divina (cura o danneggia 1d8 + Saggezza, più dadi ai livelli alti) o Scacciare Non Morti. 2 usi (3 dal 6°, 4 dal 18°); riposo breve +1, riposo lungo tutti.
Sear Undead|Quando scacci i non morti, quelli che falliscono subiscono danni radiosi pari a un numero di d8 uguale al tuo modificatore di Saggezza.
Blessed Strikes|Scegli: Colpo Divino (+1d8 necrotici o radiosi una volta per turno con le armi) o Incantesimi Potenti (Saggezza ai danni dei trucchetti).
Divine Intervention|Azione: lanci un incantesimo da Chierico di 5° livello o inferiore senza slot né componenti. Una volta per riposo lungo.
Improved Blessed Strikes|Colpo Divino sale a 2d8; con Incantesimi Potenti dai PF temporanei pari al doppio della Saggezza quando fai danni con un trucchetto.
Greater Divine Intervention|Con Intervento Divino puoi lanciare Desiderio; poi non puoi riusarlo per 2d4 riposi lunghi.
`),
  druid: rows(`
Druidic|Conosci il Druidico e hai sempre preparato Parlare con gli Animali.
Primal Order|Scegli: Mago (un trucchetto in più e bonus di Saggezza ad Arcano e Natura) o Custode (armi da guerra e armature medie).
Wild Shape|Azione bonus: ti trasformi in una Bestia che conosci per un numero di ore pari a metà del livello. Mantieni PF e competenze e ottieni PF temporanei pari al livello. 2 usi (3 dal 6°, 4 dal 17°); riposo breve +1, riposo lungo tutti.
Wild Companion|Spendi uno slot o un uso di Forma Selvatica per lanciare Trova Famiglio senza componenti; il famiglio è un Folletto.
Wild Resurgence|Una volta per turno, senza usi di Forma Selvatica, ne ottieni uno spendendo uno slot. Una volta per riposo lungo puoi fare il contrario per uno slot di 1° livello.
Elemental Fury|Scegli: Incantesimi Potenti (Saggezza ai danni dei trucchetti) o Colpo Primordiale (+1d8 freddo, fuoco, fulmine o tuono una volta per turno).
Improved Elemental Fury|Trucchetti con gittata +90 m, oppure Colpo Primordiale a 2d8.
Beast Spells|Puoi lanciare incantesimi mentre sei in Forma Selvatica, tranne quelli con componenti costose.
Archdruid|All'iniziativa recuperi un uso di Forma Selvatica se non ne hai; converti usi in slot; invecchi dieci volte più lentamente.
`),
  fighter: rows(`
Second Wind|Azione bonus: recuperi 1d10 + livello da Guerriero PF. 2 usi (3 dal 4°, 4 dal 10°); riposo breve +1, riposo lungo tutti.
Action Surge|Una volta per turno ottieni un'azione in più (non Magia). 1 uso per riposo breve o lungo, 2 dal 17°.
Tactical Mind|Se fallisci una prova di abilità puoi spendere un Recuperare Energie per aggiungere 1d10; se fallisci comunque l'uso non è consumato.
Tactical Shift|Quando usi Recuperare Energie puoi muoverti di metà velocità senza provocare attacchi di opportunità.
Indomitable|Ritiri un TS fallito con un bonus pari al livello da Guerriero. 1 uso per riposo lungo (2 dal 13°, 3 dal 17°).
Tactical Master|Quando attacchi con un'arma di cui hai la maestria puoi sostituirla con Spinta, Fiaccare o Rallentare per quell'attacco.
Two Extra Attacks|Con l'azione di Attacco puoi attaccare tre volte.
Studied Attacks|Se manchi una creatura, hai vantaggio al prossimo attacco contro di lei entro la fine del tuo prossimo turno.
Three Extra Attacks|Con l'azione di Attacco puoi attaccare quattro volte.
`),
  monk: rows(`
Martial Arts|Senza armatura né scudo, con colpi senz'armi e armi da monaco (semplici da mischia e da guerra leggere): usi la Destrezza per colpire e danni, il dado delle arti marziali al posto del danno normale (d6; d8 al 5°, d10 all'11°, d12 al 17°) e un colpo senz'armi come azione bonus. Per afferrare e spingere usi la Destrezza.
Unarmored Defense|Senza armatura né scudo la tua CA è 10 + Destrezza + Saggezza.
Monk's Focus|Punti Concentrazione pari al livello da Monaco, recuperati con un riposo breve o lungo. Raffica di Colpi (1 punto: due colpi senz'armi come azione bonus), Difesa Paziente (Disimpegno gratis come azione bonus; 1 punto: anche Schivata), Passo del Vento (Scatto gratis come azione bonus; 1 punto: anche Disimpegno e salto raddoppiato). CD dei tuoi privilegi: 8 + competenza + Saggezza.
Unarmored Movement|Senza armatura né scudo la velocità aumenta di 3 m (4,5 m al 6°, 6 m al 10°, 7,5 m al 14°, 9 m al 18°).
Uncanny Metabolism|Quando tiri l'iniziativa recuperi tutti i Punti Concentrazione e ti curi di un dado delle arti marziali + livello da Monaco. Una volta per riposo lungo.
Deflect Attacks|Reazione quando un attacco ti colpisce con danni contundenti, perforanti o taglienti: riduci il danno di 1d10 + Destrezza + livello. Se lo azzeri, con 1 punto lo rimandi a una creatura entro 1,5 m (18 m se era a distanza): TS Destrezza o due dadi delle arti marziali + Destrezza danni.
Slow Fall|Reazione: riduci i danni da caduta di cinque volte il tuo livello da Monaco.
Stunning Strike|Una volta per turno, quando colpisci con arma da monaco o colpo senz'armi, 1 punto: TS Costituzione o Stordito fino all'inizio del tuo prossimo turno. Se riesce, la sua velocità è dimezzata e il prossimo attacco contro di lui ha vantaggio.
Empowered Strikes|I tuoi colpi senz'armi possono infliggere danni da forza invece del tipo normale.
Acrobatic Movement|Senza armatura né scudo puoi muoverti su superfici verticali e sui liquidi durante il tuo turno senza cadere.
Heightened Focus|Raffica di Colpi dà tre colpi; Difesa Paziente con 1 punto dà anche PF temporanei (due dadi delle arti marziali); Passo del Vento con 1 punto ti fa portare con te una creatura consenziente.
Self-Restoration|A fine turno puoi rimuovere da te Affascinato, Spaventato o Avvelenato. Saltare cibo e acqua non ti dà Indebolimento.
Deflect Energy|Deviare Attacchi funziona contro ogni tipo di danno.
Disciplined Survivor|Competenza in tutti i tiri salvezza; se fallisci un TS puoi spendere 1 punto per ritirarlo.
Perfect Focus|Quando tiri l'iniziativa senza usare Metabolismo Prodigioso, se hai 3 Punti Concentrazione o meno torni a 4.
Superior Defense|A inizio turno, 3 punti: per 1 minuto hai resistenza a tutti i danni tranne quelli da forza.
Body and Mind|Destrezza e Saggezza +4, fino a un massimo di 25.
`),
  paladin: rows(`
Lay on Hands|Azione bonus: curi con il tocco da una riserva di PF pari a 5 volte il livello da Paladino, che torna con un riposo lungo. Con 5 punti rimuovi la condizione Avvelenato.
Paladin's Smite|Hai sempre preparato Punizione Divina e puoi lanciarlo una volta per riposo lungo senza slot.
Channel Divinity|Senso Divino (azione bonus: per 10 minuti percepisci Celestiali, Immondi e Non Morti entro 18 m) e le opzioni del tuo Giuramento. 2 usi (3 dall'11°); riposo breve +1, riposo lungo tutti.
Faithful Steed|Hai sempre preparato Trova Destriero e puoi lanciarlo una volta per riposo lungo senza slot.
Aura of Protection|Tu e gli alleati entro 3 m aggiungete il tuo modificatore di Carisma (minimo +1) ai tiri salvezza, se non sei Incapacitato.
Abjure Foes|Azione, un uso di Incanalare Divinità: creature a scelta entro 18 m (fino al tuo Carisma), TS Saggezza o Spaventate per 1 minuto e limitate a una sola azione per turno.
Aura of Courage|Tu e gli alleati nell'aura siete immuni alla condizione Spaventato.
Radiant Strikes|I tuoi attacchi in mischia con armi o colpi senz'armi infliggono +1d8 danni radiosi.
Restoring Touch|Con Imposizione delle Mani, 5 punti per condizione, rimuovi anche Accecato, Affascinato, Assordato, Spaventato, Paralizzato o Stordito.
Aura Expansion|L'Aura di Protezione arriva a 9 m.
`),
  ranger: rows(`
Favored Enemy|Hai sempre preparato Marchio del Cacciatore e puoi lanciarlo senza slot 2 volte per riposo lungo (3 dal 5°, 4 dal 9°, 5 dal 13°, 6 dal 17°).
Deft Explorer|Maestria in un'abilità in cui hai competenza e due lingue in più.
Roving|Velocità +3 m senza armatura pesante; ottieni velocità di scalata e di nuoto pari alla tua velocità.
Tireless|Azione: PF temporanei 1d8 + Saggezza, un numero di volte pari alla Saggezza per riposo lungo. Un riposo breve riduce di 1 l'Indebolimento.
Relentless Hunter|Subire danni non interrompe la concentrazione su Marchio del Cacciatore.
Nature's Veil|Azione bonus: sei Invisibile fino alla fine del tuo prossimo turno. Usi pari alla Saggezza per riposo lungo.
Precise Hunter|Vantaggio ai tiri per colpire contro la creatura marchiata da Marchio del Cacciatore.
Feral Senses|Vista cieca fino a 9 m.
Foe Slayer|Il dado di Marchio del Cacciatore diventa un d10.
`),
  rogue: rows(`
Sneak Attack|Una volta per turno +1d6 danni (un d6 in più ogni due livelli) con arma accurata o a distanza se hai vantaggio, oppure se un tuo alleato è entro 1,5 m dal bersaglio e non hai svantaggio.
Thieves' Cant|Conosci il Gergo Ladresco e un'altra lingua a scelta.
Cunning Action|Azione bonus per Scatto, Disimpegno o Nascondersi.
Steady Aim|Azione bonus, se non ti sei mosso in questo turno: vantaggio al prossimo attacco; la tua velocità scende a 0 fino a fine turno.
Cunning Strike|Rinunci a dadi di Attacco Furtivo per un effetto: Veleno (1d6: TS Costituzione o Avvelenato), Sgambetto (1d6: TS Destrezza o Prono), Ritirata (1d6: ti muovi di metà velocità senza attacchi di opportunità).
Uncanny Dodge|Reazione: quando un attaccante che vedi ti colpisce, dimezzi i danni.
Reliable Talent|Nelle prove di abilità in cui hai competenza, un d20 da 9 o meno vale 10.
Improved Cunning Strike|Puoi usare due effetti di Colpo Astuto per attacco.
Devious Strikes|Nuovi effetti: Stordire (2d6: TS Costituzione o Frastornato), Mettere Fuori Combattimento (6d6: TS Costituzione o Privo di Sensi per 1 minuto), Oscurare (3d6: TS Destrezza o Accecato).
Slippery Mind|Competenza nei tiri salvezza di Saggezza e Carisma.
Elusive|Nessun attacco ha vantaggio contro di te, se non sei Incapacitato.
Stroke of Luck|Se fallisci una prova con d20 puoi trasformare il tiro in un 20. Una volta per riposo breve o lungo.
`),
  sorcerer: rows(`
Innate Sorcery|Azione bonus: per 1 minuto la CD dei tuoi incantesimi da Stregone sale di 1 e hai vantaggio ai loro tiri per colpire. 2 usi per riposo lungo.
Font of Magic|Punti Stregoneria pari al livello, recuperati con un riposo lungo. Converti slot in punti (uno per livello dello slot) o punti in slot (2, 3, 5, 6, 7 punti per slot dal 1° al 5°).
Metamagic|Scegli due opzioni di Metamagia per modificare gli incantesimi spendendo punti; altre due al 10° e al 17°.
Sorcerous Restoration|Con un riposo breve recuperi punti stregoneria fino a metà del tuo livello. Una volta per riposo lungo.
Sorcery Incarnate|Senza usi di Stregoneria Innata puoi attivarla con 2 punti. Mentre è attiva puoi applicare due opzioni di Metamagia allo stesso incantesimo.
Arcane Apotheosis|Mentre Stregoneria Innata è attiva, una volta per turno usi un'opzione di Metamagia senza spendere punti.
`),
  warlock: rows(`
Eldritch Invocations|Suppliche Occulte: una al 1° livello, poi di più salendo. Quando sali di livello puoi sostituirne una.
Pact Magic|Slot del patto tutti dello stesso livello, recuperati con un riposo breve o lungo.
Magical Cunning|Rito di 1 minuto: recuperi metà degli slot del patto (per eccesso). Una volta per riposo lungo.
Contact Patron|Hai sempre preparato Contattare Altri Piani e una volta per riposo lungo lo lanci senza slot, superando in automatico il tiro salvezza.
Mystic Arcanum (6)|Scegli un incantesimo da Warlock di 6° livello: lo lanci una volta per riposo lungo senza slot.
Mystic Arcanum (7)|Come sopra, con un incantesimo di 7° livello.
Mystic Arcanum (8)|Come sopra, con un incantesimo di 8° livello.
Mystic Arcanum (9)|Come sopra, con un incantesimo di 9° livello.
Eldritch Master|Astuzia Magica recupera tutti gli slot del patto.
`),
  wizard: rows(`
Ritual Adept|Puoi lanciare come rituale ogni incantesimo con il descrittore Rituale che hai nel libro, anche se non è preparato.
Arcane Recovery|Dopo un riposo breve recuperi slot per un totale di livelli pari a metà del tuo livello da Mago (per eccesso), nessuno di 6° o più. Una volta per riposo lungo.
Scholar|Maestria in una tra Arcano, Storia, Indagare, Medicina, Natura o Religione, se hai la competenza.
Memorize Spell|Dopo un riposo breve puoi sostituire un incantesimo preparato con un altro del tuo libro.
Spell Mastery|Scegli un incantesimo di 1° e uno di 2° livello dal libro (tempo di lancio un'azione): li lanci al livello minimo senza slot.
Signature Spells|Due incantesimi di 3° livello sono sempre preparati e li lanci una volta ciascuno senza slot per riposo breve o lungo.
`),
};

const clean = (name) => name.replace(/ \(\d\)$/, "");
export const featureDesc = (cls, name) => BY_CLASS[cls]?.[name] || BY_CLASS[cls]?.[clean(name)] || COMMON[name] || "";

const step = (lvl, table) => table.reduce((v, [from, n]) => (lvl >= from ? n : v), 0);
export const martialDie = (lvl) => step(lvl, [[1, 6], [5, 8], [11, 10], [17, 12]]);
export const monkSpeed = (lvl) => step(lvl, [[2, 3], [6, 4.5], [10, 6], [14, 7.5], [18, 9]]);

// rest: "short" = all back on a short rest, "short1" = one back on a short rest, "long" = long rest only.
const RES = {
  barbarian: (l) => [["rage", "Rage", "Ira", step(l, [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]]), "short1"]],
  bard: (l, m) => [["inspiration", "Bardic Inspiration", "Ispirazione Bardica", Math.max(1, m.cha), l >= 5 ? "short" : "long"]],
  cleric: (l) => [["channel", "Channel Divinity", "Incanalare Divinità", step(l, [[2, 2], [6, 3], [18, 4]]), "short1"]],
  druid: (l) => [["wild", "Wild Shape", "Forma Selvatica", step(l, [[2, 2], [6, 3], [17, 4]]), "short1"]],
  fighter: (l) => [["wind", "Second Wind", "Recuperare Energie", step(l, [[1, 2], [4, 3], [10, 4]]), "short1"], ["surge", "Action Surge", "Azione Impetuosa", step(l, [[2, 1], [17, 2]]), "short"], ["indomitable", "Indomitable", "Indomito", step(l, [[9, 1], [13, 2], [17, 3]]), "long"]],
  monk: (l) => [["focus", "Focus Points", "Punti Concentrazione", l >= 2 ? l : 0, "short"]],
  paladin: (l) => [["hands", "Lay on Hands (HP)", "Imposizione delle Mani (PF)", 5 * l, "long"], ["channel", "Channel Divinity", "Incanalare Divinità", step(l, [[3, 2], [11, 3]]), "short1"]],
  ranger: (l, m) => [["mark", "Favored Enemy", "Nemico Prescelto", step(l, [[1, 2], [5, 3], [9, 4], [13, 5], [17, 6]]), "long"], ["tireless", "Tireless", "Instancabile", l >= 10 ? Math.max(1, m.wis) : 0, "long"]],
  rogue: (l) => [["luck", "Stroke of Luck", "Colpo di Fortuna", l >= 20 ? 1 : 0, "short"]],
  sorcerer: (l) => [["innate", "Innate Sorcery", "Stregoneria Innata", 2, "long"], ["sorcery", "Sorcery Points", "Punti Stregoneria", l >= 2 ? l : 0, "long"]],
  warlock: (l) => [["cunning", "Magical Cunning", "Astuzia Magica", l >= 2 ? 1 : 0, "long"]],
  wizard: () => [["recovery", "Arcane Recovery", "Recupero Arcano", 1, "long"]],
};
export const resourcesOf = (d) => (d.parts || []).flatMap((c) => (RES[c.id]?.(c.level, d.mods) || []).filter((r) => r[3] > 0).map(([k, en, it, max, rest]) => ({ k: `${c.id}.${k}`, n: [en, it], max, rest })));
// Used counters after a rest.
export function restResources(d, used = {}, kind) {
  const out = {};
  resourcesOf(d).forEach((r) => { const u = Math.min(r.max, used[r.k] || 0); const v = kind === "long" || r.rest === "short" ? 0 : r.rest === "short1" ? Math.max(0, u - 1) : u; if (v) out[r.k] = v; });
  return out;
}
