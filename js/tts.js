// Guidage vocal — Web Speech API (synthèse vocale native du navigateur, en français)
import { state } from "./store.js";

const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
let voices = [];

function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith("fr"));
}
if (synth) {
  loadVoices();
  synth.addEventListener?.("voiceschanged", loadVoices);
}

export const ttsSupported = !!synth;

export function frenchVoices() {
  loadVoices();
  return voices;
}

// Les navigateurs n'indiquent pas si une voix est féminine ou masculine : on la reconnaît à son prénom
// (Apple, Google, Microsoft, Android).
const FEMININES = /am[eé]lie|audrey|aur[eé]lie|marie|virginie|chantal|c[eé]line|denise|[eé]lo[iï]se|vivienne|hortense|julie|caroline|sylvie|brigitte|jacqueline|yvette|coralie|jos[eé]phine|ariane|charline|l[eé]a|c[eé]leste|juliette|flo\b|sandy|shelley|grandma|grand-m[eè]re|google fran[cç]ais|femme|f[eé]minin|\bfemale|fr-x-(fra|frc|vlf|caa|cac)/i;
const MASCULINES = /thomas|nicolas|jacques|daniel|eddy|reed|rocko|grandpa|grand-p[eè]re|\bpaul\b|claude|henri|r[eé]my|antoine|\bjean\b|thierry|fabrice|g[eé]rard|alain|j[eé]r[oô]me|maurice|yves|lucien|guillaume|homme|masculin|\bmale|fr-x-(frb|frd|cab|cad)/i;
export function genreVoix(v) {
  const t = `${v.name} ${v.voiceURI}`;
  return FEMININES.test(t) ? "femme" : MASCULINES.test(t) ? "homme" : "";
}

// Voix « Automatique » : celle du coach affiché (féminine pour la coach, masculine pour le coach), la plus naturelle d'abord
function voixAuto() {
  const genre = state.avatar === "homme" ? "homme" : "femme";
  const note = (v) => {
    const g = genreVoix(v), t = `${v.name} ${v.voiceURI}`;
    return (g === genre ? 100 : g ? 0 : 50)                                             // le genre passe avant tout
      + (/natural|neural|premium|enhanced|amélioré/i.test(t) ? 20 : 0)
      + (/^fr[-_]fr/i.test(v.lang) ? 8 : 0)
      - (/eloquence|\b(flo|sandy|shelley|eddy|reed|rocko)\b|grandma|grandpa|grand-(m|p)[eè]re/i.test(t) ? 15 : 0) // voix robotiques d'Apple
      - (/grandma|grandpa|grand-(m|p)[eè]re/i.test(t) ? 5 : 0)
      - (!v.localService && navigator.onLine === false ? 200 : 0);                      // sans connexion, seulement les voix de l'appareil
  };
  return frenchVoices().map((v) => [note(v), v]).sort((a, b) => b[0] - a[0])[0]?.[1] || null;
}

export function pickVoice() {
  const choisie = state.voix.voiceURI && frenchVoices().find((x) => x.voiceURI === state.voix.voiceURI);
  return choisie || voixAuto();
}

// Durée probable d'une phrase (ms) : ajustée au fil des phrases réellement entendues, car chaque voix a son débit
let debit = 1;
const brut = (t) => 250 + t.length * 58 + (t.match(/[.,;:…!?]/g)?.length || 0) * 190;
const allure = () => state.voix.vitesse * Math.min(1.25, Math.max(0.85, state.vitesseLecture || 1)); // la vitesse du lecteur module la voix, dans des limites naturelles
export const dureeParole = (t) => (brut(t) / allure()) * debit;

const enCours = new Set(); // phrases confiées au navigateur et pas encore finies
let phrase = null; // celle que l'on entend : { texte, debut }
let silence = 0, enPause = false;

// Lit une liste de phrases à la suite. « surPhrase(i) » est appelé au moment où la phrase i commence vraiment.
// Renvoie une promesse résolue à la fin (ou à l'annulation).
export function speak(texts, { force = false, surPhrase = null } = {}) {
  if (!synth || (!state.voix.active && !force)) return Promise.resolve();
  const parts = (Array.isArray(texts) ? texts : [texts]).filter(Boolean);
  if (!parts.length) return Promise.resolve();
  const voice = pickVoice();
  return new Promise((resolve) => {
    let remaining = parts.length;
    parts.forEach((t, i) => {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = voice?.lang || "fr-FR";
      if (voice) u.voice = voice;
      u.rate = allure();
      u.pitch = voice && genreVoix(voice) === "homme" ? 0.95 : 1.02;
      let fini = false;
      const moi = { debut: 0 };
      u.onstart = () => { if (fini) return; moi.debut = performance.now(); phrase = { texte: t, debut: moi.debut }; surPhrase?.(i); };
      u.onpause = () => { moi.coupe = true; };
      moi.finir = (ok) => {
        if (fini) return;
        fini = true;
        enCours.delete(moi);
        if (ok && moi.debut && !moi.coupe && t.length > 12) {
          const mesure = (performance.now() - moi.debut) / (brut(t) / u.rate);
          if (mesure > 0.4 && mesure < 2.5) debit += (mesure - debit) * 0.3;
        }
        if (!enCours.size) phrase = null;
        if (--remaining === 0) resolve();
      };
      u.onend = () => moi.finir(true);
      u.onerror = () => moi.finir(false);
      moi.u = u; // gardée en mémoire : sinon certains navigateurs l'oublient et n'annoncent jamais sa fin
      enCours.add(moi);
      synth.speak(u);
    });
  });
}

export function stopSpeaking() {
  synth?.cancel();
  for (const m of [...enCours]) m.finir(false);
  enPause = false;
}
export function pauseSpeaking() {
  enPause = true;
  for (const m of enCours) m.coupe = true;
  synth?.pause();
}
export function resumeSpeaking() {
  enPause = false;
  synth?.resume();
}
export function isSpeaking() {
  if (!enCours.size) return false;
  // Garde-fou : la voix s'est tue sans le dire (retour d'une autre app, appel…)
  if (enPause || synth.speaking || synth.pending) silence = 0;
  else if (!silence) silence = performance.now();
  else if (performance.now() - silence > 2500) { silence = 0; for (const m of [...enCours]) m.finir(false); }
  return enCours.size > 0;
}
// Temps de parole restant pour la phrase en cours (ms)
export function resteParole() {
  return phrase && isSpeaking() ? Math.max(150, dureeParole(phrase.texte) - (performance.now() - phrase.debut)) : 0;
}
