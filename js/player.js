// Lecteur de séance : installation guidée → tenue minutée avec souffle → sortie → posture suivante.
// Deux modes : « statique » (Yin, minuteur long) et « flux » (styles dynamiques, compteur de respirations).
import { state, save, matchedAdaptations } from "./store.js";
import { speak, stopSpeaking, pauseSpeaking, resumeSpeaking, isSpeaking, resteParole, dureeParole, IOS } from "./tts.js";
import { preparer } from "./voix.js";
import { Geste, planDe, enMiroir, sansChangement, morceaux } from "./gestes.js";
import { esc, fmt, icon, postureFigure, toast } from "./ui.js";
import { createCharacter } from "./animation.js";
import { videoFor } from "./data/videos.js";
import { legendeMuscles } from "./ui.js";
import { cameraPossible, cameraPour, creerCamera } from "./camera.js";

const ROOT = () => document.getElementById("player-root");
// Vitesse de lecture : accélère ou ralentit le tempo (minuteur, souffle, personnage, voix)
const SPEEDS = [0.75, 1, 1.25, 1.5];
const AVANCE = 180; // ms : le son met ce temps à partir, la voix est donc demandée un peu avant le changement de souffle
const speed = () => (SPEEDS.includes(state.vitesseLecture) ? state.vitesseLecture : 1);
const fmtSpeed = (v) => `${String(v).replace(".", ",")}×`;
const RING = 2 * Math.PI * 46;

// Transforme une liste [{posture, duree}] en étapes, avec les deux côtés si nécessaire
function expand(entries) {
  const out = [];
  for (const { posture, duree } of entries) {
    if (posture.cotes) {
      out.push({ posture, duree, cote: "droit" });
      out.push({ posture, duree, cote: "gauche" });
    } else out.push({ posture, duree });
  }
  return out;
}

const enMiroirSi = (oui, t) => (oui ? enMiroir(t) : t);

let current = null;

export function openPlayer(entries, { titre = "", camera = false } = {}) {
  closePlayer();
  current = new Session(expand(entries), titre);
  current.mount();
  if (camera) current.basculerCamera();
}

export function closePlayer() {
  if (current) current.destroy();
  current = null;
}

class Session {
  constructor(steps, titre) {
    this.steps = steps;
    this.titre = titre;
    this.index = 0;
    this.phase = "installation"; // installation | tenue | sortie | fin
    this.paused = false;
    this.elapsed = 0;            // ms écoulées dans la phase en cours
    this.phaseLength = 0;        // ms (0 = attendre la fin de la voix)
    this.last = performance.now();
    this.spoken = new Set();
    this.waitingVoice = false;
    this.souffle = [state.souffle.inspire * 1000, state.souffle.expire * 1000];
    this.wakeLock = null;
  }

  get step() { return this.steps[this.index]; }

  mount() {
    const el = document.createElement("div");
    el.className = "player";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Lecteur de séance");
    el.innerHTML = `
      <div class="player-top">
        <button class="icon-btn" data-act="close" aria-label="Fermer le lecteur">${icon("close")}</button>
        <span class="eyebrow">${esc(this.titre)}</span>
        <div class="row" style="gap:6px">
        <button class="icon-btn speed-btn" data-act="speed" aria-label="Vitesse de lecture" title="Vitesse de lecture">${fmtSpeed(speed())}</button>
        <button class="icon-btn avatar-btn" data-act="avatar" aria-label="Changer d'avatar (femme / homme)" title="Avatar femme / homme">${state.avatar === "homme" ? "♂" : "♀"}</button>
        <button class="icon-btn" data-act="visual" aria-label="Basculer personnage / photo" title="Personnage ou photo">${icon(state.lecteurVisuel === "photo" ? "person" : "image")}</button>
        <button class="icon-btn" data-act="voice" aria-label="Activer ou couper la voix">${icon(state.voix.active ? "voice" : "mute")}</button>
        </div>
      </div>
      <div class="player-progress">${this.steps.map(() => "<span></span>").join("")}</div>
      <div class="player-main">
        <div class="player-title">
          <div class="phase" data-ref="phase"></div>
          <h2 data-ref="name"></h2>
          <div class="muted serif" data-ref="sub" style="font-style:italic;font-size:1.1rem"></div>
        </div>
        <div class="scene">
        <div class="cam" data-ref="cam" hidden></div>
        <div class="dial">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="track" cx="50" cy="50" r="46" fill="none" stroke-width="1.5"/>
            <circle class="prog-ring" data-ref="ring" cx="50" cy="50" r="46" fill="none" stroke-width="2.5" stroke-linecap="round"
              stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/>
          </svg>
          <div class="center">
            <div class="breath-orb" data-ref="orb"></div>
            <div class="dial-visual" data-ref="visual"></div>
          </div>
        </div>
        <div class="cam-note" data-ref="note" hidden><span data-ref="notev"></span><small>alignement</small></div>
        </div>
        <div class="dial-readout">
          <div class="dial-time" data-ref="time">—</div>
          <div class="dial-breath" data-ref="breath"></div>
          <div class="legende-muscles" data-ref="muscles"></div>
        </div>
        <div class="voicewave" data-ref="wave" aria-hidden="true">${"<span></span>".repeat(18)}</div>
        <p class="cue-text" data-ref="cue" aria-live="polite"></p>
        <div class="ptimeline">
          <div class="pt-bar" data-ref="bar" role="slider" tabindex="0" aria-label="Progression de l'exercice" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="pt-fill" data-ref="fill"></div><div class="pt-knob" data-ref="knob"></div>
          </div>
          <div class="pt-times"><span data-ref="tcur">0:00</span><span class="muted" data-ref="tlabel"></span><span data-ref="ttot">—</span></div>
        </div>
        <div class="controls">
          <button class="ctrl" data-act="prev" aria-label="Posture précédente">${icon("prev")}</button>
          <button class="ctrl main" data-act="toggle" aria-label="Pause / lecture">${icon("pause")}</button>
          <button class="ctrl" data-act="next" aria-label="Étape suivante">${icon("next")}</button>
          ${cameraPossible() && this.steps.some((s) => cameraPour(s.posture)) ? `<button class="ctrl cam-btn" data-act="camera" aria-pressed="false" aria-label="Me corriger avec la caméra" title="Me corriger avec la caméra">${icon("camera")}</button>` : ""}
        </div>
        <div class="next-up muted" data-ref="nextup"></div>
      </div>`;
    ROOT().appendChild(el);
    this.el = el;
    this.refs = Object.fromEntries([...el.querySelectorAll("[data-ref]")].map((n) => [n.dataset.ref, n]));
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const a = b.dataset.act;
      if (a === "close") closePlayer();
      if (a === "toggle") this.togglePause();
      if (a === "next") this.skip();
      if (a === "prev") this.back();
      if (a === "camera") this.basculerCamera();
      if (a === "speed") {
        const i = SPEEDS.indexOf(speed());
        state.vitesseLecture = SPEEDS[(i + 1) % SPEEDS.length];
        save();
        b.textContent = fmtSpeed(speed());
        if (this.video) this.video.playbackRate = speed();
      }
      if (a === "avatar") {
        state.avatar = state.avatar === "homme" ? "femme" : "homme";
        save();
        b.textContent = state.avatar === "homme" ? "♂" : "♀";
        preparer(this.step.posture.id); // la voix change avec le coach, dès la phrase suivante
        this.refs.visual.dataset.key = "";
        this.setVisual(this.phase === "fin" ? "sortie" : this.phase);
        this.renderCharacter();
      }
      if (a === "visual") {
        state.lecteurVisuel = state.lecteurVisuel === "photo" ? "personnage" : "photo";
        save();
        b.innerHTML = icon(state.lecteurVisuel === "photo" ? "person" : "image");
        this.refs.visual.dataset.key = "";
        this.setVisual(this.phase === "fin" ? "sortie" : this.phase);
        this.renderCharacter();
      }
      if (a === "voice") {
        state.voix.active = !state.voix.active;
        b.innerHTML = icon(state.voix.active ? "voice" : "mute");
        save();
        if (!state.voix.active) {
          // Voix coupée en cours de consignes : on laisse le temps de les lire à l'écran
          if (this.waitingVoice) this.lireEnSilence();
          stopSpeaking();
        }
      }
    });
    // Barre de progression : toucher / glisser pour se déplacer dans la tenue
    const bar = this.refs.bar;
    const seekFromEvent = (e) => {
      const r = bar.getBoundingClientRect();
      this.seekTo(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    };
    bar.addEventListener("pointerdown", (e) => {
      if (this.phase !== "tenue") return;
      bar.setPointerCapture?.(e.pointerId);
      seekFromEvent(e);
      const move = (ev) => seekFromEvent(ev);
      const up = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.removeEventListener("pointercancel", up); };
      bar.addEventListener("pointermove", move);
      bar.addEventListener("pointerup", up);
      bar.addEventListener("pointercancel", up);
    });
    bar.addEventListener("keydown", (e) => {
      if (this.phase !== "tenue" || !this.phaseLength) return;
      const step = 10000 / this.phaseLength;
      if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); this.seekTo(this.elapsed / this.phaseLength + step); }
      if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); this.seekTo(this.elapsed / this.phaseLength - step); }
    });
    this.onKey = (e) => {
      if (e.key === "Escape") closePlayer();
      if (e.key === " ") { e.preventDefault(); this.togglePause(); }
      if (e.key === "ArrowRight") this.skip();
    };
    document.addEventListener("keydown", this.onKey);
    // Grand écran (télé, appareil couché) : les boutons s'effacent quand on ne touche plus à rien
    let repos;
    this.reveiller = () => {
      el.classList.remove("au-calme");
      clearTimeout(repos);
      repos = setTimeout(() => el.classList.add("au-calme"), 5000);
    };
    for (const ev of ["pointerdown", "pointermove", "focusin"]) el.addEventListener(ev, this.reveiller);
    document.addEventListener("keydown", this.reveiller);
    this.reveiller();
    // L'écran reste allumé, même après un passage par une autre app
    this.onRetour = () => {
      if (document.hidden) return;
      this.requestWakeLock();
    };
    this.onMuette = () => toast("La voix ne répond pas. Monte le volume, puis rouvre l'app.", 7000);
    window.addEventListener("voix-muette", this.onMuette);
    if (IOS && state.voix.active && !state.conseilSon) { // une seule fois
      state.conseilSon = true;
      save();
      toast("Pas de son ? Monte le volume pendant que la voix parle.", 6000);
    }
    document.addEventListener("visibilitychange", this.onRetour);
    document.body.style.overflow = "hidden";
    this.requestWakeLock();
    this.startPhase("installation");
    this.raf = requestAnimationFrame(this.loop);
  }

  // Visuel au cœur du minuteur : le personnage illustré (par défaut), piloté image par image
  // par le lecteur — il suit donc exactement les phases, le souffle et la pause — ou la photo du livre.
  setVisual(phase) {
    const { posture, cote } = this.step;
    const v = this.refs.visual;
    v.classList.toggle("mirror", cote === "gauche");
    const usePhoto = state.lecteurVisuel === "photo" && posture.image;
    // Boucle vidéo MP4 (rendu 3D pré-calculé), quand l'exercice en a une
    const vid = usePhoto ? null : videoFor(posture, state.avatar);
    const render3d = vid?.src;
    this.videoSouffle = !!vid?.souffle;
    if (vid && !vid.miroir) v.classList.remove("mirror"); // la vidéo montre déjà les deux côtés
    const key = `${posture.id}:${usePhoto ? "photo" : render3d ? "video" : "perso"}:${state.avatar}`;
    if (v.dataset.key === key) return;
    v.dataset.key = key;
    this.character = null;
    this.video = null;
    const toCharacter = () => {
      this.video = null;
      this.character = createCharacter(v, posture, { aspect: 1.05, interactif: true });
      this.renderCharacter();
    };
    if (render3d) {
      v.innerHTML = `<video class="dial-video" style="--vzoom:${vid.zoom}" src="${esc(render3d)}" autoplay loop muted playsinline preload="auto" aria-hidden="true"></video>`;
      this.video = v.querySelector("video");
      this.video.playbackRate = speed();
      if (this.paused) this.video.pause();
      this.video.addEventListener("error", () => { if (v.dataset.key === key) toCharacter(); }, { once: true });
    } else if (!usePhoto) toCharacter();
    else {
      v.innerHTML = postureFigure(posture, { cls: "dial-art" });
      // Photo introuvable : le personnage prend le relais
      v.querySelector("img")?.addEventListener("error", () => { if (v.dataset.key === key) toCharacter(); }, { once: true });
    }
  }

  renderCharacter() {
    if (!this.character) return;
    this.character.render({
      phase: this.phase,
      t: this.elapsed,
      length: this.phase === "tenue" ? this.phaseLength : 0,
      breath: this.phase === "tenue" ? this.breathEased : null,
      inhale: this.phase === "tenue" ? this.inhaling : null,
      parle: !this.paused && isSpeaking(),
      geste: this.geste ? this.geste.valeur(this.elapsed) : null,
      demo: this.geste?.depuis ? this.elapsed - this.geste.depuis : 0,
      paupieres: !!this.paupieres,
      premier: this.phase === "tenue" && this.elapsed < this.breathIn,
    });
  }

  // --- Correction par la caméra ---
  basculerCamera() {
    const b = this.el.querySelector('[data-act="camera"]'), actif = !this.camera;
    if (!b) return;
    b.setAttribute("aria-pressed", actif);
    this.el.classList.toggle("avec-camera", actif && cameraPour(this.step.posture));
    this.refs.cam.hidden = !actif;
    if (!actif) {
      this.camera.arreter();
      this.camera = null;
      this.refs.cam.innerHTML = "";
      this.refs.note.hidden = true;
      return;
    }
    this.avis = { conseil: "", depuis: 0, dit: 0, bravo: false };
    this.notes = [];
    this.camera = creerCamera(this.refs.cam, (a) => this.surAvis(a));
    this.camera.suivre(this.step.posture, this.step.cote);
    if (!cameraPour(this.step.posture)) { this.refs.cue.textContent = "Cette posture se voit mal à la caméra : suis le coach. Je t'observe dès la prochaine."; return; }
    this.refs.cue.textContent = "Pose ton téléphone à deux mètres, caméra vers toi. Tout reste sur ton appareil : rien n'est enregistré ni envoyé.";
  }

  surAvis({ score, conseil, erreur }) {
    if (!this.camera) return;
    const r = this.refs, juge = this.phase === "tenue" && score !== null && score !== undefined && !this.paused;
    r.note.hidden = !juge;
    if (erreur || this.paused || this.phase === "fin") return;
    const now = performance.now(), s = this.avis;
    if (juge) {
      const n = Math.round(score * 100);
      r.notev.textContent = `${n} %`;
      r.note.dataset.niveau = n >= 85 ? "bien" : n >= 60 ? "presque" : "ajuster";
      this.notes.push(n);
    } else if (this.phase !== "tenue" && score !== null) return; // pendant l'installation, on ne corrige pas
    // Un conseil n'est donné que s'il persiste, et jamais deux fois de suite trop vite
    const bien = juge && score >= 0.85, texte = bien ? "Très bien, ton corps est aligné. Respire." : conseil;
    if (texte !== s.conseil) { s.conseil = texte; s.depuis = now; return; }
    if (!texte || now - s.depuis < 1800 || (bien && s.bravo)) return;
    if (now - s.dit < (s.dernier === texte ? 16000 : 8000) || isSpeaking()) return;
    s.dit = now; s.dernier = texte; s.bravo = bien;
    r.cue.textContent = texte;
    this.etire = true; // le souffle suivant attend la fin du conseil
    speak(texte);
  }

  destroy() {
    this.camera?.arreter();
    this.camera = null;
    cancelAnimationFrame(this.raf);
    stopSpeaking();
    window.removeEventListener("voix-muette", this.onMuette);
    document.removeEventListener("keydown", this.onKey);
    document.removeEventListener("keydown", this.reveiller);
    document.removeEventListener("visibilitychange", this.onRetour);
    document.body.style.overflow = "";
    this.wakeLock?.release?.().catch(() => {});
    this.el?.remove();
  }

  // Rythme du souffle : celui du profil, ou celui de l'exercice quand le geste suit la respiration
  get breathIn() { return this.step?.posture.souffle?.[0] * 1000 || this.souffle[0]; }
  get breathOut() { return this.step?.posture.souffle?.[1] * 1000 || this.souffle[1]; }

  async requestWakeLock() {
    try { this.wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
  }

  // --- Durées ---
  holdMs() {
    const { posture, duree } = this.step;
    if (posture.mode === "flux") {
      // Répétitions à cadence fixe (yoga des yeux) ou respirations (chaise, styles dynamiques)
      if (posture.cycle) return (posture.repetitions || 5) * posture.cycle * 1000;
      const n = posture.respirations || 5;
      return n * (this.breathIn + this.breathOut);
    }
    // Un nombre entier de respirations : la tenue se termine toujours à la fin d'une expiration
    const cycle = this.breathIn + this.breathOut;
    return Math.max(1, Math.round(((duree || posture.duree || 180) * 1000) / cycle)) * cycle;
  }

  // --- Phases ---
  startPhase(phase) {
    this.phase = phase;
    const run = (this.phaseRun = (this.phaseRun || 0) + 1); // une voix annulée d'une phase précédente ne doit pas faire avancer celle-ci
    if (this.video && phase !== "tenue") this.video.playbackRate = speed();
    this.elapsed = 0;
    this.spoken = new Set();
    if (phase !== "sortie") this.paupieres = false; // « ferme les yeux » : le coach le fait aussi
    this.geste = null;       // avancée du coach, donnée par la phrase lue
    this.deroule = null;     // phrases de l'installation ou de la sortie
    this.attentes = [];      // conseils à dire, un par souffle, après « Inspire » ou « Expire »
    this.repere = -1;        // dernier repère du souffle ou du regard annoncé
    this.etire = false;      // la phrase en cours décrit un geste : le geste l'attend
    this.tempo = 1;
    stopSpeaking();
    const { posture, cote } = this.step;
    const r = this.refs;
    this.renderProgress();
    r.name.textContent = posture.nom;
    if (phase !== "fin") this.setVisual(phase);
    this.renderCharacter();
    r.sub.textContent = posture.sanskrit + (cote ? ` · côté ${cote}` : "");
    r.muscles.innerHTML = phase === "fin" ? "" : legendeMuscles(posture);
    const next = this.steps[this.index + 1];
    r.nextup.textContent = next ? `Ensuite : ${next.posture.nom}${next.cote ? " (côté " + next.cote + ")" : ""}` : "Dernière posture";

    const cb = this.el.querySelector('[data-act="camera"]');
    if (cb && !this.camera) cb.classList.toggle("indispo", !cameraPour(posture));
    if (this.camera) {
      r.note.hidden = true;
      this.el.classList.toggle("avec-camera", cameraPour(posture) && phase !== "fin");
      if (phase === "installation") { this.notes = []; this.avis = { conseil: "", depuis: 0, dit: 0, bravo: false }; this.camera.suivre(posture, cote); }
    }
    if (phase === "installation") {
      preparer(posture.id, ...(next ? [next.posture.id] : [])); // voix de cet exercice, et du suivant en avance
      r.phase.textContent = "Installation";
      chime(520);
      const second = cote === "gauche";
      const adapt = matchedAdaptations(posture).map(([, t]) => t);
      const plan = planDe(posture), conseils = adapt.map((t) => [enMiroirSi(second, "Pour toi : " + t)]);
      // La phrase qui ouvre la tenue est dite ici : le premier « Inspire » tombe ainsi pile au début du premier souffle
      const accueil = posture.debutVoix || !(posture.souffle === "alterne" || posture.guide)
        ? [[this.texte(posture.debutVoix || posture.tts?.maintien || "Reste ici. Relâche les muscles et laisse le souffle s'allonger."), null]] : [];
      // Chaque phrase porte l'avancée du geste qu'elle décrit : le coach attend de l'entendre pour bouger
      this.geste = new Geste(0);
      this.derouler(second
        ? [[posture.secondCote || `Côté gauche. Reprends ${posture.nom} en miroir.`, Math.min(1, plan.finale)], ["Prends le temps de bien t'installer.", plan.finale], ...accueil]
        : [[`${posture.nom}.`, null], ...posture.entree.map((t, i) => [t, plan.entree[Math.min(i, plan.entree.length - 1)]]), ...conseils, ...accueil], accueil.length ? 900 : 2200);
      this.setTimeDisplay("Prépare-toi");
    }
    if (phase === "tenue") {
      r.phase.textContent = posture.mode === "flux" ? (posture.cycle ? "Exercice · répétitions" : "Flux · respirations") : "Tenue";
      chime(660);
      this.phaseLength = this.holdMs();
      this.waitingVoice = false;
    }
    if (phase === "sortie") {
      r.phase.textContent = "Sortie";
      chime(440);
      const second = cote === "gauche", plan = planDe(posture);
      const lines = (posture.sortie?.length ? posture.sortie : ["Reviens à ta position de départ."]).map((t) => (second ? sansChangement(enMiroir(t)) : t)).filter(Boolean);
      let debut = "Sors doucement de la posture.", affiche = debut;
      if (this.camera && this.notes.length > 20) affiche = `Alignement moyen : ${Math.round(this.notes.reduce((a, b) => a + b, 0) / this.notes.length)} %.`;
      if (posture.yeux) debut = affiche = "C'est bien.";
      this.geste = new Geste(1);
      this.derouler([[debut, null, affiche], ...lines.map((t, i) => [t, plan.sortie[i] ?? 0]), ["Prends un moment pour ressentir.", 0]], 6000);
      this.setTimeDisplay("Ressens");
    }
    if (phase === "fin") {
      r.phase.textContent = "Fin de séance";
      if (!this.character) {
        r.visual.dataset.key = "";
        r.visual.innerHTML = '<div class="dial-namaste">🙏</div>';
      }
      this.renderCharacter();
      r.name.textContent = "Namasté";
      r.sub.textContent = "Merci pour cette pratique";
      r.cue.textContent = "La séance est terminée. Garde ce calme avec toi. Namasté.";
      r.nextup.textContent = "";
      this.setTimeDisplay("🙏");
      r.breath.textContent = "";
      r.ring.style.strokeDashoffset = 0;
      chime(392, 2.4);
      speak(["La séance est terminée. Garde ce calme avec toi. Namasté."]);
    }
  }

  // Texte du côté en cours : droite et gauche s'échangent au deuxième côté
  texte(t) { return enMiroirSi(this.step.cote === "gauche", t); }

  // Installation et sortie : phrases lues l'une après l'autre ; à chacune, le texte s'affiche et le coach fait le geste décrit.
  // phrases : [texte, avancée du geste à la fin (ou null), texte affiché] ; suite : silence après la dernière (ms)
  derouler(phrases, suite) {
    this.deroule = { phrases, suite, i: -1, suivante: Infinity };
    this.phaseLength = 0;
    this.waitingVoice = state.voix.active;
    this.refs.cue.textContent = phrases[0][2] || phrases[0][0];
    if (state.voix.active) this.lirePhrase(0); else this.lireEnSilence();
  }
  // La phrase suivante attend la fin de celle-ci et celle du geste qu'elle décrit : le coach n'est jamais en retard sur la voix
  lirePhrase(i) {
    const d = this.deroule;
    d.suivante = d.limite = Infinity;
    speak(d.phrases[i][0], { surPhrase: () => { if (this.deroule === d && this.waitingVoice) this.direPhrase(i); } }).then(() => {
      if (this.deroule !== d || !this.waitingVoice) return;
      if (d.i < i) return this.lireEnSilence(); // voix refusée par l'appareil
      d.suivante = Math.max(this.elapsed + 300, this.geste.fin - 200);
      d.limite = performance.now() + (d.suivante - this.elapsed) / speed() + 400; // affichage lent (chargement du coach) : la voix n'attend pas davantage
    });
  }
  direPhrase(i) {
    const d = this.deroule, [texte, vers, affiche] = d.phrases[i];
    d.i = i;
    this.refs.cue.textContent = affiche || texte;
    if (/^ferme les yeux/i.test(texte)) this.paupieres = true;
    if (/(r?ouvre|grand) (grand )?(doucement )?les yeux/i.test(texte)) this.paupieres = false;
    if (vers !== null && vers !== undefined) this.geste.aller(vers, this.elapsed, dureeParole(texte) * speed());
    return texte;
  }
  finirDeroule() {
    const d = this.deroule;
    this.waitingVoice = false;
    d.suivante = d.limite = Infinity;
    const but = d.phrases.map((p) => p[1]).filter((v) => v != null).pop();
    if (but !== undefined) this.geste.aller(but, this.elapsed); // rien n'a été oublié, même si une phrase a sauté
    this.phaseLength = Math.max(this.elapsed + d.suite, this.geste.fin + 1200);
  }
  // Sans la voix : les mêmes phrases défilent à l'écran, le temps de les lire, et le coach les suit de la même façon
  lireEnSilence() { this.waitingVoice = false; this.deroule.suivante = this.elapsed; }
  suivreDeroule() {
    const d = this.deroule;
    if (!d || (this.elapsed < d.suivante && !(performance.now() > d.limite))) return;
    if (d.i >= d.phrases.length - 1) return this.finirDeroule();
    if (this.waitingVoice) return this.lirePhrase(d.i + 1);
    const texte = this.direPhrase(d.i + 1);
    d.suivante = Math.max(this.elapsed + Math.max(2500, dureeParole(texte) * 1.25), this.geste.fin);
  }

  advance() {
    if (this.phase === "installation") return this.startPhase("tenue");
    if (this.phase === "tenue") return this.startPhase("sortie");
    if (this.phase === "sortie") {
      if (this.index < this.steps.length - 1) {
        this.index++;
        return this.startPhase("installation");
      }
      return this.startPhase("fin");
    }
  }

  skip() { if (this.phase !== "fin") this.advance(); }
  back() {
    if (this.phase === "installation" && this.index > 0) this.index--;
    this.startPhase("installation");
  }

  togglePause() {
    this.paused = !this.paused;
    const b = this.el.querySelector('[data-act="toggle"]');
    b.innerHTML = icon(this.paused ? "play" : "pause");
    this.el.classList.toggle("paused", this.paused);
    if (this.paused) pauseSpeaking(); else resumeSpeaking();
    if (this.video) this.paused ? this.video.pause() : this.video.play().catch(() => {});
  }

  // --- Boucle d'animation ---
  loop = (now) => {
    const dt = now - this.last;
    this.last = now;
    if (!this.paused && this.phase !== "fin") {
      const avant = this.elapsed;
      this.elapsed += Math.min(dt, 1000) * speed() * this.allure(dt);
      const butee = this.finRepere - AVANCE * speed() - 1;
      if (this.etire && avant <= butee) this.elapsed = Math.min(this.elapsed, butee); // le souffle suivant attend la fin de la phrase
      this.update();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  // Quand la voix décrit un geste, le geste prend le temps de la phrase : il ralentit, il ne la devance jamais
  allure(dt) {
    let but = 1;
    if (this.phase === "tenue") {
      const parole = isSpeaking() ? resteParole() : 0;
      if (this.etire && parole) but = Math.min(1, Math.max(120, this.finRepere - AVANCE * speed() - this.elapsed) / speed() / (parole + 350));
      else if (parole && this.phaseLength - this.elapsed < 400) but = Math.max(0.02, (this.phaseLength - this.elapsed) / 8000); // on finit la phrase avant de sortir
      if (!parole) this.etire = false;
    }
    this.tempo += (but - this.tempo) * Math.min(1, dt / 220);
    return this.tempo;
  }

  update() {
    this.updateTimer();
    this.syncVideo();
    this.renderCharacter();
    this.updateWave();
    this.updateTimeline();
  }

  // Vidéo calée sur le souffle : inspiration = 40 % premiers de la boucle, expiration = le reste
  syncVideo() {
    const vd = this.video;
    if (!vd || !this.videoSouffle || this.phase !== "tenue" || !vd.duration || vd.readyState < 2) return;
    const cycle = this.breathIn + this.breathOut;
    const t = this.elapsed % cycle;
    const D = vd.duration, split = 0.4 * D;
    const target = t < this.breathIn ? (t / this.breathIn) * split : split + ((t - this.breathIn) / this.breathOut) * (D - split);
    // Vitesse ajustée pour suivre le souffle réglé par l'utilisateur, recalage si l'écart devient visible
    const rate = (t < this.breathIn ? split / (this.breathIn / 1000) : (D - split) / (this.breathOut / 1000)) * speed();
    if (Math.abs(vd.playbackRate - rate) > 0.02) vd.playbackRate = Math.min(4, Math.max(0.25, rate));
    let diff = Math.abs(vd.currentTime - target);
    diff = Math.min(diff, D - diff);
    if (diff > 0.25) vd.currentTime = target;
  }

  // Barre de progression de l'exercice en cours (tenue : déplaçable ; installation / sortie : indicative)
  updateTimeline() {
    const r = this.refs;
    const labels = { installation: "Installation", tenue: this.step.posture.mode === "flux" ? "Exercice" : "Tenue", sortie: "Sortie", fin: "" };
    const total = this.phase === "tenue" ? this.phaseLength : this.phaseLength || 0;
    const ratio = total ? Math.min(1, this.elapsed / total) : 0;
    r.fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    r.knob.style.left = `${(ratio * 100).toFixed(2)}%`;
    r.bar.classList.toggle("seekable", this.phase === "tenue");
    r.bar.setAttribute("aria-valuenow", Math.round(ratio * 100));
    r.tcur.textContent = fmt(Math.floor(this.elapsed / 1000));
    r.ttot.textContent = total ? fmt(Math.round(total / 1000)) : "…";
    r.tlabel.textContent = labels[this.phase] || "";
  }

  // Se déplacer dans la tenue : les consignes déjà passées ne sont pas relues
  seekTo(ratio) {
    if (this.phase !== "tenue" || !this.phaseLength) return;
    ratio = Math.min(0.999, Math.max(0, ratio));
    this.elapsed = ratio * this.phaseLength;
    stopSpeaking();
    for (const [rr, k] of [[0.08, "o0"], [0.22, "o1"], [0.4, "visu"], [0.65, "o2"], [0.82, "o3"]]) if (ratio >= rr) this.spoken.add(k);
    (this.step.posture.reperesVoix || []).forEach(([rr], i) => { if (ratio >= rr) this.spoken.add("v" + i); });
    this.attentes = [];
    this.etire = false;
    this.repere = this.repereA(this.elapsed).n;
    if (this.phaseLength - this.elapsed < 10000) this.spoken.add("end");
    this.update();
  }

  // Visualiseur d'onde : s'anime quand la voix parle, ondule doucement au rythme du souffle sinon
  updateWave() {
    const bars = this.refs.wave?.children;
    if (!bars) return;
    const talking = isSpeaking();
    const b = this.phase === "tenue" ? this.breathEased ?? 0.5 : 0.35;
    const t = this.elapsed / 1000;
    for (let i = 0; i < bars.length; i++) {
      const wave = (Math.sin(t * 2.2 + i * 0.55) + 1) / 2;
      const h = talking ? 0.25 + 0.75 * Math.abs(Math.sin(t * 9 + i * 1.7) * Math.cos(t * 4.3 + i)) : 0.12 + 0.35 * b * wave;
      bars[i].style.transform = `scaleY(${h.toFixed(3)})`;
    }
    this.refs.wave.classList.toggle("talking", talking);
  }

  updateTimer() {
    const r = this.refs;
    if (this.phase === "tenue") {
      const total = this.phaseLength;
      const left = Math.max(0, total - this.elapsed);
      const ratio = Math.min(1, this.elapsed / total);
      r.ring.style.strokeDashoffset = RING * (1 - ratio);
      const { posture } = this.step;
      // Souffle
      const cycle = this.breathIn + this.breathOut;
      const t = this.elapsed % cycle;
      const inhale = t < this.breathIn;
      const rep = this.repereA(this.elapsed);
      r.breath.textContent = rep.mot;
      this.breathPhase = inhale ? t / this.breathIn : 1 - (t - this.breathIn) / this.breathOut;
      this.breathEased = (1 - Math.cos(Math.PI * this.breathPhase)) / 2;
      this.inhaling = inhale;
      r.orb.style.transitionDuration = r.visual.style.transitionDuration = "0ms"; // suivis image par image, au même tempo que le coach
      r.orb.style.transform = `scale(${(0.72 + 0.28 * this.breathEased).toFixed(4)})`;
      const amp = this.character ? 0.012 : 0.035;
      r.visual.style.transform = `scale(${(1 + amp * (2 * this.breathEased - 1)).toFixed(4)})`;
      if (posture.mode === "flux") {
        const per = posture.cycle ? posture.cycle * 1000 : cycle;
        const tot = posture.cycle ? posture.repetitions || 5 : posture.respirations || 5;
        const n = Math.min(tot, Math.floor(this.elapsed / per) + 1);
        r.time.classList.remove("word");
        r.time.textContent = `${n}/${tot}`;
      } else {
        r.time.classList.remove("word");
        r.time.textContent = fmt(Math.ceil(left / 1000));
      }
      // Conseils, visualisation, annonce de fin : rangés ici, dits au souffle suivant
      const opt = posture.optimisation || [], yeux = posture.yeux;
      if (total > 60000 && opt[1]) this.cueAt(0.08, "o0", opt[0]);
      this.cueAt(0.22, "o1", opt[1] || opt[0]);
      this.cueAt(0.4, "visu", posture.visualisation);
      this.cueAt(0.65, "o2", opt[2] || (yeux ? "" : "Si les sensations s'intensifient, réfugie-toi dans ton souffle."));
      this.cueAt(0.82, "o3", opt[3] || (yeux ? "" : "Relâche encore un peu les épaules et la mâchoire."));
      if (total > 40000 && left < (total > 90000 ? 3.2 : 2.2) * cycle && !this.spoken.has("end")) {
        this.attentes = []; // l'annonce de la fin passe avant les conseils restants
        this.cueOnce("end", "Encore quelques respirations. Prépare-toi à sortir doucement.");
        this.spoken.add("o3");
      }
      // À l'instant où le souffle (ou le regard) change, la voix le dit
      const voix = this.elapsed < AVANCE ? rep : this.repereA(this.elapsed + AVANCE * speed());
      if (voix.n !== this.repere && left > 400) {
        this.repere = voix.n;
        this.finRepere = voix.fin;
        this.annoncer(voix);
      }
      // Changements d'exercice à un moment précis (yoga des yeux) : dès que le mot en cours est fini
      (posture.reperesVoix || []).forEach(([rr, t], i) => { if (ratio >= rr && !this.spoken.has("v" + i) && !isSpeaking()) { this.spoken.add("v" + i); this.dire([], t); } });
      if (left <= 0) this.advance();
    } else {
      // Installation / sortie : avancer quand la voix a terminé (ou après le délai sans voix)
      r.ring.style.strokeDashoffset = RING;
      r.orb.style.transitionDuration = "3000ms";
      r.orb.style.transform = "scale(0.85)";
      r.visual.style.transitionDuration = "1500ms";
      r.visual.style.transform = "scale(1)";
      r.breath.textContent = "";
      // La voix devrait avoir commencé : si l'appareil reste muet, les consignes défilent à l'écran
      if (this.waitingVoice && this.deroule?.i === -1 && this.elapsed > 9000 * speed()) { stopSpeaking(); this.lireEnSilence(); }
      this.suivreDeroule();
      // Garde-fou : certains navigateurs ne signalent jamais la fin de la voix
      if (this.waitingVoice && this.elapsed > 150000) this.finirDeroule();
      if (!this.waitingVoice && this.phaseLength && this.elapsed >= this.phaseLength) this.advance();
    }
  }

  cueAt(ratio, key, text) {
    if (!text || this.spoken.has(key)) return;
    if (this.elapsed / this.phaseLength >= ratio) this.cueOnce(key, text);
  }
  // Une longue phrase est dite en plusieurs fois, un morceau par souffle
  cueOnce(key, text) {
    if (this.spoken.has(key) || this.spoken.has("end")) return; // après l'annonce de la fin, plus de conseil
    this.spoken.add(key);
    this.attentes.push(...morceaux(text));
  }
  // Dit les mots du souffle, puis un conseil ; chaque texte s'affiche au moment où il est dit. Le souffle attend la fin de la phrase.
  dire(mots, conseil) {
    const liste = [...mots, conseil].filter(Boolean).map((t) => this.texte(t)), montrer = () => { this.refs.cue.textContent = liste[liste.length - 1]; };
    if (!state.voix.active) { if (conseil) montrer(); return; }
    this.etire = !(this.step.posture.guide?.tours === 0); // battements rapides : ils gardent leur rythme
    speak(liste, { surPhrase: (i) => { if (conseil && i === liste.length - 1) montrer(); } });
  }

  // Repère du geste en cours : souffle (par défaut) ou regard (yoga des yeux)
  repereA(t) {
    const { guide, cycle } = this.step.posture, per = guide && cycle ? cycle * 1000 : this.breathIn + this.breathOut;
    const marques = guide ? guide.reperes : [[0, "", "Inspire"], [this.breathIn / per, "", "Expire"]];
    t = Math.min(t, (this.phaseLength || Infinity) - 1);
    const tour = Math.floor(t / per), u = (t - tour * per) / per;
    let i = marques.length - 1;
    while (i > 0 && u < marques[i][0]) i--;
    const avant = u < marques[0][0]; // pas encore de repère dans ce tour
    const fin = tour * per + (avant ? marques[0][0] : marques[i + 1]?.[0] ?? 1 + marques[0][0]) * per;
    return { n: avant ? tour * marques.length - 1 : tour * marques.length + i, i, tour, fin, phrase: marques[i][1], mot: avant && !tour ? "" : this.texte(avant ? marques[marques.length - 1][2] : marques[i][2]) };
  }
  annoncer({ n, i, tour, phrase }) {
    if (n < 0 || isSpeaking()) return;
    const { posture } = this.step, { guide } = posture, cues = posture.souffleCues, left = this.phaseLength - this.elapsed;
    if (guide) { // regard : chaque direction est dite ; un cercle ou un huit, seulement au début
      if (tour < guide.tours) return this.dire([], phrase);
      const mot = guide.reperes.length > 1 ? guide.reperes[i][2] + "." : "";
      const a = i === 0 && left > 3000 && this.attentes.shift();
      if (mot || a) this.dire([mot], a || "");
      return;
    }
    const alterne = posture.souffle === "alterne" && cues, consigne = alterne && (i ? cues.expire : cues.inspire);
    if (alterne && tour < 2) return this.dire([], consigne); // le mouvement suit chaque souffle
    if (alterne) this.refs.cue.textContent = this.texte(consigne);
    const mot = i ? (alterne || tour % 3 ? "Expire." : "Expire, longuement.") : "Inspire.";
    // Un conseil suit l'expiration, la plus longue ; s'il parle d'inspirer, il attend l'inspiration
    const a = this.attentes[0], inspire = a && /^(inspire|en inspirant|à (l'|chaque )inspiration)/i.test(a);
    if (a && left > 3000 && inspire === !i) {
      this.attentes.shift();
      return this.dire([/^(inspire|expire)/i.test(a) ? "" : i ? "Expire." : mot], a);
    }
    this.dire([mot], "");
  }

  setTimeDisplay(t) { this.refs.time.textContent = t; this.refs.time.classList.add("word"); }

  renderProgress() {
    [...this.el.querySelectorAll(".player-progress span")].forEach((s, i) => {
      s.className = i < this.index ? "done" : i === this.index ? "now" : "";
    });
  }
}

// Son de cloche doux (Web Audio)
let actx;
function chime(freq = 528, len = 1.8) {
  if (IOS && state.voix.active) return; // sur iPhone, un autre son peut couper la voix : elle passe avant la cloche
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== "running") actx.resume?.(); // l'iPhone suspend le son après un appel ou un passage par une autre app
    const t = actx.currentTime;
    [1, 2.01, 3.02].forEach((h, i) => {
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = "sine";
      o.frequency.value = freq * h;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12 / (i + 1), t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(actx.destination);
      o.start(t);
      o.stop(t + len + 0.1);
    });
  } catch {}
}

// Pour les outils de contrôle
export const seanceEnCours = () => current;
