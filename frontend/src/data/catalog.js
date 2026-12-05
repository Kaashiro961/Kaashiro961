// Compact pipe-delimited rule data (own-words summaries). Descriptions are in Italian.
const rows = (s) => s.trim().split("\n").map((l) => l.trim().split("|"));
const CL = { Bd: "bard", Cl: "cleric", Dr: "druid", Pa: "paladin", Ra: "ranger", So: "sorcerer", Wl: "warlock", Wz: "wizard" };

// en|it|level|school|classes|cast|range|duration|desc
export const SPELLS = rows(`
Acid Splash|Spruzzo Acido|0|Evocation|So,Wz|Azione|18 m|Istantanea|TS Des in una sfera di 1,5 m o 1d6 danni da acido. Scala ai livelli 5, 11, 17.
Chill Touch|Tocco Gelido|0|Necromancy|So,Wl,Wz|Azione|Contatto|Istantanea|Attacco in mischia: 1d10 necrotici, il bersaglio non recupera PF fino al tuo prossimo turno.
Dancing Lights|Luci Danzanti|0|Illusion|Bd,So,Wz|Azione|36 m|Conc. 1 min|Crei fino a quattro luci fluttuanti che puoi muovere come azione bonus.
Druidcraft|Arte Druidica|0|Transmutation|Dr|Azione|9 m|Istantanea|Piccoli effetti naturali: prevedere il tempo, far sbocciare un fiore, effetti sensoriali.
Eldritch Blast|Deflagrazione Occulta|0|Evocation|Wl|Azione|36 m|Istantanea|Attacco a distanza: 1d10 da forza. Raggi aggiuntivi ai livelli 5, 11, 17.
Fire Bolt|Dardo di Fuoco|0|Evocation|So,Wz|Azione|36 m|Istantanea|Attacco a distanza: 1d10 da fuoco; incendia oggetti infiammabili. Scala ai livelli 5, 11, 17.
Guidance|Guida|0|Divination|Cl,Dr|Azione|Contatto|Conc. 1 min|Il bersaglio aggiunge 1d4 alle prove di un'abilità scelta.
Light|Luce|0|Evocation|Bd,Cl,So,Wz|Azione|Contatto|1 ora|Un oggetto emana luce intensa per 6 m e fioca per altri 6 m.
Mage Hand|Mano Magica|0|Conjuration|Bd,So,Wl,Wz|Azione|9 m|1 min|Una mano spettrale manipola oggetti fino a 5 kg a distanza.
Mending|Riparare|0|Transmutation|Bd,Cl,Dr,So,Wz|1 minuto|Contatto|Istantanea|Ripara una singola rottura o strappo in un oggetto.
Message|Messaggio|0|Transmutation|Bd,Dr,So,Wz|Azione|36 m|1 round|Sussurri un messaggio a una creatura, che può rispondere.
Minor Illusion|Illusione Minore|0|Illusion|Bd,So,Wl,Wz|Azione|9 m|1 min|Crei un suono o l'immagine di un oggetto entro un cubo di 1,5 m.
Poison Spray|Spruzzo Velenoso|0|Necromancy|Dr,So,Wl,Wz|Azione|9 m|Istantanea|Attacco a distanza: 1d12 da veleno.
Prestidigitation|Prestidigitazione|0|Transmutation|Bd,So,Wl,Wz|Azione|3 m|1 ora|Piccoli trucchi magici: scintille, pulire, scaldare, marchi temporanei.
Produce Flame|Produrre Fiamma|0|Conjuration|Dr|Azione bonus|Incantatore|10 min|Una fiamma in mano fa luce e può essere scagliata: 1d8 da fuoco.
Ray of Frost|Raggio di Gelo|0|Evocation|So,Wz|Azione|18 m|Istantanea|Attacco a distanza: 1d8 da freddo e velocità ridotta di 3 m.
Resistance|Resistenza|0|Abjuration|Cl,Dr|Azione|Contatto|Conc. 1 min|Riduce di 1d4 i danni di un tipo scelto, una volta per turno.
Sacred Flame|Fiamma Sacra|0|Evocation|Cl|Azione|18 m|Istantanea|TS Des o 1d8 radiosi; ignora la copertura.
Shillelagh|Randello Incantato|0|Transmutation|Dr|Azione bonus|Incantatore|1 min|Bastone o randello usa la caratteristica da incantatore e infligge 1d8.
Shocking Grasp|Stretta Folgorante|0|Evocation|So,Wz|Azione|Contatto|Istantanea|Attacco in mischia: 1d8 da fulmine, il bersaglio non può fare attacchi di opportunità.
Spare the Dying|Salvare i Morenti|0|Necromancy|Cl,Dr|Azione|4,5 m|Istantanea|Una creatura a 0 PF diventa stabile.
Starry Wisp|Scia Stellare|0|Evocation|Bd,Dr|Azione|18 m|Istantanea|Attacco a distanza: 1d8 radiosi, il bersaglio emana luce e non può essere invisibile.
Thaumaturgy|Taumaturgia|0|Transmutation|Cl|Azione|9 m|1 min|Piccoli prodigi: voce tonante, tremori, fiamme che tremolano.
True Strike|Colpo Accurato|0|Divination|Bd,So,Wl,Wz|Azione|Incantatore|Istantanea|Attacchi con un'arma usando la caratteristica da incantatore; danni radiosi opzionali.
Vicious Mockery|Beffa Crudele|0|Enchantment|Bd|Azione|18 m|Istantanea|TS Sag o 1d6 psichici e svantaggio al prossimo tiro per colpire.
Armor of Agathys|Armatura di Agathys|1|Abjuration|Wl|Azione bonus|Incantatore|1 ora|5 PF temporanei; chi ti colpisce in mischia subisce 5 danni da freddo.
Bless|Benedizione|1|Enchantment|Cl,Pa|Azione|9 m|Conc. 1 min|Fino a tre creature aggiungono 1d4 a tiri per colpire e tiri salvezza.
Burning Hands|Mani Brucianti|1|Evocation|So,Wz|Azione|Cono 4,5 m|Istantanea|TS Des: 3d6 da fuoco, metà se riuscito.
Charm Person|Charme su Persone|1|Enchantment|Bd,Dr,So,Wl,Wz|Azione|9 m|1 ora|TS Sag o l'umanoide è Affascinato da te.
Command|Comando|1|Enchantment|Bd,Cl,Pa|Azione|18 m|Istantanea|TS Sag o il bersaglio esegue un ordine di una parola nel suo turno.
Cure Wounds|Cura Ferite|1|Abjuration|Bd,Cl,Dr,Pa,Ra|Azione|Contatto|Istantanea|Ripristina 2d8 + modificatore da incantatore PF.
Detect Magic|Individuazione del Magico|1|Divination|Bd,Cl,Dr,Pa,Ra,So,Wl,Wz|Azione (rituale)|Incantatore|Conc. 10 min|Percepisci la magia entro 9 m e ne riconosci la scuola.
Dissonant Whispers|Sussurri Dissonanti|1|Enchantment|Bd|Azione|18 m|Istantanea|TS Sag: 3d6 psichici e deve allontanarsi con la reazione; metà se riuscito.
Divine Smite|Punizione Divina|1|Evocation|Pa|Azione bonus|Incantatore|Istantanea|Dopo aver colpito in mischia: +2d8 radiosi (+1d8 contro immondi e non morti).
Entangle|Intralciare|1|Conjuration|Dr,Ra|Azione|27 m|Conc. 1 min|Piante in un quadrato di 6 m: TS For o Trattenuto; terreno difficile.
Faerie Fire|Luminescenza|1|Evocation|Bd,Dr|Azione|18 m|Conc. 1 min|TS Des o le creature nel cubo di 6 m brillano: vantaggio agli attacchi contro di loro.
Find Familiar|Trova Famiglio|1|Conjuration|Wz|1 ora (rituale)|3 m|Istantanea|Evochi uno spirito in forma animale che ti serve come famiglio.
Goodberry|Bacche Benefiche|1|Conjuration|Dr,Ra|Azione|Incantatore|24 ore|Dieci bacche: ognuna cura 1 PF e nutre per un giorno.
Guiding Bolt|Dardo Guida|1|Evocation|Cl|Azione|36 m|1 round|Attacco a distanza: 4d6 radiosi e vantaggio al prossimo attacco contro il bersaglio.
Healing Word|Parola Guaritrice|1|Abjuration|Bd,Cl,Dr|Azione bonus|18 m|Istantanea|Ripristina 2d4 + modificatore da incantatore PF.
Hellish Rebuke|Rimprovero Infernale|1|Evocation|Wl|Reazione|18 m|Istantanea|Quando subisci danni: TS Des, 2d10 da fuoco, metà se riuscito.
Heroism|Eroismo|1|Enchantment|Bd,Pa|Azione|Contatto|Conc. 1 min|Immune a Spaventato e PF temporanei a ogni turno.
Hex|Maleficio|1|Enchantment|Wl|Azione bonus|27 m|Conc. 1 ora|+1d6 necrotici ai tuoi attacchi contro il bersaglio; svantaggio a una caratteristica.
Hunter's Mark|Marchio del Cacciatore|1|Divination|Ra|Azione bonus|27 m|Conc. 1 ora|+1d6 da forza ai tuoi attacchi contro il bersaglio marchiato.
Inflict Wounds|Infliggi Ferite|1|Necromancy|Cl|Azione|Contatto|Istantanea|TS Cos: 2d10 necrotici, metà se riuscito.
Mage Armor|Armatura Magica|1|Abjuration|So,Wz|Azione|Contatto|8 ore|CA base 13 + Des per una creatura senza armatura.
Magic Missile|Dardo Incantato|1|Evocation|So,Wz|Azione|36 m|Istantanea|Tre dardi infallibili da 1d4+1 da forza ciascuno.
Shield|Scudo|1|Abjuration|So,Wz|Reazione|Incantatore|1 round|+5 alla CA fino al tuo prossimo turno, immune a Dardo Incantato.
Shield of Faith|Scudo della Fede|1|Abjuration|Cl,Pa|Azione bonus|18 m|Conc. 10 min|+2 alla CA di una creatura.
Sleep|Sonno|1|Enchantment|Bd,So,Wz|Azione|18 m|Conc. 1 min|TS Sag o Incapacitato, poi Privo di sensi se fallisce di nuovo.
Thunderwave|Onda Tonante|1|Evocation|Bd,Dr,So,Wz|Azione|Cubo 4,5 m|Istantanea|TS Cos: 2d8 da tuono e spinto di 3 m; metà senza spinta se riuscito.
Aid|Aiuto|2|Abjuration|Bd,Cl,Dr,Pa,Ra|Azione|9 m|8 ore|Fino a tre creature: +5 PF massimi e attuali.
Darkness|Oscurità|2|Evocation|So,Wl,Wz|Azione|18 m|Conc. 10 min|Sfera di 4,5 m di oscurità magica impenetrabile alla scurovisione.
Hold Person|Blocca Persone|2|Enchantment|Bd,Cl,Dr,So,Wl,Wz|Azione|18 m|Conc. 1 min|TS Sag o l'umanoide è Paralizzato; ripete il TS a fine turno.
Invisibility|Invisibilità|2|Illusion|Bd,So,Wl,Wz|Azione|Contatto|Conc. 1 ora|Il bersaglio è Invisibile finché non attacca o lancia incantesimi.
Lesser Restoration|Ristorare Inferiore|2|Abjuration|Bd,Cl,Dr,Pa,Ra|Azione bonus|Contatto|Istantanea|Rimuove Accecato, Assordato, Paralizzato o Avvelenato.
Misty Step|Passo Velato|2|Conjuration|So,Wl,Wz|Azione bonus|Incantatore|Istantanea|Ti teletrasporti fino a 9 m in uno spazio che vedi.
Moonbeam|Raggio di Luna|2|Evocation|Dr|Azione|36 m|Conc. 1 min|Cilindro di luce: TS Cos, 2d10 radiosi, metà se riuscito.
Pass without Trace|Passare senza Tracce|2|Abjuration|Dr,Ra|Azione|Incantatore|Conc. 1 ora|+10 alle prove di Furtività per te e gli alleati entro 9 m.
Scorching Ray|Raggio Rovente|2|Evocation|So,Wz|Azione|36 m|Istantanea|Tre raggi: attacco a distanza, 2d6 da fuoco ciascuno.
Shatter|Frantumare|2|Evocation|Bd,So,Wz|Azione|18 m|Istantanea|Sfera di 3 m: TS Cos, 3d8 da tuono, metà se riuscito.
Spike Growth|Crescita di Spine|2|Transmutation|Dr,Ra|Azione|45 m|Conc. 10 min|Terreno difficile di 6 m di raggio: 2d4 perforanti ogni 1,5 m percorsi.
Spiritual Weapon|Arma Spirituale|2|Evocation|Cl|Azione bonus|18 m|Conc. 1 min|Arma di forza che attacca come azione bonus: 1d8 + modificatore.
Suggestion|Suggestione|2|Enchantment|Bd,So,Wl,Wz|Azione|9 m|Conc. 8 ore|TS Sag o il bersaglio segue un corso d'azione ragionevole.
Web|Ragnatela|2|Conjuration|So,Wz|Azione|18 m|Conc. 1 ora|Cubo di 6 m di ragnatele: terreno difficile, TS Des o Trattenuto.
Call Lightning|Invocare il Fulmine|3|Conjuration|Dr|Azione|36 m|Conc. 10 min|Nube temporalesca: ogni turno un fulmine, TS Des, 3d10, metà se riuscito.
Counterspell|Controincantesimo|3|Abjuration|So,Wl,Wz|Reazione|18 m|Istantanea|Il bersaglio fa un TS Cos o il suo incantesimo fallisce.
Dispel Magic|Dissolvi Magie|3|Abjuration|Bd,Cl,Dr,Pa,Ra,So,Wl,Wz|Azione|36 m|Istantanea|Termina incantesimi di 3° livello o inferiore; prova per quelli superiori.
Fireball|Palla di Fuoco|3|Evocation|So,Wz|Azione|45 m|Istantanea|Sfera di 6 m: TS Des, 8d6 da fuoco, metà se riuscito.
Fly|Volare|3|Transmutation|So,Wl,Wz|Azione|Contatto|Conc. 10 min|Il bersaglio ottiene velocità di volo 18 m.
Haste|Velocità|3|Transmutation|So,Wz|Azione|9 m|Conc. 1 min|Velocità doppia, +2 CA, vantaggio ai TS Des e un'azione aggiuntiva.
Hypnotic Pattern|Trama Ipnotica|3|Illusion|Bd,So,Wl,Wz|Azione|36 m|Conc. 1 min|Cubo di 9 m: TS Sag o Affascinato e Incapacitato.
Lightning Bolt|Fulmine|3|Evocation|So,Wz|Azione|Linea 30 m|Istantanea|TS Des: 8d6 da fulmine, metà se riuscito.
Mass Healing Word|Parola Guaritrice di Massa|3|Abjuration|Bd,Cl|Azione bonus|18 m|Istantanea|Fino a sei creature recuperano 2d4 + modificatore PF.
Revivify|Rinascita|3|Necromancy|Cl,Dr,Pa,Ra|Azione|Contatto|Istantanea|Riporta in vita con 1 PF una creatura morta da meno di un minuto.
Spirit Guardians|Guardiani Spirituali|3|Conjuration|Cl|Azione|Incantatore|Conc. 10 min|Emanazione di 4,5 m: TS Sag, 3d8 radiosi o necrotici, velocità dimezzata.
Banishment|Esilio|4|Abjuration|Cl,Pa,So,Wl,Wz|Azione|9 m|Conc. 1 min|TS Car o il bersaglio è esiliato su un semipiano innocuo.
Dimension Door|Porta Dimensionale|4|Conjuration|Bd,So,Wl,Wz|Azione|150 m|Istantanea|Ti teletrasporti con un compagno in un punto entro gittata.
Greater Invisibility|Invisibilità Superiore|4|Illusion|Bd,So,Wz|Azione|Contatto|Conc. 1 min|Il bersaglio resta Invisibile anche attaccando.
Ice Storm|Tempesta di Ghiaccio|4|Evocation|Dr,So,Wz|Azione|90 m|Istantanea|Cilindro di 6 m: TS Des, 2d10 contundenti + 4d6 da freddo.
Polymorph|Metamorfosi|4|Transmutation|Bd,Dr,So,Wz|Azione|18 m|Conc. 1 ora|TS Sag o il bersaglio diventa una bestia con PF temporanei.
Wall of Fire|Muro di Fuoco|4|Evocation|Dr,So,Wz|Azione|36 m|Conc. 1 min|Muro fiammeggiante: 5d8 da fuoco a chi è vicino o lo attraversa.
Cone of Cold|Cono di Freddo|5|Evocation|Dr,So,Wz|Azione|Cono 18 m|Istantanea|TS Cos: 8d8 da freddo, metà se riuscito.
Greater Restoration|Ristorare Superiore|5|Abjuration|Bd,Cl,Dr,Ra|Azione|Contatto|Istantanea|Rimuove sfinimento, charme, pietrificazione, maledizioni o riduzioni.
Hold Monster|Blocca Mostri|5|Enchantment|Bd,So,Wl,Wz|Azione|27 m|Conc. 1 min|TS Sag o la creatura è Paralizzata.
Mass Cure Wounds|Cura Ferite di Massa|5|Abjuration|Bd,Cl,Dr|Azione|18 m|Istantanea|Fino a sei creature recuperano 5d8 + modificatore PF.
Raise Dead|Rianimare Morti|5|Necromancy|Bd,Cl,Pa|1 ora|Contatto|Istantanea|Riporta in vita una creatura morta da non più di 10 giorni.
Wall of Force|Muro di Forza|5|Evocation|Wz|Azione|36 m|Conc. 10 min|Barriera invisibile e impenetrabile di forza.
Chain Lightning|Catena di Fulmini|6|Evocation|So,Wz|Azione|45 m|Istantanea|Un fulmine salta su quattro bersagli: TS Des, 10d8, metà se riuscito.
Disintegrate|Disintegrazione|6|Transmutation|So,Wz|Azione|18 m|Istantanea|TS Des o 10d6+40 da forza; a 0 PF il bersaglio diventa polvere.
Heal|Guarigione|6|Abjuration|Cl,Dr|Azione|18 m|Istantanea|Ripristina 70 PF e rimuove Accecato, Assordato, Avvelenato.
Finger of Death|Dito della Morte|7|Necromancy|So,Wl,Wz|Azione|18 m|Istantanea|TS Cos: 7d8+30 necrotici, metà se riuscito.
Teleport|Teletrasporto|7|Conjuration|Bd,So,Wz|Azione|3 m|Istantanea|Trasporti te e fino a otto creature in un luogo conosciuto.
Power Word Stun|Parola del Potere Stordire|8|Enchantment|Bd,So,Wl,Wz|Azione|18 m|Istantanea|Una creatura con 150 PF o meno è Stordita.
Sunburst|Esplosione Solare|8|Evocation|Cl,Dr,So,Wz|Azione|45 m|Istantanea|Raggio di 18 m: TS Cos, 12d6 radiosi e Accecato.
Meteor Swarm|Sciame di Meteore|9|Evocation|So,Wz|Azione|1,5 km|Istantanea|Quattro sfere di 12 m: 20d6 da fuoco + 20d6 contundenti.
Power Word Kill|Parola del Potere Uccidere|9|Enchantment|Bd,So,Wl,Wz|Azione|18 m|Istantanea|Una creatura con 100 PF o meno muore; altrimenti 12d12 psichici.
Wish|Desiderio|9|Conjuration|So,Wz|Azione|Incantatore|Istantanea|Duplichi un incantesimo di 8° o inferiore, o alteri la realtà a rischio.
`).map(([en, it, level, school, cls, cast, range, duration, desc]) => ({ id: en, n: [en, it], level: Number(level), school, classes: cls.split(",").map((c) => CL[c]), cast, range, duration, desc }));

// en|it|cr|type|ac|hp|speed|abilities|actions|traits
export const MONSTERS = rows(`
Commoner|Popolano|0|Medium Humanoid|10|4|9 m|10,10,10,10,10,10|Randello +2 (1d4 contundenti)|
Giant Rat|Ratto Gigante|1/8|Small Beast|13|7|9 m|7,16,11,2,10,4|Morso +5 (1d4+3 perforanti)|Tattiche di Branco.
Bandit|Bandito|1/8|Medium Humanoid|12|11|9 m|11,12,12,10,10,10|Scimitarra +3 (1d6+1 taglienti); Balestra leggera +3 (1d8+1 perforanti)|
Cultist|Cultista|1/8|Medium Humanoid|12|9|9 m|11,12,10,10,11,10|Falcetto rituale +3 (1d4+1 taglienti + 1 necrotico)|
Guard|Guardia|1/8|Medium Humanoid|16|11|9 m|13,12,12,10,11,10|Lancia +3 (1d6+1 perforanti)|
Kobold Warrior|Coboldo Guerriero|1/8|Small Dragon|14|7|9 m|7,15,9,8,7,8|Pugnale +4 (1d4+2 perforanti)|Tattiche di Branco; Sensibilità alla luce solare.
Goblin Warrior|Goblin Guerriero|1/4|Small Fey|15|10|9 m|8,15,10,10,8,8|Scimitarra +4 (1d6+2 taglienti); Arco corto +4 (1d6+2 perforanti)|Fuga Agile: Disimpegno o Nascondersi come azione bonus.
Skeleton|Scheletro|1/4|Medium Undead|14|13|9 m|10,16,15,6,8,5|Spada corta +5 (1d6+3 perforanti); Arco corto +5 (1d6+3 perforanti)|Vulnerabile ai contundenti; immune al veleno.
Zombie|Zombi|1/4|Medium Undead|8|15|6 m|13,6,16,3,6,5|Schianto +3 (1d8+1 contundenti)|Tempra dei Non Morti: TS Cos per restare a 1 PF.
Wolf|Lupo|1/4|Medium Beast|12|11|12 m|14,15,12,3,12,6|Morso +4 (1d6+2 perforanti, il bersaglio cade Prono)|Tattiche di Branco.
Hobgoblin Warrior|Hobgoblin Guerriero|1/2|Medium Fey|18|11|9 m|13,12,12,10,10,9|Spada lunga +3 (2d10+1 taglienti); Arco lungo +3 (1d8+1 perforanti + 3d4 veleno)|Tattiche di Branco.
Gnoll Warrior|Gnoll Guerriero|1/2|Medium Fiend|15|27|9 m|14,12,11,6,10,7|Dilaniare +4 (1d6+2 perforanti); Arco d'ossa +3 (1d10+1 perforanti)|Furia: attacco bonus dopo aver abbattuto un nemico.
Tough|Bruto|1/2|Medium Humanoid|12|32|9 m|15,12,14,10,10,11|Mazza +4 (1d6+2 contundenti); Balestra pesante +3 (1d10+1 perforanti)|Tattiche di Branco.
Bugbear Warrior|Bugbear Guerriero|1|Medium Fey|14|33|9 m|15,14,13,8,11,9|Afferrare +4 (2d6+2 contundenti, Afferrato); Mazza chiodata leggera +4 (1d10+2)|Rapitore; portata lunga.
Dire Wolf|Lupo Feroce|1|Large Beast|14|22|15 m|17,15,15,3,12,7|Morso +5 (1d10+3 perforanti, il bersaglio cade Prono)|Tattiche di Branco.
Ghoul|Ghoul|1|Medium Undead|12|22|9 m|13,15,10,7,10,6|Multiattacco (2 morsi); Morso +4 (1d6+2 perforanti + 1d6 necrotici); Artiglio +4 (1d4+2, TS Cos CD 10 o Paralizzato)|Immune al veleno.
Giant Spider|Ragno Gigante|1|Large Beast|14|26|9 m, scalare 9 m|14,16,12,2,11,4|Morso +5 (1d8+3 perforanti + 2d6 veleno); Ragnatela (Trattenuto, ricarica 5-6)|Movimenti del Ragno; Camminare sulle Ragnatele.
Brown Bear|Orso Bruno|1|Large Beast|11|22|12 m, scalare 9 m|17,12,15,2,13,7|Multiattacco; Morso +5 (1d8+3 perforanti); Artiglio +5 (1d4+3 taglienti, Prono)|
Bandit Captain|Capitano dei Banditi|2|Medium Humanoid|15|52|9 m|15,16,14,14,11,14|Multiattacco (2); Scimitarra +5 (1d6+3 taglienti); Pistola +5 (1d10+3 perforanti)|Parata (reazione): +2 CA.
Ogre|Ogre|2|Large Giant|11|68|12 m|19,8,16,5,7,7|Randello pesante +6 (2d8+4 contundenti); Giavellotto +6 (2d6+4 perforanti)|
Mimic|Mimic|2|Medium Monstrosity|12|58|6 m|17,12,15,5,13,8|Morso +5 (1d8+3 perforanti + 1d8 acido); Pseudopodo +5 (1d8+3 contundenti, Afferrato)|Mutaforma; Adesivo.
Gelatinous Cube|Cubo Gelatinoso|2|Large Ooze|6|63|4,5 m|14,3,20,1,6,1|Pseudopodo +4 (3d6+2 acido); Inglobare (TS Des CD 12)|Trasparente; Cubo di melma.
Werewolf|Lupo Mannaro|3|Medium Monstrosity|15|71|9 m (12 m da lupo)|16,14,14,10,11,10|Multiattacco (2); Morso +5 (2d8+3 perforanti, TS Cos CD 12 o maledizione); Graffio +5 (2d6+3 taglienti)|Mutaforma; Tattiche di Branco.
Owlbear|Orsogufo|3|Large Monstrosity|13|59|12 m, scalare 12 m|20,12,17,3,12,7|Multiattacco (2); Dilaniare +7 (2d8+5 taglienti)|
Minotaur|Minotauro|3|Large Monstrosity|14|85|12 m|18,11,16,6,16,9|Ascia a due mani +6 (1d12+4 taglienti + 3d6 dopo una carica); Incornata (ricarica 5-6)|
Basilisk|Basilisco|3|Medium Monstrosity|15|52|6 m|16,8,15,2,8,7|Morso +5 (2d6+3 perforanti + 2d6 veleno); Sguardo pietrificante (TS Cos CD 12)|
Wight|Wight|3|Medium Undead|14|82|9 m|15,14,16,10,13,15|Multiattacco (2); Spada necrotica +4 (1d8+2 taglienti + 1d8 necrotici); Risucchio vitale +4 (riduce i PF massimi)|Sensibilità alla luce solare.
Troll|Troll|5|Large Giant|15|94|9 m|18,13,20,7,9,7|Multiattacco (3); Dilaniare +7 (2d6+4 taglienti)|Rigenerazione 15 PF per turno, bloccata da acido o fuoco.
Hill Giant|Gigante delle Colline|5|Huge Giant|13|105|12 m|21,8,19,5,9,6|Multiattacco (2); Randello d'albero +8 (3d8+5 contundenti); Masso +8 (3d10+5 contundenti)|
Vampire Spawn|Progenie Vampirica|5|Small or Medium Undead|16|90|9 m, scalare 9 m|16,16,16,11,10,12|Multiattacco; Artiglio +6 (2d4+3 taglienti, Afferrato); Morso +6 (1d4+3 perforanti + 3d6 necrotici)|Rigenerazione 10; debolezze dei vampiri.
Wraith|Wraith|5|Medium Undead|13|67|volare 18 m|6,16,16,12,14,15|Risucchio vitale +6 (4d8+3 necrotici, riduce i PF massimi)|Movimento incorporeo; Sensibilità alla luce solare.
Mage|Mago|6|Medium Humanoid|15|81|9 m|9,14,11,17,12,11|Multiattacco (3 Esplosioni arcane +6, 3d8 da forza); Palla di Fuoco (CD 14); Cono di Freddo (CD 14)|Incantesimi: Scudo, Passo Velato, Controincantesimo.
Stone Giant|Gigante di Pietra|7|Huge Giant|17|126|12 m|23,15,20,10,12,9|Multiattacco (2); Randello di pietra +9 (3d8+6 contundenti); Masso +9 (2d10+6, Prono)|Deviare proiettili (reazione).
Young Red Dragon|Drago Rosso Giovane|10|Large Dragon|18|178|12 m, volare 24 m|23,10,21,14,11,19|Multiattacco (3); Dilaniare +10 (2d6+6 taglienti + 1d6 fuoco); Soffio di fuoco (cono 9 m, TS Des CD 17, 16d6)|Immune al fuoco.
Adult Red Dragon|Drago Rosso Adulto|17|Huge Dragon|19|256|12 m, volare 24 m|27,10,25,16,13,23|Multiattacco (3); Dilaniare +14 (1d10+8 taglienti + 2d6 fuoco); Soffio di fuoco (cono 18 m, TS Des CD 21, 17d6)|Resistenza Leggendaria (3/giorno); azioni leggendarie.
`).map(([en, it, cr, type, ac, hp, speed, ab, actions, traits]) => ({ id: en, n: [en, it], cr, type, ac: Number(ac), hp: Number(hp), speed, abilities: ab.split(",").map(Number), actions, traits }));

// en|it|category|rarity|attunement|desc
export const MAGIC_ITEMS = rows(`
Potion of Healing|Pozione di Guarigione|Potion|Common|no|Bevendola recuperi 2d4+2 PF.
Potion of Greater Healing|Pozione di Guarigione Maggiore|Potion|Uncommon|no|Bevendola recuperi 4d4+4 PF.
Spell Scroll|Pergamena Magica|Scroll|Varies|no|Contiene un incantesimo lanciabile una volta da chi lo ha nella propria lista.
Bag of Holding|Borsa Conservante|Wondrous|Uncommon|no|Contiene fino a 250 kg in uno spazio extradimensionale, pesando sempre 2,5 kg.
Cloak of Protection|Mantello della Protezione|Wondrous|Uncommon|yes|+1 alla CA e ai tiri salvezza.
Ring of Protection|Anello di Protezione|Ring|Rare|yes|+1 alla CA e ai tiri salvezza.
Boots of Elvenkind|Stivali Elfici|Wondrous|Uncommon|no|Passi silenziosi: vantaggio alle prove di Furtività.
Cloak of Elvenkind|Mantello Elfico|Wondrous|Uncommon|yes|Con il cappuccio alzato sei difficile da vedere: vantaggio a Furtività.
Gauntlets of Ogre Power|Guanti del Potere dell'Ogre|Wondrous|Uncommon|yes|La tua Forza diventa 19.
Headband of Intellect|Fascia dell'Intelletto|Wondrous|Uncommon|yes|La tua Intelligenza diventa 19.
Amulet of Health|Amuleto della Salute|Wondrous|Rare|yes|La tua Costituzione diventa 19.
Weapon +1|Arma +1|Weapon|Uncommon|no|+1 ai tiri per colpire e ai danni.
Weapon +2|Arma +2|Weapon|Rare|no|+2 ai tiri per colpire e ai danni.
Armor +1|Armatura +1|Armor|Rare|no|+1 alla CA mentre la indossi.
Shield +1|Scudo +1|Armor|Uncommon|no|+1 alla CA oltre al normale bonus dello scudo.
Flame Tongue|Lingua di Fiamma|Weapon|Rare|yes|A comando la lama si infiamma: +2d6 danni da fuoco.
Javelin of Lightning|Giavellotto del Fulmine|Weapon|Uncommon|no|Scagliato diventa un fulmine: linea di 36 m, 4d6 da fulmine.
Wand of Magic Missiles|Bacchetta dei Dardi Incantati|Wand|Uncommon|no|7 cariche: lancia Dardo Incantato spendendo cariche.
Wand of Fireballs|Bacchetta delle Palle di Fuoco|Wand|Rare|yes|7 cariche: lancia Palla di Fuoco (CD 15).
Staff of Healing|Bastone della Guarigione|Staff|Rare|yes|10 cariche per Cura Ferite, Ristorare Inferiore, Cura Ferite di Massa.
Immovable Rod|Verga Inamovibile|Rod|Uncommon|no|Premendo il pulsante resta fissa nello spazio, reggendo fino a 4 tonnellate.
Rope of Climbing|Corda da Scalata|Wondrous|Uncommon|no|Corda di 18 m che si muove e si annoda a comando.
Decanter of Endless Water|Decanter dell'Acqua Infinita|Wondrous|Uncommon|no|Produce acqua dolce o salata a comando, fino a un geyser.
Goggles of Night|Occhiali della Notte|Wondrous|Uncommon|no|Scurovisione 18 m.
Winged Boots|Stivali Alati|Wondrous|Uncommon|yes|Velocità di volo pari a quella di camminata per 4 ore al giorno.
Boots of Speed|Stivali della Velocità|Wondrous|Rare|yes|Battendo i tacchi raddoppi la velocità per 10 minuti.
Bracers of Defense|Bracciali della Difesa|Wondrous|Rare|yes|+2 alla CA senza armatura né scudo.
Cloak of Displacement|Mantello della Distorsione|Wondrous|Rare|yes|Gli attacchi contro di te hanno svantaggio finché non subisci danni.
Necklace of Fireballs|Collana delle Palle di Fuoco|Wondrous|Rare|no|Perle staccabili che esplodono come Palla di Fuoco.
Ring of Invisibility|Anello dell'Invisibilità|Ring|Legendary|yes|Diventi Invisibile a volontà finché non attacchi.
Ring of Spell Storing|Anello Accumula Incantesimi|Ring|Rare|yes|Immagazzina fino a 5 livelli di incantesimi.
Belt of Giant Strength|Cintura della Forza dei Giganti|Wondrous|Varies|yes|La tua Forza diventa da 21 a 29 secondo il tipo di gigante.
Vorpal Sword|Spada Vorpal|Weapon|Legendary|yes|+3; con un 20 naturale decapita il bersaglio.
Holy Avenger|Vendicatrice Sacra|Weapon|Legendary|yes|+3; +2d10 radiosi contro immondi e non morti, aura protettiva. Solo paladini.
Deck of Many Things|Mazzo delle Meraviglie|Wondrous|Legendary|no|Ogni carta pescata ha un effetto potente e imprevedibile.
`).map(([en, it, category, rarity, att, desc]) => ({ id: en, n: [en, it], category, rarity, attunement: att === "yes", desc }));

// en|it|category|cost|damage|properties|mastery
export const WEAPONS = rows(`
Club|Randello|Simple Melee|1 sp|1d4 contundenti|Light|Slow
Dagger|Pugnale|Simple Melee|2 gp|1d4 perforanti|Finesse, Light, Thrown|Nick
Greatclub|Randello Pesante|Simple Melee|2 sp|1d8 contundenti|Two-Handed|Push
Handaxe|Ascia|Simple Melee|5 gp|1d6 taglienti|Light, Thrown|Vex
Javelin|Giavellotto|Simple Melee|5 sp|1d6 perforanti|Thrown|Slow
Light Hammer|Martello Leggero|Simple Melee|2 gp|1d4 contundenti|Light, Thrown|Nick
Mace|Mazza|Simple Melee|5 gp|1d6 contundenti||Sap
Quarterstaff|Bastone Ferrato|Simple Melee|2 sp|1d6 contundenti|Versatile (1d8)|Topple
Sickle|Falcetto|Simple Melee|1 gp|1d4 taglienti|Light|Nick
Spear|Lancia|Simple Melee|1 gp|1d6 perforanti|Thrown, Versatile (1d8)|Sap
Dart|Dardo|Simple Ranged|5 cp|1d4 perforanti|Finesse, Thrown|Vex
Light Crossbow|Balestra Leggera|Simple Ranged|25 gp|1d8 perforanti|Ammunition, Loading, Two-Handed|Slow
Shortbow|Arco Corto|Simple Ranged|25 gp|1d6 perforanti|Ammunition, Two-Handed|Vex
Sling|Fionda|Simple Ranged|1 sp|1d4 contundenti|Ammunition|Slow
Battleaxe|Ascia da Battaglia|Martial Melee|10 gp|1d8 taglienti|Versatile (1d10)|Topple
Flail|Mazzafrusto|Martial Melee|10 gp|1d8 contundenti||Sap
Glaive|Falcione|Martial Melee|20 gp|1d10 taglienti|Heavy, Reach, Two-Handed|Graze
Greataxe|Ascia Bipenne|Martial Melee|30 gp|1d12 taglienti|Heavy, Two-Handed|Cleave
Greatsword|Spadone|Martial Melee|50 gp|2d6 taglienti|Heavy, Two-Handed|Graze
Halberd|Alabarda|Martial Melee|20 gp|1d10 taglienti|Heavy, Reach, Two-Handed|Cleave
Lance|Lancia da Cavaliere|Martial Melee|10 gp|1d10 perforanti|Heavy, Reach, Two-Handed|Topple
Longsword|Spada Lunga|Martial Melee|15 gp|1d8 taglienti|Versatile (1d10)|Sap
Maul|Maglio|Martial Melee|10 gp|2d6 contundenti|Heavy, Two-Handed|Topple
Morningstar|Morning Star|Martial Melee|15 gp|1d8 perforanti||Sap
Pike|Picca|Martial Melee|5 gp|1d10 perforanti|Heavy, Reach, Two-Handed|Push
Rapier|Stocco|Martial Melee|25 gp|1d8 perforanti|Finesse|Vex
Scimitar|Scimitarra|Martial Melee|25 gp|1d6 taglienti|Finesse, Light|Nick
Shortsword|Spada Corta|Martial Melee|10 gp|1d6 perforanti|Finesse, Light|Vex
Trident|Tridente|Martial Melee|5 gp|1d8 perforanti|Thrown, Versatile (1d10)|Topple
Warhammer|Martello da Guerra|Martial Melee|15 gp|1d8 contundenti|Versatile (1d10)|Push
War Pick|Piccone da Guerra|Martial Melee|5 gp|1d8 perforanti|Versatile (1d10)|Sap
Whip|Frusta|Martial Melee|2 gp|1d4 taglienti|Finesse, Reach|Slow
Hand Crossbow|Balestra a Mano|Martial Ranged|75 gp|1d6 perforanti|Ammunition, Light, Loading|Vex
Heavy Crossbow|Balestra Pesante|Martial Ranged|50 gp|1d10 perforanti|Ammunition, Heavy, Loading, Two-Handed|Push
Longbow|Arco Lungo|Martial Ranged|50 gp|1d8 perforanti|Ammunition, Heavy, Two-Handed|Slow
Musket|Moschetto|Martial Ranged|500 gp|1d12 perforanti|Ammunition, Loading, Two-Handed|Slow
Pistol|Pistola|Martial Ranged|250 gp|1d10 perforanti|Ammunition, Loading|Vex
Derringer|Derringer|Martial Ranged|—|1d6 perforanti|Firearm, Light, Loading, Range 9/27 m|Vex
Revolver Apache|Revolver Apache|Martial Ranged|—|1d8 perforanti|Firearm, Light, Range 12/36 m|Nick
Revolver d'Ordinanza|Revolver d'Ordinanza|Martial Ranged|—|1d10 perforanti|Firearm, Range 18/54 m|Vex
Sciabola Moderna|Sciabola Moderna|Martial Melee|—|1d8 taglienti|Finesse|Sap
Antico Bastone|Antico Bastone|Simple Melee|—|1d6 contundenti|Versatile (1d8)|Topple
`).map(([en, it, category, cost, damage, properties, mastery]) => ({ id: en, n: [en, it], kind: "weapon", category, cost, damage, properties, mastery }));

// en|it|category|cost|base AC|dex cap (-1 none)|notes
export const ARMOR = rows(`
Padded Armor|Armatura Imbottita|Light Armor|5 gp|11|-1|Svantaggio a Furtività
Leather Armor|Armatura di Cuoio|Light Armor|10 gp|11|-1|
Corazza di cuoio da frontiera|Corazza di cuoio da frontiera|Light Armor|—|11|-1|Manuale dell'Investigatore
Giubba da Esploratore|Giubba da Esploratore|Light Armor|—|11|-1|Manuale dell'Investigatore
Giacca rinforzata con rivetti|Giacca rinforzata con rivetti|Light Armor|—|12|-1|Manuale dell'Investigatore
Maglia protettiva sotto l'uniforme|Maglia protettiva sotto l'uniforme|Medium Armor|—|13|2|Manuale dell'Investigatore
Corazza|Corazza|Medium Armor|—|14|2|Manuale dell'Investigatore
Armatura Militare|Armatura Militare|Heavy Armor|—|16|0|Manuale dell'Investigatore
Studded Leather Armor|Armatura di Cuoio Borchiato|Light Armor|45 gp|12|-1|
Hide Armor|Armatura di Pelle|Medium Armor|10 gp|12|2|
Chain Shirt|Giaco di Maglia|Medium Armor|50 gp|13|2|
Scale Mail|Corazza di Scaglie|Medium Armor|50 gp|14|2|Svantaggio a Furtività
Breastplate|Corazza di Piastre|Medium Armor|400 gp|14|2|
Half Plate Armor|Mezza Armatura|Medium Armor|750 gp|15|2|Svantaggio a Furtività
Ring Mail|Corazza ad Anelli|Heavy Armor|30 gp|14|0|Svantaggio a Furtività
Chain Mail|Cotta di Maglia|Heavy Armor|75 gp|16|0|For 13; svantaggio a Furtività
Splint Armor|Corazza a Strisce|Heavy Armor|200 gp|17|0|For 15; svantaggio a Furtività
Plate Armor|Armatura a Piastre|Heavy Armor|1500 gp|18|0|For 15; svantaggio a Furtività
Shield|Scudo|Shield|10 gp|2|-1|+2 alla CA
`).map(([en, it, category, cost, ac, cap, notes]) => ({ id: en, n: [en, it], kind: "armor", category, cost, ac: Number(ac), cap: Number(cap), notes }));

// en|it|category|cost|desc
const GEAR = rows(`
Arrows|Frecce|Ammunition|1 gp (20)|Munizioni per archi.
Taccuino|Taccuino|Investigator Kit|—|Per annotare indizi, testimonianze e schizzi della scena.
Lente d'ingrandimento|Lente d'ingrandimento|Investigator Kit|—|Per esaminare tracce e piccoli dettagli.
Fiale per campioni|Fiale per campioni|Investigator Kit|—|Per raccogliere e conservare prove e sostanze.
Gessetti|Gessetti|Investigator Kit|—|Per segnare posizioni e sagome sulla scena del crimine.
Bolts|Quadrelli|Ammunition|1 gp (20)|Munizioni per balestre.
Quiver|Faretra|Gear|1 gp|Contiene fino a 20 frecce.
Backpack|Zaino|Gear|2 gp|Contiene fino a 15 kg di equipaggiamento.
Bedroll|Giaciglio|Gear|1 gp|Per dormire all'aperto.
Book|Libro|Gear|25 gp|Un volume su un argomento specifico.
Crowbar|Piede di Porco|Gear|2 gp|Vantaggio alle prove di Forza dove serve leva.
Healer's Kit|Borsa del Guaritore|Gear|5 gp|10 usi: stabilizza una creatura a 0 PF.
Holy Symbol|Simbolo Sacro|Focus|5 gp|Focus da incantatore per chierici e paladini.
Arcane Focus|Focus Arcano|Focus|10 gp|Cristallo, sfera, verga, bastone o bacchetta.
Spellbook|Libro degli Incantesimi|Gear|50 gp|Raccoglie gli incantesimi di un mago.
Hooded Lantern|Lanterna Schermabile|Gear|5 gp|Luce intensa 9 m, fioca altri 9 m.
Lamp|Lampada|Gear|5 sp|Luce intensa 4,5 m, fioca altri 9 m.
Oil|Olio|Gear|1 sp|Fiasca: combustibile o arma improvvisata incendiaria.
Torch|Torcia|Gear|1 cp|Brucia per 1 ora; luce intensa 6 m.
Rope|Corda|Gear|1 gp|15 m di corda di canapa.
Rations|Razioni|Gear|5 sp|Cibo da viaggio per un giorno.
Waterskin|Otre|Gear|2 sp|Contiene 2 litri di liquido.
Tent|Tenda|Gear|2 gp|Riparo per due persone.
Tinderbox|Acciarino|Gear|5 sp|Accende un fuoco.
Pouch|Borsello|Gear|5 sp|Contiene piccoli oggetti o monete.
Parchment|Pergamena|Gear|1 sp|Un foglio.
Robe|Veste|Clothes|1 gp|Abito da studioso o sacerdote.
Traveler's Clothes|Abiti da Viaggiatore|Clothes|2 gp|Abiti resistenti per la strada.
Fine Clothes|Abiti Pregiati|Clothes|15 gp|Abiti eleganti.
Costume|Costume|Clothes|5 gp|Per travestimenti e spettacoli.
Mirror|Specchio|Gear|5 gp|Piccolo specchio d'acciaio.
Perfume|Profumo|Gear|5 gp|Fiala di profumo.
Manacles|Manette|Gear|2 gp|Legano una creatura Piccola o Media.
Shovel|Pala|Gear|2 gp|Per scavare.
Iron Pot|Pentola di Ferro|Gear|2 gp|Contiene 4 litri.
Thieves' Tools|Arnesi da Scasso|Tools|25 gp|Per aprire serrature e disattivare trappole.
Herbalism Kit|Borsa da Erborista|Tools|5 gp|Per creare antitossine e pozioni di guarigione.
Musical Instrument|Strumento Musicale|Tools|varia|Liuto, flauto, tamburo e altri.
Artisan's Tools|Strumenti da Artigiano|Tools|varia|Un set a scelta per un mestiere.
Calligrapher's Supplies|Scorte da Calligrafo|Tools|10 gp|Inchiostro, pergamene e penne.
Carpenter's Tools|Strumenti da Falegname|Tools|8 gp|Per costruire strutture in legno.
Cartographer's Tools|Strumenti da Cartografo|Tools|15 gp|Per disegnare mappe.
Navigator's Tools|Strumenti da Navigatore|Tools|25 gp|Per tracciare rotte.
Forgery Kit|Borsa da Falsario|Tools|15 gp|Per falsificare documenti.
Gaming Set|Set da Gioco|Tools|varia|Dadi, carte o scacchi.
Explorer's Pack|Dotazione da Esploratore|Pack|10 gp|Zaino, giaciglio, 2 fiasche d'olio, 10 razioni, corda, acciarino, 10 torce, otre.
Dungeoneer's Pack|Dotazione da Speleologo|Pack|12 gp|Zaino, triboli, piede di porco, 2 fiasche d'olio, 10 razioni, corda, acciarino, 10 torce, otre.
Priest's Pack|Dotazione da Sacerdote|Pack|33 gp|Zaino, coperta, acqua santa, lampada, 7 razioni, veste, acciarino.
Scholar's Pack|Dotazione da Studioso|Pack|40 gp|Zaino, libro, inchiostro e penna, lampada, 10 fiasche d'olio, 10 pergamene, acciarino.
Burglar's Pack|Dotazione da Scassinatore|Pack|16 gp|Zaino, sfere metalliche, campanella, 10 candele, piede di porco, lanterna, 7 fiasche d'olio, 5 razioni, corda, acciarino, otre.
Entertainer's Pack|Dotazione da Intrattenitore|Pack|40 gp|Zaino, giaciglio, campanella, lanterna, 3 costumi, specchio, 8 fiasche d'olio, 9 razioni, acciarino, otre.
`).map(([en, it, category, cost, desc]) => ({ id: en, n: [en, it], kind: "gear", category, cost, desc }));
export const EQUIPMENT = [...WEAPONS, ...ARMOR, ...GEAR];

// en|it|category|desc
export const FEATS = rows(`
Alert|Allerta|Origin|Aggiungi il bonus di competenza all'iniziativa e puoi scambiare l'iniziativa con un alleato.
Crafter|Artigiano|Origin|Competenza in tre strumenti da artigiano, sconto del 20% e creazione rapida.
Healer|Guaritore|Origin|Con una Borsa del Guaritore fai spendere un Dado Vita; ritiri gli 1 nelle cure.
Lucky|Fortunato|Origin|Punti Fortuna pari al bonus di competenza per ottenere vantaggio o imporre svantaggio.
Magic Initiate|Iniziato alla Magia|Origin|Due trucchetti e un incantesimo di 1° livello dalla lista di Chierico, Druido o Mago.
Musician|Musicista|Origin|Competenza in tre strumenti; dopo un riposo concedi Ispirazione Eroica agli alleati.
Savage Attacker|Attaccante Selvaggio|Origin|Una volta per turno tira due volte i danni dell'arma e scegli il migliore.
Skilled|Abile|Origin|Competenza in tre abilità o strumenti a scelta.
Tavern Brawler|Rissaiolo da Taverna|Origin|Colpo senz'armi da 1d4, ritiri gli 1, spingi di 1,5 m, competenza in armi improvvisate.
Tough|Robusto|Origin|+2 PF massimi per ogni livello.
Ability Score Improvement|Aumento dei Punteggi di Caratteristica|General|+2 a una caratteristica o +1 a due, massimo 20.
Actor|Attore|General|+1 Car; vantaggio per farti passare per altri e imitare voci.
Athlete|Atleta|General|+1 For o Des; velocità di scalata e rialzarsi costa solo 1,5 m.
Charger|Aggressore|General|+1 For o Des; dopo uno Scatto +1d8 danni o spingi di 3 m.
Chef|Cuoco|General|+1 Cos o Sag; pasti che curano e dolcetti con PF temporanei.
Crossbow Expert|Esperto di Balestre|General|+1 Des; ignori Ricarica, spari in mischia senza svantaggio.
Crusher|Frantumatore|General|+1 For o Cos; sposti il bersaglio di 1,5 m con danni contundenti.
Defensive Duelist|Duellante Difensivo|General|+1 Des; reazione per aggiungere la competenza alla CA con un'arma di precisione.
Dual Wielder|Combattente a Due Armi|General|+1 For o Des; attacco extra con un'arma non leggera ed estrazione rapida.
Durable|Coriaceo|General|+1 Cos; vantaggio ai TS contro morte e Dado Vita come azione bonus.
Elemental Adept|Adepto Elementale|General|+1 caratteristica da incantatore; ignori la resistenza a un tipo di danno.
Fey-Touched|Tocco Fatato|General|+1 Int, Sag o Car; Passo Velato e un incantesimo di 1° livello.
Grappler|Lottatore|General|+1 For o Des; colpisci e afferri, vantaggio contro chi afferri.
Great Weapon Master|Maestro d'Armi Pesanti|General|+1 For; danni extra pari alla competenza con armi pesanti e attacco bonus su critico.
Heavily Armored|Corazzato Pesante|General|+1 For o Cos; competenza nelle armature pesanti.
Heavy Armor Master|Maestro d'Armature Pesanti|General|+1 For o Cos; riduci i danni fisici pari al bonus di competenza.
Inspiring Leader|Condottiero Ispiratore|General|+1 Sag o Car; PF temporanei a sei alleati dopo un riposo.
Keen Mind|Mente Acuta|General|+1 Int; competenza o maestria in un'abilità di conoscenza, Studio come azione bonus.
Lightly Armored|Corazzato Leggero|General|+1 For o Des; competenza in armature leggere e scudi.
Mage Slayer|Uccisore di Maghi|General|+1 For o Des; spezzi la concentrazione e superi un TS mentale fallito.
Medium Armor Master|Maestro d'Armature Medie|General|+1 For o Des; +3 Des massimo in armatura media.
Moderately Armored|Corazzato Medio|General|+1 For o Des; competenza nelle armature medie.
Mounted Combatant|Combattente in Sella|General|+1 For, Des o Sag; vantaggio contro creature più piccole della cavalcatura.
Observant|Osservatore|General|+1 Int o Sag; maestria in un'abilità e Cercare come azione bonus.
Piercer|Perforatore|General|+1 For o Des; ritiri un dado di danno perforante, dado extra sui critici.
Poisoner|Avvelenatore|General|+1 Des o Int; ignori la resistenza al veleno e prepari dosi velenose.
Polearm Master|Maestro d'Armi su Asta|General|+1 For o Des; attacco bonus con l'asta e attacco reattivo.
Resilient|Resiliente|General|+1 a una caratteristica e competenza nel relativo tiro salvezza.
Ritual Caster|Incantatore Rituale|General|+1 Int, Sag o Car; incantesimi rituali e rituale rapido.
Sentinel|Sentinella|General|+1 For o Des; gli attacchi di opportunità azzerano la velocità.
Shadow-Touched|Tocco d'Ombra|General|+1 Int, Sag o Car; Invisibilità e un incantesimo di 1° livello.
Sharpshooter|Tiratore Scelto|General|+1 Des; ignori coperture parziali e gittata lunga.
Shield Master|Maestro di Scudi|General|+1 For; spingi con lo scudo e ti proteggi dagli effetti ad area.
Skill Expert|Esperto di Abilità|General|+1 a una caratteristica, una competenza e una maestria.
Skulker|Furtivo|General|+1 Des; vista cieca 3 m, nasconderti quando sei leggermente oscurato.
Slasher|Squartatore|General|+1 For o Des; riduci la velocità di 3 m con danni taglienti.
Speedy|Veloce|General|+1 Des o Cos; +3 m di velocità, ignori il terreno difficile con lo Scatto.
Spell Sniper|Incantatore Cecchino|General|+1 caratteristica da incantatore; ignori coperture e +18 m di gittata.
Telekinetic|Telecinetico|General|+1 Int, Sag o Car; Mano Magica invisibile e spinta come azione bonus.
Telepathic|Telepatico|General|+1 Int, Sag o Car; parli telepaticamente e lanci Individuazione dei Pensieri.
War Caster|Incantatore da Guerra|General|+1 caratteristica da incantatore; vantaggio alla concentrazione, incantesimi come attacchi di opportunità.
Weapon Master|Maestro d'Armi|General|+1 For o Des; ottieni la proprietà Maestria di un tipo di arma.
Archery|Tiro|Fighting Style|+2 ai tiri per colpire con armi a distanza.
Defense|Difesa|Fighting Style|+1 alla CA mentre indossi un'armatura.
Dueling|Duello|Fighting Style|+2 ai danni con un'arma a una mano e nessun'altra arma.
Great Weapon Fighting|Combattere con Armi Possenti|Fighting Style|Tratti gli 1 e i 2 sui dadi di danno come 3 con armi a due mani.
Protection|Protezione|Fighting Style|Con lo scudo imponi svantaggio agli attacchi contro un alleato vicino.
Two-Weapon Fighting|Combattere con Due Armi|Fighting Style|Aggiungi il modificatore ai danni dell'attacco extra.
Boon of Combat Prowess|Dono della Prodezza in Combattimento|Epic Boon|+1 a una caratteristica (max 30); un attacco mancato per turno colpisce.
Boon of Fortitude|Dono della Tempra|Epic Boon|+1 a una caratteristica; +40 PF massimi e cure potenziate.
Boon of Irresistible Offense|Dono dell'Offesa Irresistibile|Epic Boon|+1 For o Des; ignori la resistenza a contundenti, perforanti e taglienti.
Boon of Spell Recall|Dono del Richiamo Magico|Epic Boon|+1 caratteristica da incantatore; possibilità di non consumare lo slot.
Boon of Fate|Dono del Fato|Epic Boon|+1 a una caratteristica; aggiungi o sottrai 2d4 a una prova entro 18 m.
`).map(([en, it, category, desc]) => ({ id: en, n: [en, it], category, desc }));

// en|it|desc
export const CONDITIONS = rows(`
Blinded|Accecato|Non vedi: fallisci le prove basate sulla vista; i tuoi attacchi hanno svantaggio e quelli contro di te vantaggio.
Charmed|Affascinato|Non puoi attaccare chi ti ha affascinato, che ha vantaggio nelle prove sociali con te.
Deafened|Assordato|Non senti e fallisci le prove basate sull'udito.
Exhaustion|Sfinimento|Cumulativo: ogni livello dà -2 ai test con d20 e -1,5 m di velocità. Al sesto livello muori.
Frightened|Spaventato|Svantaggio a prove e attacchi finché vedi la fonte della paura; non puoi avvicinarti a essa.
Grappled|Afferrato|Velocità 0; svantaggio agli attacchi contro chiunque non sia chi ti afferra.
Incapacitated|Incapacitato|Niente azioni, azioni bonus o reazioni; perdi la concentrazione; svantaggio all'iniziativa.
Invisible|Invisibile|Non puoi essere visto: vantaggio all'iniziativa e agli attacchi, svantaggio agli attacchi contro di te.
Paralyzed|Paralizzato|Incapacitato, velocità 0, fallisci i TS For e Des; i colpi entro 1,5 m sono critici.
Petrified|Pietrificato|Trasformato in pietra: Incapacitato, resistenza a tutti i danni, immune al veleno.
Poisoned|Avvelenato|Svantaggio ai tiri per colpire e alle prove di caratteristica.
Prone|Prono|Puoi solo strisciare; svantaggio agli attacchi; vantaggio a chi ti attacca entro 1,5 m.
Restrained|Trattenuto|Velocità 0; svantaggio agli attacchi e ai TS Des; vantaggio agli attacchi contro di te.
Stunned|Stordito|Incapacitato, fallisci i TS For e Des, vantaggio agli attacchi contro di te.
Unconscious|Privo di Sensi|Incapacitato e Prono, lasci cadere ciò che tieni; i colpi entro 1,5 m sono critici.
`).map(([en, it, desc]) => ({ id: en, n: [en, it], desc }));
