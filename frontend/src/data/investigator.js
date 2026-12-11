import { BACKGROUND, BACKGROUNDS, CLASS, CLASSES, SKILLS, SPECIE, SPECIES, SPECIES_GROUPS } from "@/data/rules";
import { uid } from "@/lib/api";
import { packVersion } from "@/lib/privatePack";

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
  rogue: ["Tactical Investigator", "L'Investigatore Tattico", "Esperto nello spionaggio, scassinaggio e maggiore conoscenza dei bassifondi."],
  wizard: ["Forensic Arcanist", "Perito Scientifico / Arcanista", "Esamina le tracce magiche sui luoghi del delitto attingendo ai suoi studi e/o al suo libro magico."],
  cleric: ["Forensic Examiner", "Medico Legale Forense", "Utilizza la magia divina e Medicina per interrogare i cadaveri ed analizzare le cause esatte del decesso."],
  fighter: ["Former Policeman / Guard", "Ex Poliziotto / Guardia", "Specializzato nell'uso di armi da fuoco e nel bloccare i sospettati durante i blitz e gli inseguimenti a piedi."],
  bard: ["Interrogation Specialist", "Specialista in Interrogatori", "Padrone della parola. Si infiltra nei gala dei nobili per estorcere confessioni."],
  ranger: ["Urban Bounty Hunter", "Cacciatore di Taglie Urbano", "Specializzato nel pedinamento di fuggitivi nei vicoli e nei condotti fognari."],
  sorcerer: ["Impulse Catalyst", "Catalizzatore d'Impulsi", "Usa la magia innata per aiutare."],
  warlock: ["Occult Informant", "Informatore Occulto", "Attinge a segreti proibiti ed entità sotterranee per svelare cospirazioni non rintracciabili."],
  monk: ["Undercover Agent", "Agente Sotto Copertura", "Disciplinato e con buoni riflessi, combina lucidità, intuito e arti marziali per scoprire la verità."],
  paladin: ["Inquisitor of the Law", "Inquisitore della Legge", "Tutore dell'ordine intransigente. Infallibile nel far rispettare patti e confessioni legali."],
  psion: ["Profiler / Sensitive", "Profiler / Sensitivo", "Legge le menti e le tracce psichiche lasciate sulla scena: interroga senza parlare e ricostruisce ciò che i testimoni non vogliono o non sanno dire."],
  barbarian: ["Dockside Bruiser", "Picchiatore dei Moli", "Proveniente dalle banchine portuali, usa la forza bruta per sfondare porte e intimidire i reticenti."],
};

export const INV_KIT = "Taccuino, Lente d'ingrandimento, Fiale per campioni, Gessetti";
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
// The handbook gives no armour values: each piece counts as the closest standard armour.
export const ARMOR_AS = {
  "Corazza di cuoio da frontiera": "Leather Armor", "Giubba da Esploratore": "Leather Armor", "Giacca rinforzata con rivetti": "Studded Leather Armor",
  "Maglia protettiva sotto l'uniforme": "Chain Shirt", Corazza: "Breastplate", "Armatura Militare": "Chain Mail",
};
export function invEquip(cls, pick, pack) {
  const list = [INV_KIT, ...(pack ? [cls.gear.fixed, ...(cls.gear.pick ? [cls.gear.pick[pick] || cls.gear.pick[0]] : [])] : [])].join(", ");
  return list.split(",").map((raw) => {
    const m = raw.trim().match(/^(\d+)\s+(.*)$/), it = m ? m[2] : raw.trim(), name = { Pugnale: "Dagger", "Focus Arcano": "Arcane Focus" }[it] || it;
    return { id: uid(), name, qty: m ? Number(m[1]) : 1, equipped: !!ARMOR_AS[name], ref: "", ...(ARMOR_AS[name] ? { as: ARMOR_AS[name] } : {}) };
  });
}

const SP_NOTE = {
  Human: [null, "Aspetto vario e familiare, adattabile a ogni ambiente e cultura."],
  Elf: [["Elf / Half-Elf", "Elfo / Mezzelfo"], "Lineamenti raffinati, orecchie appuntite e movimenti aggraziati.", ["Mezzelfo"]],
  Dwarf: [null, "Corporatura robusta, statura bassa e barbe spesso curate o intrecciate."],
  Halfling: [null, "Piccola statura, lineamenti dolci e piedi spesso pelosi."],
  Gnome: [null, "Piccola statura, occhi vivaci e lineamenti espressivi, spesso accompagnati da capelli eccentrici."],
  Tiefling: [null, "Corna, occhi insoliti e tratti segnati da un'eredità infernale."],
  Dragonborn: [null, "Scaglie, muso draconico e corporatura imponente, con tratti simili ai draghi."],
  Orc: [["Orc / Half-Orc", "Orco / Mezzorco"], "Corporatura possente, mascella prominente e zanne evidenti.", ["Orco", "Mezzorco"]],
};
const BG_NOTE = {
  acolyte: "Devoto di una fede o istituzione religiosa, cresciuto tra rituali e tradizioni.", artisan: "Abile lavoratore, maestro di un mestiere e delle sue tecniche.",
  charlatan: "Imbroglione carismatico, esperto di inganni, travestimenti e false identità.", criminal: "Abituato ai bassifondi, conosce i segreti e i traffici della malavita.",
  entertainer: "Artista di strada o di teatro, vive di talento, fascino e applausi.", farmer: "Cresciuto tra campi e fatica, temprato dal lavoro e dalle stagioni.",
  guard: "Custode dell'ordine, addestrato a sorvegliare strade, edifici e persone.", guide: "Solitario in cerca di verità, segnato da anni di isolamento e riflessione.",
  merchant: "Commerciante navigato, abile nelle trattative, nei contatti e negli affari.", noble: "Aristocratico di lignaggio o ricchezza, educato tra privilegi, etichetta e intrighi.",
  sage: "Studioso metodico, dedito alla ricerca, alla conoscenza e ai misteri.", sailor: "Uomo di mare, temprato da tempeste, viaggi e porti lontani.",
  scribe: "Esperto di documenti, archivi e corrispondenza, preciso e istruito.", soldier: "Veterano o recluta, formato dalla disciplina militare e dal combattimento.",
  wayfarer: "Anima errante, abituata alla strada, all'imprevisto e alla sopravvivenza.",
};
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
const STD = { ...pack(SKILLS, CLASSES, BACKGROUNDS, SPECIES, SPECIES_GROUPS), CLASS, BACKGROUND, SPECIE };
const ALL = INV_SKILLS.map((s) => s[0]);
const INV = pack(
  INV_SKILLS,
  CLASSES.map((c) => {
    const [fixed, pick, gold, alt] = GEAR[c.id] || ["", null, 50, 100], r = ROLE[c.id];
    const skills = c.skills.length === SKILLS.length ? ALL : swap(c.skills);
    if (skills !== ALL && (c.skills.includes("investigation") || c.skills.includes("medicine"))) skills.push("criminology");
    return { ...c, skills, role: r ? [r[0], r[1]] : null, roleDesc: r?.[2] || "", gear: { fixed, pick, gold, alt } };
  }),
  BACKGROUNDS.filter((b) => BG_NOTE[b.id]).map((b) => ({ ...b, n: b.id === "scribe" ? ["Scribe", "Scrivano"] : b.n, skills: swap(b.skills), note: BG_NOTE[b.id] })),
  SPECIES.map((sp) => { const [n, note, lin] = SP_NOTE[sp.id] || []; return note ? { ...sp, n: n || sp.n, note, lin: [...sp.lin, ...(lin || [])] } : sp; }),
  SPECIES_GROUPS,
);
return { STD, INV };
};
// Rebuilt when the private content pack is loaded or removed.
let built = null, builtFor = -1;
export const rulesOf = (ruleset) => { if (builtFor !== packVersion()) { built = build(); builtFor = packVersion(); } return ruleset === "investigator" ? built.INV : built.STD; };
