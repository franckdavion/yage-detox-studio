// La voix mène, le corps suit : pour chaque phrase lue, où en est le geste du coach.
// entree : avancée du geste à la fin de chaque phrase d'installation (0 = position de départ, 1 = posture ;
//          jusqu'à 2 pour un mouvement rythmé dont l'installation montre aussi le second temps).
// par    : "expire" quand le mouvement rythmé commence par sa pose d'expiration.
// direct : en sortie, le coach revient droit au départ, sans repasser par la pose d'inspiration.
// sortie : avancée restante à la fin de chaque phrase de sortie (par défaut, tout se fait sur la première).
const PLANS = {
  "papillon": { entree: [0.35, 0.5, 0.8, 1, 1, 1] },
  "papillon-allonge": { entree: [0, 0.25, 0.75, 1, 1] },
  "banane": { entree: [0.5, 0.7, 1, 1, 1] },
  "escargot": { entree: [0, 0.5, 1, 1, 1] },
  "coeur-fondant": { entree: [0.6, 0.7, 1, 1, 1] },
  "jambes-mur": { entree: [0, 0.2, 0.85, 1, 1] },
  "diamant": { entree: [0.8, 1, 1, 1] },
  "sphinx": { entree: [0, 1, 1, 1, 1] },
  "double-pigeon": { entree: [0.3, 0.55, 0.85, 1, 1, 1] },
  "grenouille": { entree: [0, 0.6, 1, 1] },
  "bebe-heureux": { entree: [0.5, 1, 1, 1, 1] },
  "chenille": { entree: [0, 0, 0.15, 1] },
  "lezard": { entree: [0, 0.55, 1, 1, 1] },
  "cerf-endormi": { entree: [0.45, 0.45, 0.6, 1] },
  "demi-papillon": { entree: [0, 0.35, 0.45, 1, 1] },
  "heros-couche": { entree: [0.25, 0.5, 0.5, 1, 1] },
  "cygne": { entree: [0.5, 0.75, 0.8, 1, 1] },
  "lacet": { entree: [0.3, 0.65, 0.85, 1] },
  "libellule": { entree: [0.4, 0.5, 1] },
  "guirlande": { entree: [0, 0.85, 1, 1] },
  "enfant": { entree: [0.15, 1, 1, 1] },
  "cloche": { entree: [0, 0, 0.9, 1, 1] },
  "torsion-dos": { entree: [0.35, 0.8, 1, 1] },
  "chat-queue": { entree: [0.45, 0.7, 1, 1] },
  "savasana": { entree: [0.6, 1, 1, 1, 1] },

  "chaise-ouverture-bras": { entree: [0, 0, 0, 0, 1, 2], direct: true },
  "chaise-trapezes": { entree: [0.3, 0.7, 1, 1] },
  "chaise-etirement-haut": { entree: [0.3, 1, 2], direct: true },
  "chaise-lateral": { entree: [0.45, 0.55, 1, 1] },
  "chaise-nuque": { entree: [0.5, 0.8, 0.9, 1] },
  "chaise-coeur": { entree: [0.5, 0.7, 1, 1] },
  "chaise-dos-creux-rond": { entree: [0, 1, 2, 2], direct: true },
  "chaise-torsion": { entree: [0.35, 0.6, 1, 1] },
  "chaise-sciatique": { entree: [0.75, 0.85, 0.85, 1, 1, 1] },
  "chaise-relaxation": { entree: [0, 0.9, 1, 1, 1], sortie: [0.2, 0, 0] },

  "etir-chat-vache": { entree: [0, 1, 2, 2], direct: true },
  "etir-genoux-poitrine": { entree: [0, 1, 1, 1] },
  "etir-torsion-allongee": { entree: [0.35, 0.5, 1, 1] },
  "etir-enfant-bras": { entree: [0.5, 0.9, 1, 1] },
  "etir-cobra": { entree: [0, 0, 1, 1] },
  "etir-ischios-assis": { entree: [0.35, 0.4, 1, 1] },
  "etir-quadriceps": { entree: [0, 0.75, 1, 1] },
  "etir-mollets": { entree: [0.3, 0.6, 1, 1] },
  "etir-jambe-ciel": { entree: [0.25, 1, 1, 1] },
  "etir-fente-basse": { entree: [0.4, 0.6, 1, 1] },
  "etir-figure-quatre": { entree: [0, 0.5, 0.8, 1] },
  "etir-papillon": { entree: [0.5, 0.7, 1] },
  "etir-epaule-croisee": { entree: [0, 0.5, 1, 1] },
  "etir-triceps": { entree: [0.45, 0.75, 1, 1] },
  "etir-pectoraux": { entree: [0.6, 0.8, 1, 1] },
  "etir-nuque-laterale": { entree: [0, 0.55, 1, 1] },

  "pil-torsion-colonne": { entree: [0, 1] },
  "pil-nage-prep": { entree: [1, 1] },
  "pil-cote-rotation": { entree: [0, 0.4, 1] },
  "pil-abdos-prep": { entree: [0, 1] },
  "pil-roll-up": { entree: [1, 1] },
  "pil-etirement-jambe": { entree: [0.5, 1] },
  "pil-roulement-obliques": { entree: [0.8, 1] },
  "pil-brasse-prep": { entree: [1, 1] },
  "pil-flexion-laterale": { entree: [1, 1] },
  "pil-ballon": { entree: [1, 1], par: "expire" },
  "pil-ciseaux": { entree: [0.6, 1] },
  "pil-cygne-prep": { entree: [1, 1], par: "expire" },
  "pil-cercles-hanches": { entree: [0.1, 1], par: "expire" },
  "pil-pompes-prep": { entree: [0.15, 1], par: "expire" },
  "pil-chat": { entree: [1], direct: true },
  "pil-sirene": { entree: [0.4, 1] },

  // Yoga des yeux : les mains se placent ; sans les mains, le regard montre déjà l'exercice quand la voix le décrit
  "yeux-installation": { entree: [0, 0, 0, 0] },
  "yeux-palming": { entree: [0.655, 1, 1, 1] },
  "yeux-massage": { entree: [0.3, 1, 1, 1] },
  "yeux-fixation": { entree: [0, 0, 0] },
  "yeux-papillon": { entree: [0, 1, 1] },
  "yeux-ecrire": { entree: [0, 1] },
  "yeux-tete-mobile": { entree: [0, 1] },
  "yeux-clignements": { entree: [1, 1] },
};

export const planDe = (p) => {
  const plan = PLANS[p.id] || {}, n = p.entree?.length || 1;
  const entree = plan.entree || Array.from({ length: n }, (_, i) => Math.min(1, (i + 1) / Math.max(1, n - 1))); // posture inconnue : réparti sur les phrases
  return { entree, sortie: plan.sortie || [0], par: plan.par || "", direct: !!plan.direct, finale: entree[entree.length - 1] };
};

// --- Deuxième côté : la droite et la gauche s'échangent dans ce qui est lu et affiché ---
const MASC = "bras|genou|pied|côté|coude|poignet|flanc|talon|index|œil|fessier|mollet|tibia|gros orteil|ischion|avant-bras";
const FEM = "jambe|main|épaule|cheville|hanche|fesse|cuisse|omoplate|oreille|joue|paume|à|la|vers la|plante du pied";
const COTES = new RegExp(`(^|[^\\p{L}])(${MASC}|${FEM}) (droite|droit|gauche)(?!\\p{L})`, "giu");
const estMasc = new RegExp(`^(${MASC})$`, "iu");
export const enMiroir = (t) => t && t.replace(COTES, (_, av, nom, cote) => `${av}${nom} ${cote.toLowerCase() === "gauche" ? (estMasc.test(nom) ? "droit" : "droite") : "gauche"}`);
// … et il n'y a plus de côté à changer
export const sansChangement = (t) => t
  .replace(/,? (puis|et) change de (côté|jambe)/giu, "").replace(/ ?Change de (côté|jambe)\./giu, "").replace(/ avant (de changer de côté|l'autre côté)/giu, "").trim();

// Conseil dit pendant la tenue : découpé en phrases qui tiennent dans un souffle, « inspire… » et « expire… » séparés
const LONG = 72;
export function morceaux(t) {
  if (!t) return [];
  const propre = (x) => { x = x.trim().replace(/\s*[,;:]$/, ""); return x && x[0].toUpperCase() + x.slice(1) + (/[.!?]$/.test(x) ? "" : "."); };
  const parts = /^inspire/i.test(t) ? t.split(/(?<=[,;.])(?<!pause,) (?=(?:puis |sans pause, )?expire)/i) : [t];
  const out = [];
  for (const p of parts) {
    if (p.length <= 88) { out.push(p); continue; }
    let ligne = "";
    for (const bout of p.split(/(?<=[;.]) /)) {
      if (ligne && (ligne + " " + bout).length > LONG) { out.push(ligne); ligne = bout; } else ligne = ligne ? ligne + " " + bout : bout;
    }
    out.push(ligne);
  }
  return out.length > 1 ? out.map(propre) : [t];
}

// Geste en cours : il part quand la phrase commence et arrive avec elle, sans jamais se presser
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export class Geste {
  constructor(v = 0) { this.de = this.vers = this.v = v; this.t0 = 0; this.duree = 1; this.depuis = 0; }
  // vers : avancée visée ; t : instant ; parole : durée estimée de la phrase
  aller(vers, t, parole = 3000) {
    if (vers === this.vers) return;
    this.de = this.valeur(t);
    if (this.de === 0) this.depuis = t;
    this.vers = vers;
    this.t0 = t + 350; // le temps d'entendre le premier mot
    this.duree = Math.max(900 + 2700 * Math.abs(vers - this.de), Math.min(parole * 0.95, 6500));
  }
  valeur(t) { return (this.v = this.de + (this.vers - this.de) * ease(Math.max(0, Math.min(1, (t - this.t0) / this.duree)))); }
  get fin() { return this.de === this.vers ? 0 : this.t0 + this.duree; }
}
