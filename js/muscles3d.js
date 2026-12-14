// Coloration des muscles sur le corps du coach : chaque zone est définie au repos, autour des os du squelette.
// Le résultat (une valeur « étiré » et une valeur « au travail » par sommet) est gardé en mémoire par exercice.
const pas = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const entre = (x, a, b, f) => pas(a - f, a + f, x) * (1 - pas(b - f, b + f, x));

// À faire une fois, corps au repos (face à +z, côté droit vers −x) : position, orientation et appartenance de chaque sommet
export function preparerMuscles(coach, T) {
  const os = (n) => coach.repos[n].p;
  coach.zones = [];
  coach.racine.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !/peau|tenue/.test(mesh.material.name)) return;
    const g = mesh.geometry, n = g.attributes.position.count, e = coach.racine.scale.x;
    const part = new Float32Array(n * 3), noms = mesh.skeleton.bones.map((b) => b.name); // tronc, bras, jambes
    const type = noms.map((x) => (/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/.test(x) ? 1 : /thigh|calf|foot|ball/.test(x) ? 2 : 0));
    const { skinIndex: si, skinWeight: sw } = g.attributes;
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) part[i * 3 + type[si.getComponent(i, k)]] += sw.getComponent(i, k);
    coach.zones.push({ mesh, n, e, part, cles: new Map() });
    // Nuance ajoutée à la couleur de la peau et du tissu
    const m = mesh.material;
    m.onBeforeCompile = (s) => {
      s.uniforms.uMuscle = coach.uMuscle;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 muscle;\nvarying vec2 vMuscle;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMuscle = muscle;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vMuscle;\nuniform float uMuscle;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          vec2 mu = clamp(vMuscle, 0.0, 1.0) * uMuscle;
          vec3 etire = vec3(1.0, 0.56, 0.07), travail = vec3(0.10, 0.50, 0.85);
          diffuseColor.rgb = mix(mix(diffuseColor.rgb, travail, mu.y * 0.82), etire, mu.x * 0.85);
          totalEmissiveRadiance += etire * mu.x * 0.16 + travail * mu.y * 0.12;`);
    };
    m.needsUpdate = true;
    g.setAttribute("muscle", new T.BufferAttribute(new Float32Array(n * 2), 2));
  });
  coach.uMuscle = { value: 0 };

  // Distance le long d'un os (0 → 1) et direction du sommet autour de cet os
  const A = new T.Vector3(), B = new T.Vector3(), D = new T.Vector3();
  const autour = (p, a, b) => { A.copy(b).sub(a); const l2 = A.lengthSq(); B.copy(p).sub(a); const s = B.dot(A) / l2; D.copy(B).addScaledVector(A, -s).normalize(); return s; };
  const boule = (p, x, y, z, r) => 1 - pas(r * 0.55, r, Math.hypot(p.x - x, p.y - y, p.z - z));
  const epaule = (c) => os("upperarm_" + c), cuisse = (c) => os("thigh_" + c), yb = os("pelvis").y, yc = os("neck_01").y, ye = epaule("r").y;
  // p : sommet, n : orientation, w : appartenance [tronc, bras, jambes], d : −1 côté droit, +1 côté gauche
  const ZONES = {
    quadriceps: (p, n, w, c, d) => { const s = autour(p, cuisse(c), os("calf_" + c)); return w[2] * entre(s, 0.14, 0.9, 0.08) * pas(-0.05, 0.55, D.z); },
    ischios: (p, n, w, c, d) => { const s = autour(p, cuisse(c), os("calf_" + c)); return w[2] * entre(s, 0.2, 0.95, 0.08) * pas(0.05, 0.6, -D.z); },
    adducteurs: (p, n, w, c, d) => { const s = autour(p, cuisse(c), os("calf_" + c)); return w[2] * entre(s, 0.08, 0.8, 0.1) * pas(0.1, 0.65, -D.x * d); },
    mollets: (p, n, w, c, d) => { const s = autour(p, os("calf_" + c), os("foot_" + c)); return w[2] * entre(s, 0.06, 0.68, 0.07) * pas(0, 0.5, -D.z); },
    fessiers: (p, n, w, c, d) => (1 - w[1]) * boule(p, cuisse(c).x + d * 0.005, yb - 0.02, -0.07, 0.135) * pas(-0.05, 0.4, -n.z + 0.35 * n.x * d),
    psoas: (p, n, w, c, d) => (1 - w[1]) * boule(p, cuisse(c).x * 0.95, yb + 0.015, 0.1, 0.12) * pas(0, 0.45, n.z),
    abdos: (p, n, w) => w[0] * entre(p.y, yb + 0.05, yb + 0.31, 0.04) * (1 - pas(0.06, 0.11, Math.abs(p.x))) * pas(0.15, 0.6, n.z),
    flancs: (p, n, w, c, d) => w[0] * entre(p.y, yb + 0.07, ye - 0.14, 0.04) * pas(0.35, 0.8, n.x * d),
    lombaires: (p, n, w, c, d) => w[0] * entre(p.y, yb + 0.04, yb + 0.2, 0.04) * pas(0.15, 0.6, -n.z) * pas(-0.02, 0.01, p.x * d),
    dos: (p, n, w, c, d) => w[0] * entre(p.y, yb + 0.21, ye + 0.01, 0.04) * pas(0.1, 0.55, -n.z) * pas(-0.02, 0.01, p.x * d),
    trapezes: (p, n, w, c, d) => (1 - w[2]) * boule(p, epaule(c).x * 0.45, ye + 0.035, -0.035, 0.125) * pas(-0.35, 0.2, n.y - n.z),
    nuque: (p, n, w, c, d) => w[0] * entre(p.y, yc - 0.03, yc + 0.1, 0.025) * pas(-0.35, 0.3, -n.z + 0.9 * n.x * d) * pas(-0.02, 0.01, p.x * d),
    poitrine: (p, n, w, c, d) => (1 - w[2]) * boule(p, epaule(c).x * 0.6, ye - 0.06, 0.1, 0.135) * pas(0, 0.4, n.z),
    epaules: (p, n, w, c, d) => { const s = autour(p, epaule(c), os("lowerarm_" + c)); return (1 - w[2]) * pas(-0.1, 0.1, (p.x - epaule(c).x * 0.82) * d * 4) * (1 - pas(0.34, 0.5, s)) * pas(-0.5, 0.1, D.x * d + 0.5 * D.y); },
    triceps: (p, n, w, c, d) => { const s = autour(p, epaule(c), os("lowerarm_" + c)); return w[1] * entre(s, 0.22, 0.95, 0.08) * pas(-0.1, 0.4, -D.z + 0.3 * D.x * d); },
    avantbras: (p, n, w, c, d) => { const s = autour(p, os("lowerarm_" + c), os("hand_" + c)); return w[1] * entre(s, 0.08, 0.9, 0.08); },
  };

  // Choisit les muscles à montrer ; force : 0 (aucune couleur) → 1
  const P = new T.Vector3(), N = new T.Vector3();
  coach.montrerMuscles = (muscles, force) => {
    coach.uMuscle.value = muscles ? force : 0;
    if (!muscles || force <= 0) return;
    const cle = muscles.etire.join() + "|" + muscles.travail.join();
    for (const z of coach.zones) {
      let a = z.cles.get(cle);
      if (!a) {
        const v = new Float32Array(z.n * 2), { position, normal } = z.mesh.geometry.attributes;
        [muscles.etire, muscles.travail].forEach((liste, canal) => {
          for (const x of liste) {
            const [nom, cote] = x.split(":"), f = ZONES[nom];
            if (!f) continue;
            for (const c of cote ? [cote] : ["r", "l"]) {
              const d = c === "r" ? -1 : 1;
              for (let i = 0; i < z.n; i++) {
                P.fromBufferAttribute(position, i).multiplyScalar(z.e);
                if (P.x * d < -0.06) continue;
                const val = f(P, N.fromBufferAttribute(normal, i), [z.part[i * 3], z.part[i * 3 + 1], z.part[i * 3 + 2]], c, d);
                if (val > v[i * 2 + canal]) v[i * 2 + canal] = val;
              }
            }
          }
        });
        a = new T.BufferAttribute(v, 2);
        z.cles.set(cle, a);
      }
      if (z.mesh.geometry.attributes.muscle !== a) z.mesh.geometry.setAttribute("muscle", a);
    }
  };
}
