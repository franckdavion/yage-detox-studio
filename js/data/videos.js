// Boucles vidéo des exercices (MP4 H.264, sans son, boucle sans coupure).
// Pour ajouter une vidéo : déposer le fichier dans assets/videos/ puis ajouter une ligne ci-dessous.
//   "id-de-l-exercice": "assets/videos/fichier.mp4"                       → même vidéo pour les deux avatars
//   "id-de-l-exercice": { femme: "assets/videos/a.mp4", homme: "assets/videos/b.mp4" }
//   zoom: 1        → agrandissement dans le cercle du lecteur (1,12 par défaut)
//   cadrage: "50% 78%" → point de la vidéo gardé visible quand une carte la recadre (centre par défaut)
//   miroir: false  → ne pas retourner la vidéo pour le côté gauche (elle montre déjà les deux côtés)
//   souffle: true → la vidéo dure un cycle de souffle (inspiration sur les 40 % premiers, expiration ensuite) :
//                   le lecteur la cale sur le souffle de l'utilisateur pendant la tenue.
// Aujourd'hui tous les exercices sont montrés par le coach 3D : la liste est vide, mais une vidéo ajoutée ici le remplacerait.
export const VIDEOS = {
};

// { src, souffle } pour une posture et un avatar ("femme" | "homme"), ou null
export function videoFor(posture, avatar = "femme") {
  const v = posture?.rendu3d || VIDEOS[posture?.id];
  if (!v) return null;
  if (typeof v === "string") return { src: v, souffle: false, zoom: 1.12, cadrage: "50% 50%", miroir: true };
  const src = v.src || v[avatar] || v.femme || v.homme;
  return src ? { src, souffle: !!v.souffle, zoom: v.zoom ?? 1.12, cadrage: v.cadrage || "50% 50%", miroir: v.miroir !== false } : null;
}
