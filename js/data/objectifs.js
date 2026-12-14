// Objectifs du générateur de séances : ce que l'élève cherche → muscles, thèmes et disciplines à privilégier.
//   styles  : disciplines où puiser (dans l'ordre de préférence)
//   muscles : zones à étirer · travail : zones à renforcer · themes : thèmes du catalogue
//   durees  : durées proposées, en minutes · fin : posture de clôture
const LIBRE = [5, 10, 15, 20, 30, 45, 60];
export const OBJECTIFS = {
  dos: { titre: "Dos plus léger", sous: "Délier toute la colonne", emoji: "🌿", styles: ["etirements", "yin", "pilates"], muscles: ["lombaires", "dos", "flancs"], travail: [], themes: ["souplesse"], durees: LIBRE },
  hanches: { titre: "Hanches souples", sous: "Ouvrir sans forcer", emoji: "🦋", styles: ["yin", "etirements"], muscles: ["fessiers", "adducteurs", "psoas"], travail: [], themes: ["souplesse"], durees: LIBRE },
  jambes: { titre: "Jambes légères", sous: "Après la marche ou le sport", emoji: "🦵", styles: ["etirements", "yin"], muscles: ["ischios", "mollets", "quadriceps", "psoas"], travail: [], themes: [], durees: LIBRE },
  epaules: { titre: "Nuque et épaules", sous: "Relâcher le haut du corps", emoji: "🕊️", styles: ["etirements", "yin", "pilates"], muscles: ["nuque", "trapezes", "epaules", "poitrine", "triceps", "dos"], travail: [], themes: ["bureau"], durees: [5, 10, 15, 20, 30] },
  centre: { titre: "Centre fort", sous: "Ventre, dos et posture", emoji: "🔥", styles: ["pilates"], muscles: [], travail: ["abdos", "flancs", "lombaires", "dos", "fessiers"], themes: ["energie"], durees: [5, 10, 15, 20, 30] },
  energie: { titre: "Réveil en énergie", sous: "Bien démarrer la journée", emoji: "☀️", styles: ["etirements", "pilates"], muscles: ["psoas", "poitrine"], travail: ["dos", "abdos"], themes: ["energie"], durees: [5, 10, 15, 20, 30] },
  sommeil: { titre: "Mieux dormir", sous: "Ralentir avant la nuit", emoji: "🌙", styles: ["yin", "etirements"], muscles: [], travail: [], themes: ["calme", "lacher-prise"], durees: LIBRE },
  detox: { titre: "Détox digestion", sous: "Torsions et ventre détendu", emoji: "🍃", styles: ["yin", "etirements", "pilates"], muscles: ["flancs"], travail: [], themes: ["detox"], durees: LIBRE },
  bureau: { titre: "Pause bureau", sous: "Sur ta chaise", emoji: "🪑", styles: ["chaise"], muscles: ["nuque", "trapezes", "dos"], travail: [], themes: ["bureau"], durees: [5, 10, 15], debut: "chaise-assise", fin: "chaise-relaxation" },
  yeux: { titre: "Reposer les yeux", sous: "Entre deux écrans", emoji: "👁️", styles: ["yeux"], muscles: [], travail: [], themes: ["ecrans"], durees: [5, 10], debut: "yeux-installation", fin: "yeux-palming" },
};
