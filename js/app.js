// Yoga Détox Studio — routeur et vues
import { CONTRAINTES, MOMENTS, THEMES, PRINCIPES } from "./data/yin-yoga.js";
import {
  state, save, books, allPostures, getPosture, allProgrammes,
  toggleContrainte, warningsFor, matchedAdaptations, inSeance, toggleSeance, BUILTIN_BOOKS,
  exportData, restoreData, isBackup, savedSeances, getSeance, saveSeance, deleteSeance, duplicateSeance, editSeance, seanceEntries,
} from "./store.js";
import { esc, icon, toast, minutes, postureFigure, installImageFallbacks, legendeMuscles } from "./ui.js";
import { openPlayer, closePlayer } from "./player.js";
import { cameraPour } from "./camera.js";
import { mountPoseAnimation, createCharacter, POSES } from "./animation.js";
import { verifierEtirements } from "./data/modele-etirement.js";
import { ZONES as ZONES_ETIR, POSTURES_ETIREMENTS } from "./data/etirements.js";
import { CATEGORIES_PILATES } from "./data/pilates.js";
import { videoFor } from "./data/videos.js";
// Zones (étirements) et catégories (Pilates) partagent le même filtre
const ZONES = { ...ZONES_ETIR, ...CATEGORIES_PILATES };
const ZONES_PAR_LIVRE = { etirements: ZONES_ETIR, pilates: CATEGORIES_PILATES };
import { preparer, voixChoisie, garderVoix } from "./voix.js";
import { speak, stopSpeaking, journalVoix, ttsSupported, frenchVoices, genreVoix, pickVoice, dureeParole } from "./tts.js";
import { Geste, planDe } from "./gestes.js";
import { composer, totalSeconds } from "./sequences.js";
import { OBJECTIFS } from "./data/objectifs.js";
import { importFiles, importJSON, removeBook } from "./import.js";

export const APP_VERSION = "36 · les bras ne traversent plus le corps";
// Contrôle au démarrage : chaque étirement respecte le modèle (console du navigateur)
verifierEtirements(POSTURES_ETIREMENTS, POSES);
const view = document.getElementById("view");
installImageFallbacks();
const filters = { discipline: "", moment: "", theme: "", q: "", adapte: false, livre: "", zone: "" };
const label = (id) => CONTRAINTES.find((c) => c.id === id)?.label || id;
const NIVEAUX = { debutant: "Débutant", intermediaire: "Intermédiaire", avance: "Avancé" };

// ---------- Routeur ----------
const routes = [
  [/^#?\/?$/, renderHub, "catalogue"],
  [/^#\/(yoga|etirements|pilates)$/, renderCatalogue, "catalogue"],
  [/^#\/posture\/(.+)$/, renderPosture, "catalogue"],
  [/^#\/seances$/, renderSeances, "seances"],
  [/^#\/mes-seances$/, renderMesSeances, "mes-seances"],
  [/^#\/importer$/, renderImport, "importer"],
  [/^#\/profil$/, renderProfil, "profil"],
];
let stopViewAnims = [];
function router() {
  closePlayer(); // changer de page ferme le lecteur (bouton retour du téléphone, liens…)
  stopSpeaking();
  stopViewAnims.forEach((f) => f());
  stopViewAnims = [];
  const h = location.hash || "#/";
  for (const [re, fn, tab] of routes) {
    const m = h.match(re);
    if (m) {
      document.querySelectorAll(".tabbar a").forEach((a) => a.classList.toggle("active", a.dataset.tab === tab));
      fn(...m.slice(1).map(decodeURIComponent));
      window.scrollTo(0, 0);
      return;
    }
  }
  renderHub();
}
window.addEventListener("hashchange", router);

// ---------- Disciplines : Yoga, Étirements, Pilates ----------
// Chaque livre (et donc chaque posture, via p.livre) appartient à une seule discipline.
export const DISCIPLINES = {
  yoga: {
    titre: "Yoga", sous: "Sérénité & flux", emoji: "🧘",
    accroche: "Yin, yoga sur chaise et yoga des yeux : ralentir, respirer, se déposer.",
    apercu: "papillon", teinte: "sage",
  },
  etirements: {
    titre: "Étirements", sous: "Mobilité & récupération", emoji: "🧘‍♂️",
    accroche: "Des étirements par zone pour délier le corps, au réveil ou après l'effort.",
    apercu: "etir-fente-basse", teinte: "terra",
  },
  pilates: {
    titre: "Pilates", sous: "Contrôle du centre & mobilité de la colonne", emoji: "🦾",
    accroche: "16 exercices au tapis, au rythme du souffle : inspire pour préparer, expire pour bouger.",
    apercu: "pil-cygne-prep", teinte: "lavande",
  },
};
const disciplineOfBook = (id) => (id === "etirements" ? "etirements" : id === "pilates" ? "pilates" : "yoga");
export const disciplineOf = (p) => disciplineOfBook(p?.livre);
const booksOf = (d) => books().filter((b) => disciplineOfBook(b.id) === d);
const programmesOf = (d) => allProgrammes().filter((pr) => disciplineOf(getPosture(pr.postures[0])) === d);
const ICON_LIVRE = { yin: "🌙", chaise: "🪑", yeux: "👁️" };

// ---------- Accueil : choix de la discipline ----------
function renderHub() {
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Bonjour" : hour < 18 ? "Bel après-midi" : "Bonsoir";
  view.innerHTML = `
    <section class="hub-head">
      <span class="eyebrow">${hello}</span>
      <h1>Que veux-tu pratiquer ?</h1>
      <p class="muted">Choisis une discipline : sa bibliothèque et ses séances guidées s'ouvrent.</p>
    </section>
    <section class="disc-grid">
      ${Object.entries(DISCIPLINES).map(([id, d]) => {
        const n = booksOf(id).reduce((s, b) => s + b.postures.length, 0);
        const np = programmesOf(id).length;
        return `<a class="disc-card glass t-${d.teinte}" href="#/${id}" aria-label="${esc(d.titre)} : ${esc(d.sous)}">
          <div class="disc-art" data-preview="${esc(d.apercu)}"></div>
          <div class="disc-body">
            <span class="disc-emoji" aria-hidden="true">${d.emoji}</span>
            <div>
              <h2>${esc(d.titre)}</h2>
              <p class="disc-sous">${esc(d.sous)}</p>
              <p class="muted disc-meta">${n} exercices · ${np} séances guidées</p>
            </div>
            <span class="disc-go" aria-hidden="true">${icon("back")}</span>
          </div>
        </a>`;
      }).join("")}
    </section>
    <section class="section"><a class="card glass sur-mesure-lien" href="#/seances"><span aria-hidden="true">✨</span><span><b>Ma séance sur mesure</b><small class="muted">Choisis un objectif, ton niveau et ta durée : le coach compose ta séance.</small></span>${icon("back")}</a></section>
    ${savedSeances().length ? `<section class="section">
      <div class="section-head"><h2>Mes séances</h2><a class="muted" href="#/mes-seances">Tout voir</a></div>
      <div class="filters">${savedSeances().slice(0, 6).map((s) => `<button class="chip saved-chip" data-play-saved="${s.id}">${icon("play")} ${esc(s.nom)}</button>`).join("")}</div>
    </section>` : ""}`;
  view.querySelectorAll("[data-preview]").forEach((el) => {
    const p = getPosture(el.dataset.preview);
    if (p) stopViewAnims.push(mountPoseAnimation(el, p, { mode: "boucle" }));
  });
  // Ne pas renvoyer la valeur de handleCommon : un « false » renvoyé par onclick annulerait le lien de la carte
  view.onclick = (e) => { handleCommon(e); };
  view.onchange = null;
}

// ---------- Bibliothèque d'une discipline ----------
function postureCard(p) {
  const warn = warningsFor(p);
  const added = inSeance(p.id);
  return `
    <a class="card glass" href="#/posture/${encodeURIComponent(p.id)}">
      <button class="add-fab ${added ? "in" : ""}" data-add="${esc(p.id)}" aria-label="${added ? "Retirer de" : "Ajouter à"} ma séance">${icon(added ? "check" : "plus")}</button>
      ${cardVisual(p)}
      <div class="card-body">
        <span class="eyebrow">${esc(p.sanskrit)}</span>
        <h3>${esc(p.nom)}</h3>
        <span class="muted" style="font-size:.86rem">${esc(p.famille || "")}</span>
        <div class="card-meta">
          <span class="tag">${p.mode === "flux" ? (p.cycle ? `${p.repetitions || 5} fois` : p.pilates ? `${p.respirations} rép.` : `${p.respirations || 5} resp.`) : p.duree < 120 ? `${p.duree} s` : minutes(p.duree)}${p.cotes ? " × 2" : ""}</span>
          ${p.zone ? `<span class="tag ok">${ZONES[p.zone]?.emoji || ""} ${ZONES[p.zone]?.label || ""}</span>` : `<span class="tag">${NIVEAUX[p.niveau] || ""}</span>`}
          ${warn.length ? `<span class="tag warn">À éviter : ${esc(warn.map(label).join(", "))}</span>` : ""}
          ${!warn.length && matchedAdaptations(p).length ? `<span class="tag ok">Adaptation proposée</span>` : ""}
        </div>
      </div>
    </a>`;
}

// Visuel d'une carte : boucle vidéo si l'exercice en a une, sinon personnage (étirements, Pilates) ou photo
function cardVisual(p) {
  const vid = videoFor(p, state.avatar);
  if (vid) return `<div class="pfig card-art card-video" data-char-fallback="${esc(p.id)}"><video src="${esc(vid.src)}" style="object-position:${esc(vid.cadrage)}" loop muted playsinline preload="metadata" aria-hidden="true"></video><span class="video-badge">Vidéo</span></div>`;
  return (p.etirement || p.pilates || p.chaise || p.yeux) && !p.image ? `<div class="pfig card-art" data-char="${esc(p.id)}"></div>` : postureFigure(p, { cls: "card-art" });
}

// Les vidéos des cartes ne tournent que lorsqu'elles sont visibles (batterie) ; en cas d'échec, le personnage revient
function activateCardVideos(root) {
  const vids = [...root.querySelectorAll(".card-video video")];
  if (!vids.length) return;
  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause();
  }, { threshold: 0.25 }) : null;
  for (const v of vids) {
    v.addEventListener("error", () => {
      const box = v.closest(".card-video");
      const p = getPosture(box?.dataset.charFallback);
      if (!box || !p) return;
      box.classList.remove("card-video");
      box.innerHTML = "";
      createCharacter(box, p, { fixe: true }).render({ phase: "tenue", t: 0, breath: 0.5 });
    }, { once: true });
    io ? io.observe(v) : v.play().catch(() => {});
  }
  stopViewAnims.push(() => io?.disconnect());
}

function chip(group, value, text, pressed) {
  return `<button class="chip" data-filter="${group}" data-value="${esc(value)}" aria-pressed="${pressed}">${esc(text)}</button>`;
}

function renderCatalogue(disc = "yoga") {
  if (filters.discipline !== disc) Object.assign(filters, { discipline: disc, moment: "", theme: "", q: "", livre: "", zone: "" });
  const d = DISCIPLINES[disc];
  const progs = programmesOf(disc);
  const yogaBooks = booksOf("yoga");
  const zones = ZONES_PAR_LIVRE[disc];
  view.innerHTML = `
    <a class="back" href="#/">${icon("back")} Accueil</a>
    <section class="hero glass disc-hero t-${d.teinte}">
      <span class="eyebrow">${d.emoji} ${esc(d.sous)}</span>
      <h1>${esc(d.titre)}</h1>
      <p class="muted">${esc(d.accroche)}</p>
      <div class="prog-chips">
        ${progs.slice(0, 4).map((pr) => `<button class="btn ${pr === progs[0] ? "" : "ghost"} small" data-play-prog="${esc(pr.id)}">${icon("play")} ${esc(pr.titre.replace(/ · \d+ (min|exercices)$/, ""))} · ${minutes(totalSeconds(progEntries(pr)))}</button>`).join("")}
        ${progs.length > 4 ? `<a class="btn ghost small" href="#/seances">Toutes les séances (${progs.length})</a>` : ""}
      </div>
    </section>

    <section class="section">
      <input class="search" type="search" aria-label="Rechercher dans ${esc(d.titre)}" placeholder="Rechercher dans ${esc(d.titre)}…" value="${esc(filters.q)}" id="q" />
      ${disc === "yoga" ? `
        ${yogaBooks.length > 1 ? `<div class="filters" style="margin-top:12px">${chip("livre", "", "Toutes les méthodes", !filters.livre)}${yogaBooks.map((b) => chip("livre", b.id, `${ICON_LIVRE[b.style] || "📖"} ${b.titre}`, filters.livre === b.id)).join("")}</div>` : ""}
        <div class="filters" style="margin-top:8px">
          ${chip("moment", "", "Tous les moments", !filters.moment)}
          ${Object.entries(MOMENTS).map(([k, m]) => chip("moment", k, `${m.label} · ${m.sous}`, filters.moment === k)).join("")}
        </div>
        <div class="filters" style="margin-top:8px">
          ${chip("theme", "", "Tous les bienfaits", !filters.theme)}
          ${Object.entries(THEMES).map(([k, t]) => chip("theme", k, `${t.emoji} ${t.label}`, filters.theme === k)).join("")}
        </div>` : `
        <div class="filters" style="margin-top:12px">${chip("zone", "", disc === "pilates" ? "Toutes les catégories" : "Toutes les zones", !filters.zone)}${Object.entries(zones).map(([k, z]) => chip("zone", k, `${z.emoji} ${z.label}`, filters.zone === k)).join("")}</div>`}
      <label class="toggle-line" style="margin-top:12px">
        <input type="checkbox" id="adapte" ${filters.adapte ? "checked" : ""} />
        Masquer les exercices déconseillés pour mon profil
        ${state.contraintes.length ? `<span class="muted">(${state.contraintes.length} contrainte${state.contraintes.length > 1 ? "s" : ""})</span>` : `<a href="#/profil" class="muted">définir</a>`}
      </label>
    </section>
    <div id="results"></div>`;
  renderResults();

  view.querySelector("#q").addEventListener("input", (e) => { filters.q = e.target.value; renderResults(); });
  view.querySelector("#adapte").addEventListener("change", (e) => { filters.adapte = e.target.checked; renderResults(); });
  view.onclick = onCatalogueClick;
  view.onchange = null;
}

function onCatalogueClick(e) {
  const f = e.target.closest("[data-filter]");
  if (f) {
    filters[f.dataset.filter] = f.dataset.value;
    view.querySelectorAll(`[data-filter="${f.dataset.filter}"]`).forEach((c) => c.setAttribute("aria-pressed", c.dataset.value === f.dataset.value));
    renderResults();
  }
  handleCommon(e);
}

const sansAccent = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe");

function matches(p) {
  if (disciplineOf(p) !== filters.discipline) return false;
  if (filters.moment && !p.moments?.includes(filters.moment)) return false;
  if (filters.theme && !p.themes?.includes(filters.theme)) return false;
  if (filters.livre && p.livre !== filters.livre) return false;
  if (filters.zone && p.zone !== filters.zone) return false;
  if (filters.adapte && warningsFor(p).length) return false;
  if (filters.q) {
    const hay = [p.nom, p.sanskrit, p.famille, ...(p.meridiens || []), ...Object.values(p.bienfaits || {}).flat()].join(" ");
    const texte = sansAccent(hay);
    if (!sansAccent(filters.q).split(/\s+/).every((w) => texte.includes(w))) return false;
  }
  return true;
}

function renderResults() {
  const box = document.getElementById("results");
  if (!box) return;
  const list = allPostures().filter(matches);
  if (!list.length) {
    box.innerHTML = `<div class="empty glass section"><p class="muted">Aucun exercice ne correspond à ces filtres.</p></div>`;
    return;
  }
  const section = (titre, sous, items) => items.length ? `<section class="section">
      <div class="section-head"><h2>${titre}${sous ? ` <span class="muted serif" style="font-style:italic">· ${sous}</span>` : ""}</h2><span class="muted">${items.length}</span></div>
      <div class="grid">${items.map(postureCard).join("")}</div>
    </section>` : "";
  const zones = ZONES_PAR_LIVRE[filters.discipline];
  if (zones) {
    // Étirements : par zone · Pilates : par catégorie
    box.innerHTML = Object.entries(zones).map(([k, z]) => section(`${z.emoji} ${esc(z.label)}`, "", list.filter((p) => p.zone === k))).join("");
  } else {
    const groups = filters.moment ? [filters.moment] : Object.keys(MOMENTS);
    box.innerHTML = groups.map((m) => section(MOMENTS[m].label, MOMENTS[m].sous,
      list.filter((p) => p.moments?.[0] === m || (filters.moment && p.moments?.includes(m))))).join("");
  }
  activateCardVideos(box);
  // Étirements et Pilates : illustration semi-3D du personnage dans la posture finale
  box.querySelectorAll("[data-char]").forEach((el) => {
    const p = getPosture(el.dataset.char);
    if (p) createCharacter(el, p, { fixe: true }).render({ phase: "tenue", t: 0, breath: 0.5 });
  });
}

// Actions communes : ajout à la séance, lancement de programme
function handleCommon(e) {
  const add = e.target.closest("[data-add]");
  if (add) {
    e.preventDefault();
    e.stopPropagation();
    const added = toggleSeance(add.dataset.add);
    add.classList.toggle("in", added);
    add.innerHTML = icon(added ? "check" : "plus");
    toast(added ? "Ajoutée à ta séance" : "Retirée de ta séance");
    return true;
  }
  const ps = e.target.closest("[data-play-saved]");
  if (ps) {
    const s = getSeance(ps.dataset.playSaved);
    if (s) openPlayer(seanceEntries(s), { titre: s.nom });
    return true;
  }
  const pp = e.target.closest("[data-play-prog]");
  if (pp) {
    const prog = allProgrammes().find((p) => p.id === pp.dataset.playProg);
    openPlayer(progEntries(prog), { titre: prog.titre });
    return true;
  }
  return false;
}

function progEntries(prog) {
  return prog.postures.map((id) => getPosture(id)).filter(Boolean).map((p) => ({ posture: p, duree: p.duree }));
}

// ---------- Fiche posture ----------
function renderPosture(id) {
  const p = getPosture(id);
  if (!p) { view.innerHTML = `<div class="empty glass section">Posture introuvable. <a href="#/">Retour</a></div>`; return; }
  const warn = warningsFor(p);
  const b = p.bienfaits || {};
  const benef = p.bienfaitsListe
    ? `<ul>${p.bienfaitsListe.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
    : [["Physiques", b.physiques], ["Mentaux", b.mentaux], ["Émotionnels", b.emotionnels], ["Énergétiques", b.energetiques]]
    .filter(([, l]) => l?.length)
    .map(([t, l]) => `<div><span class="eyebrow">${t}</span><ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("");
  const adapts = Object.entries(p.adaptations || {});
  const contraintesUtiles = [...new Set([...adapts.map(([c]) => c), ...(p.eviter || [])])];

  view.innerHTML = `
    <a class="back" href="#/${disciplineOf(p)}">${icon("back")} ${esc(DISCIPLINES[disciplineOf(p)].titre)}</a>
    <section class="detail-hero glass">
      <div class="hero-art-wrap" style="position:relative">
        ${postureFigure(p, { cls: "hero-art" })}
        ${p.image ? "" : `<span class="visually-hidden">Animation</span>`}
        <div class="hero-switch" role="group" aria-label="Affichage" ${p.image ? "" : "hidden"}>
          <button data-hero="photo" aria-pressed="true">Photo</button>
          <button data-hero="anim" aria-pressed="false">Animation</button>
        </div>
      </div>
      <span class="eyebrow">${esc(p.famille || "")}</span>
      <h1>${esc(p.nom)}</h1>
      <div class="sanskrit">${esc(p.sanskrit)}</div>
      <div class="facts">
        <div class="fact"><b>Tenue</b>${p.mode === "flux" ? (p.cycle ? `${p.repetitions || 5} répétitions` : p.pilates ? `${p.respirations} répétitions (1 par souffle)` : `${p.respirations || 5} respirations`) : p.duree < 120 ? `${p.duree} secondes` : minutes(p.duree)}${p.cotes ? " par côté" : ""}</div>
        <div class="fact"><b>${p.zone ? "Zone" : "Moment"}</b>${p.zone ? `${ZONES[p.zone]?.emoji} ${ZONES[p.zone]?.label}` : (p.moments || []).map((m) => MOMENTS[m]?.label).join(", ")}</div>
        <div class="fact"><b>Niveau</b>${NIVEAUX[p.niveau] || "—"}</div>
        <div class="fact"><b>Racines</b>${esc(p.racines || "—")}</div>
      </div>
      ${warn.length ? `<div class="alert">Déconseillée pour ton profil (${esc(warn.map(label).join(", "))}). Choisis une adaptation ou une autre posture.</div>` : ""}
    </section>

    <div class="detail-grid">
      <section class="panel glass">
        <div class="section-head"><h2>Entrer dans la posture</h2>
          ${ttsSupported ? `<button class="btn ghost small" id="listen">${icon("listen")} Écouter</button>` : ""}</div>
        <div class="entry-anim" id="entry-anim"></div>
        <ol class="steps">${(p.entree || []).map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ol>
      </section>
      <section class="panel glass">
        <h2>Optimisation</h2>
        <div class="cues">${(p.optimisation || []).map((o) => `<div class="cue">${esc(o)}</div>`).join("") || '<p class="muted">—</p>'}</div>
        ${legendeMuscles(p) ? `<h3 style="margin-top:18px">Muscles sollicités</h3>${legendeMuscles(p)}` : ""}
      </section>
    </div>

    <section class="panel glass section">
      <h2>Adaptabilité</h2>
      <p class="muted" style="font-size:.9rem">Coche tes contraintes : les conseils de supports s'affichent pour toi.</p>
      <div class="filters" style="flex-wrap:wrap;margin-top:10px">
        ${(contraintesUtiles.length ? contraintesUtiles : CONTRAINTES.map((c) => c.id)).map((c) => `<button class="chip" data-contrainte="${c}" aria-pressed="${state.contraintes.includes(c)}">${esc(label(c))}</button>`).join("")}
      </div>
      ${p.imageVariante ? `<figure class="variant-fig">${postureFigure(p, { variant: true, cls: "variant-art" })}<figcaption class="muted">${esc(p.imageVariante.legende)}</figcaption></figure>` : ""}
      <div class="adapt-list">
        ${adapts.map(([c, t]) => `<div class="adapt ${state.contraintes.includes(c) ? "match" : ""}"><b>${esc(label(c))}</b>${esc(t)}</div>`).join("") || '<p class="muted">Aucune adaptation particulière dans le livre.</p>'}
      </div>
      ${p.contreIndications?.length ? `<h3 style="margin-top:18px">Contre-indications & vigilance</h3><ul>${p.contreIndications.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    </section>

    ${p.visualisation ? `<section class="panel glass section"><span class="eyebrow">Visualisation</span><p class="quote" style="margin-top:8px">${esc(p.visualisation)}</p></section>` : ""}

    <section class="panel glass section"><h2>Bienfaits</h2><div class="benefits">${benef}</div>
      ${p.meridiens?.length ? `<div class="card-meta" style="margin-top:14px"><span class="eyebrow" style="margin-right:4px">Méridiens</span>${p.meridiens.map((m) => `<span class="tag">${esc(m)}</span>`).join("")}</div>` : ""}
    </section>

    <section class="panel glass section"><h2>Sortir de la posture</h2>
      <ol class="steps">${(p.sortie || []).map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ol>
      ${p.contrePosture && getPosture(p.contrePosture) ? `<p class="muted" style="margin-top:12px">Contre-posture conseillée : <a href="#/posture/${p.contrePosture}">${esc(getPosture(p.contrePosture).nom)}</a></p>` : ""}
    </section>

    <div class="sticky-actions glass">
      <button class="btn" id="practice">${icon("play")} Pratiquer</button>
      ${cameraPour(p) ? `<button class="btn ghost" id="corriger">${icon("camera")} Me corriger</button>` : ""}
      <button class="btn ghost" data-add="${esc(p.id)}">${inSeance(p.id) ? "Retirer de ma séance" : "Ajouter à ma séance"}</button>
    </div>`;

  stopViewAnims.forEach((f) => f());
  stopViewAnims = [mountPoseAnimation(view.querySelector("#entry-anim"), p, { mode: "boucle", interactif: true })];
  // Boucle vidéo de l'exercice en image principale, sinon le personnage animé (postures sans photo)
  const heroVid = videoFor(p, state.avatar);
  const heroSlot = view.querySelector(".hero-art");
  if (heroVid) {
    heroSlot.classList.add("hero-video");
    heroSlot.innerHTML = `<video src="${esc(heroVid.src)}" style="object-position:${esc(heroVid.cadrage)}" autoplay loop muted playsinline preload="auto" aria-label="Démonstration vidéo : ${esc(p.nom)}"></video>`;
    heroSlot.querySelector("video").addEventListener("error", () => {
      heroSlot.classList.remove("hero-video");
      stopViewAnims.push(mountPoseAnimation(heroSlot, p, { mode: "boucle", interactif: true }));
    }, { once: true });
    view.querySelector(".hero-switch")?.setAttribute("hidden", "");
  } else if (!p.image) stopViewAnims.push(mountPoseAnimation(heroSlot, p, { mode: "boucle", interactif: true }));
  view.querySelector("#practice").onclick = () => openPlayer([{ posture: p, duree: p.duree }], { titre: "Pratique libre" });
  view.querySelector("#corriger")?.addEventListener("click", () => openPlayer([{ posture: p, duree: p.duree }], { titre: "Pratique libre", camera: true }));
  preparer(p.id); // la voix est prête avant le premier toucher
  view.querySelector("#listen")?.addEventListener("click", () => {
    stopSpeaking();
    // Le coach de la fiche fait chaque geste quand la voix l'annonce, et l'étape lue se met en avant
    const anim = stopViewAnims[0], plan = planDe(p), geste = new Geste(0), t0 = performance.now(), pas = view.querySelectorAll("#entry-anim + .steps li");
    const marquer = (n) => pas.forEach((li, k) => li.classList.toggle("lue", k === n));
    const suivi = (anim.suivi = (now) => ({ phase: "installation", t: now - t0, geste: geste.valeur(now - t0), demo: geste.depuis ? now - t0 - geste.depuis : 0, parle: true }));
    speak([p.nom, ...(p.entree || []), ...matchedAdaptations(p).map(([, t]) => "Pour toi : " + t)], { force: true, surPhrase: (i) => {
      if (anim.suivi !== suivi) return;
      marquer(i - 1);
      if (p.entree[i - 1]) geste.aller(plan.entree[Math.min(i - 1, plan.entree.length - 1)], performance.now() - t0, dureeParole(p.entree[i - 1]));
    } }).then(() => { if (anim.suivi === suivi) { anim.suivi = null; marquer(-1); } });
  });
  view.onclick = (e) => {
    const c = e.target.closest("[data-contrainte]");
    if (c) { toggleContrainte(c.dataset.contrainte); renderPosture(id); return; }
    const hs = e.target.closest("[data-hero]");
    if (hs) {
      const wrap = view.querySelector(".hero-art-wrap");
      wrap.querySelectorAll("[data-hero]").forEach((b) => b.setAttribute("aria-pressed", b === hs));
      const slot = wrap.querySelector(".hero-art");
      if (hs.dataset.hero === "anim") {
        stopViewAnims.push(mountPoseAnimation(slot, p, { mode: "boucle", interactif: true }));
      } else {
        slot.outerHTML = postureFigure(p, { cls: "hero-art" });
      }
      return;
    }
    const add = e.target.closest("[data-add]");
    if (add) { const added = toggleSeance(add.dataset.add); add.textContent = added ? "Retirer de ma séance" : "Ajouter à ma séance"; toast(added ? "Ajoutée à ta séance" : "Retirée"); }
  };
}

// ---------- Séances ----------
// Durées proposées : secondes pour les étirements, minutes pour les tenues longues ; la durée actuelle y figure toujours
const dureesPour = ({ posture, duree }) =>
  [...new Set([...(posture.duree < 120 ? [20, 30, 45, 60, 90, 120] : [60, 120, 180, 240, 300, 420, 600]), duree])].sort((a, b) => a - b);

// ---------- Séance sur mesure : objectif, niveau, durée ----------
let proposition = null; // séance proposée, gardée tant que les choix ne changent pas
const dureeTexte = (e) => e.posture.mode === "flux" ? (e.posture.cycle ? `${e.posture.repetitions || 5} rép.` : `${e.posture.respirations || 5} souffles`) : e.duree < 60 ? `${e.duree} s` : e.duree % 60 ? `${Math.floor(e.duree / 60)} min ${e.duree % 60}` : `${e.duree / 60} min`;

function renderSurMesure(el) {
  const c = state.surMesure;
  if (!OBJECTIFS[c.objectif]) c.objectif = "dos";
  const o = OBJECTIFS[c.objectif];
  if (!o.durees.includes(c.minutes)) c.minutes = o.durees.filter((d) => d <= c.minutes).pop() || o.durees[0];
  const puces = (cle, liste) => liste.map(([v, t]) => `<button class="chip" data-choix="${cle}" data-v="${v}" aria-pressed="${String(c[cle]) === String(v)}">${t}</button>`).join("");
  el.innerHTML = `
    <div role="group" aria-label="Objectif">
      <span class="eyebrow">Ton objectif</span>
      <div class="objectifs">${Object.entries(OBJECTIFS).map(([k, x]) => `<button class="objectif" data-choix="objectif" data-v="${k}" aria-pressed="${k === c.objectif}"><span class="emo" aria-hidden="true">${x.emoji}</span><b>${esc(x.titre)}</b><small>${esc(x.sous)}</small></button>`).join("")}</div>
    </div>
    <div class="choix" role="group" aria-label="Niveau"><span class="eyebrow">Ton niveau</span><div class="filters">${puces("niveau", Object.entries(NIVEAUX))}</div></div>
    <div class="choix" role="group" aria-label="Durée"><span class="eyebrow">Ta durée</span><div class="filters">${puces("minutes", o.durees.map((d) => [d, `${d} min`]))}</div></div>
    ${state.contraintes.length ? `<p class="muted" style="font-size:.85rem;margin-top:14px">Les postures déconseillées pour ton profil (${esc(state.contraintes.map(label).join(", "))}) sont écartées.</p>` : ""}
    <div class="row" style="margin-top:18px"><button class="btn terra" data-composer>${proposition ? "Proposer une autre séance" : "Composer ma séance"}</button></div>
    ${proposition ? `<div class="proposition" id="proposition" aria-live="polite">
      <div class="section-head"><h2>${o.emoji} ${esc(o.titre)}</h2><span class="muted">${minutes(totalSeconds(proposition))} environ</span></div>
      ${proposition.length ? `<ol>${proposition.map((e, i) => `<li><span class="num">${i + 1}</span><a href="#/posture/${encodeURIComponent(e.posture.id)}">${esc(e.posture.nom)}<small>${esc(e.posture.famille || "")}</small></a><span class="d">${dureeTexte(e)}${e.posture.cotes ? " par côté" : ""}</span></li>`).join("")}</ol>
      <div class="row" style="margin-top:16px">
        <button class="btn" data-lancer>${icon("play")} Commencer</button>
        <button class="btn ghost" data-ajuster>${icon("edit")} Ajuster ou enregistrer</button>
      </div>` : `<p class="muted">Aucune posture ne convient à ces choix et à ton profil. Essaie un autre objectif.</p>`}
    </div>` : ""}`;
  const titre = `${o.titre} · ${c.minutes} min`;
  el.onclick = (e) => {
    const b = e.target.closest("[data-choix]");
    if (b) {
      const { choix, v } = b.dataset;
      c[choix] = choix === "minutes" ? +v : v;
      proposition = null;
      save();
      renderSurMesure(el);
      el.querySelector(`[data-choix="${choix}"][data-v="${v}"]`)?.focus({ preventScroll: true });
    } else if (e.target.closest("[data-composer]")) {
      proposition = composer(c);
      renderSurMesure(el);
      el.querySelector("#proposition").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (e.target.closest("[data-lancer]")) openPlayer(proposition, { titre });
    else if (e.target.closest("[data-ajuster]")) {
      state.maSeance = proposition.map((x) => ({ id: x.posture.id, duree: x.duree }));
      state.edition = null;
      save();
      sessionStorage.setItem("yds.scrollBuilder", "1");
      renderSeances();
      const nom = view.querySelector("#seance-nom");
      if (nom) nom.value = titre;
    }
  };
}

function renderSeances() {
  const mine = state.maSeance.map((s) => ({ posture: getPosture(s.id), duree: s.duree })).filter((e) => e.posture);
  view.innerHTML = `
    <section class="section">
      <span class="eyebrow">Sur mesure</span>
      <h1 style="margin-top:4px">Quelle séance aujourd'hui ?</h1>
    </section>
    <section class="section glass panel" id="sur-mesure"></section>
    <section class="section"><span class="eyebrow">Programmes</span><h2 style="margin-top:4px">Séances guidées</h2></section>
    ${Object.entries(DISCIPLINES).map(([dk, d]) => {
      const progs = programmesOf(dk);
      if (!progs.length) return "";
      return `<section class="section">
        <div class="section-head"><h2>${d.emoji} ${esc(d.titre)} <span class="muted serif" style="font-style:italic">· ${esc(d.sous)}</span></h2><a class="muted" href="#/${dk}">Bibliothèque</a></div>
        <div class="grid">${progs.map((pr) => {
        const entries = progEntries(pr);
        const flagged = entries.filter((e) => warningsFor(e.posture).length);
        return `<div class="prog glass">
          <span class="eyebrow">${THEMES[pr.theme]?.emoji || ""} ${esc(THEMES[pr.theme]?.label || "")}</span>
          <h3>${esc(pr.titre)}</h3>
          <p class="muted" style="font-size:.9rem">${esc(pr.description)}</p>
          <div class="dots">${entries.map((e) => `<span${warningsFor(e.posture).length ? ' style="color:var(--warn)"' : ""}>${esc(e.posture.nom)}</span>`).join("")}</div>
          ${flagged.length ? `<p style="font-size:.8rem;color:var(--warn)">${flagged.length} posture(s) déconseillée(s) pour ton profil : compose plutôt une séance sur mesure.</p>` : ""}
          <div class="row" style="margin-top:6px"><button class="btn small" data-play-prog="${pr.id}">${icon("play")} ${minutes(totalSeconds(entries))}</button></div>
        </div>`;
      }).join("")}</div>
      </section>`;
    }).join("")}

    <section class="section glass panel" id="builder">
      <div class="section-head"><h2>${state.edition ? "Modifier ma séance" : "Créer ma séance"}</h2><span class="muted">${mine.length ? minutes(totalSeconds(mine)) : ""}</span></div>
      ${state.edition ? `<p class="edit-banner">${icon("edit")} Tu modifies « ${esc(state.edition.nom)} »</p>` : ""}
      ${mine.length ? `<ul class="seq-list">${mine.map((e, i) => `
        <li class="seq-item">
          <div><strong>${esc(e.posture.nom)}</strong>${e.posture.cotes ? ' <span class="muted">· 2 côtés</span>' : ""}
            ${warningsFor(e.posture).length ? ' <span class="tag warn">à adapter</span>' : ""}</div>
          <div class="tools">
            ${e.posture.mode === "flux" ? "" : `<select data-dur="${i}" aria-label="Durée">${dureesPour(e).map((s) => `<option value="${s}" ${s === e.duree ? "selected" : ""}>${s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60}` : `${s / 60} min`}</option>`).join("")}</select>`}
            <button data-move="${i}" data-dir="-1" aria-label="Monter">${icon("up")}</button>
            <button data-move="${i}" data-dir="1" aria-label="Descendre">${icon("down")}</button>
            <button data-del="${i}" aria-label="Retirer">${icon("trash")}</button>
          </div>
        </li>`).join("")}</ul>
        <div class="save-box">
          <label for="seance-nom">Nom de la séance</label>
          <input id="seance-nom" maxlength="60" autocomplete="off" placeholder="ex : Détox matinale douce" value="${esc(state.edition?.nom || "")}" />
          <div class="row">
            <button class="btn" id="save-seance">${icon("heart")} ${state.edition ? "Mettre à jour la séance" : "Enregistrer la séance"}</button>
            ${state.edition ? `<button class="btn ghost small" id="save-copy">${icon("copy")} Enregistrer une copie</button>` : ""}
          </div>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn ghost" id="play-mine">${icon("play")} Lancer sans enregistrer</button>
          <button class="btn ghost small" id="clear-mine">${state.edition ? "Annuler la modification" : "Vider"}</button>
        </div>`
      : `<p class="muted">Ajoute des postures depuis la bibliothèque avec le bouton +, ou compose une séance sur mesure en haut de la page.</p>`}
    </section>`;

  view.onclick = (e) => {
    if (handleCommon(e)) return;
    const mv = e.target.closest("[data-move]");
    if (mv) {
      const i = +mv.dataset.move, j = i + +mv.dataset.dir;
      if (j >= 0 && j < state.maSeance.length) { [state.maSeance[i], state.maSeance[j]] = [state.maSeance[j], state.maSeance[i]]; save(); renderSeances(); }
    }
    const del = e.target.closest("[data-del]");
    if (del) { state.maSeance.splice(+del.dataset.del, 1); save(); renderSeances(); }
  };
  view.onchange = (e) => {
    const d = e.target.closest("[data-dur]");
    if (d) { state.maSeance[+d.dataset.dur].duree = +d.value; save(); renderSeances(); }
  };
  renderSurMesure(view.querySelector("#sur-mesure"));
  view.querySelector("#play-mine")?.addEventListener("click", () => openPlayer(mine, { titre: state.edition?.nom || "Ma séance" }));
  view.querySelector("#clear-mine")?.addEventListener("click", () => { state.maSeance = []; state.edition = null; save(); renderSeances(); });
  const nomInput = view.querySelector("#seance-nom");
  const doSave = (asCopy) => {
    const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    const nom = (nomInput.value || "").trim() || `Ma séance du ${date}`;
    const s = saveSeance(nom, asCopy ? null : state.edition?.id);
    state.maSeance = [];
    state.edition = null;
    save();
    toast(asCopy ? `Copie « ${s.nom} » enregistrée` : `« ${s.nom} » enregistrée dans Mes séances`);
    location.hash = "#/mes-seances";
  };
  view.querySelector("#save-seance")?.addEventListener("click", () => doSave(false));
  view.querySelector("#save-copy")?.addEventListener("click", () => doSave(true));
  nomInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") doSave(false); });
  if (sessionStorage.getItem("yds.scrollBuilder")) {
    sessionStorage.removeItem("yds.scrollBuilder");
    requestAnimationFrame(() => view.querySelector("#builder")?.scrollIntoView({ block: "start" }));
  }
}

// ---------- Mes séances ----------
function renderMesSeances() {
  const list = savedSeances();
  const dateFr = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  view.innerHTML = `
    <section class="section">
      <span class="eyebrow">Mon carnet</span>
      <h1 style="margin-top:4px">Mes séances</h1>
      <p class="muted" style="margin-top:8px">${list.length ? `${list.length} séance${list.length > 1 ? "s" : ""} enregistrée${list.length > 1 ? "s" : ""} sur cet appareil.` : "Tes séances personnalisées, prêtes à être lancées en un geste."}</p>
    </section>
    ${list.length ? `<section class="section saved-grid">
      ${list.map((s) => {
        const entries = seanceEntries(s);
        const total = totalSeconds(entries);
        const styles = [...new Set(entries.map((e) => e.posture.style))];
        const flagged = entries.filter((e) => warningsFor(e.posture).length).length;
        return `<article class="saved glass" data-id="${s.id}">
          <div class="saved-strip">${entries.slice(0, 4).map((e) => postureFigure(e.posture, { cls: "mini-art" })).join("")}${entries.length > 4 ? `<span class="saved-more">+${entries.length - 4}</span>` : ""}</div>
          <div class="saved-body">
            <h3>${esc(s.nom)}</h3>
            <p class="muted" style="font-size:.86rem">${entries.length} posture${entries.length > 1 ? "s" : ""} · ${minutes(total)} · ${styles.map((st) => (st === "chaise" ? "🪑 Chaise" : st === "yin" ? "🌙 Yin" : st === "yeux" ? "👁️ Yeux" : st === "etirements" ? "🤸 Étirements" : st === "pilates" ? "◎ Pilates" : esc(st))).join(" + ")}</p>
            <div class="dots">${entries.map((e) => `<span>${esc(e.posture.nom)}</span>`).join("")}</div>
            ${flagged ? `<p style="font-size:.8rem;color:var(--warn)">${flagged} posture(s) à adapter à ton profil</p>` : ""}
            <p class="muted" style="font-size:.75rem">Modifiée le ${dateFr(s.modifieLe)}</p>
            <div class="row saved-actions">
              <button class="btn small" data-act="play">${icon("play")} Lancer</button>
              <button class="btn ghost small" data-act="edit">${icon("edit")} Modifier</button>
              <button class="icon-btn" data-act="copy" aria-label="Dupliquer">${icon("copy")}</button>
              <button class="icon-btn" data-act="ask-del" aria-label="Supprimer">${icon("trash")}</button>
            </div>
            <div class="confirm" hidden>
              <span>Supprimer cette séance ?</span>
              <button class="btn small terra" data-act="del">Supprimer</button>
              <button class="btn ghost small" data-act="cancel">Garder</button>
            </div>
          </div>
        </article>`;
      }).join("")}
    </section>` : `<section class="section glass panel empty-saved">
      <div class="empty-orb" aria-hidden="true"></div>
      <h2>Aucune séance enregistrée</h2>
      <p class="muted">Compose une séance (ou génère-la), donne-lui un nom puis touche « Enregistrer la séance ».</p>
      <div class="row" style="justify-content:center;margin-top:14px"><a class="btn" href="#/seances">${icon("plus")} Créer une séance</a></div>
    </section>`}
    ${list.length ? `<div class="row" style="margin-top:18px"><a class="btn ghost" href="#/seances">${icon("plus")} Créer une nouvelle séance</a></div>` : ""}`;

  view.onchange = null;
  view.onclick = (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const card = b.closest(".saved");
    const s = getSeance(card?.dataset.id);
    if (!s) return;
    const a = b.dataset.act;
    if (a === "play") {
      const entries = seanceEntries(s);
      if (entries.length) openPlayer(entries, { titre: s.nom });
      else toast("Cette séance ne contient plus de posture");
    }
    if (a === "edit") {
      editSeance(s.id);
      sessionStorage.setItem("yds.scrollBuilder", "1");
      location.hash = "#/seances";
    }
    if (a === "copy") { duplicateSeance(s.id); toast("Séance dupliquée"); renderMesSeances(); }
    if (a === "ask-del") { card.querySelector(".confirm").hidden = false; card.querySelector(".saved-actions").hidden = true; }
    if (a === "cancel") { card.querySelector(".confirm").hidden = true; card.querySelector(".saved-actions").hidden = false; }
    if (a === "del") { deleteSeance(s.id); toast("Séance supprimée"); renderMesSeances(); }
  };
}

// ---------- Import ----------
function renderImport() {
  view.innerHTML = `
    <section class="section">
      <span class="eyebrow">Moteur d'ingestion</span>
      <h1 style="margin-top:4px">Ajouter un livre</h1>
      <p class="muted" style="margin-top:8px;max-width:60ch">Importe un PDF ou des photos de fiches. L'IA détecte le style (Yin, Hatha, Vinyasa…), extrait postures, consignes, adaptations et visualisations, puis adapte le lecteur : minuteur long pour le Yin, compteur de respirations pour les styles dynamiques.</p>
    </section>
    <section class="section glass panel">
      <label class="drop" id="drop" for="file">
        <strong>Dépose ton PDF ou tes photos ici</strong><br/>
        <span class="muted" style="font-size:.9rem">ou touche pour choisir · PDF, JPG, PNG, WEBP</span>
        <input type="file" id="file" class="visually-hidden" accept="application/pdf,image/*" multiple />
      </label>
      ${state.ia.cle ? "" : `<p class="alert">Ajoute ta clé API Claude dans le <a href="#/profil">Profil</a> pour activer l'analyse.</p>`}
      <div class="log" id="log"></div>
    </section>
    <section class="section glass panel">
      <h2>Bibliothèque</h2>
      <ul class="seq-list" style="margin-top:10px">
        ${books().map((b, i) => `<li class="seq-item"><div><strong>${esc(b.titre)}</strong><br/><span class="muted" style="font-size:.85rem">${esc(b.style)} · ${b.postures.length} postures · lecteur ${b.mode === "flux" ? "flux / respirations" : "minuteur statique"}</span></div>
          <div class="tools">${i < BUILTIN_BOOKS.length ? '<span class="tag">Intégré</span>' : `<button data-rm="${b.id}" aria-label="Supprimer">${icon("trash")}</button>`}</div></li>`).join("")}
      </ul>
      <details style="margin-top:14px"><summary class="muted">Importer un fichier JSON (sans IA)</summary>
        <input type="file" id="json" accept="application/json" style="margin-top:10px" /></details>
    </section>`;

  const log = view.querySelector("#log");
  const run = async (files) => {
    if (!files.length) return;
    log.innerHTML = '<span class="spinner"></span> ';
    try {
      const book = await importFiles([...files], (m) => (log.innerHTML = `<span class="spinner"></span> ${esc(m)}`));
      log.textContent = `✓ « ${book.titre} » ajouté : ${book.postures.length} postures, style ${book.style}.`;
      setTimeout(renderImport, 1800);
    } catch (err) {
      log.textContent = "⚠ " + err.message;
    }
  };
  const drop = view.querySelector("#drop");
  view.querySelector("#file").onchange = (e) => run(e.target.files);
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => run(e.dataTransfer.files));
  view.querySelector("#json").onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (isBackup(data)) toast(messageRestauration(restoreData(data)));
      else toast(`${importJSON(data).postures.length} postures ajoutées`);
      renderImport();
    } catch (err) { toast(err instanceof SyntaxError ? "JSON invalide" : err.message); }
  };
  view.onclick = (e) => {
    const rm = e.target.closest("[data-rm]");
    if (rm && confirm("Supprimer ce livre de ta bibliothèque ?")) { removeBook(rm.dataset.rm); renderImport(); }
  };
}

const messageRestauration = ({ seances, livres }) =>
  seances || livres ? `Restauré : ${seances} séance(s), ${livres} livre(s)` : "Sauvegarde déjà à jour";

// ---------- Profil ----------
function renderProfil() {
  const voices = frenchVoices();
  // Les voix de l'appareil arrivent parfois après l'affichage : on complète alors la liste
  if (!voices.length) window.speechSynthesis?.addEventListener?.("voiceschanged", () => { if (location.hash === "#/profil" && frenchVoices().length) renderProfil(); }, { once: true });
  view.innerHTML = `
    <section class="section"><span class="eyebrow">Réglages</span><h1 style="margin-top:4px">Mon profil</h1></section>
    <section class="section glass panel">
      <h2>Mes contraintes</h2>
      <p class="muted" style="font-size:.9rem">Elles personnalisent les conseils de supports, signalent les postures à éviter et guident le générateur de séances.</p>
      <div class="filters" style="flex-wrap:wrap;margin-top:12px">
        ${CONTRAINTES.map((c) => `<button class="chip" data-contrainte="${c.id}" aria-pressed="${state.contraintes.includes(c.id)}">${esc(c.label)}</button>`).join("")}
      </div>
    </section>
    <section class="section glass panel">
      <h2>Guidage vocal & souffle</h2>
      ${ttsSupported ? "" : '<p class="alert">La synthèse vocale n\'est pas disponible dans ce navigateur.</p>'}
      <label class="toggle-line" style="margin-top:8px"><input type="checkbox" id="v-on" ${state.voix.active ? "checked" : ""}/> Lire les consignes à voix haute</label>
      <div class="form-row"><label for="v-voice">Voix</label>
        <select id="v-voice"><option value="">Automatique (${state.avatar === "homme" ? "masculine, comme le coach" : "féminine, comme la coach"})</option><option value="rec:femme" ${state.voix.voiceURI === "rec:femme" ? "selected" : ""}>Voix du studio · féminine</option><option value="rec:homme" ${state.voix.voiceURI === "rec:homme" ? "selected" : ""}>Voix du studio · masculine</option>${voices.map((v) => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === state.voix.voiceURI ? "selected" : ""}>Appareil : ${esc(v.name)}${{ femme: " · féminine", homme: " · masculine" }[genreVoix(v)] || ""}</option>`).join("")}</select></div>
      ${voices.length && !state.voix.voiceURI && genreVoix(pickVoice()) === (state.avatar === "homme" ? "femme" : "homme") ? `<p class="muted" style="font-size:.85rem">Aucune voix française ${state.avatar === "homme" ? "masculine" : "féminine"} n'est installée sur cet appareil. Tu peux en ajouter une dans ses réglages (iPhone : Accessibilité, puis les voix du contenu énoncé).</p>` : ""}
      <div class="form-row"><label for="v-rate">Vitesse de lecture : <span id="v-rate-l">${state.voix.vitesse}</span></label>
        <input type="range" id="v-rate" min="0.7" max="1.2" step="0.02" value="${state.voix.vitesse}"/></div>
      <div class="form-grid">
        <div class="form-row"><label for="b-in">Inspiration (s)</label><input type="number" id="b-in" min="2" max="10" value="${state.souffle.inspire}"/></div>
        <div class="form-row"><label for="b-out">Expiration (s)</label><input type="number" id="b-out" min="2" max="14" value="${state.souffle.expire}"/></div>
      </div>
      <div class="row" style="margin-top:12px"><button class="btn ghost small" id="v-test">${icon("listen")} Tester la voix</button></div>
      <p class="muted" style="font-size:.85rem;margin-top:8px">Tu n'entends rien ? Monte le volume pendant que la voix parle, et vérifie que le son ne part pas vers des écouteurs ou une enceinte.</p>
      <div class="row" style="margin-top:8px"><button class="btn ghost small" id="v-garder">Garder la voix hors connexion (23 Mo)</button>
      <button class="btn ghost small" id="v-journal">Copier le journal de la voix</button></div>
      <p class="muted" style="font-size:.8rem;margin-top:8px">Voix du studio créées avec Piper, d'après les corpus SIWIS (CC BY 4.0) et UPMC Pierre (CC BY-SA 4.0). <a href="assets/voix/LICENCE.txt" target="_blank" rel="noopener">Licences</a></p>
      <h3 style="margin-top:20px">Principes de respiration</h3>
      <ul class="muted" style="font-size:.92rem">${PRINCIPES.respiration.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
    </section>
    <section class="section glass panel">
      <h2>Analyse IA (import)</h2>
      <p class="muted" style="font-size:.9rem">Clé API Claude utilisée uniquement pour l'import de livres. Elle reste stockée dans ce navigateur et n'est jamais envoyée ailleurs qu'à l'API d'Anthropic.</p>
      <div class="form-row"><label for="ia-key">Clé API</label><input type="password" id="ia-key" autocomplete="off" placeholder="sk-ant-…" value="${esc(state.ia.cle)}"/></div>
      <div class="form-row"><label for="ia-model">Modèle</label><input id="ia-model" value="${esc(state.ia.modele)}"/></div>
    </section>
    ${navigator.standalone || matchMedia("(display-mode: standalone)").matches ? "" : `<section class="section glass panel">
      <h2>Sur ton iPhone</h2>
      <p class="muted" style="font-size:.9rem">Installe l'app pour l'ouvrir en plein écran, même sans connexion :</p>
      <ol class="muted" style="font-size:.92rem">
        <li>Ouvre cette page dans Safari et touche le bouton de partage (le carré avec une flèche). S'il n'est pas visible, touche d'abord « ••• ».</li>
        <li>Fais défiler et choisis « Sur l'écran d'accueil ».</li>
        <li>Laisse « Ouvrir comme app web » activé s'il est proposé, puis touche « Ajouter ».</li>
      </ol>
      <p class="muted" style="font-size:.85rem;margin-top:8px">L'app installée a sa propre mémoire : si tu as déjà des séances ici, exporte-les plus bas, puis restaure-les dans l'app.</p>
    </section>`}
    <section class="section glass panel">
      <h2>Sur ta télé</h2>
      <p class="muted" style="font-size:.9rem">Avec une Apple TV, ou une télé compatible AirPlay, sur le même Wi-Fi :</p>
      <ol class="muted" style="font-size:.92rem">
        <li>Sur ton iPhone ou ton iPad, ouvre le Centre de contrôle et touche « Recopie de l'écran ».</li>
        <li>Choisis ton Apple TV.</li>
        <li>Désactive le verrouillage de la rotation, lance ta séance et couche l'appareil : la coach passe en grand.</li>
      </ol>
      <p class="muted" style="font-size:.85rem;margin-top:8px">Les boutons s'effacent tout seuls au bout de quelques secondes. Touche l'écran pour les retrouver.</p>
    </section>
    <section class="section glass panel">
      <h2>Données</h2>
      <p class="muted" style="font-size:.85rem;margin-bottom:10px">Version de l'application : ${APP_VERSION}</p>
      <div class="row"><button class="btn ghost small" id="export">Exporter mes données (JSON)</button>
        <label class="btn ghost small" for="restore" tabindex="0">Restaurer une sauvegarde</label><input type="file" id="restore" class="visually-hidden" accept="application/json,.json" /></div>
      <p class="muted" style="font-size:.85rem;margin-top:10px">Contient tes séances, tes livres importés et tes contraintes. Ta clé API n'y figure jamais.</p>
    </section>`;

  view.onclick = (e) => {
    const c = e.target.closest("[data-contrainte]");
    if (c) { toggleContrainte(c.dataset.contrainte); c.setAttribute("aria-pressed", state.contraintes.includes(c.dataset.contrainte)); }
  };
  const bind = (sel, fn, ev = "change") => view.querySelector(sel)?.addEventListener(ev, (e) => { fn(e.target); save(); });
  bind("#v-on", (t) => (state.voix.active = t.checked));
  bind("#v-voice", (t) => { state.voix.voiceURI = t.value; preparer(); view.querySelector("#v-garder").hidden = !voixChoisie(); });
  bind("#v-rate", (t) => { state.voix.vitesse = +t.value; view.querySelector("#v-rate-l").textContent = t.value; }, "input");
  bind("#b-in", (t) => (state.souffle.inspire = Math.min(10, Math.max(2, +t.value || 4))));
  bind("#b-out", (t) => (state.souffle.expire = Math.min(14, Math.max(2, +t.value || 6))));
  bind("#ia-key", (t) => (state.ia.cle = t.value.trim()));
  bind("#ia-model", (t) => (state.ia.modele = t.value.trim() || "claude-sonnet-5-5"));
  view.querySelector("#v-journal").onclick = () => navigator.clipboard.writeText(`Version ${APP_VERSION}\n${journalVoix()}`).then(() => toast("Journal copié : colle-le dans un message."), () => toast("Copie impossible sur cet appareil."));
  const garder = view.querySelector("#v-garder");
  garder.hidden = !voixChoisie();
  garder.onclick = async () => {
    garder.disabled = true;
    const manque = await garderVoix(allPostures().map((p) => p.id), (n, total) => (garder.textContent = `Enregistrement… ${Math.round((n / total) * 100)} %`));
    garder.disabled = false;
    garder.textContent = manque ? "Réessayer d'enregistrer la voix" : "Voix gardée sur cet appareil";
    toast(manque ? "Il manque une partie de la voix : vérifie ta connexion." : "La voix fonctionne maintenant hors connexion.");
  };
  view.querySelector("#v-test").onclick = () => { stopSpeaking(); speak("Inspire profondément… et expire longuement.", { force: true }); };
  view.querySelector("#restore").onchange = async (e) => {
    try { const r = restoreData(JSON.parse(await e.target.files[0].text())); toast(messageRestauration(r)); renderProfil(); }
    catch { toast("Sauvegarde illisible"); }
  };
  view.querySelector("#export").onclick = () => {
    const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "yoga-detox-studio.json" });
    a.click();
  };
}

// ---------- Thème ----------
document.getElementById("theme-toggle").onclick = () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  try { localStorage.setItem("yds.theme", dark ? "dark" : "light"); } catch {}
};

router();
preparer(); // phrases communes
