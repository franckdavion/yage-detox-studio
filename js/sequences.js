// Générateur de séances : objectif, niveau et durée, dans le respect des contraintes du profil
import { allPostures, warningsFor } from "./store.js";
import { OBJECTIFS } from "./data/objectifs.js";
import { musclesDe } from "./data/muscles.js";
import { posesFor } from "./animation.js";

const TRANSITION = 60; // secondes estimées pour l'installation et la sortie (Yin)

export function cost(p, duree = p.duree) {
  const transition = p.yeux ? 12 : p.etirement || p.pilates ? 20 : p.mode === "flux" ? 25 : TRANSITION;
  return (duree + transition) * (p.cotes ? 2 : 1);
}

export function totalSeconds(entries) {
  return entries.reduce((s, e) => s + cost(e.posture, e.duree), 0);
}

const NIVEAU = { debutant: 0, intermediaire: 1, avance: 2 };
// Durée des tenues selon le niveau
const TENUE = { debutant: 0.75, intermediaire: 1, avance: 1.2 };
// Ordre naturel d'une séance : debout, puis à genoux, assis, sur le ventre, sur le dos
const RANG = [[/^debout/, 0], [/^(quatrePattes|diamant)/, 1], [/^(assis|pilAssis|pilBoule|pilRollUp|pilAppui)/, 2], [/^(ventre)/, 3], [/^pilCote/, 4], [/^dos/, 5]];
const rang = (p) => RANG.find(([re]) => re.test(posesFor(p)[0]?.nom || ""))?.[1] ?? 2;
const base = (liste) => [...new Set(liste.map((x) => x.split(":")[0]))];
const arrondi = (d) => (d < 60 ? Math.round(d / 5) * 5 : Math.round(d / 15) * 15);

// objectif : clé de OBJECTIFS · niveau : clé de NIVEAU · minutes : durée voulue (à 10 % près)
export function composer({ objectif, niveau = "debutant", minutes = 20, hasard = Math.random }) {
  const o = OBJECTIFS[objectif], cible = minutes * 60;
  const pool = allPostures().filter((p) => !warningsFor(p).length && (NIVEAU[p.niveau] ?? 0) <= NIVEAU[niveau]);
  const permis = pool.filter((p) => o.styles.includes(p.style) && p.id !== "savasana");
  const fixe = (p) => p.mode === "flux" || p.yeux; // exercice compté en répétitions : durée non modifiable
  // Les tenues longues du Yin se raccourcissent dans une séance brève
  const duree = (p) => (fixe(p) ? p.duree : arrondi(Math.max(20, Math.min(p.duree * TENUE[niveau], p.duree >= 120 ? Math.max(60, cible * 0.16) : 60))));

  const fin = pool.find((p) => p.id === (o.fin || (minutes >= 10 ? "savasana" : ""))), debut = pool.find((p) => p.id === o.debut);
  const dureeFin = fin ? (fin.id === "savasana" ? arrondi(Math.max(60, Math.min(420, cible * 0.12))) : fin.duree) : 0;
  const choisis = [];
  let reste = cible - (fin ? cost(fin, dureeFin) : 0);
  const prendre = (p, d = duree(p)) => { choisis.push({ posture: p, duree: d }); reste -= cost(p, d); };
  if (debut) prendre(debut);

  // Intérêt d'une posture pour l'objectif, moins ce qui a déjà été travaillé
  const couverts = {}, poses = new Set();
  const note = (p) => {
    const m = musclesDe(p), e = base(m.etire), t = base(m.travail);
    let n = 0;
    for (const x of e) if (o.muscles.includes(x)) n += 5 / (1 + (couverts[x] || 0));
    for (const x of t) if (o.travail.includes(x)) n += 5 / (1 + (couverts[x] || 0));
    n += (p.themes || []).filter((x) => o.themes.includes(x)).length * 4;
    n += (o.styles.length - o.styles.indexOf(p.style)) * 0.8;
    if (p.niveau === niveau) n += 1;
    if (minutes <= 10) n -= (cost(p, duree(p)) / cible) * 25; // séance brève : plusieurs gestes courts plutôt qu'un long
    return n;
  };
  const reserve = permis.filter((p) => p !== fin && p !== debut).map((p) => ({ p, alea: hasard() * 4 }));
  while (reserve.length) {
    reserve.sort((a, b) => note(b.p) + b.alea - note(a.p) - a.alea);
    // Deux postures qui se ressemblent (même pose) ne se suivent pas dans la même séance
    const i = reserve.findIndex(({ p }) => (p.yeux || !poses.has(posesFor(p)[1]?.nom)) && cost(p, duree(p)) <= reste + 15);
    if (i < 0) break;
    const [{ p }] = reserve.splice(i, 1);
    prendre(p);
    poses.add(posesFor(p)[1]?.nom);
    const m = musclesDe(p);
    for (const x of base([...m.etire, ...m.travail])) couverts[x] = (couverts[x] || 0) + 1;
    if (reste < 25) break;
  }

  // Mise en ordre : échauffement, cœur de séance, retour au calme ; peu de changements de position
  const moment = { debut: 0, milieu: 1, fin: 2 };
  const corps = choisis.filter((e) => e.posture !== debut);
  corps.sort((a, b) => rang(a.posture) - rang(b.posture) || (moment[a.posture.moments?.[0]] ?? 1) - (moment[b.posture.moments?.[0]] ?? 1));
  let seance = [...choisis.filter((e) => e.posture === debut), ...corps];

  // Il reste du temps ? Les tenues s'allongent (au plus ×1,6), puis la séance reprend un second tour
  const etirer = () => {
    const souples = seance.filter((e) => !fixe(e.posture));
    const total = souples.reduce((s, e) => s + e.duree * (e.posture.cotes ? 2 : 1), 0);
    if (!total || reste <= 0) return;
    const k = Math.min(1.6, 1 + reste / total);
    for (const e of souples) { const avant = cost(e.posture, e.duree); e.duree = arrondi(e.duree * k); reste -= cost(e.posture, e.duree) - avant; }
  };
  if (reste > 25) etirer();
  for (let tour = 0; tour < 3 && reste > cible * 0.08; tour++) {
    const ajout = [];
    for (const e of corps) if (cost(e.posture, e.duree) <= reste + 15) { ajout.push({ ...e }); reste -= cost(e.posture, e.duree); }
    if (!ajout.length) break;
    seance.push(...ajout);
  }
  if (fin) seance.push({ posture: fin, duree: reste > 30 && fin.id === "savasana" ? arrondi(Math.min(420, dureeFin + reste)) : dureeFin });
  return seance;
}
