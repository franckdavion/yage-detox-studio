// Passage des poses dessinées (js/animation.js, vues de profil) à des poses en trois dimensions pour le coach.
// Unité : 1 = 1 cm environ. Axes : x vers la droite de l'écran, h hauteur au-dessus du tapis, z vers la caméra.
// Le personnage regarde vers la droite : son côté droit (membres « 1 ») est face à la caméra.

const SOL = 158.5;
const ARTICULATIONS = ["H", "N", "P", "K1", "F1", "K2", "F2", "E1", "W1", "E2", "W2"];
// Écart latéral par défaut, et hauteur minimale au-dessus du tapis (épaisseur du corps à cet endroit)
const ECART = { H: 0, N: 0, P: 0, K: 10, F: 10, E: 22, W: 18 };
const HAUT_MIN = { H: 10.5, N: 10, P: 10.5, K: 6, F: 5.5, E: 4.5, W: 3.8 };

const BUSTE = 52; // du bassin à la base du cou

// Ce que le profil ne dit pas. Une articulation : [x, h, z] ; « K », « F », « E », « W » règlent les deux côtés en miroir.
//   z: { K, F, E, W }  seulement l'écart latéral
//   front : direction de la poitrine (par défaut dans le plan du profil)   vrille : torsion des épaules, en degrés
//   courbe : dos rond (négatif) ou creux (positif), si différent du profil
//   epaules : hauteur minimale du cou et de la tête quand les épaules portent le corps
//   leve : remonte le haut du corps (jambes bien tendues)
//   pointe : orteils retournés (planche)   mur : position d'un mur
//   tient : ce que tient chaque main [droite, gauche] : "nuque", "tempe" ou [jambe, hauteur sur le tibia, "devant" | "cote"]
//   miroir : même pose, côtés échangés
//   vue : angle de caméra (0 de profil, 90 de face)   inverse : le membre 1 est à gauche
const JAMBES_TAILLEUR = { K1: [171, 13, 34], F1: [176, 6, -9], K2: [171, 13, -34], F2: [183, 6, 8] };
const ASSIS_CHAISE = { K: [165, 50, 10], F: [167, 8, 10], P: [126, 53, 0] };
const D3 = {
  debout: { leve: 4.5, vue: 34 },
  assisTailleur: { ...JAMBES_TAILLEUR, P: [148, 11, 0], N: [149, 62, 0], H: [150, 82, 0], E: [154, 37, 25], W: [169, 23, 30], vue: 48 },
  namaste: { ...JAMBES_TAILLEUR, P: [148, 11, 0], N: [150, 62, 0], H: [153, 81, 0], E: [156, 41, 21], W: [170, 52, 2.2], vue: 48 },
  nuqueLaterale: { ...JAMBES_TAILLEUR, P: [148, 11, 0], N: [149, 62, 0], H: [151, 80, 10], E1: [152, 91, 31], W1: [154, 99, 9], E2: [149, 34, -29], W2: [150, 6, -40], vue: 62 },
  papillon: { P: [142, 11, 0], N: [180, 42, 0], H: [196, 31, 0], K: [158, 13, 37], F: [172, 6, 3.5], E: [180, 18, 19], W: [174, 9, 8], vue: 40 },
  dosPapillon: { N: [110, 10.5, 0], H: [91, 11, 0], K: [178, 16, 36], F: [190, 6, 3.5], E: [122, 6, 30], W: [146, 5, 34], vue: 28 },
  bebeHeureux: { P: [168, 12, 0], N: [116, 11, 0], H: [97, 11, 0], K: [137, 31, 25], F: [143, 71, 23], E: [122, 33, 33], W: [139, 52, 29], vue: 32 },
  grenouille: { P: [128, 27, 0], K: [124, 6, 41], F: [88, 5.5, 40], E: [198, 5, 22], W: [222, 4, 14], vue: 32 },
  pigeon: { P: [148, 14, 0], N: [196, 16, 0], H: [214, 13, 0], K1: [184, 6, 22], F1: [176, 5.5, -15], K2: [110, 6, -9], F2: [68, 5.5, -9], vue: 26 },
  figure4: { K2: [170, 51, -10], F2: [206, 38, -10], K1: [172, 44, 36], F1: [172, 55, -5], E: [126, 28, 20], W: [158, 42, 9], vue: 34 },
  squat: { P: [148, 22, 0], N: [162, 68, 0], H: [168, 86, 0], K: [178, 45, 27], F: [166, 8, 17], E: [178, 41, 19], W: [185, 57, 2.4], vue: 42 },
  lezard: { P: [150, 24, 0], N: [196, 42, 0], H: [213, 50, 0], K1: [192, 46, 21], F1: [198, 8, 21], K2: [112, 6, -10], F2: [70, 5.5, -10], E: [207, 22, 13], W: [208, 4, 9], vue: 24 },
  torsion: { P: [160, 13, 0], K1: [176, 20, 36], F1: [213, 14, 44], K2: [182, 9, 34], F2: [219, 6, 45], E1: [98, 6, 43], W1: [99, 5, 69], E2: [98, 6, -43], W2: [99, 5, -69], bassin: [0, 0.35, 1], vue: 38 },
  banane: { N: [112, 10.5, 5], H: [94, 11, 13], E1: [84, 9, 34], W1: [66, 7, 24], E2: [88, 9, -8], W2: [66, 7, 12], K1: [201, 7, 20], F1: [239, 6, 34], K2: [202, 7, 7], F2: [240, 6, 25], vue: 58 },
  heros: { F: [150, 5.5, 19], K: [194, 8, 11], E: [124, 6, 30], W: [148, 5, 33] },
  diamant: { P: [158, 22, 0], K: [196, 6, 11], F: [153, 5.5, 10], N: [159, 73, 0], H: [161, 92, 0], E: [166, 47, 23], W: [185, 32, 13], vue: 32 },
  enfant: { P: [112, 23, 0], N: [163, 14, 0], H: [183, 10.5, 0], K: [145, 6, 18], F: [105.5, 5.5, 8], E: [143, 6, 27], W: [119, 4, 25] },
  enfantBras: { P: [112, 23, 0], N: [163, 21, 0], H: [182, 13, 0], K: [145, 6, 19], F: [105.5, 5.5, 8], E: [190, 8, 20], W: [213, 4, 17] },
  coeurFondant: { courbe: 6, N: [172, 10, 0], H: [191, 10.5, 0], E: [222, 6, 19], W: [248, 4, 17] },
  escargot: { courbe: -6, epaules: -5, P: [103, 47, 0], N: [134, -4, 0], H: [117, 3, 0], K: [66, 25, 9], F: [31, 17, 9], E: [154, 8, 24], W: [175, 4, 17], pointe: 1, vue: 24 },
  flexionAvant: { N: [164, 38, 0], H: [182, 31, 0] },
  quatrePattes: { N: [174, 53, 0], H: [192, 58, 0], E: [172, 28, 20], W: [174, 4, 18] },
  dosCreux: { N: [174, 53, 0], H: [190, 66, 0], E: [172, 28, 20], W: [174, 4, 18] },
  dosRond: { N: [176, 46, 0], H: [185, 27, 0], E: [175, 25, 19], W: [174, 4, 18] },
  sphinx: { E: [196, 6, 22], W: [219, 4, 15] },
  cobra: { W: [204, 4, 19], E: [190, 27, 23] },
  jambesMur: { mur: 184, E: [106, 7, 34], W: [126, 5, 47] },
  dosAllonge: { E: [118, 6, 27], W: [142, 5, 32], z: { F: 12 } },
  ventre: { E: [222, 5, 29], W: [232, 4, 8], H: [224, 14, 0] }, pilVentreMains: { H: [226, 13, 0] }, pilVentreBrasCorps: { H: [226, 13, 0], z: { E: 24, W: 19 } },
  jambeCiel: { E: [124, 27, 19], W: [146, 44, 9] }, genouxPoitrine: { K: [140, 41, 9], F: [177, 28, 9], E: [124, 35, 27], W: [149, 41, 7] },
  quadriceps: { leve: 4.5, W1: [141, 78, 11], E1: [143, 106, 20], vue: 24 },
  brasCroise: { leve: 4.5, E1: [185, 129, 9], W1: [186, 128, -17], E2: [180, 112, -24], W2: [192, 128, -2], vue: 46 },
  triceps: { leve: 4.5, E1: [163, 158, 14], W1: [147, 139, 5], E2: [164, 154, -15], W2: [162, 160, 8], vue: 40 },
  pectoraux: { leve: 4.5, E: [143, 110, 22], W: [133, 87, 3], vue: -28 },
  mollet: { W: [219, 121, 17], E: [203, 104, 22] },
  cloche: { z: { E: 14, W: 10 } },
  fenteBasse: { E1: [178, 60, 17], W1: [189, 46, -3], E2: [180, 60, -27], W2: [190, 46, -16] },
  // Chaise
  chaiseAssis: ASSIS_CHAISE,
  chaiseBrasHaut: { ...ASSIS_CHAISE, E: [134, 118, 19], W: [134, 143, 14] },
  chaiseMainsCoeur: { ...ASSIS_CHAISE, E: [138, 68, 21], W: [150, 81, 2.2], vue: 40 },
  chaiseBrasDevant: { ...ASSIS_CHAISE, E: [154, 87, 15], W: [178, 87, 5] },
  chaiseLateral: { ...ASSIS_CHAISE, N: [128, 91, -10], H: [129, 107, -21], E1: [129, 117, 4], W1: [130, 130, -19], E2: [127, 68, -31], W2: [128, 47, -27], vue: 62 },
  chaiseNuque: { ...ASSIS_CHAISE, E: [146, 100, 20], W: [134, 106, 6], vue: 30 },
  chaiseCoeur: { ...ASSIS_CHAISE, z: { W: 12 } },
  chaiseDosCreux: { ...ASSIS_CHAISE }, chaiseDosRond: { ...ASSIS_CHAISE },
  chaiseTorsion: { ...ASSIS_CHAISE, E1: [112, 72, 24], W1: [101, 54, 12], E2: [146, 70, -8], W2: [160, 57, 8], vrille: 42, vue: 40 },
  chaiseSciatique: { ...ASSIS_CHAISE, K1: [156, 57, 34], F1: [163, 59, -6], E1: [140, 72, 36], W1: [159, 69, 29], E2: [148, 74, -22], W2: [167, 69, -5], vue: 42 },
  chaiseRelax: { ...ASSIS_CHAISE, K: [165, 50, 15], F: [167, 8, 13], N: [174, 66, 0], H: [191, 54, 0], E: [180, 38, 22], W: [178, 14, 19] },
  // Pilates
  pilAssisBras: { E1: [131, 70, 42], W1: [132, 70, 66], E2: [131, 70, -42], W2: [132, 70, -66], vue: 46 },
  pilAssisTorsion: { E1: [112, 70, 32], W1: [95, 70, 50], E2: [150, 70, -32], W2: [167, 70, -50], vrille: 44, vue: 46 },
  pilDosMainsTete: { N: [110, 11, 0], H: [92, 15, 0], E: [98, 18, 48], W: [84, 8, 7], tient: ["nuque", "nuque"] },
  pilEnroule: { N: [114, 24, 0], H: [101, 38, 0], E: [104, 38, 47], W: [92, 32, 7], tient: ["nuque", "nuque"] },
  pilRollUpDos: { E: [84, 38, 18], W: [86, 63, 17] },
  pilTable: { N: [114, 25, 0], H: [104, 41, 0], K: [146, 50, 8], F: [185, 44, 8], E: [128, 36, 34], W: [154, 54, 12], tient: [[1, 0.2, "devant"], [2, 0.2, "devant"]] },
  pilJambeIsolee: { N: [114, 25, 0], H: [104, 41, 0], K1: [143, 49, 8], F1: [181, 38, 6], K2: [201, 23, -8], F2: [240, 35, -8], E1: [128, 34, 34], E2: [122, 42, -32], W1: [158, 50, 12], W2: [148, 52, 0], tient: [[1, 0.42, "devant"], [1, 0.12, "devant"]] },
  pilJambeIsoleeG: { miroir: "pilJambeIsolee" },
  pilCiseaux: { N: [114, 25, 0], H: [104, 41, 0], K1: [152, 51, 8], F1: [143, 92, 7], K2: [201, 23, -8], F2: [240, 34, -8], E: [128, 34, 34], W: [146, 58, 14], tient: [[1, 0.18, "cote"], [1, 0.12, "cote"]] },
  pilCiseauxG: { miroir: "pilCiseaux" },
  pilJambesCiel: { N: [114, 25, 0], H: [104, 41, 0], E: [128, 34, 34], W: [150, 52, 18] },
  pilCygne: { H: [206, 79, 0], W: [206, 4, 20], E: [196, 22, 25] },
  pilCote: { K1: [101, 22, 6], F1: [62, 14, 10], front: [0, 0, 1], zero: true, P: [140, 15, 0], K2: [101, 8, 4], F2: [62, 6, 8], N: [190, 27, 0], H: [208, 37, 0], E1: [178, 27, 26], W1: [176, 4, 30], E2: [219, 5, 4], W2: [212, 27, 3], tient: [null, "tempe"], vue: 34 },
  pilCoteAvant: { K1: [112, 25, 29], F1: [87, 27, 59], front: [0, 0, 1], zero: true, P: [140, 15, 0], K2: [101, 8, 4], F2: [62, 6, 8], N: [190, 27, 0], H: [208, 37, 0], E1: [178, 27, 26], W1: [176, 4, 30], E2: [219, 5, 4], W2: [212, 27, 3], tient: [null, "tempe"], vue: 34 },
  pilCoteArriere: { K1: [101, 26, -8], F1: [62, 27, -17], front: [0, 0, 1], zero: true, P: [140, 15, 0], K2: [101, 8, 4], F2: [62, 6, 8], N: [190, 27, 0], H: [208, 37, 0], E1: [178, 27, 26], W1: [176, 4, 30], E2: [219, 5, 4], W2: [212, 27, 3], tient: [null, "tempe"], vue: 34 },
  pilAssisCote: { front: [0.25, 0, 1], inverse: true, K1: [186, 8, 22], F1: [158, 5.5, 30], K2: [180, 6, 8], F2: [172, 5.5, -22], E1: [172, 40, 10], W1: [181, 15, 18], E2: [130, 36, 0], W2: [122, 4, 2], vue: 8 },
  pilFlexionLaterale: { front: [0, 0, 1], inverse: true, P: [160, 42, 0], zero: true, F1: [230, 8, 6], F2: [230, 8, -6], K1: [195, 25, 5], K2: [195, 25, -5], E2: [123, 32, 0], W2: [120, 4, 0], E1: [121, 92, 2], W1: [104, 112, 2], vue: 8 },
  pilSireneHaut: { front: [0.25, 0, 1], K1: [180, 6, 8], F1: [172, 5.5, -22], K2: [186, 8, 22], F2: [158, 5.5, 30], E1: [146, 92, 4], W1: [150, 117, 4], E2: [172, 36, 0], W2: [180, 5, 2], vue: 8 },
  pilSirene: { front: [0.25, 0, 1], K1: [180, 6, 8], F1: [172, 5.5, -22], K2: [186, 8, 22], F2: [158, 5.5, 30], E1: [168, 90, 4], W1: [192, 96, 6], E2: [182, 26, 2], W2: [195, 4, 4], vue: 8 },
  pilBoule: { N: [134, 61, 0], H: [146, 78, 0], K: [172, 51, 10], F: [189, 18, 9], E: [152, 40, 34], W: [184, 33, 13], tient: [[1, 0.45, "devant"], [2, 0.45, "devant"]] },
  pilBouleArriere: { P: [155, 27, 0], N: [104, 15, 0], H: [90, 29, 0], K: [123, 52, 10], F: [162, 64, 9], E: [114, 36, 34], W: [140, 62, 13], tient: [[1, 0.45, "devant"], [2, 0.45, "devant"]] },
  pilPlanche: { pointe: 1, P: [149, 38, 0], N: [198, 56, 0], H: [217, 61, 0], K: [110, 25, 9], F: [71, 12, 9], E: [192, 30, 20], W: [200, 4, 18] },
  pilPlancheBas: { pointe: 1, P: [150, 29, 0], N: [200, 39, 0], H: [219, 43, 0], K: [111, 20, 9], F: [71, 12, 9], E: [179, 23, 22], W: [200, 4, 18] }, // mains fixes, coudes vers l'arrière
  dosGenouxPlies: { z: { E: 27, W: 27 } },
  pilRoulementArriere: { E1: [82, 58, 32], W1: [60, 59, 46], E2: [139, 61, -18], W2: [164, 63, -18], vrille: 30, vue: 32 },
};

// Pilates : pieds allongés quand les jambes sont en l'air
const ALLONGES = /^pil(Cote|JambeIsolee|Ciseaux|JambesCiel|Nage|Boule|AppuiJambes|Brasse|Cygne)/;
const echange = (p) => { // côtés droit et gauche du profil
  const o = Object.fromEntries(ARTICULATIONS.map((k) => [k, p[k.length > 1 ? k[0] + (k[1] === "1" ? 2 : 1) : k]]));
  Object.defineProperty(o, "a", { value: p.a });
  return o;
};
// Construit la pose 3D d'une pose de profil nommée
export function pose3d(profil, nom) {
  const d = D3[nom] || {}, o = {};
  if (d.miroir) {
    const m = pose3d(echange(profil), d.miroir), z = ([x, h, y]) => [x, h, -y], r = { ...m };
    for (const k of ARTICULATIONS) r[k] = z(m[k.length > 1 ? k[0] + (k[1] === "1" ? 2 : 1) : k]);
    r.front = z(m.front); r.bassin = z(m.bassin); r.reglage = [...m.reglage]; r.reglage[1] *= -1;
    if (m.tient) r.tient = [1, 0].map((i) => (Array.isArray(m.tient[i]) ? [3 - m.tient[i][0], ...m.tient[i].slice(1)] : m.tient[i]));
    return r;
  }
  for (const k of ARTICULATIONS) {
    const type = k[0], cote = k[1] === "2" ? -1 : 1;
    const ecart = d.zero ? 0 : d.z?.[type] ?? ECART[type];
    let q = [profil[k][0], SOL - profil[k][1], ecart * cote];
    if (d[type] && k.length > 1) q = [d[type][0], d[type][1], d[type][2] * cote];
    if (d[k]) q = [...d[k]];
    q[1] = Math.max(q[1], d.epaules && k.length < 2 ? d.epaules : HAUT_MIN[type]);
    o[k] = q;
  }
  if (d.inverse) for (const a of ["K", "F", "E", "W"]) [o[a + 1], o[a + 2]] = [o[a + 2], o[a + 1]];
  if (d.leve) for (const k of ["P", "N", "H", "E1", "E2", "W1", "W2"]) o[k][1] += d.leve;
  // Buste ramené à sa vraie longueur. La tête et les bras suivent les épaules, sauf les mains posées sur les jambes.
  const dos = [0, 1, 2].map((i) => o.N[i] - o.P[i]), ld = Math.hypot(...dos) || 1;
  const recul = dos.map((v) => v * (BUSTE / ld - 1));
  const surJambe = (w) => ["K1", "K2", "F1", "F2"].some((k) => Math.hypot(...w.map((v, i) => v - o[k][i])) < 19);
  const tenues = { 1: surJambe(o.W1), 2: surJambe(o.W2) };
  for (const k of ["N", "H", "E1", "E2", "W1", "W2"]) {
    const part = k.length > 1 && tenues[k[1]] ? (k[0] === "E" ? 0.5 : 0) : 1;
    const auSol = k[0] === "W" && o[k][1] < 9;
    o[k] = o[k].map((v, i) => v + (auSol && i === 1 ? 0 : recul[i] * part));
    o[k][1] = Math.max(o[k][1], d.epaules && k.length < 2 ? d.epaules : HAUT_MIN[k[0]]);
  }
  // Poitrine : perpendiculaire au dos, vers l'avant
  const u = [o.N[0] - o.P[0], o.N[1] - o.P[1]], l = Math.hypot(...u) || 1;
  o.front = d.front || [u[1] / l, -u[0] / l, 0];
  o.bassin = d.bassin || o.front;
  o.reglage = [d.courbe ?? profil.a?.[1] ?? 0, d.vrille || 0, d.vue ?? 22, d.pointe || 0]; // courbure du dos, torsion, angle de vue, orteils retournés
  if (d.tient) o.tient = d.tient;
  if (ALLONGES.test(nom)) o.allonge = [1];
  return o;
}

// Position du mur (en unités de pose) si l'exercice en demande un
export const murDe = (noms, accessoire) => noms.map((n) => D3[n]?.mur).find(Boolean) || (accessoire === "mur" ? 224 : 0);

export const copie = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [...v]]));

// Gestes de passage : quand aller tout droit d'une pose à l'autre ferait traverser le corps ou le tapis.
// Chaque entrée modifie une copie de la pose de départ (« depart>arrivée »).
const PASSAGES = {
  "pilBoule>pilBouleArriere": { P: [152, 17, 0], N: [107, 43, 0], H: [106, 63, 0], K1: [146, 57, 10], K2: [146, 57, -10], F1: [183, 39, 9], F2: [183, 39, -9], E1: [122, 50, 34], E2: [122, 50, -34], courbe: -6 }, // la boule roule sans changer de forme
  // Les bras passent sur les côtés avant de venir derrière la tête
  "dosGenouxPlies>pilDosMainsTete": { E1: [108, 8, 46], E2: [108, 8, -46], W1: [90, 22, 42], W2: [90, 22, -42] },
  // Les hanches reculent en arc autour des genoux
  "quatrePattes>enfant": { P: [109, 34, 0], N: [160, 41, 0], H: [180, 38, 0], K1: [134, 6, 15], K2: [134, 6, -15], F1: [95, 5.5, 9], F2: [95, 5.5, -9], E1: [183, 17, 19], E2: [183, 17, -19], W1: [190, 4, 17], W2: [190, 4, -17] },
  "quatrePattes>enfantBras": { P: [109, 34, 0], N: [160, 41, 0], H: [180, 38, 0], K1: [134, 6, 15], K2: [134, 6, -15], F1: [95, 5.5, 9], F2: [95, 5.5, -9], E1: [186, 20, 18], E2: [186, 20, -18], W1: [205, 4, 17], W2: [205, 4, -17] },
  "pilAppuiJambesHaut>pilAppuiJambesBas": { K1: [186, 35, 21], K2: [186, 35, 5], F1: [219, 55, 31], F2: [219, 55, 19] }, // les jambes dessinent un arc de cercle
  "debout>cloche": { P: [150, 84, 0], N: [200, 92, 0], H: [219, 92, 0], E1: [196, 66, 17], E2: [196, 66, -17], W1: [193, 43, 14], W2: [193, 43, -14] },
  "dosAllonge>bebeHeureux": { K1: [156, 47, 15], K2: [156, 47, -15], F1: [192, 33, 13], F2: [192, 33, -13], E1: [124, 22, 27], E2: [124, 22, -27], W1: [142, 38, 22], W2: [142, 38, -22] },
  "quatrePattes>pigeon": { P: [130, 41, 0], K1: [161, 19, 13], F1: [125, 12, 1] },
  "dosAllonge>banane": { E1: [113, 34, 18], E2: [113, 34, -18], W1: [112, 57, 13], W2: [112, 57, -13] },
  "ventre>pilVentreBrasCorps": { E1: [190, 9, 40], E2: [190, 9, -40], W1: [192, 6, 61], W2: [192, 6, -61] },
  "flexionAvant>pilRollUpDos": { P: [130, 11.5, 0], N: [120, 60, 0], H: [132, 76, 0], E1: [145, 60, 18], E2: [145, 60, -18], W1: [170, 58, 16], W2: [170, 58, -16], courbe: -5 },
};
export function passage(a, b, nomA, nomB) {
  const p = PASSAGES[`${nomA}>${nomB}`], inverse = PASSAGES[`${nomB}>${nomA}`];
  if (!p && !inverse) return null;
  const o = copie(p ? a : b);
  const { courbe = 0, ...geste } = p || inverse;
  Object.assign(o, geste);
  const u = [o.N[0] - o.P[0], o.N[1] - o.P[1]], l = Math.hypot(...u) || 1;
  o.front = [u[1] / l, -u[0] / l, 0];
  if (!D3[p ? nomA : nomB]?.bassin) o.bassin = o.front;
  o.reglage[0] = courbe;
  return o;
}
// Instant t (0 à 1) du trajet, avec son éventuel geste de passage
export function trajet(a, b, via, t) {
  if (!via) return { a, b, t };
  return t < 0.5 ? { a, b: via, t: t * 2 } : { a: via, b, t: t * 2 - 1 };
}
