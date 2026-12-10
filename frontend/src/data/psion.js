// Psionic class registry. The content itself is private: it is loaded from the server only for the
// owner account and for the campaigns the owner runs (see lib/privatePack.js). Empty for everyone else.
export const PSI_DICE = [];
export const DISC_LEVELS = [];
export const DISCIPLINES = [];
export const PSI_BASE = [];
export const PSI_SUBCLASS = {};
export const PSION_SPELLS = new Set();
export const PSION_NEW_SPELLS = [];
export const ORGANIC = [];
export const ORGANIC_SUB = [];
export const psiDice = (lvl) => { const r = [...PSI_DICE].reverse().find((x) => lvl >= x[0]); return r ? { n: r[1], die: r[2] } : { n: 0, die: 4 }; };
export const disciplineCount = (lvl) => (lvl < 2 || !DISC_LEVELS.length ? 0 : 2 + DISC_LEVELS.filter((l) => lvl >= l).length);
