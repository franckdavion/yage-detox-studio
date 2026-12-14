// Yoga des yeux : le vrai visage du coach 3D, en gros plan. Les yeux, les paupières, la tête et les mains font l'exercice.
// Même contrat que les autres personnages : render({ phase, t, length, breath, parle }). Le visage dessiné (js/eyes.js) prend le relais sans WebGL.
// Le coach se comporte comme un miroir : « à droite » va vers la droite de l'écran.
import { state } from "./store.js";
import { chargerCoach, creerVue } from "./coach3d.js";
import { pose3d, trajet } from "./poses3d.js";
import { POSES_PROFIL } from "./animation.js";
import { motion } from "./eyes.js";
import { planifier, TOURNER } from "./personnage3d.js";

const doux = (t) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const poses = {};
const pose = (nom) => (poses[nom] ||= pose3d(POSES_PROFIL.chaiseAssis, nom));
const prets = {};

// Cadrage de chaque exercice : hauteur et largeur visibles (mètres), angle par rapport à la face, décalage
const CADRES = {
  defaut: { haut: 0.31, large: 0.27, az: 0, dx: 0, dy: -0.012 },
  palming: { haut: 0.46, large: 0.44, az: 0, dx: 0, dy: -0.075 },
  massage: { haut: 0.42, large: 0.4, az: 0, dx: 0, dy: -0.06 },
  unoeil: { haut: 0.4, large: 0.36, az: 0, dx: 0, dy: -0.055 },
  presloin: { haut: 0.5, large: 0.56, az: 42, dx: 0.15, dy: -0.06 },
  objets: { haut: 0.5, large: 0.58, az: 42, dx: 0.15, dy: -0.06 },
  fixation: { haut: 0.48, large: 0.48, az: 26, dx: 0.075, dy: -0.085 },
  stylos: { haut: 0.46, large: 0.46, az: 0, dx: 0, dy: -0.085 },
  tete: { haut: 0.36, large: 0.34, az: 0, dx: 0, dy: -0.02 },
};
const MAINS = { palming: "yeuxPalming", massage: "yeuxOrbite0", unoeil: "yeuxCache", presloin: "yeuxDoigtLoin", objets: "yeuxPouce", stylos: "yeuxStylos0" };
const VIGNETTE = { vertical: 0.5, horizontal: 0.5, diagonale: 0.5, cercle: 0.06, infini: 0.2, quatre: 0.3, ecrire: 0.02, presloin: 0.32, tete: 0.2, serrer: 0.4, papillon: 0.42, stylos: 0.02, objets: 0.45 };

export function creerRegard3d(el, posture, { decor = "", interactif = false, fixe = false, echec }) {
  const motif = posture.motif, cycle = (posture.cycle || 4) * 1000, cadre = CADRES[motif] || CADRES.defaut;
  el.innerHTML = `<div class="pose-anim character coach3d portrait">${decor}
      <canvas class="pose-figure" role="img" aria-label="Coach montrant ${posture.nom.replace(/"/g, "&quot;")}"></canvas>
      <span class="pose-label" data-k="label"></span>
      ${interactif ? `<button type="button" class="coach-tour" aria-label="Voir le coach sous un autre angle" title="Autre angle">${TOURNER}</button>` : ""}
    </div>`;
  const boite = el.firstElementChild, toile = boite.querySelector("canvas"), label = boite.querySelector("[data-k=label]");
  const avatar = state.avatar === "homme" ? "homme" : "femme";
  const vue = creerVue(toile, { cadre: [pose("yeuxRepos")], portrait: { ...cadre } });
  let coach = prets[avatar], dernier = null, ecart = 0, tAvant = 0;

  // Geste des mains à l'instant t, de 0 (mains sur les cuisses) à 1 (en place)
  function mains(m, s, t, length) {
    const repos = pose("yeuxRepos");
    if (!MAINS[motif] || m <= 0) return { a: repos };
    const via = pose(motif === "presloin" || motif === "objets" ? "yeuxDevantG" : motif === "unoeil" ? "yeuxDevantD" : "yeuxDevant");
    if (m < 1 && (motif === "palming" || motif === "massage")) { // les mains montent écartées, puis se posent
      const etapes = [repos, pose("yeuxDevant"), pose("yeuxOuvre"), pose(MAINS[motif])], i = Math.min(2, Math.floor(m * 3));
      return { a: etapes[i], b: etapes[i + 1], t: m * 3 - i };
    }
    if (m < 1) return trajet(repos, pose(MAINS[motif]), via, m);
    if (motif === "presloin") return { a: pose("yeuxDoigtLoin"), b: pose("yeuxDoigtPres"), t: s.conv };
    if (motif === "stylos") { const i = Math.max(0, Math.min(1, Math.floor(ecart))); return { a: pose("yeuxStylos" + i), b: pose("yeuxStylos" + (i + 1)), t: ecart - i }; }
    if (motif === "massage") { // petits cercles, qui changent de sens à mi-parcours
      const moitie = (length || 1e9) / 2, a = ((t < moitie ? t : 2 * moitie - t) / 2600) * 8, i = ((Math.floor(a) % 8) + 8) % 8;
      return { a: pose("yeuxOrbite" + i), b: pose("yeuxOrbite" + ((i + 1) % 8)), t: a - Math.floor(a) };
    }
    return { a: pose(MAINS[motif]) };
  }

  function calculer({ phase, t = 0, length = 0, breath = null, parle = false, geste: g = null, demo = 0 }) {
    const souffle = breath ?? (Math.sin(t / 1700) + 1) / 2;
    let s = motion("neutre", t, cycle, 0), m = 0, texte, geste = null, tenue = false;
    if (phase === "tenue") { s = motion(motif, t, cycle, length); m = 1; tenue = true; texte = s.label; }
    else if (phase === "installation") {
      const reel = t;
      if (g !== null) t = 1400 + g * (motif === "palming" ? 5800 : 2600); // les mains avancent avec la voix
      if (g > 0 && !MAINS[motif]) { // sans les mains : le regard montre l'exercice pendant que la voix le décrit
        const m0 = motion(motif, demo, cycle, 0), k = doux(demo / 700);
        s = { ...m0, gx: m0.gx * k, gy: m0.gy * k, head: m0.head.map((v) => v * k) };
        tenue = true;
      }
      texte = "Je m'installe, tête droite";
      if (motif === "palming" && t > 1400 && t < 7200) { // les paumes se frottent pour se réchauffer
        const k = 0.5 - 0.5 * Math.cos(((t - 2300) / 2900) * Math.PI * 16);
        geste = t < 2300 ? trajet(pose("yeuxRepos"), pose("yeuxFrotte0"), pose("yeuxDevant"), doux((t - 1400) / 900))
          : t < 5200 ? { a: pose("yeuxFrotte0"), b: pose("yeuxFrotte1"), t: k }
          : trajet(pose("yeuxFrotte0"), pose("yeuxPalming"), pose("yeuxOuvre"), doux((t - 5200) / 2000));
        texte = t < 5200 ? "Je réchauffe mes mains" : "Mains chaudes en coque";
        if (t > 5600) s.open = [1 - doux((t - 5600) / 700), 1 - doux((t - 5600) / 700)];
      } else if (MAINS[motif] && t >= 1400) {
        m = motif === "palming" ? 1 : doux((t - 1400) / 2600);
        if (motif === "palming" || motif === "massage") { const o = 1 - doux((t - 2600) / 700); s.open = [o, o]; s.noBlink = true; }
        if (motif === "unoeil") s.open = [1 - doux((t - 2900) / 600), 1];
        if (motif === "palming") texte = "Mains chaudes en coque";
      }
      t = reel;
    } else if (phase === "sortie") {
      const reel = t;
      if (g !== null) t = 300 + (1 - g) * 3100;
      if (g !== null && !MAINS[motif] && motif !== "fixation" && /ferme les yeux/i.test(posture.sortie?.[0] || "")) { const o = doux(g * 1.4 - 0.2); s.open = [o, o]; s.noBlink = o < 0.9; }
      if (motif === "fixation" && g !== null) { const o = doux(1.2 - g * 1.4); s.open = [o, o]; s.noBlink = true; }
      m = 1 - doux((t - 300) / 2400);
      texte = "Je relâche le regard";
      if (motif === "palming" || motif === "massage") { const o = doux((t - 2200) / 1200); s.open = [o, o]; s.noBlink = t < 3400; }
      if (motif === "unoeil") s.open = [doux((t - 600) / 700), 1];
      t = reel;
    } else texte = "Namasté";
    return { s, m, geste, t, length, tenue, souffle, parle, texte };
  }

  function dessiner() {
    if (!coach || !dernier) return;
    const { s, m, geste, t, length, tenue, souffle, parle } = dernier;
    const dt = Math.min(200, Math.abs(t - tAvant));
    tAvant = t;
    if (motif === "stylos") { const but = s.target ? ((s.target.spread - 0.25) / 0.75) * 2 : 0; ecart = fixe ? 1 : ecart + Math.max(-dt / 900, Math.min(dt / 900, but - ecart)); }
    // Paupières : elles suivent le regard, et clignent comme chez tout le monde
    const c = t % 5200, cligne = !s.noBlink && !fixe && c > 5000 ? Math.sin(((c - 5000) / 200) * Math.PI) : 0;
    const tangage = -s.gy * (s.gy < 0 ? 0.36 : 0.42);
    const paupiere = (o) => Math.max(cligne, 1 - o) + (tenue ? (o > 0.5 ? (tangage < 0 ? -tangage * 0.7 : -tangage * 0.45) : 0) : 0) + (s.squeeze || 0) * 0.14 - (motif === "serrer" && tenue && o > 0.5 ? 0.3 : 0);
    const bouche = parle ? Math.max(0, 0.14 + 0.13 * Math.sin(t / 74) + 0.12 * Math.sin(t / 43 + 1)) : 0; // discrète : on est tout près
    const visage = { yeux: paupiere(s.open[0]), yeuxG: paupiere(s.open[1]), bouche, sourire: s.squeeze ? 0.45 + s.squeeze * 0.5 : 0.75 - bouche * 0.5 };
    vue.dessiner(coach, geste || mains(m, s, t, length), {
      souffle, visage,
      apres(k) {
        const yeux = k.oeil("r").add(k.oeil("l")).multiplyScalar(0.5), V = yeux.constructor, devant = (d, y = 0, z = 0) => yeux.clone().add(new V(d, y, z));
        if (tenue && motif === "tete") { // le regard reste sur l'objet pendant que la tête tourne
          const objet = devant(3);
          k.tournerTete((s.head[0] / 14) * 0.36, (-s.head[1] / 9) * 0.26);
          k.regarder({ point: objet });
          return;
        }
        if (motif === "presloin" && m > 0) { const bout = k.bout("index", "l"); k.regarder(m < 1 ? { point: devant(2).lerp(bout, doux(m * 2 - 1)) } : { point: bout }); return; }
        if (motif === "objets" && m > 0) {
          const cibles = [devant(0.12, -0.065), k.ou("hand_l").lerp(k.ou("lowerarm_l"), 0.3), k.bout("thumb", "l"), devant(1.1, -0.12, 0.3), devant(6, 0.1, -0.6)];
          const [i, v] = tenue ? s.etape : [0, 0];
          k.regarder({ point: tenue ? cibles[i].clone().lerp(cibles[Math.min(4, i + 1)], v) : devant(2).lerp(cibles[0], doux(m * 2 - 1)) });
          return;
        }
        if (motif === "fixation") {
          const p = devant(0.34, -0.13);
          k.bougie.visible = true;
          k.bougie.position.copy(p);
          k.flamme.scale.set(0.75 + Math.sin(t / 90) * 0.05, 2 + Math.sin(t / 130) * 0.18 + Math.sin(t / 57) * 0.08, 0.75);
          k.lueur.intensity = 0.12 + Math.sin(t / 110) * 0.015;
          k.regarder({ point: p });
          return;
        }
        if (motif === "stylos" && m > 0.5) {
          const bouts = ["r", "l"].map((c, i) => {
            const g = k.stylos[i], p = k.creuxMain(c);
            g.visible = true;
            p.y += 0.085;
            g.position.copy(p);
            return p;
          });
          const large = s.target ? s.gx / s.target.spread : 0; // −1 : stylo de gauche de l'écran (main droite), +1 : l'autre
          k.regarder({ point: bouts[0].clone().lerp(bouts[1], (large + 1) / 2) });
          return;
        }
        const micro = fixe ? 0 : Math.sin(t / 900) * 0.006 + Math.sin(t / 2300) * 0.008;
        k.regarder({ angles: tenue ? [s.gx * 0.52 + (s.gx ? 0 : micro), tangage] : [micro, 0] });
      },
    });
  }

  const render = (st) => {
    dernier = calculer(fixe ? { phase: "tenue", t: (VIGNETTE[motif] ?? 0.3) * cycle, length: 0, breath: 0.5 } : st);
    if (label.textContent !== dernier.texte) label.textContent = dernier.texte;
    if (fixe) surveiller(); else dessiner();
  };

  let vue1 = null;
  function surveiller() { // vignette : dessinée une seule fois, à l'approche de l'écran
    if (!coach) return;
    vue1?.disconnect();
    vue1 = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      vue1.disconnect();
      planifier(dessiner);
    }, { rootMargin: "300px" });
    vue1.observe(toile);
  }

  if (interactif) {
    const angles = [0, -35, 35];
    let i = 0;
    boite.querySelector(".coach-tour").addEventListener("click", (e) => {
      e.stopPropagation();
      i = (i + 1) % 3;
      vue.etat.tour = angles[i];
      dessiner();
    });
  }

  if (coach) boite.classList.add("pret");
  else chargerCoach(avatar).then((c) => {
    coach = prets[avatar] = c;
    if (!boite.isConnected) return;
    if (fixe) surveiller(); else dessiner();
    boite.classList.add("pret");
  }).catch(() => { if (boite.isConnected) echec(); });
  return { render, el: toile };
}
