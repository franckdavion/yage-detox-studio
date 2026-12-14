// Le coach 3D piloté par le lecteur, les fiches et les cartes : même contrat que le personnage dessiné
// (js/animation.js) — render({ phase, t, length, breath, inhale, parle }). Le dessin prend le relais sans WebGL.
import { state, save } from "./store.js";
import { chargerCoach, creerVue, articulations } from "./coach3d.js";
import { mesurer } from "./posture.js";
import { musclesDe } from "./data/muscles.js";
import { pose3d, copie, murDe, passage, trajet } from "./poses3d.js";
import { planDe } from "./gestes.js";

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const doux = (t) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
const souffleLibre = (t) => (Math.sin(t / 1700) + 1) / 2;
const prets = {}; // avatar → coach déjà chargé

// Les vignettes immobiles se dessinent une par une, quand elles approchent de l'écran
const file = [];
let enCours = false;
function suivante() {
  const f = file.shift();
  if (!f) { enCours = false; return; }
  f();
  requestAnimationFrame(suivante);
}
export function planifier(f) { file.push(f); if (!enCours) { enCours = true; requestAnimationFrame(suivante); } }

const MUSCLE = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 20c-1-5 0-9.500 2.500-14.500L11 4l1 2.500-2.500 1.200c-.6 1.600-.8 3-.7 4.300 1.200-1.600 3-2.400 5-2.200 3.300.3 5.700 2.700 5.700 5.500 0 3-3 4.700-7 4.700z"/></svg>`;
export const TOURNER = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12c0-2.5 3.8-4.5 8.5-4.5s8.5 2 8.5 4.5-3.8 4.5-8.5 4.5"/><path d="M14.5 13.5l-3 3 3 3"/></svg>`;

// Angles du coach dans la posture (les deux temps pour un mouvement rythmé) : référence de la caméra
export async function references(posture) {
  const { posesFor } = await import("./animation.js");
  const coach = await chargerCoach(state.avatar === "homme" ? "homme" : "femme");
  const [depart, ...cibles] = posesFor(posture).map((p) => mesurer(articulations(coach, pose3d(p, p.nom))));
  return cibles.map((cible) => ({ cible, depart }));
}

export function creerPersonnage3d(el, posture, profils, { decor = "", interactif = false, fixe = false, echec }) {
  const noms = profils.map((p) => p.nom);
  const [depart, fin, expire] = profils.map((p) => pose3d(p, p.nom));
  if (expire) expire.reglage[2] = fin.reglage[2] = Math.max(fin.reglage[2], expire.reglage[2]); // la caméra ne suit pas le souffle
  const viaEntree = passage(depart, fin, noms[0], noms[1]), viaSouffle = expire ? passage(expire, fin, noms[2], noms[1]) : null;
  const plan = planDe(posture), parExpire = expire && plan.par === "expire", viaDirect = expire ? passage(depart, expire, noms[0], noms[2]) : null;
  const finale = expire ? plan.finale : 1;
  // Entrée : g = 0 au départ, 1 dans la posture, 2 dans le second temps d'un mouvement rythmé
  const entrer = (g) => g <= 0 ? { a: depart }
    : parExpire ? (g >= 1 ? { a: expire } : trajet(depart, expire, viaDirect, g))
    : g === 1 ? { a: fin } : g < 1 ? trajet(depart, fin, viaEntree, g)
    : g >= 2 ? { a: expire } : trajet(expire, fin, viaSouffle, 2 - g);
  // Sortie : g va de 1 à 0 ; un mouvement rythmé se termine toujours sur une expiration
  const sortir = (g) => !expire || parExpire ? entrer(g) : plan.direct ? (g <= 0 ? { a: depart } : g >= 1 ? { a: expire } : trajet(depart, expire, viaDirect, g)) : entrer(g * 2);
  // Pendant la tenue, le corps s'abandonne peu à peu
  const profonde = copie(fin);
  const avance = fin.H[0] >= fin.P[0] ? 1 : -1;
  for (const [k, x, h] of [["H", 2.4, 2.6], ["N", 1.5, 1.8], ["E1", 0.8, 0.8], ["E2", 0.8, 0.8]]) {
    if (fin[k][1] > 18) { profonde[k][0] += x * avance; profonde[k][1] -= h; }
  }

  const muscles = musclesDe(posture), aMuscles = muscles.etire.length + muscles.travail.length > 0;

  el.innerHTML = `<div class="pose-anim character coach3d">${decor}
      <canvas class="pose-figure" role="img" aria-label="Coach montrant ${posture.nom.replace(/"/g, "&quot;")}"></canvas>
      <span class="pose-label" data-k="label"></span>
      ${interactif ? `<button type="button" class="coach-tour" aria-label="Voir le coach sous un autre angle" title="Autre angle — ou fais glisser le coach">${TOURNER}</button>${aMuscles ? `<button type="button" class="coach-muscles" aria-pressed="${state.muscles}" aria-label="Colorer les muscles sur le coach" title="Muscles étirés en ambre, au travail en bleu">${MUSCLE}</button>` : ""}` : ""}
    </div>`;
  const boite = el.firstElementChild, toile = boite.querySelector("canvas"), label = boite.querySelector("[data-k=label]");
  const avatar = state.avatar === "homme" ? "homme" : "femme";
  const vue = creerVue(toile, {
    cadre: [depart, fin, expire].filter(Boolean),
    chaise: !!posture.chaise, mur: murDe(noms, posture.accessoire), sangle: posture.accessoire === "sangle",
  });
  if (fixe) vue.recadrer([fin, expire].filter(Boolean));
  let coach = prets[avatar], dernier = null, yeuxClos = 0, tAvant = null;

  const texte = (t) => { if (label.textContent !== t) label.textContent = t; };

  // Traduit l'instant de la séance en pose, regard, souffle et expression
  function calculer({ phase, t = 0, length = 0, breath = null, inhale = null, parle = false, geste = null, premier = false, paupieres = false }) {
    let pose, souffle = 0.5, regard = 0, clos = 0, force = 0, mot; // force : intensité de la couleur des muscles
    if (phase === "installation") {
      const T0 = 1400, T1 = 4600;
      const g = geste ?? finale * ease(Math.max(0, Math.min(1, (t - T0) / (T1 * finale)))); // le lecteur donne l'avancée, calée sur la voix
      pose = entrer(g);
      const part = doux(g * 8), arrive = doux((g - finale + 0.06) / 0.06);
      souffle = 0.5 + (souffleLibre(t) - 0.5) * Math.max(1 - part, arrive);
      regard = doux(t / 500) * 0.8 * Math.max(1 - part, arrive); // il te regarde en parlant, puis suit son geste
      force = doux((g - 0.35) / 0.65);
      mot = g <= 0 ? "Je m'installe" : g < finale ? "J'entre doucement" : "Je trouve mon confort";
    } else if (phase === "tenue") {
      souffle = breath ?? souffleLibre(t);
      pose = !expire ? { a: fin, b: profonde, t: length ? ease(Math.min(1, t / length)) * (1 - doux((t - length + 3000) / 3000)) : 0 }
        : premier && finale === 1 && !parExpire ? { a: fin } // première inspiration : il est déjà en place
        : trajet(expire, fin, viaSouffle, souffle);
      force = 0.82 + 0.18 * (parExpire ? souffle : 1 - souffle); // un peu plus vive à l'expiration, quand l'étirement ou l'effort s'approfondit
      clos = expire ? 0 : 1; // tenue longue : yeux clos ; mouvement rythmé : regard présent
      mot = (inhale ?? souffle > 0.5) ? "J'inspire…" : "J'expire…";
    } else if (phase === "sortie") {
      const T1 = 4200;
      const g = geste ?? 1 - ease(Math.min(1, t / T1));
      pose = sortir(g);
      const arrive = 1 - doux(g * 8);
      souffle = 0.5 + (souffleLibre(t) - 0.5) * arrive;
      regard = arrive;
      force = doux((g - 0.3) / 0.7);
      mot = g > 0 ? "Je sors en douceur" : "Je ressens";
    } else { pose = { a: depart }; souffle = souffleLibre(t); regard = 0.9; mot = "Namasté"; }
    return { pose, souffle, regard, clos: paupieres ? 1 : clos, force, mot, t, parle };
  }

  function dessiner() {
    if (!coach || !dernier) return;
    const { pose, souffle, regard, clos, force, t, parle } = dernier;
    // Paupières : fermeture progressive dans la tenue, clignements naturels sinon
    const pas = tAvant === null || fixe ? 1 : Math.min(1, Math.abs(t - tAvant) / 700);
    tAvant = t;
    yeuxClos += Math.max(-pas, Math.min(pas, (fixe ? 0 : clos) - yeuxClos));
    const c = t % 4300, clignement = !fixe && c > 4120 ? Math.sin(((c - 4120) / 180) * Math.PI) : 0;
    const bouche = parle ? Math.max(0, 0.32 + 0.3 * Math.sin(t / 74) + 0.28 * Math.sin(t / 43 + 1)) : 0;
    vue.dessiner(coach, pose, { souffle, regard, muscles: !fixe && aMuscles && state.muscles ? muscles : null, force, visage: { yeux: Math.max(yeuxClos, clignement), bouche, sourire: 1 - bouche * 0.6 } });
  }

  const render = (st) => {
    // Vignette d'un mouvement rythmé : on montre le geste lui-même, pas l'entre-deux
    dernier = calculer(fixe && expire ? { ...st, breath: noms[2] === noms[0] || parExpire ? 1 : 0 } : st);
    texte(dernier.mot);
    if (fixe) surveiller(); else dessiner();
  };

  // Vignette : dessinée une seule fois, à l'approche de l'écran
  let vue1 = null;
  function surveiller() {
    if (!coach) return;
    if (!("IntersectionObserver" in window)) { planifier(dessiner); return; }
    vue1?.disconnect();
    vue1 = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      vue1.disconnect();
      planifier(dessiner);
    }, { rootMargin: "300px" });
    vue1.observe(toile);
  }

  if (interactif) {
    let x0 = null, depuis = 0;
    toile.classList.add("tournable");
    const miroir = () => (toile.closest(".mirror") ? -1 : 1);
    toile.addEventListener("pointerdown", (e) => { x0 = e.clientX; depuis = vue.etat.tour; toile.setPointerCapture?.(e.pointerId); });
    toile.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      vue.etat.tour = depuis - (e.clientX - x0) * 0.55 * miroir();
      dessiner();
    });
    for (const ev of ["pointerup", "pointercancel"]) toile.addEventListener(ev, () => { x0 = null; });
    toile.addEventListener("dblclick", () => { vue.etat.tour = 0; dessiner(); });
    boite.querySelector(".coach-muscles")?.addEventListener("click", (e) => {
      e.stopPropagation();
      state.muscles = !state.muscles;
      save();
      document.querySelectorAll(".coach-muscles").forEach((b) => b.setAttribute("aria-pressed", state.muscles));
      dessiner();
    });
    boite.querySelector(".coach-tour").addEventListener("click", (e) => {
      e.stopPropagation();
      vue.etat.tour = Math.round(vue.etat.tour / 45) * 45 + 45;
      if (vue.etat.tour >= 360) vue.etat.tour -= 360;
      dessiner();
    });
  }

  const anticiper = () => {
    if (fixe) return;
    const par = (a, b, via) => (via ? [[a, via], [via, b]] : [[a, b]]);
    coach.preparerGestes([...(!expire ? par(depart, fin, viaEntree) : parExpire ? [] : par(depart, fin, viaEntree)),
      ...(expire && (parExpire || plan.direct) ? par(depart, expire, viaDirect) : []), ...(expire ? par(expire, fin, viaSouffle) : [[fin, profonde]])]);
  };
  if (coach) { boite.classList.add("pret"); anticiper(); }
  else {
    chargerCoach(avatar).then((c) => {
      coach = prets[avatar] = c;
      if (!boite.isConnected) return;
      if (fixe) surveiller(); else dessiner();
      boite.classList.add("pret");
      anticiper();
    }).catch(() => { if (boite.isConnected) echec(dernier); });
  }
  return { render, el: toile };
}
