// Coach 3D : un vrai corps articulé (squelette, peau, tenue) animé en temps réel dans le navigateur.
// Les poses viennent de js/poses3d.js ; ce module oriente chaque os, pose mains et pieds au sol et dessine l'image.
// Un seul moteur WebGL sert toutes les vignettes : chaque personnage recopie l'image dans son propre <canvas>.
import { pose3d } from "./poses3d.js";
import { preparerMuscles } from "./muscles3d.js";
import { preparerContacts, enfoncements, degager } from "./contact3d.js";

const CM = 0.0101;                       // unité des poses → mètres
const CENTRE = 160;                      // milieu du repère des poses
let T = null, moteur = null, lumiere = null;
const modeles = {};                      // avatar → promesse du modèle
let attente = null;

export function coachPossible() {
  if (coachPossible.r === undefined) {
    try { coachPossible.r = !!document.createElement("canvas").getContext("webgl2"); } catch { coachPossible.r = false; }
  }
  return coachPossible.r;
}

async function preparer() {
  attente ||= (async () => {
    const [three, { GLTFLoader }] = await Promise.all([import("./vendor/three.module.min.js"), import("./vendor/GLTFLoader.js")]);
    T = three;
    moteur = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    moteur.localClippingEnabled = true; // coussin coupé au ras du tapis
    moteur.setClearColor(0, 0);
    moteur.shadowMap.enabled = true;
    moteur.shadowMap.type = T.PCFSoftShadowMap;
    moteur.toneMapping = T.NeutralToneMapping;
    moteur.toneMappingExposure = 1.02;
    preparer.chargeur = new GLTFLoader();
  })();
  return attente;
}

export async function chargerCoach(avatar) {
  await preparer();
  const url = new URL(`../assets/coach/coach-${avatar}.glb`, import.meta.url).href;
  modeles[avatar] ||= preparer.chargeur.loadAsync(url).then((g) => new Coach(g.scene, avatar));
  return modeles[avatar].catch((e) => { delete modeles[avatar]; throw e; });
}

// ---------- Le corps ----------
const OS = {
  bassin: "pelvis", dos: ["spine_01", "spine_02", "spine_03"], cou: "neck_01", tete: "head",
  c: { 1: "r", 2: "l" }, // membre 1 = côté droit, face à la caméra
};

const BOUTS = ["hand_r", "hand_l", "foot_r", "foot_l", "lowerarm_r", "lowerarm_l", "calf_r", "calf_l", "ball_r", "ball_l", "thigh_r", "thigh_l", "upperarm_r", "upperarm_l"];
// Épaisseur du corps à ces endroits : hauteur minimale de l'os au-dessus du tapis
const PAS_GESTE = 32; // instants calculés par geste
const APPUIS = [["pelvis", 0.09], ["spine_02", 0.09], ["neck_01", 0.07], ["head", 0.08], ["upperarm_r", 0.05], ["upperarm_l", 0.05]];

class Coach {
  constructor(racine, avatar) {
    this.avatar = avatar;
    this.scene = new T.Scene();
    this.racine = racine;
    this.scene.add(racine);
    this.os = {};
    this.cles = new WeakMap();
    this.gestes = new WeakMap();
    this.visages = [];
    racine.traverse((n) => {
      if (n.isBone) this.os[n.name] = n;
      if (n.isMesh) {
        n.frustumCulled = false;
        n.castShadow = n.receiveShadow = true;
        const m = n.material;
        if (m.map) m.map.anisotropy = 4;
        if (/cheveux|cils|sourcils/.test(m.name)) {
          m.side = T.DoubleSide;
          m.transparent = m.name !== "cheveux";
          m.alphaTest = m.name === "cheveux" ? 0.45 : 0.08;
          m.depthWrite = m.name === "cheveux";
          if (m.name !== "cheveux") n.castShadow = false;
        }
        if (n.morphTargetDictionary) this.visages.push(n);
      }
    });
    racine.updateMatrixWorld(true);
    // Tous les coachs ont la même longueur de jambes : les poses leur vont sans adaptation
    const ecart = (a, b) => this.os[a].getWorldPosition(new T.Vector3()).distanceTo(this.os[b].getWorldPosition(new T.Vector3()));
    racine.scale.setScalar(0.8 / (ecart("thigh_r", "calf_r") + ecart("calf_r", "foot_r")));
    racine.updateMatrixWorld(true);
    // Position de repos : sert de référence à toutes les rotations
    this.repos = {};
    for (const [n, o] of Object.entries(this.os)) {
      this.repos[n] = { p: o.getWorldPosition(new T.Vector3()), q: o.getWorldQuaternion(new T.Quaternion()) };
    }
    const p = (n) => this.repos[n].p, L = (a, b) => p(a).distanceTo(p(b));
    this.long = { cuisse: L("thigh_r", "calf_r"), tibia: L("calf_r", "foot_r"), bras: L("upperarm_r", "lowerarm_r"), avant: L("lowerarm_r", "hand_r") };
    this.bassinLocal = this.os.pelvis.parent;
    this.preparerYeux();
    preparerMuscles(this, T);
    preparerContacts(this, T);
    this.decor();
  }

  // ---------- Regard ----------
  // Paupières indépendantes, globes mobiles et iris clair : le visage peut guider le yoga des yeux
  preparerYeux() {
    const gauche = Math.sign(this.repos.upperarm_l.p.x) || 1;
    for (const m of this.visages) {
      const g = m.geometry, i = m.morphTargetDictionary.yeux, P = g.attributes.position;
      if (i === undefined || m.material.name === "cheveux") continue;
      m.morphTargetDictionary.yeuxG = m.morphTargetInfluences.length;
      for (const n of ["position", "normal"]) {
        const l = g.morphAttributes[n];
        if (!l?.[i]) continue;
        const d = l[i].clone(), gch = l[i].clone();
        for (let k = 0; k < P.count; k++) (P.getX(k) * gauche > 0 ? d : gch).setXYZ(k, 0, 0, 0);
        l[i] = d;
        l.push(gch);
      }
      m.morphTargetInfluences.push(0);
    }
    this.racine.traverse((m) => { if (m.isSkinnedMesh && m.material.name === "yeux") this.globes = m; });
    const m = this.globes;
    if (!m) return;
    const P = m.geometry.attributes.position, b = { r: new T.Box3(), l: new T.Box3() };
    this.oeil0 = P.array.slice();
    this.cotes = Array.from({ length: P.count }, (_, k) => (P.getX(k) * gauche > 0 ? "l" : "r"));
    this.cotes.forEach((c, k) => b[c].expandByPoint(new T.Vector3().fromBufferAttribute(P, k)));
    this.globe = {};
    for (const c of ["r", "l"]) { const r = (b[c].max.y - b[c].min.y) / 2, o = b[c].getCenter(new T.Vector3()); o.z = b[c].max.z - r; this.globe[c] = o; }
    this.dirs = { r: new T.Vector3(0, 0, 1), l: new T.Vector3(0, 0, 1) };
    this.teinterIris(m.material, this.avatar === "homme" ? [112, 138, 158] : [122, 142, 96]);
  }

  // Iris clair et blanc de l'œil plus lumineux : la direction du regard se lit de loin
  teinterIris(mat, [r, g, b]) {
    const im = mat.map?.image;
    if (!im) return;
    const k = document.createElement("canvas"), n = (k.width = k.height = 512), c = k.getContext("2d", { willReadFrequently: true });
    c.drawImage(im, 0, 0, n, n);
    const px = c.getImageData(0, 0, n, n), d = px.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, R = Math.min(Math.hypot(x - 361, y - 153), Math.hypot(x - 148, y - 362));
      const iris = Math.max(0, Math.min(1, (60 - R) / 3)), l = Math.min(1.35, Math.max(d[i], d[i + 1], d[i + 2]) / 92) * (R < 50 ? 1 : 1 - (R - 50) / 18);
      [r, g, b].forEach((v, j) => { d[i + j] = iris * v * l + (1 - iris) * Math.min(255, d[i + j] * 1.1 + 8); });
    }
    c.putImageData(px, 0, 0);
    const t = new T.CanvasTexture(k);
    t.flipY = mat.map.flipY; t.colorSpace = mat.map.colorSpace; t.anisotropy = 4;
    mat.map = t;
  }

  repereTete() {
    const s = this.globes.skeleton;
    return this.os.head.matrixWorld.clone().multiply(s.boneInverses[s.bones.indexOf(this.os.head)]).multiply(this.globes.bindMatrix);
  }
  oeil(c) { return this.globe[c].clone().applyMatrix4(this.repereTete()); }

  // Bout d'un doigt, et creux du poing (là où l'on tient un stylo)
  bout(doigt, c) { const a = this.ou(`${doigt}_02_${c}`), b = this.ou(`${doigt}_03_${c}`); return b.addScaledVector(b.clone().sub(a).normalize(), 0.02); }
  creuxMain(c) { return this.ou("middle_01_" + c).add(this.ou("middle_02_" + c)).add(this.ou("middle_03_" + c)).add(this.ou("thumb_03_" + c)).multiplyScalar(0.25); }

  // Tourne la tête (radians : côté, haut) autour du cou
  tournerTete(cote, haut) {
    const q = (k) => new T.Quaternion().setFromEuler(new T.Euler(0, -cote * k, haut * k, "YXZ"));
    for (const [nom, k] of [["neck_01", 0.4], ["head", 0.6]]) {
      const o = this.os[nom], m = o.getWorldQuaternion(new T.Quaternion()).premultiply(q(k));
      o.quaternion.copy(o.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(m));
      o.updateMatrixWorld(true);
    }
  }

  // Regard : un point à fixer (les yeux convergent) ou des angles [côté, haut] en radians
  regarder({ point = null, angles = null } = {}) {
    if (!this.globes) return;
    const inv = point && this.repereTete().invert(), P = this.globes.geometry.attributes.position, q = {};
    let bouge = false;
    for (const c of ["r", "l"]) {
      const d = new T.Vector3(0, 0, 1);
      if (point) d.copy(point).applyMatrix4(inv).sub(this.globe[c]).normalize();
      else if (angles) d.set(Math.sin(angles[0]), Math.sin(angles[1]), Math.cos(angles[0])).normalize();
      // L'œil ne tourne pas au-delà de ce que permet l'orbite
      const a = Math.atan2(d.x, d.z), e = Math.asin(Math.max(-1, Math.min(1, d.y))), A = Math.max(-0.6, Math.min(0.6, a)), B = Math.max(-0.5, Math.min(0.38, e));
      d.set(Math.sin(A) * Math.cos(B), Math.sin(B), Math.cos(A) * Math.cos(B));
      if (d.distanceToSquared(this.dirs[c]) > 1e-7) bouge = true;
      this.dirs[c].copy(d);
      q[c] = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), d);
    }
    if (!bouge) return;
    const v = new T.Vector3();
    this.cotes.forEach((c, k) => { v.fromArray(this.oeil0, k * 3).sub(this.globe[c]).applyQuaternion(q[c]).add(this.globe[c]); P.setXYZ(k, v.x, v.y, v.z); });
    P.needsUpdate = true;
  }

  decor() {
    const s = this.scene;
    s.add(new T.HemisphereLight("#fff6ec", "#a3a98f", 1.75));
    const cle = new T.DirectionalLight("#fff0dd", 2.5);
    cle.position.set(-1.2, 3.6, 2.6);
    cle.castShadow = true;
    cle.shadow.mapSize.set(1024, 1024);
    Object.assign(cle.shadow.camera, { left: -1.7, right: 1.7, top: 2.1, bottom: -1, near: 0.5, far: 8 });
    cle.shadow.radius = 5;
    cle.shadow.bias = -0.0006;
    cle.shadow.normalBias = 0.02;
    s.add(cle, cle.target);
    const contre = new T.DirectionalLight("#e6f0ff", 0.9);
    contre.position.set(1.5, 2, -2.5);
    s.add(contre);
    const ombre = new T.Mesh(new T.PlaneGeometry(9, 9), new T.ShadowMaterial({ opacity: 0.2, color: "#2f2a25" }));
    ombre.rotation.x = -Math.PI / 2;
    ombre.position.y = -0.012;
    ombre.receiveShadow = true;
    s.add(ombre);
    this.tapis = new T.Mesh(new T.BoxGeometry(1, 0.012, 0.72), new T.MeshStandardMaterial({ color: "#8b9c7c", roughness: 0.95 }));
    this.tapis.position.y = -0.006;
    this.tapis.receiveShadow = true;
    s.add(this.tapis);
    // Accessoires, affichés selon l'exercice
    const bois = new T.MeshStandardMaterial({ color: "#a98d72", roughness: 0.7 }), lin = new T.MeshStandardMaterial({ color: "#e9dfd1", roughness: 0.9 });
    const bloc = (g, mat, l, h, p, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(l, h, p), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    this.chaise = new T.Group();
    bloc(this.chaise, lin, 0.46, 0.05, 0.46, -0.3, 0.405, 0);
    for (const z of [-0.2, 0.2]) { bloc(this.chaise, bois, 0.035, 0.38, 0.035, -0.11, 0.19, z); bloc(this.chaise, bois, 0.035, 0.94, 0.035, -0.52, 0.47, z); }
    bloc(this.chaise, lin, 0.04, 0.34, 0.42, -0.52, 0.78, 0);
    this.mur = new T.Group();
    bloc(this.mur, lin, 0.06, 2.1, 1.1, 0.1, 1.05, 0);
    this.sangle = new T.Group();
    const tissu = new T.MeshStandardMaterial({ color: "#b06a48", roughness: 0.8 });
    for (let i = 0; i < 2; i++) { const m = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 1, 8), tissu); m.castShadow = true; this.sangle.add(m); }
    // Coussin de yin (bolster), glissé sous le dos
    this.coussin = new T.Mesh(new T.CapsuleGeometry(0.1, 0.5, 10, 28), new T.MeshStandardMaterial({ color: "#8d86ad", roughness: 0.95, clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), -0.004)] }));
    this.coussin.castShadow = this.coussin.receiveShadow = true;
    // Gros plan du visage (yoga des yeux) : lumière douce de face, bougie et stylos
    this.face = new T.DirectionalLight("#fff4e8", 0.9);
    this.bougie = new T.Group();
    const cire = new T.Mesh(new T.CylinderGeometry(0.02, 0.021, 0.12, 24), new T.MeshStandardMaterial({ color: "#f7efe1", roughness: 0.6, emissive: "#e9a95e", emissiveIntensity: 0.12 }));
    cire.position.y = -0.075;
    this.flamme = new T.Mesh(new T.SphereGeometry(0.011, 16, 16), new T.MeshBasicMaterial({ color: "#ffcf6b", toneMapped: false }));
    this.flamme.scale.set(0.75, 2, 0.75);
    const halo = new T.Mesh(new T.SphereGeometry(0.03, 16, 16), new T.MeshBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0.16, depthWrite: false }));
    this.lueur = new T.PointLight("#ffb765", 0.12, 1.5);
    this.lueur.position.y = 0.02;
    this.bougie.add(cire, this.flamme, halo, this.lueur);
    this.stylos = ["#5f7d4c", "#b0603c"].map((color) => {
      const g = new T.Group(), corps = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.125, 14), new T.MeshStandardMaterial({ color, roughness: 0.4 }));
      const bout = new T.Mesh(new T.ConeGeometry(0.0045, 0.014, 14), new T.MeshStandardMaterial({ color: "#f1e6d5", roughness: 0.5 }));
      corps.position.y = -0.0765; bout.position.y = -0.007;
      g.add(corps, bout);
      return g;
    });
    this.accessoiresVisage = [this.face, this.bougie, ...this.stylos];
    for (const a of this.accessoiresVisage) a.visible = false;
    s.add(this.face, this.face.target, this.bougie, ...this.stylos);
    s.add(this.chaise, this.mur, this.sangle, this.coussin);
    this.camera = new T.PerspectiveCamera(22, 1, 0.1, 30);
  }

  // Tourne un os : sa direction et son orientation de repos (d0, n0) deviennent (d1, n1) dans le monde
  orienter(nom, d0, n0, d1, n1) {
    const base = (d, n) => {
      const y = d.clone().normalize(), z = n.clone().addScaledVector(y, -n.dot(y));
      if (z.lengthSq() < 1e-8) z.set(y.y, -y.x, 0.01).addScaledVector(y, -z.dot(y));
      z.normalize();
      return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(y, z), y, z));
    };
    const q = base(d1, n1).multiply(base(d0, n0).invert()).multiply(this.repos[nom].q);
    const o = this.os[nom];
    o.quaternion.copy(o.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
    o.updateMatrixWorld(true);
  }

  // Cinématique inverse à deux os : position du genou ou du coude, plié vers « pole »
  plier(a, b, pole, l1, l2, mini = 0.045, dehors = null) {
    const ab = b.clone().sub(a), d = Math.min(ab.length(), (l1 + l2) * 0.998);
    const u = ab.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const n = pole.clone().sub(a);
    n.addScaledVector(u, -n.dot(u)).normalize();
    if (y > 0.001 && a.y + u.y * x + n.y * y < mini) {
      // Coude ou genou sous le tapis : il tourne autour de l'axe du membre jusqu'à effleurer le sol
      const haut = new T.Vector3(0, 1, 0).addScaledVector(u, -u.y);
      if (haut.lengthSq() > 1e-4) {
        haut.normalize();
        // (membre replié à fond : il garde son propre sens, « dehors » n'a plus de sens ici)
        const cote = new T.Vector3().crossVectors(u, haut), co = Math.max(-1, Math.min(1, (mini - a.y - u.y * x) / y / haut.y));
        const sens = dehors && d > 0.3 * (l1 + l2) ? dehors.dot(cote) : n.dot(cote) || a.z * cote.z;
        n.copy(haut).multiplyScalar(co).addScaledVector(cote, Math.sqrt(1 - co * co) * (sens >= 0 ? 1 : -1));
      }
    }
    return { milieu: a.clone().addScaledVector(u, x).addScaledVector(n, y), bout: a.clone().addScaledVector(u, d), n };
  }

  poser(j, { souffle = 0.5 } = {}) {
    const V = (a) => new T.Vector3((a[0] - CENTRE) * CM, a[1] * CM, a[2] * CM), D = (a) => new T.Vector3(...a).normalize();
    const Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
    const [courbe, vrille, , pointe] = j.reglage;
    const P = V(j.P), N = V(j.N), H = V(j.H);
    const u = N.clone().sub(P).normalize(), f = D(j.front);
    f.addScaledVector(u, -f.dot(u)).normalize();
    const droite = new T.Vector3().crossVectors(u, f).negate(); // côté droit du corps

    // Bassin et colonne : la courbure (dos rond ou creux) se répartit sur les vertèbres
    const bas = this.os.pelvis;
    bas.position.copy(bas.parent.worldToLocal(P.clone()));
    const fb = D(j.bassin);
    const pencher = (v, axe, a) => v.clone().applyAxisAngle(axe, a);
    const c = -courbe * 0.085 - (souffle - 0.5) * 0.05; // c positif : le dos s'arrondit (bassin redressé, haut du dos enroulé)
    // Grande flexion : les hanches font leur part, puis le bas du dos s'arrondit
    const cuisses = V(j.K1).add(V(j.K2)).multiplyScalar(0.5).sub(P).normalize();
    const flexion = cuisses.dot(f) > 0 || cuisses.dot(u) > 0 ? Math.acos(Math.max(-1, Math.min(1, -cuisses.dot(u)))) : 0;
    const arrondi = Math.min(1.2, Math.max(0, flexion - 1.3) * 0.74);
    // « cale » compense la courbure : les épaules arrivent à l'endroit voulu par la pose, dos rond ou dos droit
    const colonne = (cale) => {
      const b = c * 1.1 + arrondi * 1.4 + cale;
      this.orienter("pelvis", Y, Z, pencher(u, droite, b), pencher(fb, droite, b));
      OS.dos.forEach((nom, i) => {
        const k = c * [0.55, 0, -0.75][i] + arrondi * [0.62, 0.2, -0.25][i] + cale;
        const fi = pencher(i === 0 ? f.clone().lerp(fb, 0.5).normalize() : f, u, -(vrille * Math.PI / 180) * [0.3, 0.65, 1][i]);
        this.orienter(nom, Y, Z, pencher(u, droite, k), pencher(fi, droite, k));
      });
    };
    const incline = (v, x, y) => Math.atan2(v.dot(y), v.dot(x)); // angle dans le plan du dos
    const repos = this.repos.neck_01.p.clone().sub(this.repos.pelvis.p);
    colonne(0);
    const ecart = incline(this.ou("neck_01").sub(this.ou("pelvis")), u, f) - Math.atan2(repos.z, repos.y);
    if (Math.abs(ecart) > 0.01) colonne(ecart);
    const ft = pencher(f, u, -(vrille * Math.PI / 180));

    // Tête : prolonge le cou ; le visage reste dans l'axe de la poitrine
    const hd = H.clone().sub(N).normalize();
    const lat = new T.Vector3().crossVectors(u, ft).normalize();
    const ff = new T.Vector3().crossVectors(lat, hd).normalize();
    const cou = hd.clone().lerp(u, 0.35).normalize();
    const tourne = ((j.tete?.[0] || 0) * Math.PI) / 180; // tête tournée vers la gauche (positif) ou la droite
    this.orienter("neck_01", Y, Z, cou, pencher(ff, hd, tourne * 0.45));
    ff.copy(pencher(ff, hd, tourne));
    this.orienter("head", Y, Z, hd, ff);

    // Mains jointes devant le cœur : paume contre paume, doigts vers le haut
    const ecartMains = Math.hypot(...j.W1.map((v, i) => v - j.W2[i]));
    const priere = j.W1[1] > 25 ? Math.max(0, Math.min(1, (12 - ecartMains) / 6)) * (Math.abs(j.W1[0] - j.W2[0]) < 2 ? 1 : 0) : 0;
    for (const n of [1, 2]) this.jambe(n, V(j["K" + n]), V(j["F" + n]), fb, pointe, u, j.allonge?.[0] || 0, j.ouvert?.[0] || 0);
    this.prises = {};
    for (const n of j.tient?.[0] === "poignet" ? [2, 1] : [1, 2]) { // la main qui tient l'autre bras vient après lui
      const prise = j.tient?.[n - 1] && this.prise(n, j.tient[n - 1], hd, ff, u, ft, V(j["W" + n]));
      if (prise) this.prises[OS.c[n]] = prise.os;
      this.bras(n, V(j["E" + n]), prise ? prise.poignet : V(j["W" + n]), u, ft, priere, souffle, prise, j.paumes?.[0] || 0);
    }
  }

  // Main qui tient une partie du corps : « nuque » (doigts croisés derrière la tête), « tempe » (tête posée dans la main),
  // « crane » (main passée par-dessus la tête), « dos » (mains qui soutiennent le bas du dos),
  // ou [jambe, hauteur de 0 à 1, où] : « devant » ou « cote » du tibia, « dessus » (tibia, vu du ciel), « cuisse » (posée dessus),
  // « derriere » (arrière de la cuisse), « pied » (bord du pied ou cheville), « orteils » (posée sur le pied).
  // « poignet » : la main tient l'autre poignet. Objet { os, doigts, paume, souple, plis, pouce } : main libre orientée telle quelle,
  // attachée à un os (doigts croisés ou mains jointes : la gauche suit la droite).
  prise(n, quoi, hd, ff, u, ft, W) {
    const cote = n === 1 ? 1 : -1, pt = (o) => new T.Vector3(...o);
    if (quoi.visage) W.add(this.oeil("r").add(this.oeil("l")).multiplyScalar(0.5)).sub(new T.Vector3((138.3 - CENTRE) * CM, 116.8 * CM, 0)); // à hauteur des yeux, quelle que soit la taille du coach
    if (quoi.doigts) return { ...quoi, poignet: W, doigts: pt(quoi.doigts).normalize(), paume: pt(quoi.paume).normalize(), souple: quoi.souple ?? 0.3 };
    if (quoi === "paumes" || quoi === "paume" || quoi.orbite !== undefined) {
      const oeil = this.oeil(OS.c[n]), dehors = new T.Vector3().crossVectors(ff, hd).normalize().multiplyScalar(cote);
      const en = (a, b, c) => new T.Vector3().addScaledVector(hd, a).addScaledVector(ff, b).addScaledVector(dehors, c);
      if (quoi === "paumes") { // mains en coque sur les yeux, doigts vers le front
        const doigts = en(0.9, -0.1, -0.42).normalize();
        return { os: "head", poignet: oeil.add(en(0, 0.034, 0.004)).addScaledVector(doigts, -0.078), doigts, paume: en(0.06, -1, -0.22).normalize(), souple: 0.16 };
      }
      if (quoi === "paume") { // une seule main : elle cache un œil sans gêner l'autre
        const doigts = en(0.97, -0.1, 0.16).normalize();
        return { os: "head", poignet: oeil.add(en(0, 0.034, 0.012)).addScaledVector(doigts, -0.078), doigts, paume: en(0.06, -1, -0.3).normalize(), souple: 0.16 };
      }
      const a = quoi.orbite, doigts = en(0.5, -0.5, -0.68).normalize(); // bout des doigts autour de l'orbite
      return { os: "head", poignet: oeil.add(en(Math.sin(a) * 0.016 + 0.004, 0.014, Math.cos(a) * 0.016 + 0.009)).addScaledVector(doigts, -0.135), doigts, paume: en(-0.45, -0.85, 0.28).normalize(), souple: 0.12, plis: [0.1, 0.1, 0.75, 0.95] };
    }
    if (quoi === "poignet") {
      const c = OS.c[3 - n], main = this.ou("hand_" + c), axe = main.clone().sub(this.ou("lowerarm_" + c)).normalize();
      const normale = new T.Vector3().crossVectors(ft, u).normalize().multiplyScalar(cote);
      normale.addScaledVector(axe, -normale.dot(axe)).normalize();
      const doigts = ft.clone().addScaledVector(axe, -ft.dot(axe)).addScaledVector(axe, 0.25).normalize();
      return { os: "lowerarm_" + c, poignet: main.addScaledVector(axe, -0.035).addScaledVector(normale, 0.047).addScaledVector(doigts, -0.07), doigts, paume: normale.negate(), souple: 0.75 };
    }
    if (typeof quoi === "string") {
      const tete = this.ou("head"), dehors = new T.Vector3().crossVectors(ff, hd).normalize().multiplyScalar(cote);
      const en = (a, b, c) => pt([0, 0, 0]).addScaledVector(hd, a).addScaledVector(ff, b).addScaledVector(dehors, c);
      if (quoi === "crane") return { os: "head", poignet: tete.add(en(0.185, 0.0, 0.02)), doigts: en(-0.75, 0, -1).normalize(), paume: en(-1, 0, 0.75).normalize(), souple: 0.2 };
      if (quoi === "dos") {
        const cotes = new T.Vector3().crossVectors(ft, u).normalize().multiplyScalar(cote);
        return { os: "spine_02", poignet: this.ou("spine_02").addScaledVector(ft, -0.105).addScaledVector(cotes, 0.085).addScaledVector(u, 0.03), doigts: u.clone().negate().addScaledVector(cotes, -0.45).addScaledVector(ft, 0.4).normalize(), paume: ft.clone(), souple: 0.12 };
      }
      return quoi === "nuque"
        ? { os: "head", poignet: tete.add(en(n === 1 ? 0.035 : 0.055, -0.085, 0.085)), doigts: en(0.25, -0.12, -1).normalize(), paume: en(0, 1, -0.35).normalize(), souple: 0.12 }
        : { os: "head", poignet: tete.add(en(-0.01, -0.02, 0.1)), doigts: en(0.9, -0.9, 0.05).normalize(), paume: en(0, 0.1, -1).normalize(), souple: 0.15 };
    }
    const [jambe, h, ou] = quoi, c = OS.c[jambe];
    const surCuisse = ou === "cuisse" || ou === "derriere", surPied = ou === "pied" || ou === "orteils";
    if (surCuisse || surPied || ou === "dessus") {
      const [os, bout, rayon] = surCuisse ? ["thigh_" + c, "calf_" + c, 0.098 - 0.02 * h] : surPied ? ["foot_" + c, "ball_" + c, 0.05] : ["calf_" + c, "foot_" + c, 0.072];
      const a = this.ou(os), axe = this.ou(bout).sub(a), d = axe.clone().normalize(), p = a.addScaledVector(axe, h);
      const bras = p.clone().sub(this.ou("upperarm_" + OS.c[n])).normalize(), dehors = new T.Vector3().crossVectors(ft, u).normalize().multiplyScalar(cote);
      let normale = new T.Vector3(0, 1, 0);
      if (ou === "pied") normale = dehors.clone();
      if (ou === "derriere") normale = new T.Vector3(0, 0, -1).applyQuaternion(this.os[os].getWorldQuaternion(new T.Quaternion()).multiply(this.repos[os].q.clone().invert()));
      normale.addScaledVector(d, ou === "pied" ? 0 : -normale.dot(d)).normalize();
      const doigts = ou === "derriere" ? dehors.clone().negate().addScaledVector(d, -0.25) : bras.clone();
      doigts.addScaledVector(normale, -doigts.dot(normale)).normalize();
      return { os, poignet: p.addScaledVector(normale, rayon).addScaledVector(doigts, -0.07), doigts: doigts.addScaledVector(normale, ou === "cuisse" ? -0.12 : -0.3).normalize(), paume: normale.clone().negate(), souple: ou === "cuisse" ? 0.18 : 0.45 };
    }
    const os = "calf_" + c, genou = this.ou(os), axe = this.ou("foot_" + c).sub(genou);
    const q = this.os[os].getWorldQuaternion(new T.Quaternion()).multiply(this.repos[os].q.clone().invert());
    const devant = new T.Vector3(0, 0, 1).applyQuaternion(q), d = axe.clone().normalize();
    devant.addScaledVector(d, -devant.dot(d)).normalize();
    const dehors = new T.Vector3().crossVectors(devant, d).normalize();
    if (dehors.z * cote < 0) dehors.negate(); // côté de la main qui tient
    const p = genou.addScaledVector(axe, h);
    return ou === "cote"
      ? { os, poignet: p.addScaledVector(dehors, 0.065).addScaledVector(devant, 0.05), doigts: devant.clone().multiplyScalar(-1).addScaledVector(d, 0.25).normalize(), paume: dehors.clone().negate(), souple: 0.45 }
      : { os, poignet: p.addScaledVector(devant, 0.068).addScaledVector(dehors, 0.05), doigts: dehors.clone().multiplyScalar(-0.8).addScaledVector(d, 0.6).normalize(), paume: devant.clone().negate(), souple: 0.5 };
  }

  // Pose clé : rotation de chaque os et position des appuis, calculées une seule fois
  cle(pose) {
    let k = this.cles.get(pose);
    if (!k) {
      this.poser(pose);
      let vide = this.plusBas();
      if (vide < -0.018) {
        // Le corps s'enfonce : le buste remonte, les pieds et les mains gardent leur place
        const haut = { ...pose };
        for (const n of ["P", "N", "H"]) haut[n] = [pose[n][0], pose[n][1] - (vide + 0.01) / CM, pose[n][2]];
        const genoux = ["calf_r", "calf_l"].map((n) => this.ou(n));
        this.poser(haut);
        const mieux = this.plusBas(), stable = genoux.every((g, i) => g.distanceTo(this.ou(i ? "calf_l" : "calf_r")) < 0.09);
        if (stable && mieux > vide + 0.01) vide = mieux; else this.poser(pose);
      }
      // Rien ne touche le tapis ? On descend jusqu'au contact de la peau
      if (vide > 0.004) { const P = this.ou("pelvis"), o = this.os.pelvis; P.y -= vide; o.position.copy(o.parent.worldToLocal(P)); o.updateMatrixWorld(true); }
      k = { q: Object.fromEntries(Object.entries(this.os).map(([n, o]) => [n, o.quaternion.clone()])), p: this.ou("pelvis"), bout: {}, sens: {}, tenu: {} };
      for (const n of BOUTS) { k.bout[n] = this.ou(n); k.sens[n] = this.os[n].getWorldQuaternion(new T.Quaternion()); }
      ["r", "l"].forEach((c, i) => { // main qui tient : sa place par rapport à la jambe ou à la tête
        const os = pose.tient?.[i] && this.prises[c];
        if (os) k.tenu[c] = { os, p: this.os[os].worldToLocal(this.ou("hand_" + c)), q: this.os[os].getWorldQuaternion(new T.Quaternion()).invert().multiply(k.sens["hand_" + c]) };
      });
      this.cles.set(pose, k);
    }
    return k;
  }

  // Pour les outils de contrôle : bras qui entrent dans le corps
  enfoncements(seuil) { return enfoncements(T, this, seuil); }

  // Hauteur du point le plus bas du corps (un sommet sur trois suffit)
  plusBas() {
    this.racine.updateMatrixWorld(true);
    const v = new T.Vector3();
    let bas = 9;
    this.racine.traverse((m) => {
      if (!m.isSkinnedMesh || !/peau|tenue/.test(m.material.name)) return;
      m.skeleton.update();
      for (let i = 0; i < m.geometry.attributes.position.count; i += 3) bas = Math.min(bas, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y);
    });
    return bas;
  }

  // Oriente un os vers une direction par la plus petite rotation possible : jamais de vrille
  viser(nom, de, vers) {
    const o = this.os[nom], q = new T.Quaternion().setFromUnitVectors(de.clone().normalize(), vers.clone().normalize());
    const parent = o.parent.getWorldQuaternion(new T.Quaternion());
    o.quaternion.copy(parent.clone().invert().multiply(q).multiply(o.getWorldQuaternion(new T.Quaternion())));
    o.updateMatrixWorld(true);
  }

  // Passage d'une pose clé à l'autre (t de 0 à 1). Les mains et les pieds posés restent posés.
  bouger({ a, b = a, t = 0 }, { souffle = 0.5, regard = 0, cible = null, brut = false } = {}) {
    if (!brut && a !== b && (t <= 0 || t >= 1)) { a = b = t <= 0 ? a : b; t = 0; }
    const ka = this.cle(a), kb = this.cle(b), bas = this.os.pelvis, X = new T.Vector3(1, 0, 0);
    for (const n in this.os) this.os[n].quaternion.slerpQuaternions(ka.q[n], kb.q[n], t);
    const P = ka.p.clone().lerp(kb.p, t);
    // Respiration : la cage thoracique s'ouvre et les épaules montent à l'inspiration
    const s = souffle - 0.5;
    const tourner = (nom, angle) => {
      const local = X.clone().applyQuaternion(this.repos[nom].q.clone().invert());
      this.os[nom].quaternion.multiply(new T.Quaternion().setFromAxisAngle(local, angle));
    };
    tourner("spine_02", -0.035 * s); tourner("spine_03", -0.06 * s); tourner("neck_01", 0.06 * s);
    const monter = (P) => { bas.position.copy(bas.parent.worldToLocal(P.clone())); bas.updateMatrixWorld(true); };
    monter(P);
    // Le corps ne traverse jamais le tapis
    let manque = 0;
    for (const [n, h] of APPUIS) {
      const mini = Math.min(h, ka.p.y && Math.min(this.hauteur(ka, a, n), this.hauteur(kb, b, n)));
      manque = Math.max(manque, mini - this.ou(n).y);
    }
    if (manque > 0) { P.y += manque; monter(P); }

    for (const c of ["r", "l"]) this.membre(["thigh_", "calf_", "foot_"], c, ka, kb, t, this.long.cuisse, this.long.tibia, 0.05, 0.05);
    for (const c of /_l$/.test((ka.tenu.r || kb.tenu.r)?.os) && !/calf|thigh|foot/.test((ka.tenu.r || kb.tenu.r).os) ? ["l", "r"] : ["r", "l"]) {
      this.membre(["upperarm_", "lowerarm_", "hand_"], c, ka, kb, t, this.long.bras, this.long.avant, 0.032, 0.04);
    }
    if (!brut) this.degagement(a, b, t);

    if (regard > 0.01 && cible) {
      const tete = this.os.head, face = () => new T.Vector3(0, 0, 1).applyQuaternion(tete.getWorldQuaternion(new T.Quaternion()).multiply(this.repos.head.q.clone().invert()));
      const debout = Math.max(0, Math.min(1, (this.ou("head").y - this.ou("spine_02").y) / 0.25));
      const vers = cible.clone().sub(this.ou("head")).normalize();
      for (const [nom, part] of [["neck_01", 0.3], ["head", 0.75]]) {
        const f = face(), angle = f.angleTo(vers), k = Math.min(1, 1.05 / Math.max(angle, 0.01)) * part * regard * debout;
        if (angle > 0.02) this.viser(nom, f, f.clone().lerp(vers, k));
      }
    }
  }

  // Main qui ne doit pas glisser : elle tient la tête, le buste ou l'autre main, ou les deux mains se touchent
  fixe(k, c) {
    k.fixe ||= {};
    return (k.fixe[c] ??= /hand|lowerarm|head|spine|pelvis|foot|ball/.test(k.tenu[c]?.os || "") || k.bout.hand_r.distanceTo(k.bout.hand_l) < 0.13 ? 1 : 0);
  }
  // Calcule d'avance les gestes d'un exercice, un par un, pour que le premier mouvement ne saccade pas
  preparerGestes(gestes) {
    const suite = gestes.filter(([a, b]) => a !== b && !this.gestes.get(a)?.get(b));
    const suivant = () => {
      const [a, b] = suite.shift() || [];
      if (!a) return;
      if (!this.gestes.get(a)?.get(b)) this.bouger({ a, b, t: 0.5 });
      setTimeout(suivant, 60);
    };
    setTimeout(suivant, 60);
  }
  // Écart à appliquer aux bras pour qu'ils ne traversent rien : calculé une fois par geste, puis lissé (aucun à-coup) et relu à chaque image
  degagement(a, b, t) {
    const n = a === b ? 0 : PAS_GESTE, noms = ["upperarm_r", "lowerarm_r", "hand_r", "upperarm_l", "lowerarm_l", "hand_l"];
    if (!this.gestes.has(a)) this.gestes.set(a, new WeakMap());
    let g = this.gestes.get(a).get(b);
    if (!g) {
      const garde = Object.fromEntries(Object.entries(this.os).map(([k, o]) => [k, o.quaternion.clone()])), P = this.os.pelvis.position.clone(), ka = this.cle(a), kb = this.cle(b);
      // Trois passes : dégager les bras, lisser le mouvement, puis dégager de nouveau ce que le lissage a ramené dans le corps
      const base = [], bout = (x) => { if (!this.gestes.get(x)?.get(x)) this.bouger({ a: x }); return this.gestes.get(x).get(x)[0]; };
      const ga = n && bout(a), gb = n && bout(b); // les deux bouts du geste sont exactement les poses tenues
      let touche = false;
      for (const large of n ? [5, 3, 2] : [0, 0, 0]) {
        const brute = [];
        for (let i = 0; i <= n; i++) {
          const u = n ? i / n : 0;
          if (!base[i]) {
            this.bouger({ a, b, t: u }, { brut: true });
            base[i] = { P: this.os.pelvis.position.clone(), q: Object.values(this.os).map((o) => o.quaternion.clone()), inv: noms.map((k) => this.os[k].quaternion.clone().invert()) };
          } else {
            this.os.pelvis.position.copy(base[i].P);
            Object.values(this.os).forEach((o, j) => o.quaternion.copy(base[i].q[j]));
            noms.forEach((k, j) => this.os[k].quaternion.multiply(g[i][j]));
            this.racine.updateMatrixWorld(true);
          }
          for (const c of ["r", "l"]) touche = this.ecarter(c, this.fixe(ka, c) * (1 - u) + this.fixe(kb, c) * u) || touche;
          brute.push(noms.map((k, j) => base[i].inv[j].clone().multiply(this.os[k].quaternion)));
        }
        if (n) { brute[0] = ga; brute[n] = gb; }
        // Moyenne glissante, plus étroite vers les deux bouts : les poses de départ et d'arrivée restent exactes
        g = brute.map((_, i) => noms.map((_, j) => {
          const q = new T.Quaternion(0, 0, 0, 0), l = Math.min(large, i, n - i);
          for (let d = -l; d <= l; d++) { const v = brute[i + d][j], p = (l + 1 - Math.abs(d)) * (v.dot(brute[i][j]) < 0 ? -1 : 1); q.x += v.x * p; q.y += v.y * p; q.z += v.z * p; q.w += v.w * p; }
          return q.normalize();
        }));
        if (!touche) break;
      }
      this.gestes.get(a).set(b, g);
      for (const k in garde) this.os[k].quaternion.copy(garde[k]);
      this.os.pelvis.position.copy(P);
      this.racine.updateMatrixWorld(true);
    }
    const x = t * n, i = Math.min(Math.max(0, n - 1), Math.floor(x));
    noms.forEach((k, j) => { const q = g[i][j].clone(); if (n) q.slerp(g[i + 1][j], x - i); this.os[k].quaternion.multiply(q); });
    this.os.upperarm_r.updateMatrixWorld(true);
    this.os.upperarm_l.updateMatrixWorld(true);
  }
  // Le bras ne traverse ni les jambes ni le buste : il glisse à leur surface
  ecarter(c, tenue) {
    const W = this.ou("hand_" + c), sol = 1 - Math.min(1, Math.max(0, (W.y - 0.06) / 0.05));
    const dehors = this.ou("upperarm_" + c).sub(this.ou("upperarm_" + (c === "r" ? "l" : "r"))).normalize();
    const g = degager(T, this, c, { l1: this.long.bras, l2: this.long.avant, tenue: Math.max(tenue, sol), dehors });
    if (!g) return false;
    const main = this.os["hand_" + c].getWorldQuaternion(new T.Quaternion()).premultiply(g.pivot), A = this.ou("upperarm_" + c);
    this.viser("upperarm_" + c, g.E0.clone().sub(A), g.E.clone().sub(A));
    const M = this.ou("lowerarm_" + c);
    this.viser("lowerarm_" + c, this.ou("hand_" + c).sub(M), g.W.clone().sub(M));
    const o = this.os["hand_" + c];
    o.quaternion.copy(o.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(main));
    o.updateMatrixWorld(true);
    return true;
  }

  // Hauteur d'un os dans une pose clé : certaines poses descendent volontairement plus bas que la moyenne
  hauteur(k, pose, n) {
    k.h ||= {};
    if (k.h[n] === undefined) { const q = {}; for (const m in this.os) { q[m] = this.os[m].quaternion.clone(); this.os[m].quaternion.copy(k.q[m]); }
      const p0 = this.os.pelvis.position.clone();
      this.os.pelvis.position.copy(this.os.pelvis.parent.worldToLocal(k.p.clone()));
      this.racine.updateMatrixWorld(true);
      for (const [m] of APPUIS) k.h[m] = this.ou(m).y;
      for (const m in q) this.os[m].quaternion.copy(q[m]);
      this.os.pelvis.position.copy(p0);
      this.racine.updateMatrixWorld(true);
    }
    return k.h[n];
  }

  membre([haut, milieu, bout], c, ka, kb, t, l1, l2, miniBout, miniMilieu) {
    const a = ka.bout[bout + c], b = kb.bout[bout + c];
    // Appui commun aux deux poses : le point reste au sol (léger pas s'il se déplace)
    const sol = (p) => 1 - Math.min(1, Math.max(0, (p.y - 0.11) / 0.04));
    const ta = bout === "hand_" && ka.tenu[c], tb = ta && kb.tenu[c], tenue = ta && tb && ta.os === tb.os; // la main reste sur ce qu'elle tient
    const ancre = !tenue && sol(a) * sol(b) > 0.5 && a.distanceTo(b) < 0.47 ? 1 : 0; // constant pendant tout le geste
    if (ancre > 0) for (const n of [haut + c, milieu + c]) { // membre en appui : il suit le sol plutôt que le buste
      const o = this.os[n], q = o.getWorldQuaternion(new T.Quaternion()).slerp(ka.sens[n].clone().slerp(kb.sens[n], t), ancre);
      o.quaternion.copy(o.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
      o.updateMatrixWorld(true);
    }
    const A = this.ou(haut + c), M = this.ou(milieu + c), B = this.ou(bout + c), cible = B.clone();
    if (ancre > 0) {
      const ici = a.clone().lerp(b, t);
      ici.y += Math.sin(Math.PI * t) * Math.min(0.08, Math.max(0, a.distanceTo(b) - 0.04) * 0.2);
      cible.lerp(ici, ancre);
    }
    const main = this.os[bout + c].getWorldQuaternion(new T.Quaternion());
    if (ancre > 0) { // paume et plante restent à plat
      const plat = ka.sens[bout + c].clone().slerp(kb.sens[bout + c], t);
      main.slerp(plat, ancre * Math.max(0, Math.min(1, (2.4 - ka.sens[bout + c].angleTo(kb.sens[bout + c])) / 0.8)));
    }
    if (tenue) {
      cible.copy(this.os[ta.os].localToWorld(ta.p.clone().lerp(tb.p, t)));
      main.copy(this.os[ta.os].getWorldQuaternion(new T.Quaternion()).multiply(ta.q.clone().slerp(tb.q, t)));
    }
    cible.y = Math.max(cible.y, Math.min(miniBout, a.y, b.y));
    if (bout === "foot_") { // pied qui avance pointe en bas : il se lève assez pour que les orteils effleurent le tapis
      const pied = this.repos["ball_" + c].p.clone().sub(this.repos["foot_" + c].p).applyQuaternion(main.clone().multiply(this.repos["foot_" + c].q.clone().invert()));
      cible.y = Math.max(cible.y, Math.min(0.014, ka.bout["ball_" + c].y, kb.bout["ball_" + c].y) - pied.y);
    }
    const mini = Math.min(miniMilieu, ka.bout[milieu + c].y, kb.bout[milieu + c].y);
    if (!ancre && !tenue && cible.distanceToSquared(B) < 1e-8 && M.y >= mini) return;
    // Sens de pliage : celui du mouvement, ou le sens naturel du genou et du coude si le membre est tendu
    const h0 = this.repos[haut + c], axe0 = this.repos[bout + c].p.clone().sub(h0.p).normalize(), n0 = this.repos[milieu + c].p.clone().sub(h0.p);
    n0.addScaledVector(axe0, -n0.dot(axe0)).normalize();
    if (bout === "foot_") n0.set(0, 0, 1);
    n0.applyQuaternion(this.os[haut + c].getWorldQuaternion(new T.Quaternion()).multiply(h0.q.clone().invert()));
    const ligne = B.clone().sub(A).normalize(), pli = M.clone().sub(A);
    pli.addScaledVector(ligne, -pli.dot(ligne)).addScaledVector(n0, 0.05);
    if (ancre > 0) { // appui au sol : le genou ou le coude va droit de sa position de départ à celle d'arrivée
      const ecart = (k) => { const h = k.bout[haut + c], d = k.bout[bout + c].clone().sub(h).normalize(), m = k.bout[milieu + c].clone().sub(h); return m.addScaledVector(d, -m.dot(d)); };
      pli.lerp(ecart(ka).lerp(ecart(kb), t).addScaledVector(n0, 0.02), ancre);
    }
    const g = this.plier(A, cible, A.clone().add(pli), l1, l2, mini, A.clone().sub(this.ou(haut === "thigh_" ? "pelvis" : "spine_03")));
    this.viser(haut + c, M.clone().sub(A), g.milieu.clone().sub(A));
    this.viser(milieu + c, this.ou(bout + c).sub(this.ou(milieu + c)), g.bout.clone().sub(this.ou(milieu + c)));
    // La main ou le pied garde son orientation
    const o = this.os[bout + c];
    o.quaternion.copy(o.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(main));
    o.updateMatrixWorld(true);
  }

  ou(nom) { return this.os[nom].getWorldPosition(new T.Vector3()); }

  jambe(n, K, F, f0, pointe = 0, u = null, allonge = 0, ouvert = 0) {
    const c = OS.c[n], { cuisse, tibia } = this.long, r = (x) => this.repos[x + "_" + c].p;
    const Z = new T.Vector3(0, 0, 1), Y = new T.Vector3(0, 1, 0);
    const A = this.ou("thigh_" + c);
    // Avant du genou : celui du bassin, tourné avec la cuisse (hanche fléchie à 90° : il regarde vers la tête)
    const axeJambe = F.clone().sub(A).normalize(), f = f0.clone();
    if (u) { const g = f0.clone().multiplyScalar(-axeJambe.dot(u)).addScaledVector(u, axeJambe.dot(f0)); if (g.length() > 0.3) f.copy(g.normalize()); }
    // Genou presque tendu : il se plie vers l'avant du corps
    const pole = K.clone().addScaledVector(f, 0.03);
    let g = this.plier(A, F, pole, cuisse, tibia, 0.055);
    const raideur = g.milieu.y - g.bout.y; // tibia dressé : le pied est à plat, la cheville plus haute
    if (raideur > 0.2 && F.y < 0.072) g = this.plier(A, F.clone().setY(F.y + (0.072 - F.y) * Math.min(1, (raideur - 0.2) / 0.1)), pole, cuisse, tibia, 0.055);
    // À genoux : le genou se pose d'abord, puis le pied derrière lui — quelles que soient les proportions du coach
    if (K.y < 0.1 && F.y < 0.1 && K.clone().sub(A).angleTo(F.clone().sub(K)) > 1) {
      const poser = (de, vers, l, h) => {
        const p = vers.clone().sub(de).setY(0).normalize(), dy = Math.max(-l, Math.min(l, h - de.y));
        return de.clone().addScaledVector(p, Math.sqrt(l * l - dy * dy)).setY(de.y + dy);
      };
      g.milieu = poser(A, K, cuisse, 0.058);
      g.bout = poser(g.milieu, F, tibia, F.y);
      const axe = g.bout.clone().sub(A).normalize();
      g.n = g.milieu.clone().sub(A);
      g.n.addScaledVector(axe, -g.n.dot(axe)).normalize();
    }
    const dc = g.milieu.clone().sub(A).normalize(), dt = g.bout.clone().sub(g.milieu).normalize();
    const avant = g.n.clone().multiplyScalar(0.25);
    const plie = 1 - dc.dot(dt); // 0 = jambe tendue
    avant.addScaledVector(f, Math.max(0, 0.25 - plie)).normalize();
    if (ouvert) avant.applyAxisAngle(dc, (ouvert * Math.PI / 180) * (n === 1 ? 1 : -1) * Math.sign(dc.x || 1)); // jambes relâchées : les pieds tombent vers l'extérieur
    this.orienter("thigh_" + c, r("calf").clone().sub(r("thigh")), Z, dc, avant);
    this.orienter("calf_" + c, r("foot").clone().sub(r("calf")), Z, dt, avant);

    // Pied : à plat quand il porte, relâché en l'air, pointé quand le cou-de-pied repose au sol
    const cheville = this.ou("foot_" + c);
    const gt = avant.clone().addScaledVector(dt, -avant.dot(dt)).normalize();
    const lisse = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const sol = 1 - lisse(0.1, 0.2, cheville.y);
    const plat = gt.clone().setY(0);
    if (plat.lengthSq() < 0.02) plat.copy(f).setY(0);
    plat.normalize();
    const libre = gt.clone().multiplyScalar(0.72 - 0.42 * allonge).addScaledVector(dt, 0.6 + 0.4 * allonge).normalize();
    for (let i = 0; i < 24 && cheville.y + libre.y * 0.17 < 0.012; i++) libre.addScaledVector(dt.y > -0.5 ? dt : plat, 0.14).setY(Math.max(libre.y, -cheville.y / 0.17)).normalize();
    const appui = sol * lisse(0.35, 0.6, -dt.y);
    const orteils = libre.lerp(plat, appui).normalize();
    // Planche : orteils retournés, talon vers l'arrière
    if (pointe > 0.01) {
      const tete = dt.clone().negate().setY(0).normalize();
      orteils.lerp(tete.multiplyScalar(0.62).setY(-0.78), pointe).normalize();
    }
    const dessus = dt.clone().negate().addScaledVector(gt, 0.6 * (1 - pointe));
    this.orienter("foot_" + c, Z, Y, orteils, dessus);
  }

  bras(n, E, W, u, f, priere = 0, souffle = 0.5, prise = null, ciel = 0) {
    const c = OS.c[n], r = (x) => this.repos[x + "_" + c].p, cote = n === 1 ? 1 : -1;
    const droite = new T.Vector3().crossVectors(f, u).normalize();
    const dehors = droite.clone().multiplyScalar(cote);
    // L'épaule accompagne le bras qui se lève ou s'avance
    const cl = this.ou("clavicle_" + c), vers = E.clone().sub(this.ou("upperarm_" + c)).normalize();
    const d0 = r("upperarm").clone().sub(r("clavicle"));
    const Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
    const repos = dehors.clone().multiplyScalar(Math.abs(d0.x)).addScaledVector(u, d0.y).addScaledVector(f, d0.z).normalize();
    const leve = Math.max(0, vers.dot(u)), devant = vers.dot(f);
    this.orienter("clavicle_" + c, d0, Y, repos.addScaledVector(u, leve * 0.42 + (souffle - 0.5) * 0.07).addScaledVector(f, devant * 0.16), u);

    const A = this.ou("upperarm_" + c), { bras, avant } = this.long;
    // Main en appui sous l'épaule : le coude se plie toujours vers les pieds, jamais vers la tête
    const versMain = W.clone().sub(A).normalize(), porte = !prise && W.y < 0.07 ? Math.max(0, Math.min(1, (-versMain.y - 0.6) / 0.25)) * (1 - Math.abs(u.y)) : 0;
    const coude = E.clone();
    if (porte > 0) { const av = coude.clone().sub(A).dot(u) - versMain.dot(u) * coude.clone().sub(A).dot(versMain); coude.addScaledVector(u, -porte * Math.max(0, av + 0.06)); }
    const g = this.plier(A, W, coude, bras, avant);
    const pli0 = new T.Vector3().crossVectors(r("lowerarm").clone().sub(r("upperarm")), r("hand").clone().sub(r("lowerarm")));
    const db = g.milieu.clone().sub(A).normalize(), da = g.bout.clone().sub(g.milieu).normalize();
    const pli = new T.Vector3().crossVectors(db, da);
    // Bras tendu : axe de pliage naturel, pour éviter toute vrille
    const naturel = new T.Vector3().crossVectors(db, f.clone().addScaledVector(u, 0.2));
    if (pli.lengthSq() < 0.02) pli.lerp(naturel.normalize().multiplyScalar(0.15), 1 - pli.lengthSq() / 0.02);
    this.orienter("upperarm_" + c, r("lowerarm").clone().sub(r("upperarm")), pli0, db, pli);

    // Main : paume au sol quand elle porte, sinon tournée vers le corps
    const poignet = g.bout;
    const lisse = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const pose = prise ? 0 : 1 - lisse(0.05, 0.11, poignet.y);
    const plat = da.clone().multiplyScalar(1.5 - porte).addScaledVector(u, 0.7 + porte).setY(0).normalize(); // doigts vers l'avant
    const doigts = da.clone().lerp(plat, pose).normalize();
    const paume = dehors.clone().negate().addScaledVector(f, -0.15).lerp(Y.clone().multiplyScalar(ciel ? 1 : -1), pose); // ciel : paumes vers le haut
    if (prise) { doigts.copy(prise.doigts); paume.copy(prise.paume); }
    if (priere) doigts.lerp(u.clone().multiplyScalar(0.85).addScaledVector(f, 0.45), priere).normalize();
    const h0 = r("middle_01").clone().sub(r("hand"));
    const p0 = new T.Vector3().crossVectors(r("index_01").clone().sub(r("hand")), r("pinky_01").clone().sub(r("hand")));
    if (p0.dot(new T.Vector3(-cote * -1, -1, 0)) < 0) p0.negate();
    // L'avant-bras accompagne la rotation de la main à mi-chemin : pas de poignet vrillé
    const av0 = r("hand").clone().sub(r("lowerarm"));
    this.orienter("lowerarm_" + c, av0, pli0, da, pli);
    const qPli = this.os["lowerarm_" + c].quaternion.clone();
    this.orienter("lowerarm_" + c, av0, p0, da, paume);
    this.os["lowerarm_" + c].quaternion.slerp(qPli, 0.5);
    this.os["lowerarm_" + c].updateMatrixWorld(true);
    this.orienter("hand_" + c, h0, p0, doigts, paume);
    // Doigts souples en l'air, à plat au sol ou en prière
    const axe = new T.Vector3().crossVectors(h0, p0).normalize(), souple = (prise ? prise.souple : 0.3) * (1 - pose * (ciel ? 0.2 : 1)) * (1 - priere);
    ["index", "middle", "ring", "pinky"].forEach((d, i) => [1, 2, 3].forEach((k) => {
      const o = this.os[`${d}_0${k}_${c}`];
      if (!o) return;
      o.userData.q0 ||= o.quaternion.clone();
      const local = axe.clone().applyQuaternion(this.repos[o.name].q.clone().invert());
      o.quaternion.copy(o.userData.q0).multiply(new T.Quaternion().setFromAxisAngle(local, prise?.plis ? prise.plis[i] : souple * (0.8 + i * 0.16)));
    }));
    // Pouce : souple, ou replié sur les doigts (poing)
    [1, 2, 3].forEach((k) => {
      const o = this.os[`thumb_0${k}_${c}`];
      if (!o) return;
      o.userData.q0 ||= o.quaternion.clone();
      const local = (k === 1 ? h0.clone().normalize() : p0.clone().normalize()).multiplyScalar(cote).applyQuaternion(this.repos[o.name].q.clone().invert());
      o.quaternion.copy(o.userData.q0).multiply(new T.Quaternion().setFromAxisAngle(local, (prise?.pouce || 0) * [0.9, 0.6, 0.8][k - 1]));
    });
  }

  visage({ yeux = 0, yeuxG = yeux, bouche = 0, sourire = 0.45 }) {
    for (const m of this.visages) {
      const d = m.morphTargetDictionary, v = m.morphTargetInfluences;
      v[d.yeux] = yeux; if (d.yeuxG !== undefined) v[d.yeuxG] = yeuxG; v[d.bouche] = bouche; v[d.sourire] = sourire;
    }
  }
}

// Positions des articulations du coach dans une pose (référence pour la correction par la caméra)
export function articulations(coach, pose) {
  coach.bouger({ a: pose });
  const o = {};
  for (const c of ["r", "l"]) for (const [nom, os] of Object.entries({ epaule: "upperarm_", coude: "lowerarm_", poignet: "hand_", hanche: "thigh_", genou: "calf_", cheville: "foot_" })) {
    o[nom + "_" + c] = [...coach.ou(os + c).toArray(), 1];
  }
  return o;
}

// ---------- Une vue du coach, dans un élément de la page ----------
// cadre : poses à garder visibles (départ, arrivée…) ; l'angle suit la pose, plus la rotation choisie par l'élève.
// portrait : gros plan du visage { haut, large } en mètres, { az } angle par rapport à la face, { dx, dy } décalage
export function creerVue(canvas, { cadre, chaise = false, mur = 0, sangle = false, portrait = null }) {
  const ctx = canvas.getContext("2d");
  const etat = { tour: 0, hauteur: 0 };
  // Boîte englobante des poses, en mètres
  let pts = [], bords = [0, 0];
  const recadrer = (poses) => {
  cadre = poses;
  pts = poses.flatMap((p) => ["H", "N", "P", "K1", "K2", "F1", "F2", "W1", "W2", "E1", "E2"].map((k) => [...p[k], k === "H" ? 15 : 8]));
  if (chaise) pts.push([104, 98, 22, 0], [104, 0, 22, 0], [104, 0, -22, 0]);
  const xs = pts.map((q) => q[0]), g = Math.min(...xs) - 12, d = mur ? mur : Math.max(...xs) + 12;
  bords = [g, d];
  for (const x of bords) for (const z of [-36, 36]) pts.push([x, 0, z, 1]); // le tapis entier reste dans l'image
  };
  recadrer(cadre);
  let dernier = null;

  // mouvement : { a, b, t } — de la pose a vers la pose b
  function dessiner(coach, mouvement, options) {
    dernier = [coach, mouvement, options];
    const { a: pa, b: pb = pa, t = 0 } = mouvement;
    const angle = pa.reglage[2] + (pb.reglage[2] - pa.reglage[2]) * t;
    const boite = canvas.getBoundingClientRect();
    const l = canvas.clientWidth || boite.width, h = canvas.clientHeight || boite.height;
    if (!l || !h) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), w = Math.round(l * dpr), hh = Math.round(h * dpr);
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    const taille = moteur.getSize(new T.Vector2());
    if (taille.x < w || taille.y < hh) moteur.setSize(Math.max(taille.x, w), Math.max(taille.y, hh), false);
    const toile = moteur.domElement;

    // Caméra : juste assez loin pour que tout le mouvement tienne dans l'image
    const cam = coach.camera, az = ((angle + etat.tour) * Math.PI) / 180, el = 0.13 + etat.hauteur;
    const vue = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const dr = new T.Vector3(Math.cos(az), 0, -Math.sin(az)), ht = new T.Vector3().crossVectors(vue, dr);
    let a = 1e9, b = -1e9, c = 1e9, e = -1e9, pr = -1e9;
    const axe = new T.Vector3((cadre[0].P[0] - CENTRE) * CM, 0, 0);
    for (const q of pts) {
      const v = new T.Vector3((q[0] - CENTRE) * CM, q[1] * CM, q[2] * CM).sub(axe), m = q[3] * CM;
      const x = v.dot(dr), y = v.dot(ht);
      a = Math.min(a, x - m); b = Math.max(b, x + m); c = Math.min(c, y - m); e = Math.max(e, y + m); pr = Math.max(pr, v.dot(vue));
    }
    cam.aspect = w / hh;
    const tan = Math.tan((cam.fov * Math.PI) / 360), marge = 1.03;
    const dist = Math.max(((e - c) / 2 / tan) * marge, ((b - a) / 2 / tan / cam.aspect) * marge, 2.2) + pr * 0.8;
    const centre = axe.clone().addScaledVector(dr, (a + b) / 2).addScaledVector(ht, (c + e) / 2 + (e - c) * 0.01);
    cam.position.copy(centre).addScaledVector(vue, dist);
    if (portrait) {
      portrait.tete ||= {};
      const tete = (portrait.tete[coach.avatar] ||= (coach.bouger({ a: cadre[0] }), coach.oeil("r").add(coach.oeil("l")).multiplyScalar(0.5)));
      const angle = ((90 - portrait.az + etat.tour) * Math.PI) / 180, e = 0.03 + etat.hauteur, d = Math.max(portrait.haut, portrait.large / cam.aspect) / 2 / tan;
      centre.copy(tete).add(new T.Vector3(Math.cos(angle) * portrait.dx, portrait.dy, -Math.sin(angle) * portrait.dx)).add(new T.Vector3(-0.06, 0, 0));
      cam.position.copy(centre).add(new T.Vector3(Math.sin(angle) * Math.cos(e), Math.sin(e), Math.cos(angle) * Math.cos(e)).multiplyScalar(d));
      coach.face.position.copy(cam.position).add(new T.Vector3(0, 0.25, 0));
      coach.face.target.position.copy(tete);
    }
    cam.lookAt(centre);
    cam.updateProjectionMatrix();

    const x0 = (bords[0] - CENTRE) * CM, x1 = (bords[1] - CENTRE) * CM;
    coach.tapis.scale.x = Math.max(0.6, x1 - x0);
    coach.tapis.position.x = (x0 + x1) / 2;
    coach.chaise.visible = chaise;
    coach.mur.visible = !!mur;
    coach.mur.position.x = (mur - CENTRE) * CM;
    coach.bouger(mouvement, { ...options, cible: cam.position });
    for (const x of coach.accessoiresVisage) x.visible = false;
    coach.face.visible = !!portrait;
    if (options.apres) options.apres(coach, cam); else coach.regarder();
    coach.visage(options.visage || {});
    coach.montrerMuscles(options.muscles, options.force ?? 0);
    coach.sangle.visible = sangle;
    const bolster = cadre.find((p) => p.coussin)?.coussin; // dessus du coussin : [x, hauteur] du sacrum à la tête
    coach.coussin.visible = !!bolster;
    if (bolster) {
      const [xa, ha, xb, hb] = bolster, A = new T.Vector3((xa - CENTRE) * CM, ha * CM, 0), B = new T.Vector3((xb - CENTRE) * CM, hb * CM, 0), d = B.clone().sub(A), l = d.length();
      d.normalize();
      coach.coussin.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
      coach.coussin.scale.set(1.15, l / 0.7, 1.4);
      coach.coussin.position.copy(A).add(B).multiplyScalar(0.5).add(new T.Vector3(d.y, -d.x, 0).multiplyScalar(d.x < 0 ? -0.115 : 0.115));
    }
    if (sangle) {
      const pied = coach.ou("ball_r");
      ["middle_01_r", "middle_01_l"].forEach((m, i) => {
        const a = coach.ou(m), d = pied.clone().sub(a), s = coach.sangle.children[i];
        s.position.copy(a).addScaledVector(d, 0.5);
        s.scale.y = d.length();
        s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      });
    }
    const tt = moteur.getSize(new T.Vector2());
    moteur.setViewport(0, tt.y - hh, w, hh);
    moteur.setScissor(0, tt.y - hh, w, hh);
    moteur.setScissorTest(true);
    moteur.clear();
    moteur.render(coach.scene, cam);
    ctx.clearRect(0, 0, w, hh);
    ctx.drawImage(toile, 0, 0, w, hh, 0, 0, w, hh);
  }
  return { dessiner, recadrer, etat, redessiner: () => dernier && dessiner(...dernier) };
}

export { pose3d };
