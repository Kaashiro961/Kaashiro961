import { BACKGROUND, BACKGROUNDS, CLASS, CLASSES, SKILLS, SPECIE, SPECIES, SPECIES_GROUPS } from "@/data/rules";
import { uid } from "@/lib/api";
import { packVersion, withManuals } from "@/lib/privatePack";
import { INV_FEATURES, INV_SUBCLASSES } from "@/data/invClasses";

export const RULESETS = [
  ["dnd2024", ["5E (SRD 5.2.1)", "5E (SRD 5.2.1)"], ["Standard character creation, compatible with 5th Edition.", "Creazione standard, compatibile con la 5ª Edizione."]],
  ["investigator", ["Investigator's Handbook", "Manuale dell'Investigatore"], ["Urban fantasy: guided concept, investigative skills, class roles and period gear.", "Urban fantasy: concetto guidato, abilità investigative, ruoli di classe ed equipaggiamento d'epoca."]],
];

const INV_SKILLS = [
  ["athletics", "Athletics", "Atletica", "str", "Sfondare porte nelle retate, inseguimenti e trattenere sospettati."],
  ["acrobatics", "Acrobatics", "Acrobazia", "dex", "Equilibrio sui treni in corsa e schivare trappole o ostacoli."],
  ["stealth", "Stealth", "Furtività", "dex", "Pedinare indiziati nei vicoli ed infiltrarsi in covi senza fare rumore."],
  ["sleight", "Sleight of Hand", "Rapidità di Mano", "dex", "Borseggiare chiavi o prove e nascondere armi alle perquisizioni."],
  ["arcana", "Arcana", "Arcano", "int", "Analizzare, comprendere e identificare fenomeni arcani, magie ed artefatti."],
  ["bureaucracy", "Bureaucracy", "Burocrazia", "int", "Ricordare leggi, norme cittadine, regolamenti ufficiali, licenze e contratti."],
  ["criminology", "Criminology", "Criminologia", "int", "Analisi della scena del crimine, perizia sulle ferite, balistica e orario decesso."],
  ["investigation", "Investigation", "Indagare", "int", "Cercare indizi nascosti, collegare prove, dedurre dinamiche e decifrare codici."],
  ["engineering", "Engineering", "Ingegneria", "int", "Comprendere e riparare macchinari, treni a vapore e rilevare sabotaggi."],
  ["religion", "Religion", "Religione", "int", "Ricordare e identificare le varie religioni, fedi, culti e simboli sacri/eretici."],
  ["streetwise", "Streetwise", "Conoscenza Strada", "wis", "Muoversi nel sottomondo, contattare informatori, bische e covi criminali."],
  ["insight", "Insight", "Intuizione", "wis", "Capire se un testimone sta mentendo o nasconde un alibi durante l'interrogatorio."],
  ["medicine", "Medicine", "Medicina", "wis", "Primo soccorso, stabilizzare feriti, autopsia ed identificare veleni."],
  ["perception", "Perception", "Percezione", "wis", "Notare piccoli dettagli a vista o udito: rumori, odori o oggetti nascosti."],
  ["survival", "Survival", "Sopravvivenza", "wis", "Tracciare fuggitivi nei condotti fognari della città o sui moli portuali."],
  ["deception", "Deception", "Inganno", "cha", "Usare travestimenti, alibi falsi o spacciarsi per agenti statali/polizia."],
  ["intimidation", "Intimidation", "Intimidire", "cha", "Far pressione sui criminali omertosi e costringere testimoni a parlare."],
  ["performance", "Performance", "Intrattenere", "cha", "Creare diversivi nei pub o integrarsi nelle feste per ascoltare pettegolezzi."],
  ["persuasion", "Persuasion", "Persuasione", "cha", "Convincere la polizia a collaborare, trattare compensi ed ingaggiare clienti."],
];
const SWAP = { history: "bureaucracy", nature: "engineering", animal: "streetwise" };
const swap = (list) => [...new Set(list.map((k) => SWAP[k] || k))];

const ROLE = {
  rogue: ["Tactical Investigator", "L'Investigatore Tattico", ["Expert in espionage, lockpicking, and navigating underworld networks.", "Esperto nello spionaggio, nello scassinamento e nella rete dei bassifondi."]],
  wizard: ["Forensic Arcanist", "Perito Scientifico / Arcanista", ["Examines magical traces at crime scenes using scholarly research and spellbooks.", "Esamina le tracce magiche sulle scene del crimine consultando i propri studi."]],
  cleric: ["Forensic Medical Examiner", "Medico Legale Forense", ["Uses divine magic and medicine to determine exact causes of death.", "Impiega la magia divina e la medicina per analizzare le cause esatte del decesso."]],
  fighter: ["Former Constable / Enforcer", "Ex Poliziotto / Guardia", ["Trained in firearms and subduing suspects during raids and foot chases.", "Specializzato nell'uso di armi da fuoco e nel bloccare i sospettati durante i blitz."]],
  bard: ["Interrogation Specialist", "Specialista in Interrogatori", ["Master of words who infiltrates high-society galas to extract confessions.", "Padrone della parola, si infiltra nei ricevimenti dell'alta società per estorcere confessioni."]],
  ranger: ["Urban Bounty Hunter", "Cacciatore di Taglie Urbano", ["Specializes in tailing fugitives through alleys, rooftops, and sewer tunnels.", "Specializzato nel pedinamento di fuggitivi tra vicoli, tetti e condotti fognari."]],
  sorcerer: ["Impulse Catalyst", "Catalizzatore d'Impulsi", ["Channels innate magic to sense arcane anomalies and support the team.", "Sfrutta la magia innata per percepire anomalie arcane e supportare la squadra."]],
  warlock: ["Occult Informant", "Informatore Occulto", ["Draws upon forbidden secrets and shadowy patrons to uncover hidden conspiracies.", "Attinge a segreti proibiti ed entità misteriose per svelare cospirazioni occulte."]],
  monk: ["Undercover Operative", "Agente Sotto Copertura", ["Disciplined and sharp-eyed, blending intuition, focus, and martial arts.", "Disciplinato e dotato di riflessi pronti, unisce lucidità, intuito e arti marziali."]],
  paladin: ["Law Inquisitor", "Inquisitore della Legge", ["Unyielding guardian of justice, relentless in upholding oaths and sworn testimony.", "Tutore dell'ordine intransigente, infallibile nel far rispettare patti e deposizioni."]],
  psion: ["Profiler / Sensitive", "Profiler / Sensitivo", ["Reads minds and the psychic traces left at a scene: questions without speaking and rebuilds what witnesses won't or can't tell.", "Legge le menti e le tracce psichiche lasciate sulla scena: interroga senza parlare e ricostruisce ciò che i testimoni non vogliono o non sanno dire."]],
  barbarian: ["Dockside Bruiser", "Picchiatore dei Moli", ["Hailing from the harbor wharves, uses raw strength to breach doors and intimidate criminals.", "Proveniente dalle banchine portuali, usa la forza bruta per sfondare porte e intimidire i criminali."]],
  druid: ["Urban Naturalist / Toxicologist", "Naturalista Urbano / Tossicologo", ["Expert in botanical poisons, alchemical substances, and city wildlife.", "Esperto di veleni botanici, sostanze alchemiche e fauna cittadina."]],
};

export const INV_KIT = "Kit da Investigatore Standard";
const GEAR = {
  barbarian: ["Corazza di cuoio da frontiera", ["Sciabola Moderna", "Revolver Apache"], 15, 75],
  bard: ["Derringer, Pugnale, Giacca rinforzata con rivetti", null, 20, 100],
  cleric: ["Revolver d'Ordinanza, Sciabola Moderna, Focus Arcano, Corazza di cuoio da frontiera", null, 15, 125],
  druid: ["Pugnale, Giacca rinforzata con rivetti", ["Derringer", "Antico Bastone"], 10, 50],
  fighter: ["Revolver d'Ordinanza, Sciabola Moderna", ["Armatura Militare", "Corazza"], 15, 150],
  rogue: ["Revolver Apache, Giubba da Esploratore", null, 15, 110],
  wizard: ["Focus Arcano, Pugnale, Giacca rinforzata con rivetti", null, 20, 95],
  psion: ["Focus Arcano, Derringer, Giubba da Esploratore", ["Pugnale", "Antico Bastone"], 15, 90],
  monk: ["Revolver Apache, Giubba da Esploratore", null, 15, 65],
  paladin: ["Revolver d'Ordinanza, Sciabola Moderna, Maglia protettiva sotto l'uniforme", null, 20, 135],
  ranger: ["Giacca rinforzata con rivetti", ["Derringer, Pugnale", "2 Derringer"], 10, 100],
  sorcerer: ["Focus Arcano, Pugnale, Giacca rinforzata con rivetti", null, 25, 100],
  warlock: ["Focus Arcano, Giacca rinforzata con rivetti", ["Pugnale", "Sciabola Moderna"], 15, 110],
};
// Industrial armour from the handbook (its own AC in the catalogue).
export const ARMOR_AS = Object.fromEntries(["Corazza di cuoio da frontiera", "Giubba da Esploratore", "Giacca rinforzata con rivetti", "Maglia protettiva sotto l'uniforme", "Corazza", "Armatura Militare"].map((n) => [n, n]));
export function invEquip(cls, pick, pack) {
  const list = [INV_KIT, ...(pack ? [cls.gear.fixed, ...(cls.gear.pick ? [cls.gear.pick[pick] || cls.gear.pick[0]] : [])] : [])].join(", ");
  return list.split(",").map((raw) => {
    const m = raw.trim().match(/^(\d+)\s+(.*)$/), it = m ? m[2] : raw.trim(), name = { Pugnale: "Dagger", "Focus Arcano": "Arcane Focus" }[it] || it;
    return { id: uid(), name, qty: m ? Number(m[1]) : 1, equipped: !!ARMOR_AS[name], ref: "", ...(ARMOR_AS[name] ? { as: ARMOR_AS[name] } : {}) };
  });
}

// [name override, [note en, it], extra lineages (investigator), extra lineages (classic)]
const SP_NOTE = {
  Human: [null, ["Varied and familiar in appearance, highly adaptable to every culture.", "Aspetto vario e familiare, adattabile a ogni ambiente e cultura."]],
  Elf: [["Elf / Half-Elf", "Elfo / Mezzelfo"], ["Refined features, pointed ears, long-lived and naturally graceful.", "Lineamenti raffinati, orecchie appuntite e movimenti aggraziati."], ["Mezzelfo"], ["Half-Elf"]],
  Dwarf: [null, ["Sturdy build, compact stature and thick beards, often groomed or braided.", "Corporatura robusta, statura bassa e barbe spesso curate o intrecciate."]],
  Halfling: [null, ["Small stature, approachable features and remarkable agility.", "Piccola statura, lineamenti dolci e piedi spesso pelosi."]],
  Gnome: [null, ["Small stature, lively eyes and expressive features, often with eccentric hairstyles.", "Piccola statura, occhi vivaci e lineamenti espressivi, spesso accompagnati da capelli eccentrici."]],
  Tiefling: [["Tiefling / Infernal-Born", "Tiefling / Stirpe Infernale"], ["Horns, unusual eyes and traits marked by an ancient planar or infernal heritage.", "Corna, occhi insoliti e tratti segnati da un'antica eredità planare o infernale."]],
  Dragonborn: [null, ["Resilient scales, draconic features and an imposing build.", "Scaglie, muso draconico e corporatura imponente, con tratti simili ai draghi."]],
  Orc: [["Orc / Half-Orc", "Orco / Mezzorco"], ["Powerful frame, prominent jaw and noticeable tusks.", "Corporatura possente, mascella prominente e zanne evidenti."], ["Orco", "Mezzorco"], ["Half-Orc"]],
};
const BG_NOTE = {
  acolyte: ["Devoted to a faith or religious institution, raised among rituals, archives and traditions.", "Devoto di una fede o istituzione religiosa, cresciuto tra rituali e tradizioni."], artisan: ["Skilled craftsperson, master of a trade and its techniques.", "Abile lavoratore, maestro di un mestiere e delle sue tecniche."],
  charlatan: ["Charismatic trickster, experienced in deception, disguises and forged identities.", "Imbroglione carismatico, esperto di inganni, travestimenti e false identità."], criminal: ["Hardened by the underworld, familiar with secrets, fences and illicit networks.", "Abituato ai bassifondi, conosce i segreti e i traffici della malavita."],
  entertainer: ["Street performer or stage artist, thriving on talent, charm and applause.", "Artista di strada o di teatro, vive di talento, fascino e applausi."], farmer: ["Raised in the farmlands, tempered by hard labor and the seasons.", "Cresciuto tra campi e fatica, temprato dal lavoro e dalle stagioni."],
  guard: ["Keeper of the peace, trained to patrol streets, watch buildings and detain suspects.", "Custode dell'ordine, addestrato a sorvegliare strade, edifici e persone."], guide: ["Solitary tracker of the outskirts and wildlands, skilled at following faint trails.", "Esploratore solitario delle periferie e dei territori selvaggi, abituato a seguire tracce difficili."],
  merchant: ["Seasoned trader, adept at negotiations, contacts and deals.", "Commerciante navigato, abile nelle trattative, nei contatti e negli affari."], noble: ["Aristocrat of lineage or wealth, educated in privilege, etiquette and intrigue.", "Aristocratico di lignaggio o ricchezza, educato tra privilegi, etichetta e intrighi."],
  sage: ["Methodical scholar dedicated to research, knowledge and mysteries.", "Studioso metodico, dedito alla ricerca, alla conoscenza e ai misteri."], sailor: ["Seafarer tempered by storms, voyages and distant harbors.", "Uomo di mare, temprato da tempeste, viaggi e porti lontani."],
  scribe: ["Specialist in documents, archives and correspondence; precise and educated.", "Esperto di documenti, archivi e corrispondenza, preciso e istruito."], soldier: ["Veteran or recruit shaped by military discipline and combat.", "Veterano o recluta, formato dalla disciplina militare e dal combattimento."],
  wayfarer: ["Wandering soul accustomed to the open road, sudden danger and survival.", "Anima errante, abituata alla strada, all'imprevisto e alla sopravvivenza."],
};
// Investigative subclass -> the same shape as homebrew subclasses (features by level, texts, names, sheet effects).
const subTable = (s) => {
  const features = {}, text = {}, names = {}, fx = {};
  s.f.forEach(([l, t, d, , e]) => { (features[l] = features[l] || []).push(t[0]); text[t[0]] = d; names[t[0]] = t; if (e) fx[t[0]] = e; });
  return { n: s.n, spells: s.spells || null, features, text, names, fx };
};
const noted = (sp, inv) => { const [n, note, lin, std] = SP_NOTE[sp.id] || []; return note ? { ...sp, n: n || sp.n, note, lin: [...sp.lin, ...((inv ? lin : std) || [])] } : sp; };
export const SCHOOL_IT = { Abjuration: "Abiurazione", Conjuration: "Evocazione", Divination: "Divinazione", Evocation: "Invocazione", Illusion: "Illusione", Enchantment: "Ammaliamento", Transmutation: "Trasmutazione", Necromancy: "Necromanzia" };
export const FORBIDDEN = { Evocation: "city", Illusion: "city", Enchantment: "city", Transmutation: "city", Necromancy: "world" };
export const MAGIC_LAW = [
  "Scuole proibite in città: Invocazione, Illusione, Ammaliamento e Trasmutamento (ammesse solo nelle strutture d'insegnamento e alle forze dell'ordine).",
  "Magia nera: la Necromanzia è proibita in tutto il mondo.",
  "Per lanciare incantesimi servono il Porto di magia e una Giusta causa.",
  "Ogni incantesimo crea un campo magico che disturba i macchinari vicini: più è potente, più è grande.",
];

const pack = (skills, classes, backgrounds, species, groups) => ({
  skills, classes, backgrounds, species, groups,
  CLASS: Object.fromEntries(classes.map((c) => [c.id, c])), BACKGROUND: Object.fromEntries(backgrounds.map((b) => [b.id, b])), SPECIE: Object.fromEntries(species.map((s) => [s.id, s])),
});
const build = () => {
const STD = pack(SKILLS, CLASSES, BACKGROUNDS.map((b) => (BG_NOTE[b.id] ? { ...b, note: BG_NOTE[b.id] } : b)), SPECIES.map((sp) => noted(sp, false)), SPECIES_GROUPS);
STD.CLASS = CLASS;
const ALL = INV_SKILLS.map((s) => s[0]);
const INV = pack(
  INV_SKILLS,
  CLASSES.map((c) => {
    const [fixed, pick, gold, alt] = GEAR[c.id] || ["", null, 50, 100], r = ROLE[c.id], f1 = INV_FEATURES[c.id], subs = INV_SUBCLASSES[c.id] || [];
    const skills = c.skills.length === SKILLS.length ? ALL : swap(c.skills);
    if (skills !== ALL && (c.skills.includes("investigation") || c.skills.includes("medicine"))) skills.push("criminology");
    return { ...c, skills, role: r ? [r[0], r[1]] : null, roleDesc: r?.[2] || "", gear: { fixed, pick, gold, alt },
      features: f1 ? { ...c.features, 1: [...(c.features[1] || []), f1[0]] } : c.features, hbText: { ...(c.hbText || {}), ...(f1 ? { [f1[0]]: f1[2] } : {}) }, fx: f1?.[4] ? { [f1[0]]: f1[4] } : {},
      subs: [...subs.map((s) => s.n[0]), ...c.subs], hbSubs: { ...(c.hbSubs || {}), ...Object.fromEntries(subs.map((s) => [s.n[0], subTable(s)])) } };
  }),
  BACKGROUNDS.filter((b) => BG_NOTE[b.id]).map((b) => ({ ...b, n: b.id === "scribe" ? ["Scribe", "Scrivano"] : b.n, skills: swap(b.skills), note: BG_NOTE[b.id] })),
  SPECIES.map((sp) => noted(sp, true)),
  SPECIES_GROUPS,
);
return { STD, INV };
};
// Rebuilt when the private content pack is loaded or removed.
let built = null, builtFor = -1;
export const rulesOf = (ruleset) => { if (builtFor !== packVersion()) { const b = build(); built = { STD: withManuals(b.STD), INV: withManuals(b.INV) }; builtFor = packVersion(); } return ruleset === "investigator" ? built.INV : built.STD; };
