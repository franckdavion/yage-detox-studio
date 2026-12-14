// Corps du personnage : silhouette anatomique ombrée, dessinée à partir des articulations d'une pose.
// js/animation.js décide de la pose (H, N, P, K, F, E, W) ; ce module l'habille : muscles, mains, pieds, visage.
// Tout est vectoriel. Le volume vient de couches superposées, de la plus sombre à la plus claire, décalées vers la lumière.

const SOL = 158.5;            // hauteur du tapis
const LUMIERE = [-0.45, -0.89]; // la lumière vient d'en haut à gauche

// Tenues dans la palette de l'app (sauge, terracotta, lin) : [ombre, lumière]
export const AVATARS = {
  femme: {
    haut: ["#8f4f36", "#dd9a78"], bas: ["#43523a", "#98a987"], peau: ["#b97f62", "#f8dcc8"],
    cheveux: ["#2c1e17", "#755441"], levres: "#b9604f", manches: false, chignon: true,
    dos: [[-0.2, 8], [0, 11], [0.14, 10.4], [0.36, 6.2], [0.6, 7.2], [0.84, 7.8], [1, 5.6], [1.06, 3.5]],
    ventre: [[-0.2, 5], [0, 8], [0.18, 8], [0.4, 6.8], [0.62, 9], [0.72, 9.8], [0.88, 7], [1, 4.4], [1.06, 3]],
    face: [[-0.2, 9], [0, 12.6], [0.14, 12.2], [0.42, 8.4], [0.7, 10.4], [0.86, 10.8], [0.95, 10.2], [1, 7.5], [1.06, 4.5]],
    bras: 1, jambe: 1,
  },
  homme: {
    haut: ["#3f4d36", "#95a685"], bas: ["#57402f", "#b3967f"], peau: ["#a56d50", "#efc7ab"],
    cheveux: ["#231913", "#5e4637"], levres: "#a8604f", manches: true, chignon: false,
    dos: [[-0.2, 7.5], [0, 9.8], [0.14, 9.2], [0.36, 7.6], [0.6, 8.8], [0.84, 9.6], [1, 6.6], [1.06, 4]],
    ventre: [[-0.2, 5], [0, 8.2], [0.18, 8.2], [0.4, 8], [0.62, 9.2], [0.76, 10], [0.9, 8], [1, 5], [1.06, 3.4]],
    face: [[-0.2, 8.6], [0, 11.6], [0.14, 11.4], [0.42, 10.4], [0.7, 12.8], [0.88, 14.4], [0.95, 11.6], [1, 7], [1.06, 4.5]],
    bras: 1.2, jambe: 1.06,
  },
};

// Épaisseurs [position, devant, derrière] le long de chaque segment
const CUISSE = [[0, 8.6, 9], [0.22, 8.8, 8.8], [0.5, 8, 7.4], [0.8, 6.3, 5.9], [1, 5.7, 5.5]];
const MOLLET = [[0, 5.6, 5.4], [0.12, 5.2, 5.8], [0.32, 4.5, 7], [0.58, 3.9, 5.2], [0.82, 3.2, 3.5], [1, 3.1, 3.2]];
const BRAS = [[0, 4.9, 4.9], [0.2, 4.9, 5], [0.5, 4.4, 4.4], [0.85, 3.6, 3.6], [1, 3.5, 3.5]];
const AVANT_BRAS = [[0, 3.5, 3.5], [0.25, 3.8, 3.9], [0.6, 3, 3.1], [1, 2.3, 2.4]];
const MANCHE = [[0, 5.2, 5.2], [0.3, 5.2, 5.3], [0.55, 5.1, 5.1]];

// Tête en coordonnées locales (x : vers l'avant du visage, y : vers le sommet). Profil et face ont le même
// nombre de points : on passe de l'un à l'autre en douceur quand le personnage se tourne.
const TETE = {
  profil: [[6, 9], [8.6, 5.6], [9, 2.8], [8.2, 1.1], [11.4, -2.7], [9.4, -3.9], [10, -5.3], [9.1, -6.1], [9.5, -7.1], [8.3, -8.2], [8.5, -10.2], [6.2, -11.6], [1.2, -9.2], [-2, -6.4], [-6, -6], [-9.4, -0.5], [-8.8, 6], [-4, 10.3], [1.8, 11]],
  face: [[4.6, 9.8], [7.3, 6.5], [8, 3.2], [8, 1], [7.9, -1.5], [7.6, -3.6], [7, -5.4], [6.4, -6.8], [5.6, -8.1], [4.5, -9.4], [2.8, -11], [0, -11.7], [-3.8, -10.2], [-6.5, -6.8], [-7.8, -2], [-8, 2], [-7.4, 6.4], [-4.6, 9.8], [0, 11]],
};
const CHEVEUX = {
  femme: {
    profil: [[7.8, 7.4], [5.6, 5], [3.4, 2.6], [1.2, 0.9], [-1.6, 0.8], [-3.6, -3.4], [-6.6, -7.4], [-10.4, -2.4], [-10.9, 4], [-7.8, 9.8], [-1, 12.5], [5, 11.2]],
    face: [[8.3, 2.4], [6.6, 6.4], [3.6, 8.4], [0.4, 9.2], [-3, 8.4], [-6.4, 6.4], [-8.2, 2.4], [-9.1, 3], [-8.9, 7.6], [-5.6, 11.6], [0, 13], [8, 9]],
  },
  homme: {
    profil: [[8.2, 8], [5.8, 6.4], [3.6, 4.6], [2.2, 0.6], [-0.4, 1.4], [-3.2, -1.2], [-5.8, -4.6], [-9.8, -2], [-10.4, 4], [-7.4, 9.6], [-1, 12.6], [6, 11.6]],
    face: [[8.3, 1.8], [7, 6.2], [3.6, 7.8], [0.4, 8.2], [-3, 7.8], [-6.8, 6.2], [-8.3, 1.8], [-9, 3], [-8.7, 7.6], [-5.4, 11.4], [0, 12.8], [7.8, 9]],
  },
};
// Pied (x : vers les orteils, y : vers le cou-de-pied) et main (x : vers les doigts), poignet ou cheville à l'origine
const PIED = [[-3, 2.4], [-5, -1.6], [-4.4, -4.6], [0, -4.8], [5, -3.9], [10, -4.8], [15, -4.7], [16.4, -3.3], [13.6, -2], [8, 0.3], [3.6, 3]];
const MAIN = [[-1.6, 2.2], [2.4, 2.9], [6, 2.5], [10, 1.7], [12.2, 0.3], [11.4, -1], [7, -2.2], [2.6, -2.7], [-1.6, -2.2]];
const POUCE = [[1, 1.6], [3.4, 3.8], [6.6, 4.9], [7.3, 3.9], [4.8, 2.2], [2.6, 0.4]];

const f1 = (v) => v.toFixed(1);
const mel = (a, b, t) => a + (b - a) * t;
const mel2 = (a, b, t) => [mel(a[0], b[0], t), mel(a[1], b[1], t)];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const tourne = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
const doux = (a, b, v) => { const t = borne((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const teinte = (a, b, t) => {
  const c = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = c(a), y = c(b);
  return "#" + x.map((v, i) => Math.round(mel(v, y[i], t)).toString(16).padStart(2, "0")).join("");
};
// Épaisseur interpolée dans une table [position, valeur]
const lire = (table, s) => {
  for (let i = 1; i < table.length; i++) if (s <= table[i][0]) return mel(table[i - 1][1], table[i][1], (s - table[i - 1][0]) / (table[i][0] - table[i - 1][0]));
  return table[table.length - 1][1];
};

// Contour fermé adouci : courbes passant par le milieu de chaque côté
function contour(pts) {
  const n = pts.length;
  const m = (i) => mel2(pts[i % n], pts[(i + 1) % n], 0.5);
  let d = `M${f1(m(0)[0])} ${f1(m(0)[1])}`;
  for (let i = 1; i <= n; i++) { const q = pts[i % n], e = m(i); d += `Q${f1(q[0])} ${f1(q[1])} ${f1(e[0])} ${f1(e[1])}`; }
  return d + "Z";
}

// Volume le long d'un axe : stations [{ c: centre, t: tangente, a: épaisseur devant, r: épaisseur derrière }].
// « e » (0 → 1) réduit la section pour les couches claires, décalées vers la lumière.
function volume(st, e) {
  const devant = [], derriere = [];
  const pose = (s, dir, r) => {
    const g = ((s.a + s.r) / 2) * (1 - e) * 0.62;
    // Bord net : la lumière ne glisse qu'en travers, sinon les couches déborderaient de l'ourlet
    const lx = st.net ? LUMIERE[0] * s.t[1] - LUMIERE[1] * s.t[0] : 0;
    const L = st.net ? [s.t[1] * lx, -s.t[0] * lx] : LUMIERE;
    return [s.c[0] + dir[0] * r * e + L[0] * g, s.c[1] + dir[1] * r * e + L[1] * g];
  };
  for (const s of st) {
    const n = [s.t[1], -s.t[0]];
    devant.push(pose(s, n, s.a));
    derriere.push(pose(s, [-n[0], -n[1]], s.r));
  }
  const bout = (s, sens) => {
    const r = (s.a + s.r) / 2, t = [s.t[0] * sens, s.t[1] * sens], n = [s.t[1], -s.t[0]];
    return [0.75, 0, -0.75].map((k) => pose(s, unit([t[0] + n[0] * k * sens, t[1] + n[1] * k * sens]), r * (k ? 1.05 : 1)));
  };
  // « net » : extrémité coupée droit (ourlet, taille) au lieu d'être arrondie ; le coin est doublé pour rester vif
  const fin = st.net ? [devant[devant.length - 1], derriere[derriere.length - 1]] : bout(st[st.length - 1], 1);
  return contour([...devant, ...fin, ...derriere.reverse(), ...bout(st[0], -1)]);
}
const segment = (a, b, table, ech = 1) => {
  const t = unit([b[0] - a[0], b[1] - a[1]]);
  return table.map(([s, av, ar]) => ({ c: mel2(a, b, s), t, a: av * ech, r: ar * ech }));
};
const net = (st) => Object.assign(st, { net: true });
const local = (o, x, y) => (p) => [o[0] + x[0] * p[0] + y[0] * p[1], o[1] + x[1] * p[0] + y[1] * p[1]];

const COUCHES = [1, 0.93, 0.86, 0.78, 0.7, 0.61, 0.52, 0.42, 0.32, 0.21, 0.1];
// Les parties éloignées (assombries) se contentent d'une couche sur deux : moins de calcul sur téléphone
const groupe = (k, [ombre, clair], assombri = 0) =>
  `<g>${COUCHES.map((_, i) => assombri && i % 2 ? "" : `<path data-c="${k}${i}" fill="${teinte(teinte(ombre, clair, 0.34 + 0.6 * Math.sin((i / (COUCHES.length - 1)) * Math.PI / 2)), ombre, assombri)}"/>`).join("")}</g>`;

// Crée le corps dans un groupe SVG et renvoie draw(articulations, options)
export function creerCorps(g, { avatar = "femme", id = "c", sangle = false } = {}) {
  const A = AVATARS[avatar] || AVATARS.femme;
  const C = CHEVEUX[avatar] || CHEVEUX.femme;
  const trait = (k, coul, l, o = 1) => `<path data-c="${k}" fill="none" stroke="${coul}" stroke-width="${l}" stroke-opacity="${o}" stroke-linecap="round"/>`;
  const extremite = (k, loin) => `<path data-c="${k}" fill="url(#${id}${loin ? "peauL" : "peauP"})"/>`;
  const deg = (nom, a, b) => `<linearGradient id="${id}${nom}" x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const p = A.peau;
  g.innerHTML = `
    <defs>
      ${deg("peauP", teinte(...p, 0.95), teinte(...p, 0.35))}${deg("peauL", teinte(...p, 0.6), teinte(...p, 0.1))}
      <radialGradient id="${id}teteP" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="${p[1]}"/><stop offset=".55" stop-color="${teinte(...p, 0.8)}"/><stop offset="1" stop-color="${teinte(...p, 0.3)}"/></radialGradient>
      <radialGradient id="${id}chev" cx=".35" cy=".2" r=".85"><stop offset="0" stop-color="${A.cheveux[1]}"/><stop offset="1" stop-color="${A.cheveux[0]}"/></radialGradient>
    </defs>
    ${extremite("pied2", true)}${groupe("jambe2", A.bas, 0.42)}
    ${extremite("pouce2", true)}${extremite("main2", true)}${groupe("bras2", p, 0.38)}${A.manches ? groupe("manche2", A.haut, 0.42) : ""}
    ${groupe("cou", p, 0.18)}
    ${groupe("buste", p)}${groupe("torse", A.haut)}${A.manches ? "" : trait("bretelle1", teinte(...A.haut, 0.7), 2.1) + trait("bretelle2", teinte(...A.haut, 0.55), 2.1)}
    ${extremite("pied1")}${trait("orteils1", p[0], 0.5, 0.6)}${groupe("jambe1", A.bas)}${trait("ceinture", A.bas[0], 0.7, 0.45)}
    <g data-c="tete">
      ${A.chignon ? `<circle data-c="chignon" r="5" fill="url(#${id}chev)"/>` : ""}
      <path data-c="visage" fill="url(#${id}teteP)"/>
      <ellipse data-c="joue" rx="2.4" ry="1.7" fill="#d9785f" opacity=".24"/>
      ${trait("bouche", A.levres, 1.05, 0.85)}${trait("nez", p[0], 0.7, 0.6)}
      <circle data-c="iris1" r=".95" fill="${A.cheveux[0]}"/><circle data-c="iris2" r=".95" fill="${A.cheveux[0]}"/>
      ${trait("oeil1", A.cheveux[0], 0.85)}${trait("oeil2", A.cheveux[0], 0.85)}
      ${trait("sourcil1", A.cheveux[0], 0.8, 0.75)}${trait("sourcil2", A.cheveux[0], 0.8, 0.75)}
      <path data-c="cheveux" fill="url(#${id}chev)"/>
      ${trait("meche", A.cheveux[1], 0.6, 0.6)}
      <path data-c="oreille" fill="${teinte(...p, 0.72)}" stroke="${p[0]}" stroke-width=".4" stroke-opacity=".6"/>
    </g>
    ${sangle ? trait("sangle", "#c98b6b", 2) : ""}
    ${groupe("bras1", p)}${extremite("pouce1")}${extremite("main1")}${A.manches ? groupe("manche1", A.haut) : ""}`;
  const k = Object.fromEntries([...g.querySelectorAll("[data-c]")].map((n) => [n.dataset.c, n]));
  const d = (nom, v) => k[nom]?.setAttribute("d", v);
  const peindre = (nom, ...formes) => { if (k[nom + 0]) COUCHES.forEach((e, i) => { if (k[nom + i]) d(nom + i, formes.map((s) => volume(s, e)).join("")); }); };

  // Orientation du pied : perpendiculaire au tibia, puis fléchi ou pointé pour ne jamais traverser le tapis
  function orienterPied(K, F) {
    const s = unit([F[0] - K[0], F[1] - K[1]]);
    const bout = (a) => { const v = tourne(s, -a); return F[1] + v[1] * 15 <= SOL - 2 + Math.max(0, F[1] - SOL + 6); };
    let pointe = 1.57;
    while (pointe > 0.12 && !bout(pointe)) pointe -= 0.05;
    const plat = borne(Math.atan2(s[1], s[0]), 0.6, 2.6); // pied d'appui : plante à plat sur le tapis
    const libre = 1 - doux(132, 150, F[1]); // pied en l'air : cheville relâchée
    const angle = mel(mel(pointe, plat, doux(0.38, 0.62, s[1])), 0.95, libre * 0.8);
    return tourne(s, -angle);
  }
  function jambe(n, P, K, F, bassin) {
    const dir = orienterPied(K, F), haut = [dir[1], -dir[0]];
    const ch = [F[0], Math.min(F[1], SOL - Math.max(3.2, -haut[1] * 4.8, dir[1] * 15))];
    const e = A.jambe;
    peindre("jambe" + n, ...(bassin ? [bassin] : []), segment(P, K, CUISSE, e), segment(K, ch, MOLLET, e));
    const L = local(ch, dir, haut);
    d("pied" + n, contour(PIED.map(L)));
    if (n === 1) d("orteils1", `M${[[12.4, -3.9], [13.4, -2.4]].map((q) => L(q).map(f1).join(" ")).join("L")}`);
  }
  function bras(n, N, E, W, axe) {
    const e = A.bras;
    const av = unit([W[0] - E[0], W[1] - E[1]]);
    let dir = av;
    if (W[1] + av[1] * 12 > SOL - 1.5) { // main posée : elle s'allonge sur le tapis
      const y = borne((SOL - 2 - W[1]) / 12, -0.4, 1), sens = av[0] * 1.5 + axe[0] * 0.6 + 0.1 >= 0 ? 1 : -1;
      dir = unit([sens * Math.sqrt(Math.max(0, 1 - y * y)), y]);
    }
    peindre("bras" + n, segment(N, E, BRAS, e), segment(E, W, AVANT_BRAS, e));
    peindre("manche" + n, net(segment(N, E, MANCHE, e)));
    const L = local(W, dir, [dir[1], -dir[0]]);
    d("main" + n, contour(MAIN.map((q) => L([q[0] * 0.95, q[1] * (0.9 + (e - 1) * 0.6)]))));
    d("pouce" + n, contour(POUCE.map(L)));
  }

  return function draw(j, { souffle = 0.5, yeux = false, tour = 0, courbe = 0 } = {}) {
    const sol = (q, r) => [q[0], Math.min(q[1], SOL - r)];
    const P = sol(j.P, 9.2), N = sol(j.N, 7.6), H = sol(j.H, 10);
    const K1 = sol(j.K1, 5.4), K2 = sol(j.K2, 5.4), E1 = sol(j.E1, 3.6), E2 = sol(j.E2, 3.6), W1 = sol(j.W1, 2.6), W2 = sol(j.W2, 2.6);
    const face = Math.abs(tour), cote = Math.sign(tour) || 1;
    const axe = unit([N[0] - P[0], N[1] - P[1]]);
    const avant = [-axe[1], axe[0]]; // côté du ventre quand le personnage regarde vers la droite

    // Épaules et hanches s'écartent quand le corps est de face
    const ecart = (q, l, s) => [q[0] + avant[0] * l * s, q[1] + avant[1] * l * s];
    const largeur = A.manches ? 11 : 9.5, bas = 2.5 + (A.manches ? 2.5 * face : 0);
    const ep1 = ecart([N[0] - axe[0] * bas, N[1] - axe[1] * bas], largeur * face, cote);
    const ep2 = ecart([N[0] - axe[0] * bas, N[1] - axe[1] * bas], largeur * face, -cote);
    const hs = Math.sign(K1[0] - K2[0] || 1) * (avant[0] >= 0 ? 1 : -1);
    jambe(2, sol(ecart(P, 5 * face, -hs), 8.6), K2, j.F2);
    bras(2, sol(ep2, 4.4), E2, W2, axe);
    bras(1, sol(ep1, 4.4), E1, W1, axe);

    // Torse : axe courbe (dos rond ou creux), poitrine qui s'ouvre à l'inspiration
    const gonfle = (souffle - 0.5) * 1.5;
    const milieu = mel2(P, N, 0.5), c = [milieu[0] + avant[0] * (1 + courbe) * 2, milieu[1] + avant[1] * (1 + courbe) * 2];
    const station = (s) => {
      const u = 1 - s, q = [u * u * P[0] + 2 * u * s * c[0] + s * s * N[0], u * u * P[1] + 2 * u * s * c[1] + s * s * N[1]];
      const t = unit([2 * u * (c[0] - P[0]) + 2 * s * (N[0] - c[0]), 2 * u * (c[1] - P[1]) + 2 * s * (N[1] - c[1])]);
      const large = lire(A.face, s), air = gonfle * Math.max(0, 1 - Math.abs(s - 0.68) / 0.35);
      // Dans le repère du volume, « devant » est à gauche de la tangente : c'est ici le dos
      return { c: q, t, a: mel(lire(A.dos, s), large, face), r: mel(lire(A.ventre, s), large, face) + air };
    };
    const col = A.manches ? 1.0 : mel(0.94, 0.86, face); // encolure du haut
    peindre("buste", [0.66, 0.76, 0.86, 0.94, 1, 1.05].map(station));
    peindre("torse", net([0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.78, 0.5 * (0.78 + col), col].map(station).map((s) => ({ ...s, a: s.a + 0.3, r: s.r + 0.3 }))));
    for (const [n, cb] of [[1, 1], [2, -1]]) {
      const b0 = station(col - 0.03), b1 = station(1.02), l = (b, v) => [b.c[0] + avant[0] * v, b.c[1] + avant[1] * v];
      const a = l(b0, mel(2.6 * cb, 3.9 * cb, face)), z = l(b1, mel(0.6 * cb, 3.5 * cb, face));
      d("bretelle" + n, `M${f1(a[0])} ${f1(a[1])}L${f1(z[0])} ${f1(z[1])}`);
    }
    const bassin = net([mel(-0.14, -0.03, face), mel(-0.06, -0.01, face), 0.02, 0.1, 0.18, 0.25, 0.3].map(station).map((s) => ({ ...s, a: s.a + 0.5, r: s.r + 0.5 })));
    jambe(1, sol(ecart(P, 5 * face, hs), 8.6), K1, j.F1, bassin); // le bassin et la cuisse forment un seul volume
    const b = station(0.25), nb = [b.t[1], -b.t[0]];
    d("ceinture", `M${f1(b.c[0] + nb[0] * b.a * 0.92)} ${f1(b.c[1] + nb[1] * b.a * 0.92)}Q${f1(b.c[0] - b.t[0] * 1.5)} ${f1(b.c[1] - b.t[1] * 1.5)} ${f1(b.c[0] - nb[0] * b.r * 0.92)} ${f1(b.c[1] - nb[1] * b.r * 0.92)}`);

    // Tête
    const hd = unit([H[0] - N[0], H[1] - N[1]]), vis = [-hd[1], hd[0]];
    const T = local(H, vis, hd), m = (a, q) => T(mel2(a, q, face));
    const nuque = T([mel(-3, 0, face), -4.5]);
    peindre("cou", segment([N[0] - axe[0] * 3, N[1] - axe[1] * 3], nuque, [[0, 5.4, 5.4], [0.35, 4.4, 4.4], [1, 4.2, 4.2]], A.manches ? 1.15 : 1));
    d("visage", contour(TETE.profil.map((q, i) => m(q, TETE.face[i]))));
    d("cheveux", contour(C.profil.map((q, i) => m(q, C.face[i]))));
    const pos = (n, q) => { if (k[n]) { k[n].setAttribute("cx", f1(q[0])); k[n].setAttribute("cy", f1(q[1])); } };
    pos("chignon", m([-10.6, 8], [0, 15]));
    pos("joue", m([5.4, -3.4], [4.4, -3.2]));
    const arc = (a, q, z) => `M${a.map(f1).join(" ")}Q${q.map(f1).join(" ")} ${z.map(f1).join(" ")}`;
    d("meche", arc(m([5, 8.6], [5.4, 8]), m([-2, 10.4], [1, 11.4]), m([-8, 4.6], [-5, 9])));
    d("bouche", arc(m([9.2, -6], [2.3, -6]), m([8, -6.5], [0, -7.1]), m([6.8, -5.6], [-2.3, -6])));
    d("nez", arc(m([9.6, -3.5], [1.3, -3]), m([8.9, -3.9], [0, -3.9]), m([8.5, -3], [-1.3, -3])));
    d("oreille", contour([[-2.4, 1.4], [-0.4, 1.8], [0.4, 0], [-0.6, -2.6], [-1.9, -3], [-2.8, -1]].map((q) => m(q, [q[0] * 0.5 - 7.9, q[1]]))));
    // Yeux ouverts pendant les déplacements, paupières closes dans la tenue
    const oeil = (n, x0, x1, xf, dy) => {
      d("oeil" + n, yeux
        ? arc(m([x0, 0.5], [xf - 1.6, 0.4]), m([(x0 + x1) / 2, 1.9], [xf, 1.9]), m([x1, 0.7], [xf + 1.6, 0.4]))
        : arc(m([x0, 0.4], [xf - 1.6, 0.4]), m([(x0 + x1) / 2, -0.9], [xf, -0.9]), m([x1, 0.2], [xf + 1.6, 0.4])));
      d("sourcil" + n, arc(m([x0 - 0.5, 3.4], [xf - 1.9, 3.1]), m([(x0 + x1) / 2, 4.2], [xf, 4.1]), m([x1 + 0.2, 3.3], [xf + 1.9, 3.1])));
      pos("iris" + n, m([x1 - 0.9, 0.5], [xf, 0.5]));
      k["iris" + n].setAttribute("opacity", yeux ? dy : 0);
      k["oeil" + n].setAttribute("opacity", dy);
      k["sourcil" + n].setAttribute("opacity", dy);
    };
    oeil(1, 4.9, 7.8, 3.6, 1);
    oeil(2, 4.9, 7.8, -3.6, f1(doux(0.3, 0.8, face)));

    if (k.sangle) d("sangle", `M${f1(W1[0])} ${f1(W1[1])}L${f1(j.F1[0])} ${f1(j.F1[1] - 3)}L${f1(W2[0])} ${f1(W2[1])}`);
  };
}
