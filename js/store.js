// État persistant (localStorage) : profil, séance perso, livres importés, réglages.
import { POSTURES, PROGRAMMES, LIVRE } from "./data/yin-yoga.js";
import { LIVRE_CHAISE, POSTURES_CHAISE, PROGRAMMES_CHAISE } from "./data/chaise.js";
import { LIVRE_YEUX, POSTURES_YEUX, PROGRAMMES_YEUX } from "./data/yeux.js";
import { LIVRE_ETIREMENTS, POSTURES_ETIREMENTS, PROGRAMMES_ETIREMENTS } from "./data/etirements.js";
import { LIVRE_PILATES, POSTURES_PILATES, PROGRAMMES_PILATES } from "./data/pilates.js";

const KEY = "yds.state.v1";
const defaults = {
  contraintes: [],          // ids de CONTRAINTES
  maSeance: [],             // [{ id, duree }]
  livres: [],               // livres importés : { id, titre, style, mode, postures[] }
  voix: { active: true, vitesse: 0.92, voiceURI: "" },
  souffle: { inspire: 4, expire: 6 },
  ia: { cle: "", modele: "claude-sonnet-5-5" },
  lecteurVisuel: "personnage", // "personnage" | "photo"
  avatar: "femme",           // "femme" | "homme" (personnage du lecteur)
  muscles: true,            // colorer les muscles étirés ou au travail sur le coach
  vitesseLecture: 1,        // 0.75 | 1 | 1.25 | 1.5 (tempo du lecteur)
  surMesure: { objectif: "dos", niveau: "debutant", minutes: 15 }, // derniers choix du générateur
  seancesPerso: [],         // séances enregistrées : { id, nom, postures: [{ id, duree }], creeLe, modifieLe }
  edition: null,            // séance en cours de modification dans le créateur : { id, nom }
};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : structuredClone(defaults);
  } catch {
    return structuredClone(defaults);
  }
}

export const state = load();

// Version 24 : la voix suit le coach. Une ancienne voix masculine enregistrée repasse une seule fois en « Automatique ».
if (!state.voix.suitCoach) {
  if (/thomas|nicolas|jacques|daniel|eddy|reed|rocko|grandpa|\bpaul\b|claude|henri/i.test(state.voix.voiceURI || "")) state.voix.voiceURI = "";
  state.voix.suitCoach = true;
}

// Version 33 : voix enregistrées. Une voix d'appareil choisie auparavant repasse une seule fois en « Automatique ».
if (!state.voix.studio) {
  state.voix.voiceURI = "";
  state.voix.studio = true;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("Sauvegarde impossible", e);
  }
}

// --- Sauvegarde / restauration (fichier JSON). La clé API n'est jamais exportée. ---
export function exportData() {
  const { livres, seancesPerso, maSeance, contraintes } = state;
  return { type: "yoga-detox-studio", livres, seancesPerso, maSeance, contraintes };
}
export function isBackup(d) {
  return d?.type === "yoga-detox-studio" || (Array.isArray(d?.livres) && !d.postures);
}
// Fusionne sans rien écraser : seuls les livres et séances absents de cet appareil sont ajoutés
export function restoreData(d) {
  if (!isBackup(d)) throw new Error("Ce fichier n'est pas une sauvegarde");
  const ajout = (cle, valide) => {
    const connus = new Set(state[cle].map((x) => x.id));
    const nouveaux = (Array.isArray(d[cle]) ? d[cle] : []).filter((x) => x?.id && valide(x) && !connus.has(x.id));
    state[cle].push(...nouveaux);
    return nouveaux.length;
  };
  const livres = ajout("livres", (b) => Array.isArray(b.postures));
  const seances = ajout("seancesPerso", (s) => Array.isArray(s.postures));
  if (!state.maSeance.length && Array.isArray(d.maSeance)) state.maSeance = d.maSeance;
  if (!state.contraintes.length && Array.isArray(d.contraintes)) state.contraintes = d.contraintes;
  save();
  return { livres, seances };
}

// --- Bibliothèque unifiée (livre de base + livres importés) ---
const baseBook = { ...LIVRE, mode: "statique", postures: POSTURES };
const chaiseBook = { ...LIVRE_CHAISE, postures: POSTURES_CHAISE };
const yeuxBook = { ...LIVRE_YEUX, postures: POSTURES_YEUX };
const etirementsBook = { ...LIVRE_ETIREMENTS, postures: POSTURES_ETIREMENTS };
const pilatesBook = { ...LIVRE_PILATES, postures: POSTURES_PILATES };
// Livres intégrés à l'application (non supprimables) + livres importés
export const BUILTIN_BOOKS = [baseBook, chaiseBook, yeuxBook, etirementsBook, pilatesBook];

export function books() {
  return [...BUILTIN_BOOKS, ...state.livres];
}

export function allPostures() {
  return books().flatMap((b) =>
    b.postures.map((p) => ({ ...p, livre: b.id, style: b.style, mode: p.mode || b.mode || "statique" }))
  );
}

export function getPosture(id) {
  return allPostures().find((p) => p.id === id);
}

export function allProgrammes() {
  const imported = state.livres.flatMap((b) => b.programmes || []);
  return [...PROGRAMMES, ...PROGRAMMES_CHAISE, ...PROGRAMMES_YEUX, ...PROGRAMMES_ETIREMENTS, ...PROGRAMMES_PILATES, ...imported];
}

// --- Profil d'adaptabilité ---
export function hasContrainte(id) {
  return state.contraintes.includes(id);
}
export function toggleContrainte(id) {
  const i = state.contraintes.indexOf(id);
  if (i >= 0) state.contraintes.splice(i, 1);
  else state.contraintes.push(id);
  save();
}
// Contraintes du profil pour lesquelles la posture est déconseillée
export function warningsFor(p) {
  return (p.eviter || []).filter((c) => state.contraintes.includes(c));
}
// Conseils d'adaptation correspondant au profil
export function matchedAdaptations(p) {
  return Object.entries(p.adaptations || {}).filter(([c]) => state.contraintes.includes(c));
}

// --- Mes séances enregistrées (persistées dans localStorage avec le reste de l'état) ---
export function savedSeances() {
  return state.seancesPerso;
}
export function getSeance(id) {
  return state.seancesPerso.find((s) => s.id === id);
}
// Enregistre la séance du créateur. Avec un id existant : mise à jour ; sinon : nouvelle séance.
export function saveSeance(nom, id = null) {
  const now = Date.now();
  const postures = state.maSeance.map((s) => ({ id: s.id, duree: s.duree }));
  const existing = id && getSeance(id);
  if (existing) {
    Object.assign(existing, { nom, postures, modifieLe: now });
    save();
    return existing;
  }
  const seance = { id: "s" + now.toString(36), nom, postures, creeLe: now, modifieLe: now };
  state.seancesPerso.unshift(seance);
  save();
  return seance;
}
export function deleteSeance(id) {
  state.seancesPerso = state.seancesPerso.filter((s) => s.id !== id);
  if (state.edition?.id === id) state.edition = null;
  save();
}
export function duplicateSeance(id) {
  const s = getSeance(id);
  if (!s) return null;
  const now = Date.now();
  const copy = { ...structuredClone(s), id: "s" + now.toString(36), nom: `${s.nom} (copie)`, creeLe: now, modifieLe: now };
  state.seancesPerso.splice(state.seancesPerso.indexOf(s) + 1, 0, copy);
  save();
  return copy;
}
// Charge une séance enregistrée dans le créateur pour la modifier
export function editSeance(id) {
  const s = getSeance(id);
  if (!s) return;
  state.maSeance = s.postures.map((p) => ({ ...p }));
  state.edition = { id: s.id, nom: s.nom };
  save();
}
// Postures d'une séance enregistrée (celles d'un livre supprimé sont ignorées)
export function seanceEntries(s) {
  return s.postures.map((x) => ({ posture: getPosture(x.id), duree: x.duree })).filter((e) => e.posture);
}

// --- Ma séance (créateur) ---
export function inSeance(id) {
  return state.maSeance.some((s) => s.id === id);
}
export function toggleSeance(id) {
  const i = state.maSeance.findIndex((s) => s.id === id);
  if (i >= 0) state.maSeance.splice(i, 1);
  else {
    const p = getPosture(id);
    state.maSeance.push({ id, duree: p?.duree || 180 });
  }
  save();
  return i < 0;
}
