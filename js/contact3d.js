// Épaisseur du corps du coach et contacts : un bras ne doit entrer ni dans les jambes, ni dans le buste, ni dans la tête.
// Chaque membre est un tube dont l'épaisseur est mesurée une fois sur le corps au repos ; le buste est un tube aplati.
const CRANS = 8;

export function preparerContacts(coach, T) {
  const os = (n) => coach.repos[n].p, e = coach.racine.scale.x;
  const tubes = [];
  for (const c of ["r", "l"]) {
    tubes.push({ nom: "cuisse_" + c, a: "thigh_" + c, b: "calf_" + c, re: new RegExp(`^(thigh|calf)_.*${c}$|^(thigh|calf)_${c}`) });
    tubes.push({ nom: "tibia_" + c, a: "calf_" + c, b: "foot_" + c, re: new RegExp(`^(calf|foot)_${c}`) });
    tubes.push({ nom: "pied_" + c, a: "foot_" + c, b: "ball_" + c, re: new RegExp(`^(foot|ball)_${c}`) });
    tubes.push({ nom: "bras_" + c, a: "upperarm_" + c, b: "lowerarm_" + c, re: new RegExp(`^(upperarm|lowerarm)_${c}`) });
    tubes.push({ nom: "avant_" + c, a: "lowerarm_" + c, b: "hand_" + c, re: new RegExp(`^(lowerarm|hand)_${c}`) });
  }
  const buste = [["pelvis", "spine_01"], ["spine_01", "spine_02"], ["spine_02", "spine_03"], ["spine_03", "neck_01"]].map(([a, b]) => ({ nom: "buste", a, b, re: /^(pelvis|spine|clavicle|neck)/, plat: true }));
  tubes.push(...buste);
  for (const t of tubes) { t.A = os(t.a); t.D = os(t.b).clone().sub(t.A); t.l2 = t.D.lengthSq(); t.v = Array.from({ length: CRANS }, () => []); }
  const p = new T.Vector3(), q = new T.Vector3();
  coach.racine.traverse((m) => {
    if (!m.isSkinnedMesh || !/peau|tenue/.test(m.material.name)) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes, noms = m.skeleton.bones.map((b) => b.name);
    for (let i = 0; i < position.count; i++) {
      let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j;
      const n = noms[skinIndex.getComponent(i, k)];
      p.fromBufferAttribute(position, i).multiplyScalar(e);
      for (const t of tubes) {
        if (!t.re.test(n)) continue;
        const s = q.copy(p).sub(t.A).dot(t.D) / t.l2;
        if (s < 0 || s >= 1) continue;
        q.addScaledVector(t.D, -s);
        t.v[Math.floor(s * CRANS)].push(t.plat ? [Math.abs(q.x), q.z] : q.length());
      }
    }
  });
  const rang = (l, f) => { l.sort((a, b) => a - b); return l[Math.min(l.length - 1, Math.floor(l.length * f))] ?? 0; };
  for (const t of tubes) {
    t.r = t.v.map((l) => (t.plat ? [rang(l.map((x) => x[0]), 0.9), rang(l.map((x) => x[1]), 0.06), rang(l.map((x) => x[1]), 0.94)] : rang(l, 0.6)));
    for (let i = 1; i < CRANS; i++) if (!t.v[i].length) t.r[i] = t.r[i - 1];
    delete t.v;
    t.zero = [coach.repos[t.a].q.clone().invert()];
  }
  coach.tubes = Object.fromEntries(tubes.filter((t) => !t.plat).map((t) => [t.nom, t]));
  coach.buste = buste;
  coach.main = os("middle_01_r").distanceTo(os("hand_r"));
}

// Points de contrôle d'un bras : [os, os suivant, position de 0 à 1, part du mouvement du coude et de la main]
const POINTS = [["upperarm_", "lowerarm_", 0.4], ["upperarm_", "lowerarm_", 0.6], ["upperarm_", "lowerarm_", 0.8], ["lowerarm_", "hand_", 0], ["lowerarm_", "hand_", 0.2], ["lowerarm_", "hand_", 0.4], ["lowerarm_", "hand_", 0.6], ["lowerarm_", "hand_", 0.8], ["lowerarm_", "hand_", 1], ["hand_", "middle_01_", 0.6], ["hand_", "middle_01_", 1], ["middle_01_", "middle_03_", 1]];
const epaisseur = (coach, i, c) => { const [a, , s] = POINTS[i]; return a === "hand_" ? 0.016 : a === "middle_01_" ? 0.009 : a === "lowerarm_" && s === 1 ? 0.02 : coach.tubes[(a === "upperarm_" ? "bras_" : "avant_") + c].r[Math.min(CRANS - 1, Math.floor(s * CRANS))]; };

// Enfoncement d'un point (rayon r) dans un tube ou dans le buste : { e, n } — e en mètres, n vers l'extérieur
export function dansTube(T, t, A, B, p, r) {
  const d = B.clone().sub(A), s = Math.max(0, Math.min(1, p.clone().sub(A).dot(d) / d.lengthSq()));
  const x = s * CRANS - 0.5, i = Math.max(0, Math.min(CRANS - 1, Math.floor(x))), j = Math.min(CRANS - 1, i + 1), k = Math.max(0, Math.min(1, x - i));
  const n = p.clone().sub(A).addScaledVector(d, -s), l = n.length();
  return { e: t.r[i] + (t.r[j] - t.r[i]) * k + r - l, n: n.multiplyScalar(1 / Math.max(l, 1e-5)), s };
}
export function dansBuste(T, coach, t, p, r) {
  const A = coach.ou(t.a), q = coach.os[t.a].getWorldQuaternion(new T.Quaternion()).multiply(t.zero[0]);
  const v = p.clone().sub(A).applyQuaternion(q.clone().invert()), s = v.dot(t.D) / t.l2;
  if (s < 0 || s > 1) return { e: -1 };
  v.addScaledVector(t.D, -s);
  const [a, zb, zf] = t.r[Math.min(CRANS - 1, Math.floor(s * CRANS))], zc = (zf + Math.min(zb, -0.05)) / 2, b = (zf - Math.min(zb, -0.05)) / 2;
  const x = v.x, z = v.z - zc, rho = Math.hypot(x / a, z / b) || 1e-4, l = Math.hypot(x, z);
  const n = new T.Vector3(x / a / a, 0, z / b / b).normalize().applyQuaternion(q);
  return { e: l * (1 / rho - 1) + r, n, s };
}

// Contrôle : tout ce qui s'enfonce de plus de « seuil » mètres
export function enfoncements(T, coach, seuil = 0.012) {
  const out = [];
  for (const c of ["r", "l"]) POINTS.forEach(([a, b, s], i) => {
    const p = coach.ou(a + c).lerp(coach.ou(b + c), s), r = epaisseur(coach, i, c), nom = ["bras", "bras", "bras", "coude", "avant", "avant", "avant", "avant", "poignet", "main", "main", "doigts"][i] + "_" + c;
    for (const t of Object.values(coach.tubes)) {
      if (/bras|avant/.test(t.nom)) continue;
      const { e } = dansTube(T, t, coach.ou(t.a), coach.ou(t.b), p, r);
      if (e > seuil) out.push([nom, t.nom, e]);
    }
    if (i > 1) for (const t of coach.buste) { const { e } = dansBuste(T, coach, t, p, r); if (e > seuil) out.push([nom, "buste", e]); }
  });
  // Jambes l'une dans l'autre, et jambes dans le buste
  for (const [c, d] of [["r", "l"], ["l", "r"]]) for (const n of ["tibia_", "pied_"]) for (const s of [0.35, 0.6, 0.85, 1, 1.5]) {
    if (s > 1 && n === "tibia_") continue;
    const t = coach.tubes[n + c], p = coach.ou(t.a).lerp(coach.ou(t.b), s), r = s > 1 ? 0.01 : t.r[Math.min(CRANS - 1, Math.floor(s * CRANS))] * 0.8;
    for (const m of ["cuisse_", "tibia_", "pied_"]) { const x = coach.tubes[m + d], { e } = dansTube(T, x, coach.ou(x.a), coach.ou(x.b), p, r); if (e > seuil) out.push([n + c, x.nom, e]); }
    for (const x of coach.buste) { const { e } = dansBuste(T, coach, x, p, r); if (e > seuil) out.push([n + c, "buste", e]); }
  }
  return out;
}

// Dégage un bras : le coude tourne autour de l'axe épaule-main et la main glisse, jusqu'à effleurer la surface du corps.
// tenue : 0 = main libre de bouger, 1 = main fixée (au sol, jointe à l'autre, derrière la tête). Renvoie null si rien ne gêne.
const TOLERANCE = 0.004, TOURS = 14;
export function degager(T, coach, c, { l1, l2, tenue = 0, mini = 0.04, dehors }) {
  const A = coach.ou("upperarm_" + c), E = coach.ou("lowerarm_" + c), W = coach.ou("hand_" + c);
  const paume = coach.ou("middle_01_" + c).sub(W), bout = coach.ou("middle_03_" + c).sub(W);
  const jambes = Object.values(coach.tubes).filter((t) => !/bras|avant/.test(t.nom)).map((t) => ({ t, A: coach.ou(t.a), B: coach.ou(t.b) }));
  const p = new T.Vector3(), dE = new T.Vector3(), dW = new T.Vector3(), E0 = E.clone(), W0 = W.clone();
  let touche = false;
  // Enfoncement le plus fort d'un point ; près de l'axe d'un membre, la sortie se fait vers l'extérieur du corps
  const pire = (q, r, buste) => {
    let m = null;
    for (const j of jambes) {
      const x = dansTube(T, j.t, j.A, j.B, q, r);
      if (x.e > TOLERANCE && (!m || x.e > m.e)) { const centre = Math.max(0, 1 - Math.max(0, x.n.dot(dehors) + 1) * 0.5); if (x.e > 0.085) x.n.addScaledVector(dehors, Math.min(1, (x.e - 0.085) / 0.03) * centre).normalize(); m = x; }
    }
    if (buste) for (const t of coach.buste) { const x = dansBuste(T, coach, t, q, r); if (x.e > TOLERANCE && (!m || x.e > m.e)) m = x; }
    return m;
  };
  for (let k = 0; k < TOURS; k++) {
    let fait = false;
    for (let i = 0; i < 11; i++) {
      const [a, b, s] = POINTS[i], haut = a === "upperarm_", main = a === "hand_";
      if (main) p.copy(W).addScaledVector(paume, s); else if (haut) p.copy(A).lerp(E, s); else p.copy(E).lerp(W, s);
      const m = pire(p, epaisseur(coach, i, c), i > 1);
      if (!m) continue;
      fait = touche = true;
      const wE = haut ? s : main ? 0 : 1 - s, wW = (haut ? 0 : main ? 1 : s) * (1 - tenue), n2 = wE * wE + wW * wW;
      if (n2 < 0.02) continue;
      const f = (0.75 * (m.e - TOLERANCE * 0.5)) / Math.max(n2, 0.2);
      E.addScaledVector(m.n, f * wE);
      W.addScaledVector(m.n, f * wW);
      W.y = Math.max(W.y, Math.min(W0.y, 0.032));
      const g = coach.plier(A, W, E, l1, l2, Math.min(mini, E0.y));
      E.copy(g.milieu);
      W.copy(g.bout);
    }
    if (!fait) break;
  }
  // Doigts : la main pivote pour se poser sur la peau au lieu d'y entrer
  const pivot = new T.Quaternion();
  if (tenue < 1) for (let k = 0; k < 4; k++) {
    const m = pire(p.copy(W).add(bout), 0.009, true);
    if (!m) break;
    touche = true;
    const axe = new T.Vector3().crossVectors(bout, m.n), l = axe.length();
    if (l < 0.02) break;
    const q = new T.Quaternion().setFromAxisAngle(axe.multiplyScalar(1 / l), Math.min(0.22, m.e / l) * (1 - tenue));
    bout.applyQuaternion(q);
    pivot.premultiply(q);
  }
  return touche ? { E, W, pivot, E0, W0 } : null;
}
