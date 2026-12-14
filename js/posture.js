// Comparaison de la posture de l'élève avec celle du coach : angles des articulations, score et conseil.
// Les angles sont mesurés en trois dimensions : l'élève peut se placer de face, de profil ou de trois quarts.
// Points attendus, par côté « r » ou « l » : epaule, coude, poignet, hanche, genou, cheville → [x, y (vers le haut), z, visibilité]
const v = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const angle = (u, w) => { const n = Math.hypot(...u) * Math.hypot(...w); return n ? (Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / n))) * 180) / Math.PI : 0; };
const milieu = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.min(a[3] ?? 1, b[3] ?? 1)];
const ARTICULATIONS = { coude: ["epaule", "coude", "poignet"], epaule: ["coude", "epaule", "hanche"], hanche: ["epaule", "hanche", "genou"], genou: ["hanche", "genou", "cheville"] };
const POIDS = { coude: 0.6, epaule: 0.8, hanche: 1.3, genou: 1.2, buste: 1.5 };
const VISIBLE = 0.55;

// Angles d'un corps ; une articulation cachée est simplement ignorée
export function mesurer(corps) {
  const o = {};
  for (const c of ["r", "l"]) for (const [nom, [a, b, d]] of Object.entries(ARTICULATIONS)) {
    const p = [a, b, d].map((x) => corps[x + "_" + c]);
    if (p.some((q) => !q || (q[3] ?? 1) < VISIBLE)) continue;
    o[nom + "_" + c] = angle(v(p[1], p[0]), v(p[1], p[2]));
  }
  const { epaule_r: a, epaule_l: b, hanche_r: d, hanche_l: e } = corps;
  if (a && b && d && e) {
    const m = milieu(a, b), h = milieu(d, e);
    if (Math.min(m[3], h[3]) >= VISIBLE) o.buste = angle(v(h, m), [0, 1, 0]);
  }
  return o;
}

const COTE = { r: "droit", l: "gauche" }, COTE_F = { r: "droite", l: "gauche" };
// Conseil selon l'articulation et le sens de l'écart (plus : l'élève est plus ouvert que le coach)
const CONSEILS = {
  coude: { plus: (c) => `Plie un peu plus le coude ${COTE[c]}.`, moins: (c) => `Allonge un peu plus le bras ${COTE[c]}.` },
  epaule: { plus: (c) => `Rapproche le bras ${COTE[c]} du buste.`, moins: (c) => `Éloigne un peu plus le bras ${COTE[c]} du buste.` },
  hanche: { plus: (c) => `Rapproche un peu le buste et la cuisse ${COTE_F[c]}.`, moins: (c) => `Ouvre un peu plus la hanche ${COTE_F[c]}.` },
  genou: { plus: (c) => `Plie un peu plus le genou ${COTE[c]}.`, moins: (c) => `Allonge un peu plus la jambe ${COTE_F[c]}.` },
  buste: { plus: () => "Redresse un peu le buste.", moins: () => "Incline un peu plus le buste." },
};
const TOLERANCE = 20, DOUCE = 45, MARGE = 45;

// cible et depart : angles du coach dans la posture et avant d'y entrer. Entre les deux, l'élève est en chemin :
// on ne lui demande jamais d'aller plus loin dans l'étirement que ce qui est confortable.
export function comparer(eleve, cible, depart = {}) {
  let somme = 0, poids = 0, pire = null;
  for (const [cle, voulu] of Object.entries(cible)) {
    const reel = eleve[cle];
    if (reel === undefined) continue;
    const [nom, c] = cle.split("_"), ecart = reel - voulu, avant = depart[cle];
    const enChemin = avant !== undefined && Math.abs(avant - voulu) > 15 && Math.sign(avant - voulu) === Math.sign(ecart) && Math.abs(ecart) < Math.abs(avant - voulu) * 0.75;
    const trop = Math.max(0, Math.abs(ecart) - (enChemin ? DOUCE : TOLERANCE)), p = POIDS[nom] * (1 + Math.min(3, Math.abs((avant ?? voulu) - voulu) / 25)); // les articulations qui font la posture comptent davantage
    somme += p * Math.max(0, 1 - trop / MARGE);
    poids += p;
    if (trop > 0 && (!pire || trop * p > pire.gravite)) pire = { gravite: trop * p, cle, ecart, conseil: CONSEILS[nom][ecart > 0 ? "plus" : "moins"](c), enChemin };
  }
  const vus = Object.keys(eleve).filter((k) => cible[k] !== undefined).length;
  // Il faut voir le buste et au moins quatre articulations pour se prononcer
  if (vus < 5 || eleve.buste === undefined) return { score: null, conseil: "Recule un peu : je dois voir ton corps en entier." };
  const score = somme / poids;
  return { score, pire, conseil: pire && score < 0.9 ? (pire.enChemin ? "Si c'est confortable : " + pire.conseil[0].toLowerCase() + pire.conseil.slice(1) : pire.conseil) : "" };
}
// Échange les côtés : exercice fait à gauche, coach affiché en miroir
export const miroir = (m) => Object.fromEntries(Object.entries(m).map(([k, x]) => [k.replace(/_(r|l)$/, (_, c) => (c === "r" ? "_l" : "_r")), x]));

// Plusieurs positions possibles (mouvement rythmé) : on retient la plus proche
export function evaluer(corps, references, cote) {
  const eleve = mesurer(corps);
  const notes = references.map(({ cible, depart }) => (cote === "gauche" ? comparer(eleve, miroir(cible), miroir(depart)) : comparer(eleve, cible, depart)));
  return notes.reduce((a, b) => ((b.score ?? -1) > (a.score ?? -1) ? b : a));
}

// Toutes les phrases possibles, pour enregistrer les voix (.claude/phrases.mjs)
export function tousConseils() {
  const l = ["Recule un peu : je dois voir ton corps en entier."];
  for (const c of Object.values(CONSEILS)) for (const f of Object.values(c)) for (const cote of ["r", "l"]) { const t = f(cote); l.push(t, "Si c'est confortable : " + t[0].toLowerCase() + t.slice(1)); }
  return [...new Set(l)];
}
