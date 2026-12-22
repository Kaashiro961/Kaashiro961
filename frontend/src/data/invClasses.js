// Investigator's Handbook (Grimvault Codex, expanded EN/IT): 1st-level investigative features and the 24 subclasses.
// Each feature: [level, [title en, it], [text en, it], meta, fx]. meta = action/uses/recharge for the trait cards;
// fx = automatic sheet effects: abil (skill -> extra abilities), prof / exp (skills), saves.
const P = { a: "passive" }, A = { a: "action" }, B = { a: "bonus" }, R = { a: "reaction" }, S = { a: "special" };
const o = (a, max, reset) => ({ a, max, reset });
const res = (a, key, cost = 1) => ({ a, res: key, cost });
const pb = "pb";

export const INV_FEATURES = {
  barbarian: ["Dockside Breacher", ["Dockside Breacher", "Sfonda-Moli"], ["Advantage on Strength checks to force doors. Once per Short Rest you add your Strength modifier to an Intimidation check.", "Vantaggio alle prove di Forza per forzare porte. Una volta per Riposo Breve sommi il modificatore di Forza a una prova di Intimidire."], o("special", 1, "short")],
  bard: ["Gala Infiltrator", ["Gala Infiltrator", "Infiltrato dei Gran Galà"], ["Once per Short Rest, after 1 minute of conversation, the target makes a Wisdom save (DC 8 + Prof + Cha) or reveals a secret or a flaw in their alibi.", "Una volta per Riposo Breve, dopo 1 minuto di conversazione, il bersaglio fa un TS su Saggezza (CD 8 + Comp + Car) o rivela un segreto o una falla nel suo alibi."], o("special", 1, "short")],
  cleric: ["Forensic Autopsy", ["Forensic Autopsy", "Autopsia Forense"], ["Spend 1 minute on a corpse to learn the exact time of death, the weapon or damage type, and any traces of poison or magic.", "Con 1 minuto su un cadavere scopri l'ora esatta del decesso, l'arma o il tipo di danno e le tracce di veleno o magia."], S],
  druid: ["Toxicologist's Nose", ["Toxicologist's Nose", "Fiuto del Tossicologo"], ["You identify poisons and chemicals by sight or smell. Once per Long Rest you brew an antitoxin or a truth serum in 10 minutes with the Investigator's Kit.", "Identifichi veleni e sostanze chimiche a vista o all'olfatto. Una volta per Riposo Lungo prepari un antidoto o un siero della verità in 10 minuti con il Kit da Investigatore."], o("special", 1, "long")],
  fighter: ["Constable's Arrest", ["Constable's Arrest", "Arresto del Commissario"], ["Bonus Action when you hit a creature within 9 m (30 ft): grapple, trip or disarm it (DC 8 + Prof + Str or Dex).", "Azione Bonus quando colpisci una creatura entro 9 m: la afferri, la sbilanci o la disarmi (CD 8 + Comp + For o Des)."], B],
  monk: ["Micro-Expression Reader", ["Micro-Expression Reader", "Lettore di Micro-Espressioni"], ["You use Wisdom for Investigation. Once per Short Rest, as a Bonus Action during an interrogation, you learn whether the last sentence was a lie.", "Usi la Saggezza per Indagare. Una volta per Riposo Breve, con un'Azione Bonus durante un interrogatorio, capisci se l'ultima frase era una menzogna."], o("bonus", 1, "short"), { abil: { investigation: ["wis"] } }],
  paladin: ["Badge of Authority", ["Badge of Authority", "Distintivo d'Autorità"], ["Proficiency in Bureaucracy. Once per Long Rest you invoke your legal authority to access restricted crime scenes or archives.", "Competenza in Burocrazia. Una volta per Riposo Lungo invochi l'autorità legale per accedere a scene del crimine o archivi riservati."], o("special", 1, "long"), { prof: ["bureaucracy"] }],
  ranger: ["Urban Shadow", ["Urban Shadow", "Ombra Urbana"], ["You ignore difficult terrain on rooftops and in alleys and leave no tracks. Once per Short Rest you mark a fleeing suspect: Advantage on Perception and Survival against them for 1 hour.", "Ignori il terreno difficile su tetti e vicoli e non lasci tracce. Una volta per Riposo Breve marchi un sospetto in fuga: Vantaggio a Percezione e Sopravvivenza contro di lui per 1 ora."], o("special", 1, "short")],
  rogue: ["Crime Scene Reconstruction", ["Crime Scene Reconstruction", "Ricostruzione della Scena"], ["Once per Short Rest, after studying a scene for 1 minute, you ask the GM two yes/no questions about the last 24 hours.", "Una volta per Riposo Breve, dopo 1 minuto di studio della scena, poni al GM due domande sì/no sulle ultime 24 ore."], o("special", 1, "short")],
  sorcerer: ["Arcane Radar", ["Arcane Radar", "Radar Arcano"], ["Action: you sense active magic and interference within 18 m (60 ft) without casting a spell. Uses equal to your Proficiency Bonus per Long Rest.", "Azione: percepisci magia attiva e interferenze entro 18 m senza lanciare incantesimi. Usi pari al Bonus di Competenza per Riposo Lungo."], o("action", pb, "long")],
  warlock: ["Echoes of the Last Witness", ["Echoes of the Last Witness", "Echi dell'Ultimo Testimone"], ["Once per Short Rest, as an Action, you touch an object or a corpse and perceive a 6-second sensory echo of the crime, with no Arcane-Mechanical Interference.", "Una volta per Riposo Breve, con un'Azione, tocchi un oggetto o un cadavere e percepisci un'eco sensoriale di 6 secondi del crimine, senza Interferenza Arcano-Meccanica."], o("action", 1, "short")],
  wizard: ["Forensic Spell-Tracing", ["Forensic Spell-Tracing", "Tracciamento Forense"], ["You cast Detect Magic and Identify as rituals without interference, and you identify the caster level and the school of residual traces.", "Lanci Individuazione del Magico e Identificare come rituali senza interferenze e identifichi il livello dell'incantatore e la scuola dei residui."], P],
};

const sub = (en, it, spells, f) => ({ n: [en, it], spells, f });
export const INV_SUBCLASSES = {
  barbarian: [
    sub("Path of the Dockside Juggernaut", "Cammino del Colosso dei Moli", null, [
      [3, ["Firearm Resistance", "Resistenza alle Armi da Fuoco"], ["Resistance to piercing damage from firearms.", "Resistenza ai danni perforanti delle armi da fuoco."], P],
      [3, ["Structure Breaker", "Sfondatore di Strutture"], ["You deal double damage to doors and structures.", "Infliggi danni doppi a porte e strutture."], P],
      [3, ["Harbor Grip", "Presa del Porto"], ["While raging, you can Shove or Grapple as a Bonus Action.", "Durante l'ira puoi Spintonare o Lottare con un'Azione Bonus."], B],
      [6, ["Dockworker's Back", "Schiena da Scaricatore"], ["Your carrying capacity doubles and you have Advantage on checks to breach or halt machines.", "La tua capacità di carico raddoppia e hai Vantaggio nelle prove per sfondare o bloccare macchinari."], P],
      [10, ["Wharf Menace", "Minaccia delle Banchine"], ["You use Strength for Intimidation, and your allies are protected while you rage.", "Usi la Forza per Intimidire e i tuoi alleati sono protetti mentre sei in ira."], P, { abil: { intimidation: ["str"] } }],
      [14, ["Living Battering Ram", "Ariete Vivente"], ["+2d8 damage; the target makes a Strength save or is knocked back 3 m (10 ft) and falls prone.", "+2d8 danni; il bersaglio fa un TS su Forza o viene spinto di 3 m e cade prono."], { a: "special", dice: () => "2d8" }],
    ]),
    sub("Path of the Alleys Hound", "Cammino del Segugio dei Vicoli", null, [
      [3, ["Hound's Senses", "Sensi del Segugio"], ["Advantage on checks that rely on smell or hearing; you sense hidden foes within 9 m (30 ft) that are wounded or panicked.", "Vantaggio alle prove basate su olfatto o udito; percepisci i nemici nascosti feriti o in preda al panico entro 9 m."], P],
      [6, ["Alley Runner", "Corridore dei Vicoli"], ["+3 m (10 ft) speed, a climbing speed, and you ignore urban difficult terrain.", "+3 m di velocità, velocità di arrampicata e ignori il terreno difficile urbano."], P],
      [10, ["Close Read", "Lettura Ravvicinata"], ["You can use Constitution or Wisdom for Insight against creatures within 1.5 m (5 ft).", "Puoi usare Costituzione o Saggezza per Intuizione contro le creature entro 1,5 m."], P],
      [14, ["Pounce", "Balzo"], ["Reaction: you pounce and make a melee attack.", "Reazione: balzi ed effettui un attacco in mischia."], R],
    ]),
  ],
  bard: [
    sub("College of High Society & Blackmail", "Collegio dell'Alta Società e del Ricatto", { 3: ["Charm Person", "Disguise Self", "Detect Thoughts", "Suggestion"], 5: ["Clairvoyance", "Tongues"], 7: ["Compulsion", "Greater Invisibility"], 9: ["Dominate Person", "Modify Memory"] }, [
      [3, ["Perfect Mimicry", "Imitazione Perfetta"], ["You mimic voices and handwriting.", "Imiti voci e calligrafie."], P],
      [3, ["Social Pressure", "Pressione Sociale"], ["Reaction: spend Bardic Inspiration to impose its die as a penalty on a Wisdom save.", "Reazione: spendi Ispirazione Bardica per imporre il suo dado come penalità a un TS su Saggezza."], res("reaction", "bard.inspiration")],
      [6, ["Leverage", "Leva sui Segreti"], ["Advantage against creatures whose secrets you know.", "Vantaggio contro le creature di cui conosci i segreti."], P],
      [14, ["Public Confession", "Confessione Pubblica"], ["The target makes a Wisdom save or confesses in public.", "Il bersaglio fa un TS su Saggezza o confessa in pubblico."], A],
    ]),
    sub("College of the Penny Dreadful", "Collegio del Penny Dreadful", { 3: ["Comprehend Languages", "Illusory Script", "Message", "Silence"], 5: ["Sending", "Speak with Dead"], 7: ["Arcane Eye", "Confusion"], 9: ["Legend Lore", "Dream"] }, [
      [3, ["Print-Shop Rumor", "Diceria in Tipografia"], ["A rumor from the print shop lowers the Law & Suspicion Clock by 1.", "Una diceria dalla tipografia riduce di 1 l'Orologio Legge e Sospetto."], S],
      [3, ["Telegraphed Words", "Parole Telegrafate"], ["You can telegraph Vicious Mockery and Cutting Words.", "Puoi telegrafare Beffa Crudele e Parole Taglienti."], P],
      [6, ["Scoop", "Lo Scoop"], ["1 free Bonus Clue per Long Rest.", "1 Indizio Bonus gratuito per Riposo Lungo."], o("special", 1, "long")],
      [14, ["Exposé", "Esposé"], ["Your exposé grants Advantage to the whole party.", "Il tuo esposé dà Vantaggio a tutto il gruppo."], S],
    ]),
  ],
  cleric: [
    sub("Truth Domain", "Dominio della Verità", { 3: ["Detect Poison and Disease", "Purify Food and Drink", "Zone of Truth", "Detect Thoughts"], 5: ["Speak with Dead", "Clairvoyance"], 7: ["Divination", "Locate Creature"], 9: ["Commune", "Legend Lore"] }, [
      [3, ["No-Interference Spells", "Incantesimi senza Interferenza"], ["Your domain spells cause no interference.", "Gli incantesimi del dominio non causano interferenza."], P],
      [3, ["Judge's Gaze", "Sguardo del Giudice"], ["Channel Divinity: you force one truthful answer.", "Incanalare Divinità: imponi una risposta veritiera."], res("action", "cleric.channel")],
      [6, ["Dead Don't Lie", "I Morti non Mentono"], ["Hostile corpses cannot lie to you, and you can ask 6 questions.", "I cadaveri ostili non possono mentirti e puoi porre 6 domande."], P],
      [17, ["Aura of Truth", "Aura di Verità"], ["A 9 m (30 ft) aura where lies and illusions fail.", "Un'aura di 9 m in cui menzogne e illusioni non funzionano."], P],
    ]),
    sub("Vigil / Mortuary Domain", "Dominio della Veglia / Mortuario", { 3: ["Protection from Evil and Good", "Detect Evil and Good", "Gentle Repose", "See Invisibility"], 5: ["Speak with Dead", "Spirit Guardians"], 7: ["Death Ward", "Banishment"], 9: ["Dispel Evil and Good", "Hallow"] }, [
      [3, ["Mortuary Sight", "Vista Mortuaria"], ["Channel Divinity: you reveal undead and traces of Necromancy within 18 m (60 ft).", "Incanalare Divinità: riveli non morti e tracce di Necromanzia entro 18 m."], res("action", "cleric.channel")],
      [6, ["Vigil Aura", "Aura della Veglia"], ["An aura of necrotic resistance.", "Un'aura di resistenza ai danni necrotici."], P],
      [17, ["Final Rest", "Riposo Eterno"], ["You prevent the undead from rising.", "Impedisci la rianimazione dei non morti."], P],
    ]),
  ],
  druid: [
    sub("Circle of the Urban Toxicologist", "Circolo del Tossicologo Urbano", { 3: ["Detect Poison and Disease", "Ray of Sickness", "Protection from Poison", "Cloud of Daggers"], 5: ["Stinking Cloud", "Plant Growth"], 7: ["Blight", "Giant Insect"], 9: ["Cloudkill", "Contagion"] }, [
      [3, ["Venom Coating", "Rivestimento Velenoso"], ["Bonus Action, spending a Wild Shape use: weapons are coated with poison for +1d8 (later +2d8) poison damage.", "Azione Bonus spendendo un uso di Forma Selvatica: le armi sono rivestite di veleno per +1d8 (poi +2d8) danni da veleno."], { ...res("bonus", "druid.wild"), dice: (x) => (x.cl >= 10 ? "2d8" : "1d8") }],
      [6, ["Toxic Immunity", "Tempra Tossica"], ["Resistance to poison and acid, and instant analysis of substances.", "Resistenza a veleno e acido e analisi istantanea delle sostanze."], P],
      [10, ["Corrosive Mastery", "Maestria Corrosiva"], ["Your poison and acid ignore resistance.", "Il tuo veleno e il tuo acido ignorano la resistenza."], P],
      [14, ["Instant Panacea", "Panacea Istantanea"], ["You brew an instant panacea.", "Prepari una panacea istantanea."], A],
    ]),
    sub("Circle of the Urban Swarm", "Circolo dello Sciame Urbano", { 3: ["Speak with Animals", "Animal Messenger", "Find Traps", "Web"], 5: ["Conjure Animals", "Clairvoyance"], 7: ["Dominate Beast", "Arcane Eye"], 9: ["Commune with Nature", "Insect Plague"] }, [
      [3, ["Animal Speech", "Linguaggio Animale"], ["You speak with animals at will.", "Parli con gli animali a volontà."], P],
      [3, ["Spy Swarm", "Sciame Spia"], ["You send a swarm to scout for you.", "Mandi uno sciame in ricognizione."], A],
      [6, ["Urban Camouflage", "Mimetismo Urbano"], ["You can Hide in the city as a Bonus Action.", "In città puoi Nasconderti con un'Azione Bonus."], B],
      [10, ["Swarm Ambush", "Imboscata dello Sciame"], ["Reaction: a swarm ambush deals 2d6 damage.", "Reazione: un'imboscata di sciame infligge 2d6 danni."], { a: "reaction", dice: () => "2d6" }],
      [14, ["Informant Network", "Rete di Informatori"], ["A network of animal informants within 1.6 km (1 mile).", "Una rete di informatori animali nel raggio di 1,6 km."], P],
    ]),
  ],
  fighter: [
    sub("Watch Inspector", "Ispettore di Ronda", null, [
      [3, ["Quick Reload", "Ricarica Rapida"], ["You ignore the Reload property of firearms and can craft a suppressor in 1 minute.", "Ignori la proprietà Ricarica delle armi da fuoco e puoi creare un silenziatore in 1 minuto."], P],
      [3, ["Non-Lethal Shot", "Colpo Non Letale"], ["Your ranged attacks can knock out instead of killing.", "I tuoi attacchi a distanza possono stordire invece di uccidere."], P],
      [3, ["Inspector's Authority", "Autorità dell'Ispettore"], ["You can use Intelligence or Wisdom for Intimidation.", "Puoi usare Intelligenza o Saggezza per Intimidire."], P, { abil: { intimidation: ["int", "wis"] } }],
      [7, ["Indoor Tactics", "Tattica al Chiuso"], ["Advantage on Initiative indoors and +2 AC in the first round.", "Vantaggio all'Iniziativa al chiuso e +2 CA nel primo round."], P],
      [10, ["Disarming Shot", "Colpo Disarmante"], ["A shot that disarms the target.", "Un colpo che disarma il bersaglio."], S],
      [15, ["Never Caught Off Guard", "Mai Colto alla Sprovvista"], ["You cannot be surprised and have Advantage against fear and charm.", "Non puoi essere sorpreso e hai Vantaggio contro paura e charme."], P],
      [18, ["Lightning Draw", "Estrazione Fulminea"], ["Reaction: you shoot when Initiative is rolled.", "Reazione: spari quando si tira l'Iniziativa."], R],
    ]),
    sub("Dockside Enforcer", "Esecutore dei Moli", null, [
      [3, ["Door Wrecker", "Distruttore di Porte"], ["You deal double damage to doors.", "Infliggi danni doppi alle porte."], P],
      [3, ["Shove Down", "Spinta a Terra"], ["Bonus Action after a melee or Apache Revolver hit: push the target or knock it prone.", "Azione Bonus dopo un colpo in mischia o con il Revolver Apache: spingi il bersaglio o lo butti prono."], B],
      [7, ["Hardened Wind", "Fiato Temprato"], ["Second Wind also grants temporary HP and clears a condition.", "Recuperare Energie dà anche PF temporanei e rimuove una condizione."], P],
      [10, ["Ironclad Grapple", "Presa Corazzata"], ["Your grapples are ironclad.", "Le tue prese sono corazzate."], P],
      [15, ["Crushing Presence", "Presenza Schiacciante"], ["An aura of fear.", "Un'aura di paura."], P],
      [18, ["Relentless", "Rigenerazione Inarrestabile"], ["You regenerate while below half your HP.", "Rigeneri mentre sei sotto la metà dei PF."], P],
    ]),
  ],
  monk: [
    sub("Way of the Undercover Operative", "Via dell'Agente Sotto Copertura", null, [
      [3, ["Silencing Flurry", "Raffica Silenziata"], ["Flurry of Blows mutes the target.", "La Raffica di Colpi zittisce il bersaglio."], P],
      [3, ["Unremarkable Face", "Volto Anonimo"], ["Your face is unremarkable beyond 18 m (60 ft).", "Il tuo volto è anonimo oltre i 18 m."], P],
      [6, ["Shadow Step", "Passo d'Ombra"], ["18 m (60 ft) step through smoke or steam.", "Passo di 18 m attraverso fumo o vapore."], B],
      [11, ["Bullet Deflection", "Deviare Proiettili"], ["Deflect Attacks works on bullets and ricochets them.", "Deviare Attacchi funziona sui proiettili e li fa rimbalzare."], P],
      [17, ["Paralyzing Touch", "Tocco Paralizzante"], ["3 Focus points: a paralyzing touch.", "3 punti Concentrazione: un tocco paralizzante."], res("action", "monk.focus", 3)],
    ]),
    sub("Way of the Deductive Mind", "Via della Mente Deduttiva", null, [
      [3, ["Deductive Insight", "Intuito Deduttivo"], ["You use Wisdom for Investigation and Criminology.", "Usi la Saggezza per Indagare e Criminologia."], P, { abil: { investigation: ["wis"], criminology: ["wis"] } }],
      [3, ["Study the Opponent", "Studiare l'Avversario"], ["1 Focus point, Bonus Action: you study a foe for +2 AC and Advantage on saves.", "1 punto Concentrazione, Azione Bonus: studi un avversario per +2 CA e Vantaggio ai TS."], res("bonus", "monk.focus")],
      [6, ["Riposte", "Contrattacco"], ["Reaction when an attack misses you: 2 unarmed strikes.", "Reazione quando un attacco ti manca: 2 colpi senz'armi."], R],
      [11, ["Second Look", "Secondo Sguardo"], ["You reroll failed investigative checks.", "Ripeti le prove investigative fallite."], S],
      [17, ["Checkmate", "Scacco Matto"], ["8d10 damage and the target is stunned.", "8d10 danni e il bersaglio è stordito."], { a: "special", dice: () => "8d10" }],
    ]),
  ],
  paladin: [
    sub("Oath of the Law Inquisitor", "Giuramento dell'Inquisitore della Legge", { 3: ["Command", "Shield of Faith"], 5: ["Zone of Truth", "Hold Person"], 9: ["Counterspell", "Dispel Magic"], 13: ["Banishment", "Locate Creature"], 17: ["Hold Monster", "Circle of Power"] }, [
      [3, ["Warrant of Arrest", "Mandato d'Arresto"], ["Channel Divinity: your Divine Smite works with ranged firearm attacks.", "Incanalare Divinità: la tua Punizione Divina funziona con gli attacchi a distanza delle armi da fuoco."], res("special", "paladin.channel")],
      [3, ["Arcane Sanction", "Sanzione Arcana"], ["Channel Divinity, Reaction: damage against an offending caster.", "Incanalare Divinità, Reazione: danni contro un incantatore colpevole."], res("reaction", "paladin.channel")],
      [7, ["Aura of Order", "Aura dell'Ordine"], ["An aura against the prohibited schools of magic.", "Un'aura contro le scuole di magia proibite."], P],
      [15, ["Chains of Justice", "Catene della Giustizia"], ["Chains that restrain the target.", "Catene che intralciano il bersaglio."], A],
      [20, ["Supreme Arbiter", "Arbitro Supremo"], ["An anti-magic aura.", "Un'aura anti-magia."], A],
    ]),
    sub("Oath of the Gray Lantern", "Giuramento della Lanterna Grigia", { 3: ["Sanctuary", "Detect Evil and Good"], 5: ["See Invisibility", "Protection from Poison"], 9: ["Beacon of Hope", "Daylight"], 13: ["Death Ward", "Guardian of Faith"], 17: ["Mass Cure Wounds", "Wall of Force"] }, [
      [3, ["Lantern in the Fog", "Lanterna nella Nebbia"], ["Channel Divinity: you reveal invisible creatures and shapechangers.", "Incanalare Divinità: riveli creature invisibili e mutaforma."], res("action", "paladin.channel")],
      [3, ["Shield the Witness", "Scudo del Testimone"], ["Channel Divinity: you teleport to intercept an attack on a witness.", "Incanalare Divinità: ti teletrasporti per intercettare un attacco a un testimone."], res("reaction", "paladin.channel")],
      [7, ["Aura of Vigilance", "Aura di Vigilanza"], ["An aura of vigilance around you.", "Un'aura di vigilanza attorno a te."], P],
      [15, ["Flash Revival", "Rianimazione Lampo"], ["A flash revival at 1 HP.", "Una rianimazione lampo a 1 PF."], o("special", 1, "long")],
      [20, ["Warden's Reflection", "Riflessione del Guardiano"], ["You reflect damage back.", "Rifletti i danni subiti."], S],
    ]),
  ],
  ranger: [
    sub("Urban Bounty Hunter", "Cacciatore di Taglie Urbano", { 3: ["Ensnaring Strike"], 5: ["Locate Object"], 9: ["Nondetection"], 13: ["Locate Creature"], 17: ["Hold Monster"] }, [
      [3, ["City Tracker", "Segugio Cittadino"], ["You track across the city up to 1.6 km (1 mile) and ignore fog and smoke.", "Segui le tracce in città fino a 1,6 km e ignori nebbia e fumo."], P],
      [3, ["Rooftop Runner", "Corridore dei Tetti"], ["Climbing speed and immunity to falls up to 6 m (20 ft).", "Velocità di arrampicata e immunità alle cadute fino a 6 m."], P],
      [7, ["Bolas & Manacles", "Bolas e Manette"], ["Bonus Action: bolas or manacles restrain the target.", "Azione Bonus: bolas o manette intralciano il bersaglio."], B],
      [11, ["Alley Ambush", "Imboscata nei Vicoli"], ["An extra attack with +1d8 damage.", "Un attacco extra con +1d8 danni."], { a: "special", dice: () => "1d8" }],
      [15, ["No Escape", "Nessuna Fuga"], ["Reaction: you shoot a target that tries to escape.", "Reazione: spari a un bersaglio che tenta la fuga."], R],
    ]),
    sub("Sewer & Dockside Warden", "Guardiano delle Fogne e dei Moli", { 3: ["Detect Poison and Disease"], 5: ["Pass without Trace"], 9: ["Water Breathing"], 13: ["Freedom of Movement"], 17: ["Commune with Nature"] }, [
      [3, ["Sewer Hardened", "Temprato dalle Fogne"], ["Resistance to poison and acid.", "Resistenza a veleno e acido."], P],
      [3, ["Toxic Shot", "Colpo Tossico"], ["+1d6 toxic damage that blocks healing.", "+1d6 danni tossici che bloccano le cure."], { a: "special", dice: () => "1d6" }],
      [7, ["Smoke-Sight", "Vista nel Fumo"], ["Darkvision 27 m (90 ft) and sight through smoke.", "Scurovisione 27 m e vista nel fumo."], P],
      [11, ["Industrial Smoke Bomb", "Bomba Fumogena Industriale"], ["You throw an industrial smoke bomb.", "Lanci una bomba fumogena industriale."], A],
      [15, ["Poison Immunity", "Immunità ai Veleni"], ["Full immunity to poison.", "Immunità totale ai veleni."], P],
    ]),
  ],
  rogue: [
    sub("Forensic Sleuth", "Investigatore Forense", null, [
      [3, ["Forensic Expertise", "Competenza Forense"], ["Expertise in Criminology and Investigation.", "Competenza raddoppiata in Criminologia e Indagare."], P, { exp: ["criminology", "investigation"] }],
      [3, ["Quick Search", "Ricerca Rapida"], ["You Search as a Bonus Action.", "Cerchi con un'Azione Bonus."], B],
      [3, ["Tactical Deduction", "Deduzione Tattica"], ["Bonus Action: a deduction that unlocks your Sneak Attack.", "Azione Bonus: una deduzione che sblocca l'Attacco Furtivo."], B],
      [9, ["Ballistic Reconstruction", "Ricostruzione Balistica"], ["You reconstruct the trajectory and origin of every shot.", "Ricostruisci traiettoria e origine di ogni colpo."], P],
      [9, ["Read the Shot", "Leggere il Colpo"], ["Reaction: you halve ranged damage.", "Reazione: dimezzi i danni a distanza."], R],
      [13, ["Analytical Mind", "Mente Analitica"], ["Proficiency in Intelligence and Wisdom saves.", "Competenza nei TS su Intelligenza e Saggezza."], P, { saves: ["int", "wis"] }],
      [17, ["Perfect Deduction", "Deduzione Perfetta"], ["Maximum Sneak Attack dice, once per rest.", "Dadi dell'Attacco Furtivo al massimo, una volta per riposo."], o("special", 1, "short")],
    ]),
    sub("Underworld Informant", "Informatore della Malavita", null, [
      [3, ["Street Contacts", "Contatti di Strada"], ["Proficiency in Streetwise and the Disguise Kit; you forge an identity in 1 hour.", "Competenza in Conoscenza Strada e nel Kit da Camuffamento; crei una falsa identità in 1 ora."], P, { prof: ["streetwise"] }],
      [3, ["Fog Walker", "Passo nella Nebbia"], ["Stealth at full speed; Hide as a Bonus Action in fog or smoke.", "Furtività a velocità piena; Nascondersi con un'Azione Bonus in nebbia o fumo."], B],
      [9, ["Fence Network", "Rete di Ricettazione"], ["Safe houses of the fence network.", "Rifugi sicuri della rete di ricettazione."], P],
      [13, ["Steam Vanish", "Svanire nel Vapore"], ["Reaction: you turn invisible in steam.", "Reazione: diventi invisibile nel vapore."], R],
      [17, ["Closed Mind", "Mente Sigillata"], ["Immune to mind reading and truth magic.", "Immune alla lettura del pensiero e alla magia della verità."], P],
    ]),
  ],
  sorcerer: [
    sub("Arcane Anomaly Bloodline", "Stirpe dell'Anomalia Arcana", { 3: ["Detect Magic", "Shield", "See Invisibility", "Misty Step"], 5: ["Counterspell", "Dispel Magic"], 7: ["Dimension Door", "Arcane Eye"], 9: ["Telekinesis", "Wall of Force"] }, [
      [3, ["Interference Siphon", "Assorbire Interferenza"], ["Reaction: you siphon 1 Sorcery Point from interference.", "Reazione: assorbi 1 Punto Stregoneria dall'interferenza."], R],
      [6, ["Empathetic Pulse", "Impulso Empatico"], ["2 Sorcery Points: a silent Empathetic Pulse.", "2 Punti Stregoneria: un Impulso Empatico silenzioso."], res("action", "sorcerer.sorcery", 2)],
      [14, ["Electrostatic Blink", "Balzo Elettrostatico"], ["You blink 9 m (30 ft) to lamps or machines.", "Balzi di 9 m verso lampade o macchinari."], B],
      [18, ["Singularity", "Singolarità"], ["5 Sorcery Points: an anti-magic, anti-machine field.", "5 Punti Stregoneria: un campo anti-magia e anti-macchina."], res("action", "sorcerer.sorcery", 5)],
    ]),
    sub("Mist-Touched Bloodline", "Stirpe Toccata dalla Nebbia", { 3: ["Fog Cloud", "Disguise Self", "Darkness", "Pass without Trace"], 5: ["Gaseous Form", "Speak with Dead"], 7: ["Greater Invisibility", "Ice Storm"], 9: ["Cloudkill", "Cone of Cold"] }, [
      [3, ["Mist Sight", "Vista nella Nebbia"], ["You see 36 m (120 ft) through fog, smoke and darkness.", "Vedi a 36 m attraverso nebbia, fumo e oscurità."], P],
      [6, ["Vapor Shroud", "Sudario di Vapore"], ["1 Sorcery Point: Vapor Shroud, +2 AC.", "1 Punto Stregoneria: Sudario di Vapore, +2 CA."], res("bonus", "sorcerer.sorcery", 1)],
      [14, ["Smoke Form", "Forma di Fumo"], ["3 Sorcery Points: an incorporeal smoke form.", "3 Punti Stregoneria: una forma di fumo incorporea."], res("action", "sorcerer.sorcery", 3)],
      [18, ["Freezing Fog", "Nebbia Gelida"], ["6 Sorcery Points: a 30 m (100 ft) freezing fog.", "6 Punti Stregoneria: una nebbia gelida di 30 m."], res("action", "sorcerer.sorcery", 6)],
    ]),
  ],
  warlock: [
    sub("The Sunken Archive", "L'Archivio Sommerso", { 3: ["Comprehend Languages", "Identify", "Detect Thoughts", "Locate Object"], 5: ["Clairvoyance", "Speak with Dead"], 7: ["Arcane Eye", "Divination"], 9: ["Legend Lore", "Telepathy"] }, [
      [3, ["Silent Divination", "Divinazione Silenziosa"], ["Your divination spells cause no interference.", "Le tue divinazioni non causano interferenza."], P],
      [3, ["Archive Reading", "Lettura dall'Archivio"], ["Once per Short Rest you read a mind without components.", "Una volta per Riposo Breve leggi una mente senza componenti."], o("action", 1, "short")],
      [6, ["Memory Erasure", "Cancellare la Memoria"], ["On a failed save the target forgets the last 6 seconds.", "Con un TS fallito il bersaglio dimentica gli ultimi 6 secondi."], A],
      [10, ["Mind Shield", "Scudo Mentale"], ["Psychic resistance and a shield for your mind.", "Resistenza psichica e uno scudo per la mente."], P],
      [14, ["The Archive Opens", "L'Archivio si Apre"], ["You extract memories from a creature.", "Estrai ricordi da una creatura."], A],
    ]),
    sub("The Ironclad Core", "Il Nucleo Corazzato", { 3: ["Burning Hands", "Shield", "Heat Metal", "Shatter"], 5: ["Lightning Bolt", "Protection from Energy"], 7: ["Wall of Fire", "Summon Construct"], 9: ["Animate Objects", "Cone of Cold"] }, [
      [3, ["Ironclad Frame", "Struttura Corazzata"], ["Training with medium armor; firearms work as your spellcasting focus.", "Addestramento nelle armature medie; le armi da fuoco sono il tuo focus da incantatore."], P],
      [3, ["Forge Blast", "Deflagrazione della Forgia"], ["Your Eldritch Blast can deal fire or lightning damage.", "La tua Deflagrazione Occulta può infliggere danni da fuoco o fulmine."], P],
      [6, ["Steam Vent", "Sfiato di Vapore"], ["Reaction: a steam vent deals 2d8 and you disengage 3 m (10 ft).", "Reazione: uno sfiato di vapore infligge 2d8 e ti disimpegni di 3 m."], { a: "reaction", dice: () => "2d8" }],
      [10, ["Forged Hull", "Scafo Forgiato"], ["Resistance to fire and lightning; immune to misfires.", "Resistenza a fuoco e fulmine; immune agli inceppamenti."], P],
      [14, ["Forge Overdrive", "Sovraccarico della Forgia"], ["You push your core into overdrive.", "Spingi il tuo nucleo in sovraccarico."], A],
    ]),
  ],
  wizard: [
    sub("School of Forensic Arcanology", "Scuola di Arcanologia Forense", { 3: ["Detect Magic", "Identify", "Locate Object", "See Invisibility"], 5: ["Clairvoyance", "Dispel Magic"], 7: ["Arcane Eye", "Locate Creature"], 9: ["Legend Lore", "Scrying"] }, [
      [3, ["Dampen Interference", "Smorzare l'Interferenza"], ["Reaction: you reduce an interference radius by 6 m (20 ft).", "Reazione: riduci di 6 m il raggio di un'interferenza."], R],
      [6, ["Prohibited Countermeasures", "Contromisure Proibite"], ["+Proficiency Bonus to Dispel Magic and Counterspell against prohibited schools.", "+Bonus di Competenza a Dissolvi Magie e Controincantesimo contro le scuole proibite."], P],
      [10, ["Clean Casting", "Lancio Pulito"], ["No interference for spells up to 3rd level.", "Nessuna interferenza per gli incantesimi fino al 3° livello."], P],
      [14, ["Spell Echo Reconstruction", "Ricostruzione Eco d'Incantesimo"], ["A 6-second vision of a past spell.", "Una visione di 6 secondi di un incantesimo passato."], A],
    ]),
    sub("Aether-Steam Technomancer", "Tecnomante Etere-Vapore", { 3: ["Burning Hands", "Grease", "Heat Metal", "Shatter"], 5: ["Stinking Cloud", "Lightning Bolt"], 7: ["Stone Shape", "Wall of Fire"], 9: ["Animate Objects", "Cloudkill"] }, [
      [3, ["Tinkerer", "Meccanico"], ["Proficiency in Engineering and the Mending cantrip.", "Competenza in Ingegneria e trucchetto Riparare."], P, { prof: ["engineering"] }],
      [3, ["Tuned Interference", "Interferenza Regolata"], ["You choose the result of the d8 interference roll.", "Scegli il risultato del d8 di interferenza."], S],
      [6, ["Pipe Conduit", "Condotto di Tubature"], ["You cast spells from boilers and pipes within 18 m (60 ft).", "Lanci incantesimi da caldaie e tubature entro 18 m."], P],
      [10, ["Insulated", "Isolato"], ["Resistance to fire and lightning.", "Resistenza a fuoco e fulmine."], P],
      [14, ["Electro-Arcane Surge", "Sovratensione Elettro-Arcana"], ["6d8 lightning damage.", "6d8 danni da fulmine."], { a: "action", dice: () => "6d8" }],
    ]),
  ],
};

// Trait-card metadata, keyed like CLASS_TRAITS ("cls:Feature title").
export const INV_TRAITS = Object.fromEntries([
  ...Object.entries(INV_FEATURES).map(([c, [k, , , m]]) => [`${c}:${k}`, m]),
  ...Object.entries(INV_SUBCLASSES).flatMap(([c, subs]) => subs.flatMap((s) => s.f.map(([, t, , m]) => [`${c}:${t[0]}`, m]))),
]);
