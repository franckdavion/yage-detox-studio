// Correction de la posture par la caméra. Tout se passe sur l'appareil : aucune image n'est enregistrée ni envoyée.
// Le moteur (MediaPipe, ~20 Mo) n'est chargé qu'à la première activation, puis reste disponible hors ligne.
import { evaluer } from "./posture.js";
import { references } from "./personnage3d.js";
import { coachPossible } from "./coach3d.js";

const ici = (u) => new URL(u, import.meta.url).href;
const POINTS = { epaule: [12, 11], coude: [14, 13], poignet: [16, 15], hanche: [24, 23], genou: [26, 25], cheville: [28, 27] };
const TRAITS = [[12, 11], [12, 14], [14, 16], [11, 13], [13, 15], [12, 24], [11, 23], [24, 23], [24, 26], [26, 28], [23, 25], [25, 27]];
// Repère d'un conseil → les trois points à souligner
const ZONE = { coude: ["epaule", "coude", "poignet"], epaule: ["coude", "epaule", "hanche"], hanche: ["epaule", "hanche", "genou"], genou: ["hanche", "genou", "cheville"] };

// Postures que le détecteur juge correctement. Mesuré avec .claude/coach.js (testCamera) : le coach, sous trois angles et avec
// les deux avatars, obtient toujours 85 % ou plus dans la bonne posture, et nettement moins dans la posture de départ.
// Mesuré deux fois (version 24). Les quatre flexions avant assises ont la même pose : elles sont traitées ensemble
// (2 images sur 64 où le corps n'est pas vu ; l'écran le dit alors, sans donner de mauvaise note).
// Les postures très repliées, en torsion ou allongées sur le côté n'y sont pas : le détecteur les voit mal.
const VERIFIEES = new Set([
  "escargot", "coeur-fondant", "diamant", "sphinx", "double-pigeon", "guirlande",
  "chenille", "demi-papillon", "libellule", "etir-ischios-assis", "chaise-assise", "chaise-ouverture-bras",
  "chaise-trapezes", "chaise-etirement-haut", "chaise-lateral", "chaise-nuque", "chaise-torsion", "chaise-relaxation",
  "etir-enfant-bras", "etir-cobra", "etir-mollets", "etir-jambe-ciel", "etir-fente-basse", "etir-epaule-croisee",
  "etir-nuque-laterale", "pil-torsion-colonne", "pil-flexion-laterale", "pil-ciseaux", "pil-cercles-hanches", "pil-pompes-prep",
  "pil-chat", "pil-sirene",
]);
export const cameraPour = (p) => cameraPossible() && VERIFIEES.has(p.id);

let moteur = null;
export const cameraPossible = () => !!navigator.mediaDevices?.getUserMedia && coachPossible();

export function chargerDetecteur() {
  moteur ||= (async () => {
    const { PoseLandmarker } = await import("./vendor/mediapipe/vision_bundle.js");
    const fichiers = { wasmLoaderPath: ici("./vendor/mediapipe/vision_wasm_internal.js"), wasmBinaryPath: ici("./vendor/mediapipe/vision_wasm_internal.wasm") };
    const creer = (delegate) => PoseLandmarker.createFromOptions(fichiers, { baseOptions: { modelAssetPath: ici("../assets/camera/pose_landmarker_lite.task"), delegate }, runningMode: "IMAGE", numPoses: 1 });
    return creer("GPU").catch(() => creer("CPU"));
  })().catch((e) => { moteur = null; throw e; });
  return moteur;
}

// Résultat du moteur → corps mesurable (mètres, axe vertical vers le haut)
export function corpsDepuis(res) {
  const m = res.worldLandmarks?.[0];
  if (!m) return null;
  const o = {};
  for (const [nom, [r, l]] of Object.entries(POINTS)) for (const [c, i] of [["r", r], ["l", l]]) o[nom + "_" + c] = [m[i].x, -m[i].y, -m[i].z, m[i].visibility ?? 1];
  return o;
}

const messageErreur = (e) => e?.name === "NotAllowedError" ? "Accès à la caméra refusé. Autorise-la dans les réglages du navigateur, puis réessaie."
  : e?.name === "NotFoundError" ? "Aucune caméra trouvée sur cet appareil."
  : e?.name === "NotReadableError" ? "La caméra est déjà utilisée par une autre application."
  : navigator.onLine === false ? "La première activation demande une connexion internet." : "La caméra n'a pas pu démarrer. Réessaie dans un instant.";

// Affiche la caméra dans `el`. Appelle onAvis({ score, conseil, pret }) plusieurs fois par seconde.
export function creerCamera(el, onAvis) {
  el.innerHTML = `<video playsinline muted aria-label="Ton image, visible par toi seul"></video><canvas aria-hidden="true"></canvas><p class="cam-etat" role="status">Préparation de la caméra…</p>`;
  const video = el.querySelector("video"), toile = el.querySelector("canvas"), etat = el.querySelector(".cam-etat"), ctx = toile.getContext("2d");
  let flux = null, actif = true, refs = null, cote = null, dernier = 0, lisse = null, tour = 0;
  const dire = (t) => { etat.textContent = t; etat.hidden = !t; };

  function dessiner(points, avis) {
    const w = (toile.width = video.videoWidth), h = (toile.height = video.videoHeight);
    ctx.clearRect(0, 0, w, h);
    if (!points) return;
    const pire = avis?.pire?.cle?.split("_"), alerte = new Set(pire && ZONE[pire[0]] ? ZONE[pire[0]].map((n) => POINTS[n][pire[1] === "r" ? 0 : 1]) : pire ? [11, 12, 23, 24] : []);
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(4, w / 110);
    for (const [a, b] of TRAITS) {
      const p = points[a], q = points[b];
      if (Math.min(p.visibility ?? 1, q.visibility ?? 1) < 0.5) continue;
      ctx.strokeStyle = alerte.has(a) && alerte.has(b) ? "#f0a21d" : "rgba(251,248,243,.9)";
      ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h); ctx.stroke();
    }
  }

  async function boucle(detecteur) {
    if (!actif) return;
    const t = performance.now();
    if (refs && video.readyState >= 2 && t - dernier > 140) { // quelques analyses par seconde suffisent ; chaque image est jugée seule
      dernier = t;
      try {
        const res = detecteur.detect(video), corps = corpsDepuis(res);
        let avis = { score: null, conseil: "Place-toi devant la caméra, le corps en entier." };
        if (!refs) return void (tour = requestAnimationFrame(() => boucle(detecteur)));
        if (corps) avis = evaluer(corps, refs, cote);
        if (avis.score === null) lisse = null;
        else lisse = lisse === null ? avis.score : lisse + (avis.score - lisse) * 0.3;
        dessiner(res.landmarks?.[0], avis);
        onAvis({ ...avis, score: lisse, pret: true });
      } catch (e) { console.warn("Analyse de la posture", e); }
    }
    tour = requestAnimationFrame(() => boucle(detecteur));
  }

  const demarrage = (async () => {
    flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
    if (!actif) return flux.getTracks().forEach((p) => p.stop());
    video.srcObject = flux;
    await video.play().catch(() => {});
    dire("Chargement du coach… (la première fois, cela peut prendre une minute)");
    const detecteur = await chargerDetecteur();
    if (!actif) return;
    dire("");
    boucle(detecteur);
  })().catch((e) => { if (actif) { console.warn("Caméra", e); arreter(); dire(messageErreur(e)); onAvis({ score: null, conseil: "", erreur: true }); } });

  function arreter() {
    actif = false;
    cancelAnimationFrame(tour);
    flux?.getTracks().forEach((p) => p.stop());
    video.srcObject = null;
  }
  return {
    demarrage, arreter,
    // Nouvelle posture à observer
    async suivre(posture, c) {
      cote = c || null;
      refs = null; lisse = null;
      ctx.clearRect(0, 0, toile.width, toile.height);
      if (cameraPour(posture)) refs = await references(posture).catch(() => null);
    },
  };
}
