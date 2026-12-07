export const ABILITIES = [
  ["str", "Strength", "Forza"], ["dex", "Dexterity", "Destrezza"], ["con", "Constitution", "Costituzione"],
  ["int", "Intelligence", "Intelligenza"], ["wis", "Wisdom", "Saggezza"], ["cha", "Charisma", "Carisma"],
];
export const ABIL = Object.fromEntries(ABILITIES.map(([k, en, it]) => [k, [en, it]]));

export const SKILLS = [
  ["acrobatics", "Acrobatics", "Acrobazia", "dex"], ["animal", "Animal Handling", "Addestrare Animali", "wis"],
  ["arcana", "Arcana", "Arcano", "int"], ["athletics", "Athletics", "Atletica", "str"],
  ["deception", "Deception", "Inganno", "cha"], ["history", "History", "Storia", "int"],
  ["insight", "Insight", "Intuizione", "wis"], ["intimidation", "Intimidation", "Intimidire", "cha"],
  ["investigation", "Investigation", "Indagare", "int"], ["medicine", "Medicine", "Medicina", "wis"],
  ["nature", "Nature", "Natura", "int"], ["perception", "Perception", "Percezione", "wis"],
  ["performance", "Performance", "Intrattenere", "cha"], ["persuasion", "Persuasion", "Persuasione", "cha"],
  ["religion", "Religion", "Religione", "int"], ["sleight", "Sleight of Hand", "Rapidità di Mano", "dex"],
  ["stealth", "Stealth", "Furtività", "dex"], ["survival", "Survival", "Sopravvivenza", "wis"],
];
const ALL_SKILLS = SKILLS.map((s) => s[0]);

const C = (id, en, it, hd, prim, saves, nSkills, skills, subs, caster, abil, cantrips, prep, equip, gold, altGold, train, feats) => ({
  id, n: [en, it], hd, prim, saves, nSkills, skills: skills === "any" ? ALL_SKILLS : skills.split(","), subs: subs.split(";"),
  caster, abil, cantrips, prep, equip, gold, altGold, train,
  features: Object.fromEntries(feats.split(";").map((f) => { const [l, ...r] = f.split(":"); return [Number(l), r.join(":").split(",").map((x) => x.trim())]; })),
});

export const CLASSES = [
  C("barbarian", "Barbarian", "Barbaro", 12, ["str"], ["str", "con"], 2, "animal,athletics,intimidation,nature,perception,survival",
    "Path of the Berserker;Path of the Wild Heart;Path of the World Tree;Path of the Zealot", null, null, 0, null,
    "Greataxe, 4 Handaxe, Explorer's Pack", 15, 75, "Light/Medium armor, Shields, Simple & Martial weapons",
    "1:Rage, Unarmored Defense, Weapon Mastery;2:Danger Sense, Reckless Attack;3:Subclass, Primal Knowledge;4:ASI;5:Extra Attack, Fast Movement;6:Subclass feature;7:Feral Instinct, Instinctive Pounce;8:ASI;9:Brutal Strike;10:Subclass feature;11:Relentless Rage;12:ASI;13:Improved Brutal Strike;14:Subclass feature;15:Persistent Rage;16:ASI;17:Improved Brutal Strike;18:Indomitable Might;19:Epic Boon;20:Primal Champion"),
  C("bard", "Bard", "Bardo", 8, ["cha"], ["dex", "cha"], 3, "any",
    "College of Dance;College of Glamour;College of Lore;College of Valor", "full", "cha", 2, "A",
    "Leather Armor, 2 Dagger, Musical Instrument, Entertainer's Pack", 19, 90, "Light armor, Simple weapons, 3 Musical Instruments",
    "1:Bardic Inspiration, Spellcasting;2:Expertise, Jack of All Trades;3:Subclass;4:ASI;5:Font of Inspiration;6:Subclass feature;7:Countercharm;8:ASI;9:Expertise;10:Magical Secrets;12:ASI;14:Subclass feature;16:ASI;18:Superior Inspiration;19:Epic Boon;20:Words of Creation"),
  C("cleric", "Cleric", "Chierico", 8, ["wis"], ["wis", "cha"], 2, "history,insight,medicine,persuasion,religion",
    "Life Domain;Light Domain;Trickery Domain;War Domain", "full", "wis", 3, "A",
    "Chain Shirt, Shield, Mace, Holy Symbol, Priest's Pack", 7, 110, "Light/Medium armor, Shields, Simple weapons",
    "1:Spellcasting, Divine Order;2:Channel Divinity;3:Subclass;4:ASI;5:Sear Undead;6:Subclass feature;7:Blessed Strikes;8:ASI;10:Divine Intervention;12:ASI;14:Improved Blessed Strikes;16:ASI;17:Subclass feature;19:Epic Boon;20:Greater Divine Intervention"),
  C("druid", "Druid", "Druido", 8, ["wis"], ["int", "wis"], 2, "arcana,animal,insight,medicine,nature,perception,religion,survival",
    "Circle of the Land;Circle of the Moon;Circle of the Sea;Circle of the Stars", "full", "wis", 2, "A",
    "Leather Armor, Shield, Sickle, Quarterstaff, Explorer's Pack, Herbalism Kit", 9, 50, "Light armor, Shields, Simple weapons, Herbalism Kit",
    "1:Spellcasting, Druidic, Primal Order;2:Wild Shape, Wild Companion;3:Subclass;4:ASI;5:Wild Resurgence;6:Subclass feature;7:Elemental Fury;8:ASI;10:Subclass feature;12:ASI;14:Subclass feature;15:Improved Elemental Fury;16:ASI;18:Beast Spells;19:Epic Boon;20:Archdruid"),
  C("fighter", "Fighter", "Guerriero", 10, ["str", "dex"], ["str", "con"], 2, "acrobatics,animal,athletics,history,insight,intimidation,persuasion,perception,survival",
    "Battle Master;Champion;Eldritch Knight;Psi Warrior", null, null, 0, null,
    "Chain Mail, Greatsword, Flail, 8 Javelin, Dungeoneer's Pack", 4, 155, "All armor, Shields, Simple & Martial weapons",
    "1:Fighting Style, Second Wind, Weapon Mastery;2:Action Surge, Tactical Mind;3:Subclass;4:ASI;5:Extra Attack, Tactical Shift;6:ASI;7:Subclass feature;8:ASI;9:Indomitable, Tactical Master;10:Subclass feature;11:Two Extra Attacks;12:ASI;13:Indomitable (2), Studied Attacks;14:ASI;15:Subclass feature;16:ASI;17:Action Surge (2), Indomitable (3);18:Subclass feature;19:Epic Boon;20:Three Extra Attacks"),
  C("monk", "Monk", "Monaco", 8, ["dex", "wis"], ["str", "dex"], 2, "acrobatics,athletics,history,insight,religion,stealth",
    "Warrior of Mercy;Warrior of Shadow;Warrior of the Elements;Warrior of the Open Hand", null, null, 0, null,
    "Spear, 5 Dagger, Artisan's Tools, Explorer's Pack", 11, 50, "Simple weapons, Martial weapons with Light property, 1 Artisan's Tools or Instrument",
    "1:Martial Arts, Unarmored Defense;2:Monk's Focus, Unarmored Movement, Uncanny Metabolism;3:Deflect Attacks, Subclass;4:ASI, Slow Fall;5:Extra Attack, Stunning Strike;6:Empowered Strikes, Subclass feature;7:Evasion;8:ASI;9:Acrobatic Movement;10:Heightened Focus, Self-Restoration;11:Subclass feature;12:ASI;13:Deflect Energy;14:Disciplined Survivor;15:Perfect Focus;16:ASI;17:Subclass feature;18:Superior Defense;19:Epic Boon;20:Body and Mind"),
  C("paladin", "Paladin", "Paladino", 10, ["str", "cha"], ["wis", "cha"], 2, "athletics,insight,intimidation,medicine,persuasion,religion",
    "Oath of Devotion;Oath of Glory;Oath of the Ancients;Oath of Vengeance", "half", "cha", 0, "H",
    "Chain Mail, Shield, Longsword, 6 Javelin, Holy Symbol, Priest's Pack", 9, 150, "All armor, Shields, Simple & Martial weapons",
    "1:Lay on Hands, Spellcasting, Weapon Mastery;2:Fighting Style, Paladin's Smite;3:Channel Divinity, Subclass;4:ASI;5:Extra Attack, Faithful Steed;6:Aura of Protection;7:Subclass feature;8:ASI;9:Abjure Foes;10:Aura of Courage;11:Radiant Strikes;12:ASI;14:Restoring Touch;15:Subclass feature;16:ASI;18:Aura Expansion;19:Epic Boon;20:Subclass feature"),
  C("ranger", "Ranger", "Ranger", 10, ["dex", "wis"], ["str", "dex"], 3, "animal,athletics,insight,investigation,nature,perception,stealth,survival",
    "Beast Master;Fey Wanderer;Gloom Stalker;Hunter", "half", "wis", 0, "H",
    "Studded Leather Armor, Scimitar, Shortsword, Longbow, 20 Arrows, Quiver, Explorer's Pack", 7, 150, "Light/Medium armor, Shields, Simple & Martial weapons",
    "1:Spellcasting, Favored Enemy, Weapon Mastery;2:Deft Explorer, Fighting Style;3:Subclass;4:ASI;5:Extra Attack;6:Roving;7:Subclass feature;8:ASI;9:Expertise;10:Tireless;11:Subclass feature;12:ASI;13:Relentless Hunter;14:Nature's Veil;15:Subclass feature;16:ASI;17:Precise Hunter;18:Feral Senses;19:Epic Boon;20:Foe Slayer"),
  C("rogue", "Rogue", "Ladro", 8, ["dex"], ["dex", "int"], 4, "acrobatics,athletics,deception,insight,intimidation,investigation,perception,persuasion,sleight,stealth",
    "Arcane Trickster;Assassin;Soulknife;Thief", null, null, 0, null,
    "Leather Armor, 2 Dagger, Shortsword, Shortbow, 20 Arrows, Quiver, Thieves' Tools, Burglar's Pack", 8, 100, "Light armor, Simple weapons, Martial weapons with Finesse or Light, Thieves' Tools",
    "1:Expertise, Sneak Attack, Thieves' Cant, Weapon Mastery;2:Cunning Action;3:Subclass, Steady Aim;4:ASI;5:Cunning Strike, Uncanny Dodge;6:Expertise;7:Evasion, Reliable Talent;8:ASI;9:Subclass feature;10:ASI;11:Improved Cunning Strike;12:ASI;13:Subclass feature;14:Devious Strikes;15:Slippery Mind;16:ASI;17:Subclass feature;18:Elusive;19:Epic Boon;20:Stroke of Luck"),
  C("sorcerer", "Sorcerer", "Stregone", 6, ["cha"], ["con", "cha"], 2, "arcana,deception,insight,intimidation,persuasion,religion",
    "Aberrant Sorcery;Clockwork Sorcery;Draconic Sorcery;Wild Magic Sorcery", "full", "cha", 4, "S",
    "Spear, 2 Dagger, Arcane Focus, Dungeoneer's Pack", 28, 50, "Simple weapons",
    "1:Spellcasting, Innate Sorcery;2:Font of Magic, Metamagic;3:Subclass;4:ASI;5:Sorcerous Restoration;6:Subclass feature;7:Sorcery Incarnate;8:ASI;10:Metamagic;12:ASI;14:Subclass feature;16:ASI;17:Metamagic;18:Subclass feature;19:Epic Boon;20:Arcane Apotheosis"),
  C("warlock", "Warlock", "Warlock", 8, ["cha"], ["wis", "cha"], 2, "arcana,deception,history,intimidation,investigation,nature,religion",
    "Archfey Patron;Celestial Patron;Fiend Patron;Great Old One Patron", "pact", "cha", 2, "W",
    "Leather Armor, Sickle, 2 Dagger, Arcane Focus, Book, Scholar's Pack", 15, 100, "Light armor, Simple weapons",
    "1:Eldritch Invocations, Pact Magic;2:Magical Cunning;3:Subclass;4:ASI;6:Subclass feature;8:ASI;9:Contact Patron;10:Subclass feature;11:Mystic Arcanum (6);12:ASI;13:Mystic Arcanum (7);14:Subclass feature;15:Mystic Arcanum (8);16:ASI;17:Mystic Arcanum (9);19:Epic Boon;20:Eldritch Master"),
  C("wizard", "Wizard", "Mago", 6, ["int"], ["int", "wis"], 2, "arcana,history,insight,investigation,medicine,nature,religion",
    "Abjurer;Diviner;Evoker;Illusionist", "full", "int", 3, "Z",
    "2 Dagger, Quarterstaff, Robe, Spellbook, Scholar's Pack", 5, 55, "Simple weapons",
    "1:Spellcasting, Ritual Adept, Arcane Recovery;2:Scholar;3:Subclass;4:ASI;5:Memorize Spell;6:Subclass feature;8:ASI;10:Subclass feature;12:ASI;14:Subclass feature;16:ASI;18:Spell Mastery;19:Epic Boon;20:Signature Spells"),
  C("psion", "Psion", "Psion", 6, ["int"], ["int", "wis"], 2, "arcana,insight,intimidation,investigation,medicine,perception,persuasion",
    "Metamorph;Psykinetic;Telepath;Psi Warper", "full", "int", 2, "A",
    "Spear, 2 Dagger, Light Crossbow, 20 Bolts, Dungeoneer's Pack", 6, 50, "Simple weapons",
    "1:Psionic Power, Spellcasting, Subtle Telekinesis;2:Psionic Discipline;3:Subclass;4:ASI;5:Psionic Discipline, Psionic Restoration;6:Subclass feature;7:Psionic Surge;8:ASI;10:Psionic Discipline, Subclass feature;12:ASI;13:Psionic Discipline;14:Subclass feature;16:ASI;17:Psionic Discipline;18:Psionic Reserves;19:Epic Boon;20:Enkindled Life Force"),
];
export const CLASS = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

export const PREPARED = {
  A: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
  Z: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25],
  S: [2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
  W: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  H: [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15],
};
export const FULL_SLOTS = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1],
];
export const PACT_SLOTS = [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4];

const B = (id, en, it, abil, feat, skills, tool, equip, gold) => ({ id, n: [en, it], abil: abil.split(","), feat, skills: skills.split(","), tool, equip, gold });
export const BACKGROUNDS = [
  B("acolyte", "Acolyte", "Accolito", "int,wis,cha", "Magic Initiate", "insight,religion", "Calligrapher's Supplies", "Calligrapher's Supplies, Book, Holy Symbol, 10 Parchment, Robe", 8),
  B("artisan", "Artisan", "Artigiano", "str,dex,int", "Crafter", "investigation,persuasion", "Artisan's Tools", "Artisan's Tools, 2 Pouch, Traveler's Clothes", 32),
  B("charlatan", "Charlatan", "Ciarlatano", "dex,con,cha", "Skilled", "deception,sleight", "Forgery Kit", "Forgery Kit, Costume, Fine Clothes", 15),
  B("criminal", "Criminal", "Criminale", "dex,con,int", "Alert", "sleight,stealth", "Thieves' Tools", "2 Dagger, Thieves' Tools, Crowbar, 2 Pouch, Traveler's Clothes", 16),
  B("entertainer", "Entertainer", "Intrattenitore", "str,dex,cha", "Musician", "acrobatics,performance", "Musical Instrument", "Musical Instrument, 2 Costume, Mirror, Perfume, Traveler's Clothes", 11),
  B("farmer", "Farmer", "Contadino", "str,con,wis", "Tough", "animal,nature", "Carpenter's Tools", "Sickle, Carpenter's Tools, Healer's Kit, Iron Pot, Shovel, Traveler's Clothes", 30),
  B("guard", "Guard", "Guardia", "str,int,wis", "Alert", "athletics,perception", "Gaming Set", "Spear, Light Crossbow, 20 Bolts, Gaming Set, Hooded Lantern, Manacles, Quiver, Traveler's Clothes", 12),
  B("guide", "Guide", "Guida", "dex,con,wis", "Magic Initiate", "stealth,survival", "Cartographer's Tools", "Shortbow, 20 Arrows, Cartographer's Tools, Bedroll, Quiver, Tent, Traveler's Clothes", 3),
  B("hermit", "Hermit", "Eremita", "con,wis,cha", "Healer", "medicine,religion", "Herbalism Kit", "Quarterstaff, Herbalism Kit, Bedroll, Book, Lamp, 3 Oil, Traveler's Clothes", 16),
  B("merchant", "Merchant", "Mercante", "con,int,cha", "Lucky", "animal,persuasion", "Navigator's Tools", "Navigator's Tools, 2 Pouch, Traveler's Clothes", 22),
  B("noble", "Noble", "Nobile", "str,int,cha", "Skilled", "history,persuasion", "Gaming Set", "Gaming Set, Fine Clothes, Perfume", 29),
  B("sage", "Sage", "Sapiente", "con,int,wis", "Magic Initiate", "arcana,history", "Calligrapher's Supplies", "Quarterstaff, Calligrapher's Supplies, Book, 8 Parchment, Robe", 8),
  B("sailor", "Sailor", "Marinaio", "str,dex,wis", "Tavern Brawler", "acrobatics,perception", "Navigator's Tools", "Dagger, Navigator's Tools, Rope, Traveler's Clothes", 20),
  B("scribe", "Scribe", "Scriba", "dex,int,wis", "Skilled", "investigation,perception", "Calligrapher's Supplies", "Calligrapher's Supplies, Fine Clothes, Lamp, 3 Oil, 12 Parchment", 23),
  B("soldier", "Soldier", "Soldato", "str,dex,con", "Savage Attacker", "athletics,intimidation", "Gaming Set", "Spear, Shortbow, 20 Arrows, Gaming Set, Healer's Kit, Quiver, Traveler's Clothes", 14),
  B("wayfarer", "Wayfarer", "Viandante", "dex,wis,cha", "Lucky", "insight,stealth", "Thieves' Tools", "2 Dagger, Thieves' Tools, Gaming Set, Bedroll, 2 Pouch, Traveler's Clothes", 16),
];
export const BACKGROUND = Object.fromEntries(BACKGROUNDS.map((b) => [b.id, b]));

const S = (group, en, it, desc, lin, extra = {}) => ({ id: en, group, n: [en, it], desc, lin: lin ? lin.split(",") : [], size: "M", speed: 9, ...extra });
export const SPECIES_GROUPS = ["Common", "Eberron", "Lorwyn", "Ravenloft", "Warcraft", "Exotic", "Legacy 2014"];
export const SPECIES = [
  S("Common", "Aasimar", "Aasimar", "Resistenza Celestiale (necrotico e radiante), Scurovisione 18 m, Mani Guaritrici, Portatore di Luce, Rivelazione Celestiale dal 3° livello.", "", { size: "M/S" }),
  S("Common", "Dragonborn", "Dragonide", "Ascendenza Draconica, Soffio (1d10, scala con il livello), Resistenza al tipo di danno dell'ascendenza, Scurovisione 18 m, Volo Draconico dal 5° livello.", "Black,Blue,Brass,Bronze,Copper,Gold,Green,Red,Silver,White"),
  S("Common", "Dwarf", "Nano", "Scurovisione 36 m, Resilienza Nanica (veleno), Robustezza Nanica (+1 PF per livello), Esperto di Pietre (Percezione Tellurica)."),
  S("Common", "Elf", "Elfo", "Scurovisione 18 m, Lignaggio Elfico con incantesimi, Retaggio Fatato, Sensi Acuti (una competenza), Trance.", "Drow,High Elf,Wood Elf"),
  S("Common", "Gnome", "Gnomo", "Scurovisione 18 m, Astuzia Gnomesca (vantaggio ai TS su Int, Sag, Car), Lignaggio Gnomesco.", "Forest Gnome,Rock Gnome", { size: "S" }),
  S("Common", "Goliath", "Goliath", "Ascendenza Gigante (un dono soprannaturale), Forma Grande dal 5° livello, Corporatura Possente, velocità 10,5 m.", "Cloud,Fire,Frost,Hill,Stone,Storm", { speed: 10.5 }),
  S("Common", "Halfling", "Halfling", "Coraggioso, Agilità Halfling, Fortuna (ritira gli 1 naturali), Furtività Innata.", "", { size: "S" }),
  S("Common", "Human", "Umano", "Intraprendente (Ispirazione Eroica dopo ogni riposo lungo), Abile (una competenza a scelta), Versatile (un talento d'origine a scelta).", "", { size: "M/S" }),
  S("Common", "Orc", "Orco", "Scatto Adrenalinico (Scatto come azione bonus + PF temporanei), Scurovisione 36 m, Tenacia Implacabile."),
  S("Common", "Tiefling", "Tiefling", "Scurovisione 18 m, Retaggio Immondo (resistenza e incantesimi), Presenza Ultraterrena (Taumaturgia).", "Abyssal,Chthonic,Infernal", { size: "M/S" }),
  S("Eberron", "Changeling", "Changeling", "Mutaforma: cambia aspetto a volontà; competenze sociali aggiuntive."),
  S("Eberron", "Kalashtar", "Kalashtar", "Legati a uno spirito quori: resistenza psichica, telepatia, mente duale."),
  S("Eberron", "Khoravar", "Khoravar", "Mezzelfi di Khorvaire: retaggio fatato, versatilità nelle competenze, scurovisione."),
  S("Eberron", "Shifter", "Shifter", "Discendenti dei licantropi: Mutare come azione bonus con benefici bestiali."),
  S("Eberron", "Warforged", "Forgiato", "Costrutti viventi: protezione integrata (+1 CA), riposo vigile, resilienza da costrutto."),
  S("Lorwyn", "Boggart", "Boggart", "Folletti dispettosi e curiosi delle paludi di Lorwyn."),
  S("Lorwyn", "Faerie", "Fata", "Minuscole creature alate fatate, messaggere e ladre di sogni.", "", { size: "S" }),
  S("Lorwyn", "Flamekin", "Flamekin", "Esseri di pietra e fiamma viva, spirituali e passionali."),
  S("Lorwyn", "Lorwyn Changeling", "Changeling di Lorwyn", "Mutaforma che imitano istintivamente le creature attorno a loro."),
  S("Lorwyn", "Rimekin", "Rimekin", "Controparte gelida dei Flamekin, fatti di brina e ghiaccio."),
  S("Ravenloft", "Dhampir", "Dhampir", "Retaggio vampirico: morso, arrampicata da ragno, scurovisione, nessun bisogno di respirare."),
  S("Ravenloft", "Hexblood", "Hexblood", "Toccati dalle megere: magia del malocchio, pegno inquietante, scurovisione."),
  S("Ravenloft", "Lupin", "Lupin", "Umanoidi lupini dal fiuto finissimo, cacciatori di licantropi."),
  S("Ravenloft", "Reborn", "Rinato", "Tornati dalla morte: natura senza morte, conoscenze di una vita passata."),
  ...["Dracthyr", "Draenei", "Dwarf (Warcraft)", "Earthen", "Elf (Warcraft)", "Forsaken", "Gnome (Warcraft)", "Goblin", "Haranir", "Human (Warcraft)", "Orc (Warcraft)", "Pandaren", "Tauren", "Troll", "Vulpera", "Worgen"]
    .map((n) => S("Warcraft", n, n, "Specie di Azeroth. Annota i tratti nelle note del personaggio.")),
  S("Exotic", "Bariaur", "Bariaur", "Centauri-ariete dei Piani Esterni, robusti e instancabili."),
  S("Exotic", "Duskling", "Duskling", "Piccoli abitanti del crepuscolo, schivi e legati alle ombre.", "", { size: "S" }),
  ...[["Aarakocra", "Aarakocra", "Umanoidi alati: velocità di volo, artigli."], ["Bugbear", "Bugbear", "Braccia lunghe, attacco a sorpresa, furtivi."],
    ["Centaur", "Centauro", "Carica, zoccoli, corporatura equina."], ["Firbolg", "Firbolg", "Magia firbolg, passo nascosto, linguaggio di bestie e foglie."],
    ["Genasi", "Genasi", "Eredi elementali di aria, terra, fuoco o acqua."], ["Githyanki", "Githyanki", "Psionica astrale, conoscenza astrale."],
    ["Githzerai", "Githzerai", "Disciplina mentale, psionica."], ["Harengon", "Harengon", "Salto del coniglio, riflessi fulminei."],
    ["Hobgoblin", "Hobgoblin", "Dono fatato, fortuna dai molti."], ["Kenku", "Kenku", "Mimetismo, richiamo esperto."],
    ["Kobold", "Coboldo", "Grido draconico, retaggio coboldo."], ["Lizardfolk", "Lucertoloide", "Morso, armatura naturale, trattenere il respiro."],
    ["Minotaur", "Minotauro", "Corna, carica incornante."], ["Satyr", "Satiro", "Resistenza alla magia, salti gioiosi."],
    ["Tabaxi", "Tabaxi", "Agilità felina, artigli, arrampicata."], ["Tortle", "Tortle", "Armatura naturale CA 17, rifugio nel guscio."],
    ["Triton", "Tritone", "Anfibio, controllo di aria e acqua."], ["Yuan-ti", "Yuan-ti", "Resistenza alla magia, immunità al veleno, incantesimi serpentini."]]
    .map(([en, it, d]) => S("Legacy 2014", en, it, d)),
];
export const SPECIE = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const ALIGNMENTS = ["Lawful Good", "Neutral Good", "Chaotic Good", "Lawful Neutral", "Neutral", "Chaotic Neutral", "Lawful Evil", "Neutral Evil", "Chaotic Evil"];
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

export const ENTITY_TYPES = [
  ["npc", "Character / NPC", "Personaggio / PNG"], ["location", "Location", "Luogo"], ["settlement", "Settlement", "Insediamento"],
  ["country", "Country / Realm", "Nazione / Regno"], ["organization", "Organization", "Organizzazione"], ["deity", "Deity", "Divinità"],
  ["religion", "Religion", "Religione"], ["species", "People / Species", "Popolo / Specie"], ["item", "Item / Artifact", "Oggetto / Artefatto"],
  ["event", "Historical event", "Evento storico"], ["myth", "Myth / Legend", "Mito / Leggenda"], ["language", "Language", "Lingua"],
  ["plot", "Plot / Quest", "Trama / Missione"], ["note", "Note", "Nota"],
];
export const CONDITION_KEYS = ["Blinded", "Charmed", "Deafened", "Frightened", "Grappled", "Incapacitated", "Invisible", "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious", "Exhaustion"];
