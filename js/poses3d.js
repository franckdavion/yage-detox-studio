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
//   tete : tête tournée, en degrés (positif : vers la gauche)   paumes : 1 = paumes vers le ciel   ouvert : pieds qui tombent vers l'extérieur
//   flex : pieds fléchis, orteils vers soi (0 à 1)
//   coussin : bolster sous le dos, [x, hauteur, x, hauteur] de son dessus
//   miroir : même pose, côtés échangés
//   vue : angle de caméra (0 de profil, 90 de face)   inverse : le membre 1 est à gauche
const JAMBES_TAILLEUR = { K1: [171, 13, 34], F1: [189, 6, -7], K2: [171, 13, -34], F2: [174, 6, 9] };
const ASSIS_CHAISE = { K: [165, 50, 10], F: [167, 8, 10], P: [126, 53, 0] };
// Deux mains qui ne font qu'un geste : la droite suit le buste, la gauche suit la droite
const ensemble = (doigts, paume, plus = {}) => [
  { os: "spine_03", doigts, paume, ...plus },
  { os: "hand_r", doigts: [doigts[0], doigts[1], -doigts[2]], paume: [paume[0], paume[1], -paume[2]], ...plus },
];
const croises = (doigts, paume) => ensemble(doigts, paume, { souple: 0.42 });
const frottees = [1, -1].map((c) => ({ os: "spine_03", visage: 1, doigts: [0.35, 0.94, 0], paume: [0, 0, -c], souple: 0.05 }));
const INDEX = { os: "spine_03", visage: 1, doigts: [0, 1, 0.05], paume: [-0.5, 0, 0.85], plis: [0.05, 1.35, 1.4, 1.4], pouce: 0.9 };
const GENOUX_TENUS = { E: [143, 68, 21], tient: [[1, 0.8, "cuisse"], [2, 0.8, "cuisse"]] };
const D3 = {
  debout: { leve: 4.5, vue: 34 },
  assisTailleur: { ...JAMBES_TAILLEUR, P: [148, 11, 0], N: [149, 62, 0], H: [150, 82, 0], E: [154, 37, 25], W: [165, 24, 28], tient: [[1, 0.8, "cuisse"], [2, 0.8, "cuisse"]], vue: 48 },
  assisJambesTendues: { W: [150, 22, 12], E: [134, 40, 24], tient: [[1, 0.42, "cuisse"], [2, 0.42, "cuisse"]] },
  namaste: { ...JAMBES_TAILLEUR, P: [148, 11, 0], N: [150, 62, 0], H: [153, 81, 0], E: [156, 41, 21], W: [170, 52, 2.2], vue: 48 },
  nuqueLaterale: { ...JAMBES_TAILLEUR, P: [148, 11, 0], N: [149, 62, 0], H: [151, 80, 10], E1: [152, 91, 34], W1: [152, 100, 12], tient: ["crane", null], E2: [149, 34, -29], W2: [150, 6, -40], vue: 62 },
  papillon: { P: [142, 11, 0], N: [180, 42, 0], H: [196, 31, 0], K: [158, 13, 37], F: [171, 6, 7], E: [180, 18, 24], W: [174, 12, 8], tient: [[1, 0.75, "orteils"], [2, 0.75, "orteils"]], vue: 40 },
  papillonDroit: { P: [142, 11, 0], N: [162, 58, 0], H: [172, 75, 0], K: [158, 13, 37], F: [171, 6, 7], E: [164, 30, 26], W: [172, 13, 9], tient: [[1, 0.6, "orteils"], [2, 0.6, "orteils"]], vue: 44 },
  dosPapillon: { P: [150, 12, 0], N: [102, 29, 0], H: [84, 32, 0], K: [172, 16, 41], F: [183, 6, 7], E: [116, 9, 37], W: [138, 4.5, 41], paumes: 1, coussin: [138, 4, 66, 28], vue: 30 },
  bebeHeureux: { P: [168, 12, 0], N: [116, 11, 0], H: [97, 11, 0], K: [134, 20, 31], F: [137, 60, 29], E: [112, 36, 27], W: [130, 52, 28], flex: 1, tient: [[1, 0.45, "pied"], [2, 0.45, "pied"]], vue: 32 },
  grenouille: { P: [128, 27, 0], K: [124, 6, 41], F: [88, 5.5, 40], E: [198, 5, 22], W: [222, 4, 14], vue: 32 },
  pigeon: { P: [148, 17, 0], N: [196, 24, 0], H: [215, 17, 0], K1: [184, 6, 22], F1: [176, 5.5, -15], K2: [110, 6, -9], F2: [68, 5.5, -9], vue: 26 },
  figure4: { K2: [170, 51, -10], F2: [206, 38, -10], K1: [172, 44, 36], F1: [172, 55, -5], E: [126, 28, 26], W: [156, 38, -8], tient: [[2, 0.6, "derriere"], [2, 0.6, "derriere"]], vue: 34 },
  squat: { P: [148, 22, 0], N: [162, 68, 0], H: [168, 86, 0], K: [178, 45, 27], F: [166, 8, 17], E: [176, 38, 19], W: [181, 49, 2.4], vue: 42 },
  lezard: { P: [150, 24, 0], N: [196, 42, 0], H: [213, 50, 0], K1: [192, 46, 21], F1: [198, 8, 21], K2: [112, 6, -10], F2: [70, 5.5, -10], E: [207, 22, 13], W: [208, 4, 9], vue: 24 },
  torsion: { P: [160, 13, 0], K1: [176, 9, 34], F1: [213, 6, 44], K2: [176, 21, 35], F2: [213, 14, 44], E1: [98, 6, 43], W1: [99, 5, 69], E2: [98, 6, -43], W2: [99, 5, -69], bassin: [0, 0.35, 1], tete: 55, vue: 38 },
  torsionMain: { P: [160, 13, 0], K1: [158, 9, 40], F1: [194, 6, 52], K2: [156, 21, 38], F2: [193, 14, 49], E1: [126, 14, 34], W1: [148, 27, 34], E2: [98, 6, -43], W2: [99, 5, -69], tient: [[2, 0.85, "cuisse"], null], bassin: [0, 0.35, 1], tete: 55, vue: 38 },
  chatQueue: { P: [160, 14, 0], K1: [200, 7, -3], F1: [165, 8, -22], K2: [150, 16, 37], F2: [188, 8, 44], E1: [122, 14, 34], W1: [144, 25, 34], E2: [130, 8, -33], W2: [152, 9, -27], tient: [[2, 0.85, "cuisse"], [1, 0.2, "pied"]], bassin: [0, 0.1, 1], tete: 30, vue: 24 },
  banane: { N: [112, 10.5, -5], H: [94, 11, -13], E1: [88, 9, 8], W1: [67, 7, -12], E2: [84, 9, -34], W2: [64, 7, -20], K1: [201, 11, -6], F1: [238, 16, -26], K2: [201, 7, -18], F2: [238, 6, -32], vue: 48 },
  heros: { P: [158, 12, 0], N: [110, 29, 0], H: [92, 32, 0], F: [158, 5.5, 20], K: [198, 8, 11], E: [124, 9, 37], W: [146, 4.5, 41], paumes: 1, coussin: [146, 4, 74, 28] },
  diamant: { P: [159, 28, 0], K: [196, 6, 11], F: [153, 11, 10], pointe: 1, N: [160, 80, 0], H: [162, 99, 0], E: [164, 52, 25], W: [180, 30, 13], tient: [[1, 0.55, "cuisse"], [2, 0.55, "cuisse"]], vue: 32 },
  enfant: { P: [112, 23, 0], N: [163, 14, 0], H: [183, 10.5, 0], K: [145, 6, 18], F: [105.5, 5.5, 8], E: [143, 6, 27], W: [119, 4, 25], paumes: 1 },
  enfantBras: { P: [112, 23, 0], N: [163, 21, 0], H: [182, 13, 0], K: [145, 6, 19], F: [105.5, 5.5, 8], E: [190, 8, 20], W: [213, 4, 17] },
  coeurFondant: { courbe: 6, N: [172, 10, 0], H: [191, 10.5, 0], E: [222, 6, 19], W: [248, 4, 17] },
  escargot: { courbe: -6, epaules: -5, P: [106, 47, 0], N: [114, -4, 0], H: [97, 3, 0], K: [77, 19, 12], F: [61, 57, 9], E: [142, 4, 20], W: [125, 26, 11], tient: ["dos", "dos"], vue: 24 },
  flexionAvant: { N: [164, 38, 0], H: [182, 31, 0] },
  quatrePattes: { N: [174, 53, 0], H: [192, 58, 0], E: [172, 28, 20], W: [174, 4, 18] },
  dosCreux: { N: [174, 53, 0], H: [190, 66, 0], E: [172, 28, 20], W: [174, 4, 18] },
  dosRond: { N: [176, 46, 0], H: [185, 27, 0], E: [175, 25, 19], W: [174, 4, 18] },
  demiPapillon: { P: [130, 11, 0], N: [163, 38, -5], H: [181, 31, -8], K1: [141, 8, 49], F1: [156, 6, 12], K2: [176, 9, -10], F2: [216, 6, -11], E1: [180, 14, 20], W1: [192, 4, 12], E2: [180, 14, -34], W2: [192, 4, -30], courbe: -4, vue: 40 },
  demiPapillonG: { P: [130, 11, 0], N: [160, 45, 5], H: [178, 46, 8], K2: [141, 8, -49], F2: [156, 6, -12], K1: [176, 9, 10], F1: [216, 6, 11], E1: [176, 34, 24], W1: [196, 18, 11], E2: [176, 34, -14], W2: [194, 18, 9], courbe: -2, tient: [[1, 0.62, "dessus"], [1, 0.45, "dessus"]], vue: 34 },
  libellule: { flex: 0.6, P: [130, 11, 0], N: [168, 35, 0], H: [186, 29, 0], K: [156, 9, 41], F: [182, 6, 72], E: [184, 14, 22], W: [198, 4, 15], courbe: -2, vue: 52 },
  lacet: { P: [148, 12, 0], N: [167, 59, 0], H: [177, 75, 0], K1: [187, 21, -2], F1: [161, 7, -33], K2: [187, 8, 2], F2: [161, 7, 33], E: [164, 33, 34], W: [166, 11, 33], courbe: -2, tient: [[2, 0.5, "orteils"], [1, 0.5, "orteils"]], vue: 56 },
  doublePigeon: { P: [148, 12, 0], N: [153, 63, 0], H: [157, 83, 0], K1: [181, 18, 31], F1: [181, 18, -11], K2: [179, 7, -32], F2: [179, 6, 9], E: [158, 38, 28], W: [172, 25, 18], tient: [[1, 0.12, "dessus"], [1, 0.75, "dessus"]], vue: 56 },
  cerf: { P: [148, 12, 0], N: [152, 63, 2], H: [155, 82, 3], K1: [177, 8, 38], F1: [138, 6, 51], K2: [180, 8, -34], F2: [182, 6, 6], E1: [130, 32, 30], W1: [120, 4, 22], E2: [176, 38, -5], W2: [172, 20, 24], tient: [null, [1, 0.6, "cuisse"]], vrille: 32, tete: -25, vue: 50 },
  sphinx: { E: [196, 6, 22], W: [219, 4, 15] },
  cobra: { H: [208, 93, 0], W: [204, 4, 19], E: [190, 27, 23] },
  dosContreMur: { mur: 184, P: [166, 10.5, 0], N: [114, 10.5, 0], H: [95, 11, 0], K: [135, 38, 10], F: [165, 65, 9], E: [118, 6, 30], W: [141, 4.5, 34], flex: 0.6, paumes: 1 },
  jambesMur: { mur: 184, E: [106, 7, 34], W: [126, 4.5, 47], paumes: 1 },
  dosAllonge: { E: [118, 6, 27], W: [142, 4.5, 32], z: { F: 14 } },
  savasana: { E: [117, 6, 31], W: [139, 4.5, 41], z: { K: 13, F: 19 }, paumes: 1, ouvert: 38 },
  ventre: { E: [222, 5, 29], W: [232, 4, 8], H: [224, 14, 0] }, pilVentreMains: { H: [226, 13, 0] }, pilVentreBrasCorps: { H: [226, 13, 0], z: { E: 24, W: 19 } },
  jambeCiel: { flex: 0.8, E: [124, 27, 19], W: [146, 44, 9] }, genouxPoitrine: { K: [140, 41, 9], F: [177, 28, 9], E: [124, 35, 27], W: [149, 41, 7], tient: [[1, 0.3, "devant"], [2, 0.3, "devant"]] },
  quadriceps: { leve: 4.5, W1: [141, 78, 11], E1: [143, 106, 20], tient: [[1, 0.1, "pied"], null], vue: 24 },
  brasCroise: { leve: 4.5, E1: [177, 129, -1], W1: [181, 128, -27], E2: [178, 111, -24], W2: [190, 126, -7], vue: 46 },
  triceps: { leve: 4.5, E1: [163, 158, 14], W1: [147, 139, 5], E2: [164, 154, -15], W2: [162, 160, 8], vue: 40 },
  pectoraux: { leve: 4.5, E: [143, 110, 22], W: [133, 87, 3], vue: -28 },
  mollet: { W: [219, 121, 17], E: [203, 104, 22] },
  cloche: { N: [193, 49, 0], H: [203, 33, 0], E1: [197, 32, 24], E2: [197, 33, -24], W1: [202, 31, -2], W2: [204, 35, 2] }, // coudes attrapés
  fenteBasse: { E1: [160, 64, 32], W1: [189, 46, 8], E2: [160, 62, -26], W2: [190, 46, -16], tient: [[1, 0.95, "cuisse"], [1, 0.78, "cuisse"]] },
  // Chaise
  chaiseAssis: { ...ASSIS_CHAISE, E: [137, 69, 23], W: [150, 59, 13], tient: [[1, 0.62, "cuisse"], [2, 0.62, "cuisse"]] },
  chaiseBrasJoints: { ...ASSIS_CHAISE, E: [134, 118, 19], W: [134, 140, 2.2], tient: ensemble([0, 1, 0.02], [0, 0, -1], { souple: 0.05 }), vue: 40 },
  chaiseMainsCoeur: { ...ASSIS_CHAISE, H: [139, 106, 0], E: [138, 68, 24], W: [150, 79, 2.2], tient: ensemble([0.42, 0.9, 0.02], [0, 0, -1], { souple: 0.05 }), vue: 40 },
  chaiseBrasHaut: { ...ASSIS_CHAISE, E: [135, 116, 23], W1: [134.5, 139, 8], W2: [133.5, 139, -8], tient: croises([0.02, 0.22, -1], [0, 1, 0.22]), vue: 34 },
  chaiseDoigtsBas: { ...ASSIS_CHAISE, E: [146, 72, 22], W1: [163.5, 63, 8], W2: [162.5, 63, -8], tient: croises([0.22, 0, -1], [1, -0.15, 0.22]), vue: 34 },
  chaiseBrasDevant: { ...ASSIS_CHAISE, E: [154, 86, 21], W1: [177, 87.5, 8], W2: [177, 86.5, -8], courbe: -4, tient: croises([0.22, 0, -1], [1, 0, 0.22]), vue: 34 },
  chaiseLateral: { ...ASSIS_CHAISE, N: [128, 91, 11], H: [129, 107, 23], E2: [132, 119, 4], W2: [132, 138, 27], E1: [133, 106, 46], W1: [128, 128, 38], tient: ["poignet", null], vue: 62 },
  chaiseNuque: { ...ASSIS_CHAISE, N: [130, 89, 0], H: [144, 99, 0], courbe: -2, E: [158, 101, 15], W: [140, 110, 8], tient: ["nuque", "nuque"], vue: 38 },
  chaiseCoeur: { ...ASSIS_CHAISE, courbe: 3.5, N: [131, 91, 0], H: [132, 110, 0], E: [113, 73, 27], W1: [115, 57, 8], W2: [115, 58, -8], tient: croises([0, -0.3, -1], [-1, -0.2, 0.1]), vue: -4 },
  chaiseDosCreux: { ...ASSIS_CHAISE, ...GENOUX_TENUS, courbe: 5.5, N: [138, 89, 0], H: [140, 108, 0] },
  chaiseDosRond: { ...ASSIS_CHAISE, ...GENOUX_TENUS, N: [137, 85, 0], H: [150, 74, 0] },
  chaiseTorsion: { ...ASSIS_CHAISE, E1: [107, 69, 33], W1: [110, 48, 24], E2: [146, 70, -8], W2: [152, 60, 8], tient: [{ os: "pelvis", doigts: [-0.45, -0.9, 0], paume: [0.2, -0.1, -1], souple: 0.45 }, [1, 0.6, "cuisse"]], vrille: 40, tete: -22, vue: 40 },
  chaiseSciatique: { ...ASSIS_CHAISE, N: [137, 89, 0], H: [145, 106, 0], K1: [156, 57, 34], F1: [163, 59, -6], E1: [140, 70, 38], W1: [152, 62, 28], E2: [152, 72, -22], W2: [160, 64, -5], flex: 0.6, tient: [[1, 0.8, "cuisse"], [1, 0.8, "dessus"]], vue: 42 },
  chaiseRelax: { ...ASSIS_CHAISE, K: [163, 50, 9], F: [163, 8, 9], N: [178, 68, 0], H: [194, 55, 0], E: [184, 42, 27], W: [182, 18, 23] },
  // Yoga des yeux (gros plan du visage, assis) : mains en coque, petits cercles, doigt tendu, stylos
  yeuxRepos: { ...ASSIS_CHAISE, E: [137, 69, 23], W: [150, 59, 13], tient: [[1, 0.62, "cuisse"], [2, 0.62, "cuisse"]] },
  yeuxDevant: { ...ASSIS_CHAISE, E: [146, 70, 28], W: [168, 84, 17] },
  yeuxDevantD: { ...ASSIS_CHAISE, E1: [146, 70, 28], W1: [168, 84, 17], E2: [137, 69, -23], W2: [150, 59, -13], tient: [null, [2, 0.62, "cuisse"]] },
  yeuxDevantG: { ...ASSIS_CHAISE, E2: [146, 70, -28], W2: [168, 84, -17], E1: [137, 69, 23], W1: [150, 59, 13], tient: [[1, 0.62, "cuisse"], null] },
  yeuxFrotte0: { ...ASSIS_CHAISE, E: [142, 70, 27], W1: [154, 78, 2.2], W2: [154, 81.5, -2.2], tient: frottees },
  yeuxFrotte1: { ...ASSIS_CHAISE, E: [142, 70, 27], W1: [154, 81.5, 2.2], W2: [154, 78, -2.2], tient: frottees },
  yeuxOuvre: { ...ASSIS_CHAISE, E: [154, 78, 27], W1: [158, 98, 13], W2: [158, 98, -13], tient: [1, -1].map((c) => ({ os: "spine_03", visage: 1, doigts: [0, 0.95, -0.2 * c], paume: [-1, 0, -0.2 * c], souple: 0.16 })) },
  yeuxPalming: { ...ASSIS_CHAISE, E: [156, 82, 24], W: [147, 108, 7], tient: ["paumes", "paumes"] },
  yeuxCache: { ...ASSIS_CHAISE, E1: [156, 82, 24], W1: [147, 108, 7], E2: [137, 69, -23], W2: [150, 59, -13], tient: ["paume", [2, 0.62, "cuisse"]] },
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((i) => ["yeuxOrbite" + i, { ...ASSIS_CHAISE, E: [154, 84, 31], W: [150, 102, 12], tient: [{ orbite: (i * Math.PI) / 4 }, { orbite: (i * Math.PI) / 4 }] }])),
  yeuxDoigtLoin: { ...ASSIS_CHAISE, E1: [137, 69, 23], W1: [150, 59, 13], E2: [155, 84, -17], W2: [174, 98, -2], tient: [[1, 0.62, "cuisse"], INDEX] },
  yeuxDoigtPres: { ...ASSIS_CHAISE, E1: [137, 69, 23], W1: [150, 59, 13], E2: [146, 74, -27], W2: [157, 98, -2], tient: [[1, 0.62, "cuisse"], INDEX] },
  yeuxPouce: { ...ASSIS_CHAISE, E1: [137, 69, 23], W1: [150, 59, 13], E2: [155, 88, -14], W2: [180, 103, -2], tient: [[1, 0.62, "cuisse"], { os: "spine_03", visage: 1, doigts: [1, -0.05, 0.12], paume: [0, 0.05, 1], plis: [1.35, 1.4, 1.4, 1.4] }] },
  ...Object.fromEntries([4.5, 9.5, 14.5].map((z, i) => ["yeuxStylos" + i, { ...ASSIS_CHAISE, E: [148, 72, 26], W1: [168, 91, z + 2], W2: [168, 91, -z - 2], tient: [1, -1].map((c) => ({ os: "spine_03", visage: 1, doigts: [0.8, 0.05, -0.6 * c], paume: [-0.6, 0, -0.8 * c], plis: [1.3, 1.35, 1.4, 1.4], pouce: 0.8 })) }])),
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
  pilSireneHaut: { front: [0.25, 0, 1], K1: [180, 6, 8], F1: [172, 5.5, -22], K2: [186, 8, 22], F2: [158, 5.5, 30], E1: [146, 92, 4], W1: [150, 117, 4], E2: [179, 34, -1], W2: [197, 4, 1], vue: 8 },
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
  for (const k of ["tete", "paumes", "ouvert"]) if (d[k]) o[k] = [d[k]];
  if (d.coussin) o.coussin = d.coussin;
  if (d.flex || ALLONGES.test(nom)) o.allonge = [d.flex ? -d.flex : 1];
  return o;
}

// Position du mur (en unités de pose) si l'exercice en demande un
export const murDe = (noms, accessoire) => noms.map((n) => D3[n]?.mur).find(Boolean) || (accessoire === "mur" ? 224 : 0);

export const copie = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [...v]]));

// Gestes de passage : quand aller tout droit d'une pose à l'autre ferait traverser le corps ou le tapis.
// Chaque entrée modifie une copie de la pose de départ (« depart>arrivée »).
const PASSAGES = {
  // Sur chaise : les bras s'ouvrent par les côtés, les mains jointes passent devant le visage, les coudes s'ouvrent avant de se fermer
  "chaiseAssis>chaiseBrasJoints": { E1: [130, 90, 44], E2: [130, 90, -44], W1: [132, 98, 68], W2: [132, 98, -68], tient: null },
  "chaiseMainsCoeur>chaiseBrasJoints": { H: [132, 108, 0], E1: [146, 92, 21], E2: [146, 92, -21], W1: [160, 112, 2.2], W2: [160, 112, -2.2] },
  "chaiseDoigtsBas>chaiseBrasHaut": { E1: [154, 98, 22], E2: [154, 98, -22], W1: [172, 112, 8], W2: [171, 112, -8], tient: croises([0.1, 0.1, -1], [0.75, 0.7, 0.2]) },
  "chaiseAssis>chaiseLateral": { E1: [133, 112, 27], E2: [132, 117, -15], W1: [128, 136, 7], W2: [132, 142, 1], N: [128, 91, 0], H: [130, 109, 0], tient: ["poignet", null] },
  "chaiseAssis>chaiseNuque": { H: [130, 109, 0], E1: [122, 110, 42], E2: [122, 110, -42], W1: [122, 107, 8], W2: [122, 107, -8], tient: ["nuque", "nuque"] },
  "chaiseAssis>chaiseCoeur": { E1: [116, 70, 38], E2: [116, 70, -38], W1: [118, 50, 34], W2: [118, 50, -34], tient: null },
  "pilBoule>pilBouleArriere": { P: [152, 17, 0], N: [107, 43, 0], H: [106, 63, 0], K1: [146, 57, 10], K2: [146, 57, -10], F1: [183, 39, 9], F2: [183, 39, -9], E1: [122, 50, 34], E2: [122, 50, -34], courbe: -6 }, // la boule roule sans changer de forme
  // Les bras passent sur les côtés avant de venir derrière la tête
  "dosGenouxPlies>pilDosMainsTete": { E1: [108, 8, 46], E2: [108, 8, -46], W1: [90, 22, 42], W2: [90, 22, -42] },
  // Les hanches reculent en arc autour des genoux
  "quatrePattes>enfant": { P: [109, 32, 0], N: [160, 32, 0], H: [180, 27, 0], K1: [138, 6, 16], K2: [138, 6, -16], F1: [99, 5.5, 8], F2: [99, 5.5, -8], E1: [172, 14, 42], E2: [172, 14, -42], W1: [166, 4, 66], W2: [166, 4, -66] },
  "quatrePattes>enfantBras": { P: [109, 34, 0], N: [160, 41, 0], H: [180, 38, 0], K1: [134, 6, 15], K2: [134, 6, -15], F1: [95, 5.5, 9], F2: [95, 5.5, -9], E1: [186, 20, 18], E2: [186, 20, -18], W1: [205, 4, 17], W2: [205, 4, -17] },
  "pilAppuiJambesHaut>pilAppuiJambesBas": { K1: [186, 35, 21], K2: [186, 35, 5], F1: [219, 55, 31], F2: [219, 55, 19] }, // les jambes dessinent un arc de cercle
  // Hanches qui montent, genoux groupés, puis les jambes passent derrière la tête
  "dosGenouxPlies>escargot": { P: [140, 40, 0], N: [104, 10, 0], H: [87, 12, 0], K1: [108, 62, 10], K2: [108, 62, -10], F1: [146, 75, 9], F2: [146, 75, -9], E1: [126, 6, 25], E2: [126, 6, -25], W1: [148, 4, 22], W2: [148, 4, -22], courbe: -5 },
  // Assise entre les talons, puis le dos s'allonge sur le coussin
  "diamant>heros": { P: [158, 14, 0], N: [154, 66, 0], H: [155, 85, 0], K1: [198, 8, 11], K2: [198, 8, -11], F1: [158, 5.5, 19], F2: [158, 5.5, -19], E1: [138, 40, 30], E2: [138, 40, -30], W1: [130, 18, 30], W2: [130, 18, -30], pointe: 0 },
  // Le genou se relève, la jambe passe sur le côté, puis se pose
  "assisTailleur>cerf": { K1: [168, 38, 30], F1: [200, 24, 14], E1: [136, 36, 32], W1: [126, 10, 28], tient: [null, [2, 0.8, "cuisse"]] },
  // Le bras monte par le côté, sans passer devant le visage
  "assisTailleur>nuqueLaterale": { E1: [150, 78, 43], W1: [152, 100, 50] },
  "debout>triceps": { E1: [162, 160, 20], W1: [164, 185, 17], E2: [176, 120, -19], W2: [186, 143, -10] },
  "debout>cloche": { P: [150, 84, 0], N: [200, 92, 0], H: [219, 92, 0], E1: [196, 66, 17], E2: [196, 66, -17], W1: [193, 43, 10], W2: [193, 43, -10] },
  "dosAllonge>bebeHeureux": { K1: [152, 42, 24], K2: [152, 42, -24], F1: [183, 60, 25], F2: [183, 60, -25], E1: [116, 35, 24], E2: [116, 35, -24], W1: [134, 56, 19], W2: [134, 56, -19] },
  // Le pied se pose d'abord entre les mains, puis les mains viennent sur la cuisse par le dessus
  "quatrePattes>fenteBasse": { P: [142, 34, 0], N: [175, 75, 0], H: [190, 88, 0], K1: [192, 38, 10], F1: [195, 6, 10], K2: [118, 6, -10], F2: [80, 6, -10], E1: [188, 62, 34], E2: [188, 62, -30], W1: [207, 62, 17], W2: [207, 62, -16], tient: null },
  // Les mains se lèvent pendant que la jambe se plie ou s'ouvre
  "assisJambesTendues>demiPapillon": { P: [130, 11, 0], N: [140, 62, 0], H: [145, 80, 0], K1: [150, 16, 43], F1: [170, 12, 12], E1: [152, 48, 29], E2: [152, 48, -29], W1: [175, 44, 18], W2: [175, 44, -22], tient: null },
  "assisJambesTendues>demiPapillonG": { P: [130, 11, 0], N: [140, 62, 0], H: [145, 80, 0], K2: [150, 16, -43], F2: [170, 12, -12], E1: [152, 48, 29], E2: [152, 48, -24], W1: [177, 46, 18], W2: [175, 48, -8], tient: null },
  "pilJambeIsoleeG>pilJambeIsolee": { K1: [148, 50, 9], K2: [148, 50, -9], F1: [186, 42, 8], F2: [186, 42, -8], E1: [130, 44, 33], E2: [130, 44, -33], W1: [152, 66, 17], W2: [152, 66, -17], tient: null },
  "dosGenouxPlies>torsionMain": { K1: [170, 29, 30], K2: [164, 40, 16], F1: [202, 7, 39], F2: [200, 17, 26], E1: [131, 30, 36], W1: [150, 47, 33], E2: [124, 7, -40], W2: [132, 6, -62], tient: null },
  "dosGenouxPlies>chatQueue": { K1: [198, 24, 8], F1: [190, 8, -14], K2: [160, 48, 8], F2: [195, 52, 16], E1: [131, 30, 36], W1: [150, 47, 33], E2: [130, 8, -38], W2: [150, 10, -46], tient: null },
  // Les jambes se décroisent ou se croisent l'une après l'autre, sans se traverser
  "assisTailleur>papillon": { K2: [165, 16, -38], F2: [174, 8, -8], K1: [168, 22, 34], F1: [196, 10, 8], tient: null },
  "assisTailleur>papillonDroit": { K2: [165, 16, -38], F2: [174, 8, -8], K1: [168, 22, 34], F1: [196, 10, 8], tient: null },
  "assisTailleur>dosPapillon": { K2: [165, 16, -38], F2: [174, 8, -8], K1: [168, 22, 34], F1: [196, 10, 8], tient: null },
  "assisJambesTendues>assisTailleur": { P: [139, 12, 0], N: [140, 64, 0], H: [141, 84, 0], K2: [163, 25, -30], F2: [185, 7, 0], K1: [165, 26, 24], F1: [204, 13, 8] },
  "assisTailleur>lacet": { K1: [174, 42, 16], F1: [186, 34, -22], K2: [183, 8, -16], F2: [176, 6, 23], tient: null },
  "assisTailleur>doublePigeon": { K1: [168, 38, 30], F1: [192, 42, -2], K2: [177, 9, -33], F2: [181, 6, 9], E1: [152, 48, 36], E2: [156, 46, -32], W1: [165, 62, 27], W2: [172, 44, -24], tient: null },
  "dosGenouxPlies>figure4": { K1: [182, 44, 28], F1: [190, 62, -5], K2: [192, 36, -10], F2: [216, 6, -10], E1: [134, 14, 30], E2: [134, 14, -30], W1: [156, 24, 26], W2: [156, 24, -26], tient: null },
  "chaiseAssis>chaiseSciatique": { K1: [160, 66, 28], F1: [184, 77, 2] },
  "quatrePattes>lezard": { P: [138, 36, 0], N: [184, 50, 0], H: [202, 56, 0], E1: [187, 28, 15], W1: [190, 4, 11], K1: [167, 30, 40], F1: [136, 13, 43], K2: [118, 6, -10], F2: [80, 6, -10] },
  "debout>pectoraux": { E1: [147, 113, 29], E2: [147, 113, -29], W1: [140, 89, 30], W2: [140, 89, -30] },
  "quatrePattes>pigeon": { P: [130, 41, 0], K1: [161, 19, 13], F1: [125, 12, 1] },
  "dosAllonge>banane": { E1: [113, 34, 18], E2: [113, 34, -18], W1: [112, 57, 13], W2: [112, 57, -13] },
  "ventre>pilVentreBrasCorps": { E1: [190, 9, 40], E2: [190, 9, -40], W1: [192, 6, 61], W2: [192, 6, -61] },
  "flexionAvant>pilRollUpDos": { P: [130, 11.5, 0], N: [120, 60, 0], H: [132, 76, 0], E1: [145, 60, 18], E2: [145, 60, -18], W1: [170, 58, 16], W2: [170, 58, -16], courbe: -5 },
};
export function passage(a, b, nomA, nomB) {
  const p = PASSAGES[`${nomA}>${nomB}`], inverse = PASSAGES[`${nomB}>${nomA}`];
  if (!p && !inverse) return null;
  const o = copie(p ? a : b);
  const { courbe = 0, pointe, ...geste } = p || inverse;
  if (!geste.tient && ![nomA, nomB].every((n) => D3[n]?.tient)) delete o.tient;
  Object.assign(o, geste);
  if (!o.tient) delete o.tient; // tient: null → les mains se libèrent pendant le passage
  const u = [o.N[0] - o.P[0], o.N[1] - o.P[1]], l = Math.hypot(...u) || 1;
  o.front = [u[1] / l, -u[0] / l, 0];
  if (!D3[p ? nomA : nomB]?.bassin) o.bassin = o.front;
  o.reglage[0] = courbe;
  if (pointe !== undefined) o.reglage[3] = pointe;
  return o;
}
// Instant t (0 à 1) du trajet, avec son éventuel geste de passage
export function trajet(a, b, via, t) {
  if (!via) return { a, b, t };
  return t < 0.5 ? { a, b: via, t: t * 2 } : { a: via, b, t: t * 2 - 1 };
}
