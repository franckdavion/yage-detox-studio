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

const enCours = new Set(); // phrases confiées au navigateur et pas encore finies
const groupes = new Set(); // de quoi relire, après une pause, ce qui n'a pas été dit
let phrase = null; // celle que l'on entend : { texte, debut }
let silence = 0, enPause = false;

// Lit une liste de phrases à la suite. « surPhrase(i) » est appelé au moment où la phrase i commence vraiment.
// Renvoie une promesse résolue à la fin (ou à l'annulation).
export function speak(texts, { force = false, surPhrase = null } = {}) {
  if (!synth || (!state.voix.active && !force)) return Promise.resolve();
  const parts = (Array.isArray(texts) ? texts : [texts]).filter(Boolean);
  if (!parts.length) return Promise.resolve();
  reveillerSon();
  const seule = !enCours.size; // rien avant elle : elle doit s'entendre tout de suite
  return new Promise((resolve) => {
    let remaining = parts.length;
    const liste = parts.map((t) => {
      const moi = { t, debut: 0, fini: false, finir(ok) {
        if (moi.fini) return;
        moi.fini = true;
        enCours.delete(moi);
        if (ok && moi.debut && !moi.coupe && t.length > 12) {
          const mesure = (performance.now() - moi.debut) / (brut(t) / moi.u.rate);
          if (mesure > 0.4 && mesure < 2.5) debit += (mesure - debit) * 0.3;
        }
        if (!enCours.size) phrase = null;
        if (--remaining === 0) { groupes.delete(groupe); resolve(); }
      } };
      enCours.add(moi);
      return moi;
    });
    const lancer = (voice) => liste.forEach((moi, i) => {
      if (moi.fini || enPause) return;
      const u = new SpeechSynthesisUtterance(moi.t);
      moi.u = u; // gardée en mémoire : sinon certains navigateurs l'oublient et n'annoncent jamais sa fin
      u.lang = voice?.lang || "fr-FR";
      if (voice) u.voice = voice;
      u.rate = allure();
      u.pitch = voice && genreVoix(voice) === "homme" ? 0.95 : 1.02;
      const vrai = (f) => () => { if (!moi.fini && moi.u === u) f(); }; // une tentative abandonnée ne compte plus
      u.onstart = vrai(() => { debloquee = true; moi.debut = performance.now(); phrase = { texte: moi.t, debut: moi.debut }; surPhrase?.(i); });
      u.onpause = vrai(() => { moi.coupe = true; });
      u.onend = vrai(() => moi.finir(true));
      u.onerror = vrai(() => moi.finir(false));
      synth.speak(u);
    });
    const voix = pickVoice(), groupe = () => lancer(voix);
    groupes.add(groupe);
    // Safari (iPhone) avale parfois une phrase donnée juste après une interruption : on lui laisse un instant.
    // La toute première phrase part sans délai, pendant le toucher : sinon l'iPhone la refuse.
    if (IOS && debloquee && performance.now() - coupure < 100) setTimeout(() => lancer(voix), 100);
    else lancer(voix);
    if (!seule) return;
    // Toujours muette ? Deuxième essai avec la voix par défaut de l'appareil, puis on prévient.
    const muette = () => !enPause && liste.every((m) => !m.debut && !m.fini);
    setTimeout(() => {
      if (!muette()) return;
      for (const m of liste) m.u = null;
      synth.cancel();
      setTimeout(() => lancer(null), 100);
      setTimeout(() => {
        if (!muette()) return;
        synth.cancel();
        for (const m of liste) m.finir(false);
        window.dispatchEvent(new Event("voix-muette"));
      }, 2800);
    }, 2500);
  });
}

// --- iPhone et iPad ---
export const IOS = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
let debloquee = false, coupure = -1e9, fond = null;

// Le bouton silencieux coupe le son des pages web, sauf celui d'un lecteur audio. On annonce donc une lecture,
// et un fond inaudible la maintient tant que la voix parle. À appeler pendant un toucher.
export function reveillerSon() {
  try { if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback"; } catch {}
  if (!IOS) return;
  if (!fond) {
    const n = 8000, o = new Uint8Array(44 + n), v = new DataView(o.buffer); // une seconde de silence (WAV mono, 8 bits)
    const mot = (p, t) => [...t].forEach((c, i) => (o[p + i] = c.charCodeAt(0)));
    mot(0, "RIFF"); v.setUint32(4, 36 + n, true); mot(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); mot(36, "data"); v.setUint32(40, n, true);
    o.fill(128, 44);
    fond = new Audio(URL.createObjectURL(new Blob([o], { type: "audio/wav" })));
    fond.loop = true;
    fond.setAttribute("x-webkit-airplay", "deny"); // pendant la recopie d'écran, il ne doit pas prendre la place de l'image
    fond.disableRemotePlayback = true;
  }
  if (fond.paused) fond.play().catch(() => {});
}
// Fin de la séance : on rend le son aux autres apps (musique…)
export function rendreSon() { fond?.pause(); }

export function stopSpeaking() {
  if (!synth) return;
  if (enCours.size || synth.speaking || synth.pending) { synth.cancel(); coupure = performance.now(); }
  for (const m of [...enCours]) m.finir(false);
  enPause = false;
}
// La pause du navigateur laisse parfois la voix muette pour de bon (Safari, Chrome) : on arrête la phrase, et on la relit à la reprise
export function pauseSpeaking() {
  if (!synth || enPause) return;
  enPause = true;
  for (const m of enCours) { m.coupe = true; m.u = null; }
  synth.cancel();
  coupure = performance.now();
}
export function resumeSpeaking() {
  if (!enPause) return;
  enPause = false;
  phrase = null;
  for (const g of [...groupes]) g();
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
