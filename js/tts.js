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

// Lit une liste de phrases à la suite. Renvoie une promesse résolue à la fin (ou à l'annulation).
export function speak(texts, { force = false } = {}) {
  if (!synth || (!state.voix.active && !force)) return Promise.resolve();
  const parts = (Array.isArray(texts) ? texts : [texts]).filter(Boolean);
  if (!parts.length) return Promise.resolve();
  const voice = pickVoice();
  return new Promise((resolve) => {
    let remaining = parts.length;
    parts.forEach((t) => {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = voice?.lang || "fr-FR";
      if (voice) u.voice = voice;
      // La vitesse de lecture du lecteur module aussi la voix, dans des limites naturelles
      const tempo = Math.min(1.25, Math.max(0.85, state.vitesseLecture || 1));
      u.rate = state.voix.vitesse * tempo;
      u.pitch = voice && genreVoix(voice) === "homme" ? 0.95 : 1.02;
      const done = () => { if (--remaining === 0) resolve(); };
      u.onend = done;
      u.onerror = done;
      synth.speak(u);
    });
  });
}

export function stopSpeaking() {
  synth?.cancel();
}
export function pauseSpeaking() {
  synth?.pause();
}
export function resumeSpeaking() {
  synth?.resume();
}
export function isSpeaking() {
  return !!synth?.speaking;
}
