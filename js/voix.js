// Voix enregistrées : un paquet par posture et par voix (assets/voix/<voix>/<posture>.voix), lu par un seul lecteur audio.
// Un lecteur audio s'entend partout de la même façon, même sur un iPhone en mode silencieux, là où la voix du navigateur se coupe.
import { state } from "./store.js";

const CHEMIN = "assets/voix/";
const paquets = new Map(); // "femme/papillon" → { pret: Promise, phrases: Map(texte → { blob, ms }) | null }
const MAX = 8;             // paquets gardés en mémoire
let enChargement = 0;

// La voix suit le coach, sauf choix dans le profil ; "" quand une voix de l'appareil est choisie
export function voixChoisie() {
  const v = state.voix.voiceURI;
  return !v ? (state.avatar === "homme" ? "homme" : "femme") : v === "rec:femme" || v === "rec:homme" ? v.slice(4) : "";
}

// Charge les phrases d'une posture (ou "commun"), sans attendre
export function preparer(...ids) {
  const voix = voixChoisie();
  if (!voix) return Promise.resolve();
  return Promise.all(["commun", ...ids].map((id) => {
    const cle = `${voix}/${id}`, deja = paquets.get(cle);
    if (deja) { paquets.delete(cle); paquets.set(cle, deja); return deja.pret; } // le plus récent en dernier
    const p = { phrases: null };
    enChargement++;
    p.pret = fetch(`${CHEMIN}${cle}.voix`).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.arrayBuffer();
    }).then((b) => {
      const n = new DataView(b).getUint32(0, true), entete = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
      p.phrases = new Map(Object.entries(entete).map(([t, [debut, taille, ms]]) => [t, { blob: new Blob([new Uint8Array(b, 4 + n + debut, taille)], { type: "audio/mp4" }), ms }]));
    }).catch(() => { paquets.delete(cle); }).finally(() => { enChargement--; }); // absent ou hors ligne : la voix de l'appareil prendra le relais
    paquets.set(cle, p);
    for (const k of [...paquets.keys()]) if (paquets.size > MAX && !k.endsWith("/commun") && k !== cle) paquets.delete(k);
    return p.pret;
  }));
}

export function phraseEnregistree(texte) {
  const voix = voixChoisie();
  if (!voix) return null;
  for (const [cle, p] of paquets) if (cle.startsWith(voix + "/")) { const s = p.phrases?.get(texte); if (s) return s; }
  return null;
}
// Attend les paquets demandés, sans dépasser « max » ms
export const paquetsPrets = (max = 5000) => enChargement && voixChoisie() ? Promise.race([Promise.all([...paquets.values()].map((p) => p.pret)), new Promise((r) => setTimeout(r, max))]) : null;

// --- Lecteur audio unique : débloqué une fois par un toucher, il peut ensuite enchaîner les phrases ---
let lecteur = null, url = "", debloque = false;
const SILENCE = "data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
function leLecteur() {
  if (!lecteur) { lecteur = new Audio(); lecteur.preload = "auto"; lecteur.setAttribute("playsinline", ""); }
  return lecteur;
}
// À appeler pendant un toucher
export function debloquerLecteur() {
  if (debloque || !voixChoisie()) return;
  const a = leLecteur();
  if (!a.paused) return;
  a.src = SILENCE;
  a.play().then(() => { debloque = true; }, () => {});
}
export function jouer(son, allure, { debut, fin, erreur }) {
  const a = leLecteur(), ancienne = url;
  url = URL.createObjectURL(son.blob);
  a.onplaying = a.onended = a.onerror = a.onpause = null;
  a.src = url;
  if (ancienne) URL.revokeObjectURL(ancienne);
  a.preservesPitch = a.webkitPreservesPitch = true;
  a.defaultPlaybackRate = a.playbackRate = allure;
  a.onplaying = debut;
  a.onended = fin;
  a.onerror = () => erreur("fichier");
  a.play().then(() => { debloque = true; }, (e) => { if (e.name !== "AbortError") erreur(e.name); });
}
export function arreterLecteur() {
  if (!lecteur) return;
  lecteur.onplaying = lecteur.onended = lecteur.onerror = null;
  lecteur.pause();
}
export const suspendreLecteur = () => lecteur?.pause();
export const reprendreLecteur = () => lecteur?.play();
export const positionLecteur = () => (lecteur ? lecteur.currentTime * 1000 : 0);
export const lecteurEnPause = () => !lecteur || lecteur.paused;

// Garde toute la voix choisie sur l'appareil (le service worker conserve chaque paquet reçu). Renvoie le nombre de paquets manquants.
export async function garderVoix(ids, avancer) {
  const voix = voixChoisie(), liste = ["commun", ...new Set(ids)];
  let manque = 0, n = 0;
  for (const id of liste) {
    const r = await fetch(`${CHEMIN}${voix}/${id}.voix`).catch(() => null);
    if (r?.ok) await r.arrayBuffer().catch(() => manque++); else manque++;
    avancer(++n, liste.length);
  }
  return manque;
}
