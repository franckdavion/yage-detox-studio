// Guidage vocal — Web Speech API (synthèse vocale native du navigateur, en français)
import { state } from "./store.js";

const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
let voices = [];

function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith("fr"));
}
if (synth) {
  synth.resume(); // une pause laissée par une visite précédente rendrait la voix muette
  synth.cancel();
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

export const IOS = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

// Les phrases sont confiées au navigateur une par une, jamais en file : sur iPhone, une phrase coupée par le système
// n'annonce pas sa fin, et toutes les suivantes resteraient muettes. Chacune est surveillée, relancée une fois, puis passée.
const file = [];
let courante = null, enPause = false, coupure = -1e9, debloquee = false, secours = false;
const journal = []; // derniers évènements, pour comprendre une panne sur un appareil donné
const noter = (quoi) => { journal.push(`${(performance.now() / 1000).toFixed(1)} ${quoi}`); if (journal.length > 60) journal.shift(); };
export const journalVoix = () => [`${navigator.userAgent}`, `voix : ${pickVoice()?.name || "par défaut"}${secours ? " (secours)" : ""}`, ...journal].join("\n");

// Lit une liste de phrases à la suite. « surPhrase(i) » est appelé au moment où la phrase i commence vraiment.
// Renvoie une promesse résolue à la fin (ou à l'annulation).
export function speak(texts, { force = false, surPhrase = null } = {}) {
  if (!synth || (!state.voix.active && !force)) return Promise.resolve();
  const parts = (Array.isArray(texts) ? texts : [texts]).filter(Boolean);
  if (!parts.length) return Promise.resolve();
  return new Promise((resolve) => {
    parts.forEach((t, i) => file.push({ t, essais: 0, debut: 0, surDebut: () => surPhrase?.(i), fin: i === parts.length - 1 ? resolve : null }));
    if (!courante) suivante();
  });
}

function suivante() {
  if (courante || enPause || !file.length) return;
  courante = file.shift();
  dire(courante);
}
function terminer(p) {
  clearTimeout(p.garde);
  p.u = null;
  if (courante === p) courante = null;
  p.fin?.();
}

function dire(p) {
  const u = new SpeechSynthesisUtterance(p.t), voix = secours ? null : pickVoice();
  p.u = u; // gardée en mémoire : sinon certains navigateurs l'oublient et n'annoncent jamais sa fin
  p.debut = 0;
  u.lang = voix?.lang || "fr-FR";
  if (voix) u.voice = voix;
  u.rate = allure();
  u.pitch = voix && genreVoix(voix) === "homme" ? 0.95 : 1.02;
  const vrai = (f) => (e) => { if (p.u === u) f(e); }; // une tentative abandonnée ne compte plus
  const commence = vrai(() => {
    if (p.debut) return;
    p.debut = performance.now();
    debloquee = true;
    noter(`début « ${p.t.slice(0, 28)} »`);
    if (!p.annoncee) { p.annoncee = true; p.surDebut(); }
    garder(p, dureeParole(p.t) * 1.5 + 2500); // au-delà, elle a été coupée sans prévenir
    let vide = 0;
    p.ronde = setInterval(() => { // silence alors que la fin n'a pas été annoncée
      if (p.u !== u) return clearInterval(p.ronde);
      vide = synth.speaking || synth.pending ? 0 : vide + 1;
      if (vide >= 3) { clearInterval(p.ronde); noter("tue sans prévenir"); rattraper(p); }
    }, 300);
  });
  u.onstart = u.onboundary = commence;
  u.onend = vrai(() => {
    const d = performance.now() - p.debut;
    noter(`fin ${p.debut ? Math.round(d) : "sans début"}`);
    if (p.debut && p.t.length > 12) { const mesure = d / (brut(p.t) / u.rate); if (mesure > 0.4 && mesure < 2.5) debit += (mesure - debit) * 0.3; }
    terminer(p);
    suivante();
  });
  u.onerror = vrai((e) => { noter(`erreur ${e?.error || "?"}`); rattraper(p); });
  garder(p, 3500);
  // Safari avale parfois une phrase donnée juste après une interruption : on lui laisse un instant.
  // La toute première part sans délai, pendant le toucher : sinon l'iPhone la refuse.
  const partir = vrai(() => synth.speak(u));
  if (IOS && debloquee && performance.now() - coupure < 150) setTimeout(partir, 150);
  else partir();
}

function garder(p, ms) {
  clearTimeout(p.garde);
  p.garde = setTimeout(() => { if (courante === p && !enPause) { noter(`bloquée (parle ${+synth.speaking}, attend ${+synth.pending}, pause ${+synth.paused})`); rattraper(p); } }, ms);
}

// Phrase bloquée ou refusée : on libère la voix et on la redit une fois ; jamais partie, on essaie la voix par défaut de l'appareil
function rattraper(p) {
  clearTimeout(p.garde);
  const entendue = p.debut && performance.now() - p.debut > dureeParole(p.t) * 0.8;
  if (!p.debut && !debloquee) secours = true;
  p.u = null;
  synth.cancel();
  coupure = performance.now();
  if (p.essais++ < 1 && !entendue) { setTimeout(() => { if (courante === p && !enPause) dire(p); }, 200); return; }
  if (!p.annoncee) {
    secours = false;
    const reste = [p, ...file.splice(0)];
    courante = null;
    reste.forEach((q) => q.fin?.()); // l'appareil ne parle pas : les consignes continuent à l'écran
    if (!debloquee) window.dispatchEvent(new Event("voix-muette"));
    return;
  }
  terminer(p);
  setTimeout(suivante, 200);
}

export function stopSpeaking() {
  if (!synth) return;
  if (courante || synth.speaking || synth.pending) {
    const tout = [courante, ...file.splice(0)].filter(Boolean);
    courante = null;
    for (const p of tout) { p.u = null; clearTimeout(p.garde); }
    synth.cancel();
    coupure = performance.now();
    for (const p of tout) p.fin?.();
  }
  enPause = false;
}
// La pause du navigateur laisse parfois la voix muette pour de bon (Safari, Chrome) : on arrête la phrase, et on la relit à la reprise
export function pauseSpeaking() {
  if (!synth || enPause) return;
  enPause = true;
  if (courante) { clearTimeout(courante.garde); courante.u = null; }
  synth.cancel();
  coupure = performance.now();
}
export function resumeSpeaking() {
  if (!enPause) return;
  enPause = false;
  if (courante) dire(courante); else suivante();
}
export const isSpeaking = () => !!courante || file.length > 0;
// Temps de parole restant pour la phrase en cours (ms)
export function resteParole() {
  return courante?.debut ? Math.max(150, dureeParole(courante.t) - (performance.now() - courante.debut)) : 0;
}
