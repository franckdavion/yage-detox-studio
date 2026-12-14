// Muscles étirés (ambre) et muscles qui travaillent (bleu) pour chaque posture.
// « :r » ou « :l » limite la zone au côté droit ou gauche du coach (le côté gauche de l'exercice est affiché en miroir).
// Une posture absente de la liste reprend les muscles de sa pose (PAR_POSE) ; un étirement peut aussi déclarer
// lui-même : muscles: { etire: ["mollets:r"], travail: [] }.
import { posesFor } from "../animation.js";

export const MUSCLES = {
  nuque: "Nuque", trapezes: "Trapèzes", epaules: "Épaules", triceps: "Triceps", avantbras: "Avant-bras", poitrine: "Poitrine",
  dos: "Haut du dos", lombaires: "Bas du dos", abdos: "Abdominaux", flancs: "Flancs", fessiers: "Fessiers",
  psoas: "Avant de la hanche", quadriceps: "Avant des cuisses", ischios: "Arrière des cuisses", adducteurs: "Intérieur des cuisses", mollets: "Mollets",
};

const m = (etire = "", travail = "") => ({ etire: etire.split(" ").filter(Boolean), travail: travail.split(" ").filter(Boolean) });
const FLEXION = m("ischios lombaires dos mollets"), PAPILLON = m("adducteurs lombaires dos"), ASSISE = m("", "dos abdos");

const PAR_POSTURE = {
  // Yin
  papillon: PAPILLON, "papillon-allonge": m("adducteurs poitrine"), banane: m("flancs:r dos:r"), escargot: m("dos lombaires nuque ischios"),
  "coeur-fondant": m("dos epaules poitrine"), "jambes-mur": m("ischios mollets"), diamant: m("quadriceps psoas"), sphinx: m("abdos psoas poitrine"),
  "double-pigeon": m("fessiers adducteurs"), grenouille: m("adducteurs psoas"), "bebe-heureux": m("adducteurs fessiers lombaires"),
  chenille: FLEXION, lezard: m("psoas:l quadriceps:l adducteurs:r fessiers:r"), "cerf-endormi": m("fessiers flancs"), "demi-papillon": m("ischios:l lombaires adducteurs:r"),
  "heros-couche": m("quadriceps psoas abdos"), cygne: m("fessiers:r psoas:l"), lacet: m("fessiers lombaires"), libellule: m("adducteurs ischios lombaires"),
  guirlande: m("adducteurs lombaires mollets fessiers"), enfant: m("lombaires dos fessiers"), cloche: m("ischios mollets lombaires"),
  "torsion-dos": m("fessiers:l flancs:l lombaires poitrine:l"), "chat-queue": m("quadriceps:r psoas:r fessiers:l flancs:l"), savasana: m(),
  // Étirements
  "etir-chat-vache": m("lombaires dos abdos"), "etir-genoux-poitrine": m("lombaires fessiers"), "etir-torsion-allongee": m("fessiers:l flancs:l lombaires poitrine:l"),
  "etir-enfant-bras": m("dos lombaires epaules"), "etir-cobra": m("abdos psoas poitrine", "lombaires"), "etir-ischios-assis": m("ischios:r mollets:r lombaires dos"),
  "etir-quadriceps": m("quadriceps:r psoas:r"), "etir-mollets": m("mollets:r ischios:r"), "etir-jambe-ciel": m("ischios:r mollets:r"),
  "etir-fente-basse": m("psoas:l quadriceps:l"), "etir-figure-quatre": m("fessiers:r"), "etir-papillon": PAPILLON,
  "etir-epaule-croisee": m("epaules:r trapezes:r"), "etir-triceps": m("triceps:r flancs:r"), "etir-pectoraux": m("poitrine epaules"), "etir-nuque-laterale": m("nuque:l trapezes:l"),
  // Pilates
  "pil-torsion-colonne": m("dos ischios", "flancs"), "pil-nage-prep": m("", "lombaires fessiers dos epaules"), "pil-cote-rotation": m("", "fessiers:r flancs"),
  "pil-abdos-prep": m("", "abdos"), "pil-roll-up": m("ischios lombaires", "abdos"), "pil-etirement-jambe": m("", "abdos psoas quadriceps"),
  "pil-roulement-obliques": m("", "flancs abdos"), "pil-brasse-prep": m("", "dos lombaires"), "pil-flexion-laterale": m("flancs:r", "flancs:l epaules:l"),
  "pil-ballon": m("lombaires dos", "abdos"), "pil-ciseaux": m("ischios", "abdos psoas"), "pil-cygne-prep": m("abdos poitrine", "dos lombaires"),
  "pil-cercles-hanches": m("", "abdos psoas quadriceps"), "pil-pompes-prep": m("", "poitrine triceps abdos"), "pil-chat": m("dos lombaires", "abdos"), "pil-sirene": m("flancs:r dos:r"),
  // Chaise
  "chaise-assise": ASSISE, "chaise-ouverture-bras": m("poitrine", "epaules"), "chaise-trapezes": m("trapezes dos avantbras"), "chaise-etirement-haut": m("flancs dos", "epaules"),
  "chaise-lateral": m("flancs:l dos:l"), "chaise-nuque": m("nuque trapezes"), "chaise-coeur": m("poitrine epaules"), "chaise-dos-creux-rond": m("dos lombaires abdos"),
  "chaise-torsion": m("flancs dos lombaires"), "chaise-sciatique": m("fessiers:r"), "chaise-relaxation": m("dos lombaires"),
};

// Repli pour les livres importés et les nouveaux étirements
const PAR_POSE = {
  flexionAvant: FLEXION, papillon: PAPILLON, enfant: PAR_POSTURE.enfant, enfantBras: PAR_POSTURE["etir-enfant-bras"], coeurFondant: PAR_POSTURE["coeur-fondant"],
  sphinx: PAR_POSTURE.sphinx, dosPapillon: PAR_POSTURE["papillon-allonge"], torsion: PAR_POSTURE["torsion-dos"], jambesMur: PAR_POSTURE["jambes-mur"],
  escargot: PAR_POSTURE.escargot, bebeHeureux: PAR_POSTURE["bebe-heureux"], cloche: PAR_POSTURE.cloche, squat: PAR_POSTURE.guirlande, lezard: PAR_POSTURE.lezard,
  pigeon: PAR_POSTURE.cygne, grenouille: PAR_POSTURE.grenouille, diamant: PAR_POSTURE.diamant, heros: PAR_POSTURE["heros-couche"], quadriceps: PAR_POSTURE["etir-quadriceps"],
  mollet: PAR_POSTURE["etir-mollets"], brasCroise: PAR_POSTURE["etir-epaule-croisee"], triceps: PAR_POSTURE["etir-triceps"], pectoraux: PAR_POSTURE["etir-pectoraux"],
  genouxPoitrine: PAR_POSTURE["etir-genoux-poitrine"], jambeCiel: PAR_POSTURE["etir-jambe-ciel"], figure4: PAR_POSTURE["etir-figure-quatre"], fenteBasse: PAR_POSTURE["etir-fente-basse"],
  dosCreux: PAR_POSTURE["etir-chat-vache"], dosRond: PAR_POSTURE["etir-chat-vache"], banane: PAR_POSTURE.banane, cobra: PAR_POSTURE["etir-cobra"], nuqueLaterale: PAR_POSTURE["etir-nuque-laterale"],
};
const RIEN = m();

export function musclesDe(p) {
  if (!p || p.yeux) return RIEN;
  if (p.muscles) return { etire: p.muscles.etire || [], travail: p.muscles.travail || [] };
  return PAR_POSTURE[p.id] || PAR_POSE[posesFor(p)[1]?.nom] || RIEN;
}
// Noms lisibles, sans doublon entre les deux côtés
export const nomsMuscles = (liste) => [...new Set(liste.map((x) => x.split(":")[0]))].map((k) => MUSCLES[k]).filter(Boolean).map((x, i) => (i ? x.toLowerCase() : x));
