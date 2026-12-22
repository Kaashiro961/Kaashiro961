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
    "Path of the Berserker", null, null, 0, null,
    "Greataxe, 4 Handaxe, Explorer's Pack", 15, 75, "Light/Medium armor, Shields, Simple & Martial weapons",
    "1:Rage, Unarmored Defense, Weapon Mastery;2:Danger Sense, Reckless Attack;3:Subclass, Primal Knowledge;4:ASI;5:Extra Attack, Fast Movement;6:Subclass feature;7:Feral Instinct, Instinctive Pounce;8:ASI;9:Brutal Strike;10:Subclass feature;11:Relentless Rage;12:ASI;13:Improved Brutal Strike;14:Subclass feature;15:Persistent Rage;16:ASI;17:Improved Brutal Strike;18:Indomitable Might;19:Epic Boon;20:Primal Champion"),
  C("bard", "Bard", "Bardo", 8, ["cha"], ["dex", "cha"], 3, "any",
    "College of Lore", "full", "cha", 2, "A",
    "Leather Armor, 2 Dagger, Musical Instrument, Entertainer's Pack", 19, 90, "Light armor, Simple weapons, 3 Musical Instruments",
    "1:Bardic Inspiration, Spellcasting;2:Expertise, Jack of All Trades;3:Subclass;4:ASI;5:Font of Inspiration;6:Subclass feature;7:Countercharm;8:ASI;9:Expertise;10:Magical Secrets;12:ASI;14:Subclass feature;16:ASI;18:Superior Inspiration;19:Epic Boon;20:Words of Creation"),
  C("cleric", "Cleric", "Chierico", 8, ["wis"], ["wis", "cha"], 2, "history,insight,medicine,persuasion,religion",
    "Life Domain", "full", "wis", 3, "A",
    "Chain Shirt, Shield, Mace, Holy Symbol, Priest's Pack", 7, 110, "Light/Medium armor, Shields, Simple weapons",
    "1:Spellcasting, Divine Order;2:Channel Divinity;3:Subclass;4:ASI;5:Sear Undead;6:Subclass feature;7:Blessed Strikes;8:ASI;10:Divine Intervention;12:ASI;14:Improved Blessed Strikes;16:ASI;17:Subclass feature;19:Epic Boon;20:Greater Divine Intervention"),
  C("druid", "Druid", "Druido", 8, ["wis"], ["int", "wis"], 2, "arcana,animal,insight,medicine,nature,perception,religion,survival",
    "Circle of the Land", "full", "wis", 2, "A",
    "Leather Armor, Shield, Sickle, Quarterstaff, Explorer's Pack, Herbalism Kit", 9, 50, "Light armor, Shields, Simple weapons, Herbalism Kit",
    "1:Spellcasting, Druidic, Primal Order;2:Wild Shape, Wild Companion;3:Subclass;4:ASI;5:Wild Resurgence;6:Subclass feature;7:Elemental Fury;8:ASI;10:Subclass feature;12:ASI;14:Subclass feature;15:Improved Elemental Fury;16:ASI;18:Beast Spells;19:Epic Boon;20:Archdruid"),
  C("fighter", "Fighter", "Guerriero", 10, ["str", "dex"], ["str", "con"], 2, "acrobatics,animal,athletics,history,insight,intimidation,persuasion,perception,survival",
    "Champion", null, null, 0, null,
    "Chain Mail, Greatsword, Flail, 8 Javelin, Dungeoneer's Pack", 4, 155, "All armor, Shields, Simple & Martial weapons",
    "1:Fighting Style, Second Wind, Weapon Mastery;2:Action Surge, Tactical Mind;3:Subclass;4:ASI;5:Extra Attack, Tactical Shift;6:ASI;7:Subclass feature;8:ASI;9:Indomitable, Tactical Master;10:Subclass feature;11:Two Extra Attacks;12:ASI;13:Indomitable (2), Studied Attacks;14:ASI;15:Subclass feature;16:ASI;17:Action Surge (2), Indomitable (3);18:Subclass feature;19:Epic Boon;20:Three Extra Attacks"),
  C("monk", "Monk", "Monaco", 8, ["dex", "wis"], ["str", "dex"], 2, "acrobatics,athletics,history,insight,religion,stealth",
    "Warrior of the Open Hand", null, null, 0, null,
    "Spear, 5 Dagger, Artisan's Tools, Explorer's Pack", 11, 50, "Simple weapons, Martial weapons with Light property, 1 Artisan's Tools or Instrument",
    "1:Martial Arts, Unarmored Defense;2:Monk's Focus, Unarmored Movement, Uncanny Metabolism;3:Deflect Attacks, Subclass;4:ASI, Slow Fall;5:Extra Attack, Stunning Strike;6:Empowered Strikes, Subclass feature;7:Evasion;8:ASI;9:Acrobatic Movement;10:Heightened Focus, Self-Restoration;11:Subclass feature;12:ASI;13:Deflect Energy;14:Disciplined Survivor;15:Perfect Focus;16:ASI;17:Subclass feature;18:Superior Defense;19:Epic Boon;20:Body and Mind"),
  C("paladin", "Paladin", "Paladino", 10, ["str", "cha"], ["wis", "cha"], 2, "athletics,insight,intimidation,medicine,persuasion,religion",
    "Oath of Devotion", "half", "cha", 0, "H",
    "Chain Mail, Shield, Longsword, 6 Javelin, Holy Symbol, Priest's Pack", 9, 150, "All armor, Shields, Simple & Martial weapons",
    "1:Lay on Hands, Spellcasting, Weapon Mastery;2:Fighting Style, Paladin's Smite;3:Channel Divinity, Subclass;4:ASI;5:Extra Attack, Faithful Steed;6:Aura of Protection;7:Subclass feature;8:ASI;9:Abjure Foes;10:Aura of Courage;11:Radiant Strikes;12:ASI;14:Restoring Touch;15:Subclass feature;16:ASI;18:Aura Expansion;19:Epic Boon;20:Subclass feature"),
  C("ranger", "Ranger", "Ranger", 10, ["dex", "wis"], ["str", "dex"], 3, "animal,athletics,insight,investigation,nature,perception,stealth,survival",
    "Hunter", "half", "wis", 0, "H",
    "Studded Leather Armor, Scimitar, Shortsword, Longbow, 20 Arrows, Quiver, Explorer's Pack", 7, 150, "Light/Medium armor, Shields, Simple & Martial weapons",
    "1:Spellcasting, Favored Enemy, Weapon Mastery;2:Deft Explorer, Fighting Style;3:Subclass;4:ASI;5:Extra Attack;6:Roving;7:Subclass feature;8:ASI;9:Expertise;10:Tireless;11:Subclass feature;12:ASI;13:Relentless Hunter;14:Nature's Veil;15:Subclass feature;16:ASI;17:Precise Hunter;18:Feral Senses;19:Epic Boon;20:Foe Slayer"),
  C("rogue", "Rogue", "Ladro", 8, ["dex"], ["dex", "int"], 4, "acrobatics,athletics,deception,insight,intimidation,investigation,perception,persuasion,sleight,stealth",
    "Thief", null, null, 0, null,
    "Leather Armor, 2 Dagger, Shortsword, Shortbow, 20 Arrows, Quiver, Thieves' Tools, Burglar's Pack", 8, 100, "Light armor, Simple weapons, Martial weapons with Finesse or Light, Thieves' Tools",
    "1:Expertise, Sneak Attack, Thieves' Cant, Weapon Mastery;2:Cunning Action;3:Subclass, Steady Aim;4:ASI;5:Cunning Strike, Uncanny Dodge;6:Expertise;7:Evasion, Reliable Talent;8:ASI;9:Subclass feature;10:ASI;11:Improved Cunning Strike;12:ASI;13:Subclass feature;14:Devious Strikes;15:Slippery Mind;16:ASI;17:Subclass feature;18:Elusive;19:Epic Boon;20:Stroke of Luck"),
  C("sorcerer", "Sorcerer", "Stregone", 6, ["cha"], ["con", "cha"], 2, "arcana,deception,insight,intimidation,persuasion,religion",
    "Draconic Sorcery", "full", "cha", 4, "S",
    "Spear, 2 Dagger, Arcane Focus, Dungeoneer's Pack", 28, 50, "Simple weapons",
    "1:Spellcasting, Innate Sorcery;2:Font of Magic, Metamagic;3:Subclass;4:ASI;5:Sorcerous Restoration;6:Subclass feature;7:Sorcery Incarnate;8:ASI;10:Metamagic;12:ASI;14:Subclass feature;16:ASI;17:Metamagic;18:Subclass feature;19:Epic Boon;20:Arcane Apotheosis"),
  C("warlock", "Warlock", "Warlock", 8, ["cha"], ["wis", "cha"], 2, "arcana,deception,history,intimidation,investigation,nature,religion",
    "Fiend Patron", "pact", "cha", 2, "W",
    "Leather Armor, Sickle, 2 Dagger, Arcane Focus, Book, Scholar's Pack", 15, 100, "Light armor, Simple weapons",
    "1:Eldritch Invocations, Pact Magic;2:Magical Cunning;3:Subclass;4:ASI;6:Subclass feature;8:ASI;9:Contact Patron;10:Subclass feature;11:Mystic Arcanum (6);12:ASI;13:Mystic Arcanum (7);14:Subclass feature;15:Mystic Arcanum (8);16:ASI;17:Mystic Arcanum (9);19:Epic Boon;20:Eldritch Master"),
  C("wizard", "Wizard", "Mago", 6, ["int"], ["int", "wis"], 2, "arcana,history,insight,investigation,medicine,nature,religion",
    "Evoker", "full", "int", 3, "Z",
    "2 Dagger, Quarterstaff, Robe, Spellbook, Scholar's Pack", 5, 55, "Simple weapons",
    "1:Spellcasting, Ritual Adept, Arcane Recovery;2:Scholar;3:Subclass;4:ASI;5:Memorize Spell;6:Subclass feature;8:ASI;10:Subclass feature;12:ASI;14:Subclass feature;16:ASI;18:Spell Mastery;19:Epic Boon;20:Signature Spells"),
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
export const BACKGROUNDS = [{"id": "acolyte", "n": ["Acolyte", "Accolito"], "abil": ["int", "wis", "cha"], "feat": "Magic Initiate", "skills": ["insight", "religion"], "tool": "Calligrapher's Supplies", "equip": "Calligrapher's Supplies, Book, Holy Symbol, 10 Parchment, Robe", "gold": 8}, {"id": "criminal", "n": ["Criminal", "Criminale"], "abil": ["dex", "con", "int"], "feat": "Alert", "skills": ["sleight", "stealth"], "tool": "Thieves' Tools", "equip": "2 Dagger, Thieves' Tools, Crowbar, 2 Pouch, Traveler's Clothes", "gold": 16}, {"id": "sage", "n": ["Sage", "Sapiente"], "abil": ["con", "int", "wis"], "feat": "Magic Initiate", "skills": ["arcana", "history"], "tool": "Calligrapher's Supplies", "equip": "Quarterstaff, Calligrapher's Supplies, Book, 8 Parchment, Robe", "gold": 8}, {"id": "soldier", "n": ["Soldier", "Soldato"], "abil": ["str", "dex", "con"], "feat": "Savage Attacker", "skills": ["athletics", "intimidation"], "tool": "Gaming Set", "equip": "Spear, Shortbow, 20 Arrows, Gaming Set, Healer's Kit, Quiver, Traveler's Clothes", "gold": 14}];
// The other 5E backgrounds (standard ability options, skills, tool and origin feat; descriptions in our own words).
BACKGROUNDS.push(
  { id: "artisan", n: ["Artisan", "Artigiano"], abil: ["str", "dex", "int"], feat: "Crafter", skills: ["investigation", "persuasion"], tool: "Artisan's Tools", equip: "Artisan's Tools, 2 Pouch, Traveler's Clothes", gold: 32 },
  { id: "charlatan", n: ["Charlatan", "Ciarlatano"], abil: ["dex", "con", "cha"], feat: "Skilled", skills: ["deception", "sleight"], tool: "Forgery Kit", equip: "Forgery Kit, Costume, Fine Clothes", gold: 15 },
  { id: "entertainer", n: ["Entertainer", "Intrattenitore"], abil: ["str", "dex", "cha"], feat: "Musician", skills: ["acrobatics", "performance"], tool: "Musical Instrument", equip: "Musical Instrument, 2 Costume, Mirror, Perfume, Traveler's Clothes", gold: 11 },
  { id: "farmer", n: ["Farmer", "Contadino"], abil: ["str", "con", "wis"], feat: "Tough", skills: ["animal", "nature"], tool: "Carpenter's Tools", equip: "Sickle, Carpenter's Tools, Healer's Kit, Iron Pot, Shovel, Traveler's Clothes", gold: 30 },
  { id: "guard", n: ["Guard", "Guardia"], abil: ["str", "int", "wis"], feat: "Alert", skills: ["athletics", "perception"], tool: "Gaming Set", equip: "Spear, Light Crossbow, 20 Bolts, Gaming Set, Hooded Lantern, Manacles, Quiver, Traveler's Clothes", gold: 12 },
  { id: "guide", n: ["Guide", "Guida"], abil: ["dex", "con", "wis"], feat: "Magic Initiate", skills: ["stealth", "survival"], tool: "Cartographer's Tools", equip: "Shortbow, 20 Arrows, Cartographer's Tools, Bedroll, Quiver, Tent, Traveler's Clothes", gold: 3 },
  { id: "merchant", n: ["Merchant", "Mercante"], abil: ["con", "int", "cha"], feat: "Lucky", skills: ["animal", "persuasion"], tool: "Navigator's Tools", equip: "Navigator's Tools, 2 Pouch, Traveler's Clothes", gold: 22 },
  { id: "noble", n: ["Noble", "Nobile"], abil: ["str", "int", "cha"], feat: "Skilled", skills: ["history", "persuasion"], tool: "Gaming Set", equip: "Gaming Set, Fine Clothes, Perfume", gold: 29 },
  { id: "sailor", n: ["Sailor", "Marinaio"], abil: ["str", "dex", "wis"], feat: "Tavern Brawler", skills: ["acrobatics", "perception"], tool: "Navigator's Tools", equip: "Dagger, Navigator's Tools, Rope, Traveler's Clothes", gold: 20 },
  { id: "scribe", n: ["Scribe", "Scrivano"], abil: ["dex", "int", "wis"], feat: "Skilled", skills: ["investigation", "perception"], tool: "Calligrapher's Supplies", equip: "Calligrapher's Supplies, Fine Clothes, Lamp, 3 Oil, 12 Parchment", gold: 23 },
  { id: "wayfarer", n: ["Wayfarer", "Viandante"], abil: ["dex", "wis", "cha"], feat: "Lucky", skills: ["insight", "stealth"], tool: "Thieves' Tools", equip: "2 Dagger, Thieves' Tools, Gaming Set, Bedroll, 2 Pouch, Traveler's Clothes", gold: 16 },
);
export const BACKGROUND = Object.fromEntries(BACKGROUNDS.map((b) => [b.id, b]));

const S = (group, en, it, desc, lin, extra = {}) => ({ id: en, group, n: [en, it], desc, lin: lin ? lin.split(",") : [], size: "M", speed: 9, ...extra });
export const SPECIES_GROUPS = ["Common"];
export const SPECIES = [{"id": "Dragonborn", "group": "Common", "n": ["Dragonborn", "Dragonide"], "desc": "Ascendenza Draconica, Soffio (1d10, scala con il livello), Resistenza al tipo di danno dell'ascendenza, Scurovisione 18 m, Volo Draconico dal 5° livello.", "lin": ["Black", "Blue", "Brass", "Bronze", "Copper", "Gold", "Green", "Red", "Silver", "White"], "size": "M", "speed": 9}, {"id": "Dwarf", "group": "Common", "n": ["Dwarf", "Nano"], "desc": "Scurovisione 36 m, Resilienza Nanica (veleno), Robustezza Nanica (+1 PF per livello), Esperto di Pietre (Percezione Tellurica).", "lin": [], "size": "M", "speed": 9}, {"id": "Elf", "group": "Common", "n": ["Elf", "Elfo"], "desc": "Scurovisione 18 m, Lignaggio Elfico con incantesimi, Retaggio Fatato, Sensi Acuti (una competenza), Trance.", "lin": ["Drow", "High Elf", "Wood Elf"], "size": "M", "speed": 9}, {"id": "Gnome", "group": "Common", "n": ["Gnome", "Gnomo"], "desc": "Scurovisione 18 m, Astuzia Gnomesca (vantaggio ai TS su Int, Sag, Car), Lignaggio Gnomesco.", "lin": ["Forest Gnome", "Rock Gnome"], "size": "S", "speed": 9}, {"id": "Goliath", "group": "Common", "n": ["Goliath", "Goliath"], "desc": "Ascendenza Gigante (un dono soprannaturale), Forma Grande dal 5° livello, Corporatura Possente, velocità 10,5 m.", "lin": ["Cloud", "Fire", "Frost", "Hill", "Stone", "Storm"], "size": "M", "speed": 10.5}, {"id": "Halfling", "group": "Common", "n": ["Halfling", "Halfling"], "desc": "Coraggioso, Agilità Halfling, Fortuna (ritira gli 1 naturali), Furtività Innata.", "lin": [], "size": "S", "speed": 9}, {"id": "Human", "group": "Common", "n": ["Human", "Umano"], "desc": "Intraprendente (Ispirazione Eroica dopo ogni riposo lungo), Abile (una competenza a scelta), Versatile (un talento d'origine a scelta).", "lin": [], "size": "M/S", "speed": 9}, {"id": "Orc", "group": "Common", "n": ["Orc", "Orco"], "desc": "Scatto Adrenalinico (Scatto come azione bonus + PF temporanei), Scurovisione 36 m, Tenacia Implacabile.", "lin": [], "size": "M", "speed": 9}, {"id": "Tiefling", "group": "Common", "n": ["Tiefling", "Tiefling"], "desc": "Scurovisione 18 m, Retaggio Immondo (resistenza e incantesimi), Presenza Ultraterrena (Taumaturgia).", "lin": ["Abyssal", "Chthonic", "Infernal"], "size": "M/S", "speed": 9}];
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
