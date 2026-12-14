# Consignes du projet — Yoga Détox Studio

Application web statique (HTML, CSS, modules JS natifs, sans build) publiée sur GitHub Pages :
https://franckdavion.github.io/yage-detox-studio/ — toute l'interface est en français, ton zen, tutoiement.

## Règle : ajouter un étirement à partir de son seul nom

Quand l'utilisateur donne simplement le nom d'un nouvel étirement (ex. « Étirement du chat sur le côté »),
générer et intégrer **tout** le contenu en suivant rigoureusement le modèle de
`js/data/modele-etirement.js` (fonction `defineEtirement`). Aucun champ obligatoire ne doit manquer.

### Le modèle (4 blocs obligatoires)

1. **Identité** — `id` (`etir-…`, kebab-case, unique), `nom`, `zone` (`dos` | `jambes` | `hanches` | `haut`),
   `famille` (position + type), `moments`, `themes`, `racines`.
2. **Bienfaits** — `bienfaits` : 2 à 4 phrases courtes et claires.
3. **Étapes synchronisées** — texte exact lu par la synthèse vocale, au tutoiement, phrases courtes terminées par un point :
   - `etapes.installation` : 3 à 5 phrases pour entrer dans l'étirement (lues pendant l'installation) ;
   - `etapes.maintien.respiration` : 1 phrase guidant le souffle (lue au début du maintien) ;
   - `etapes.maintien.reperes` : 2 à 4 repères très courts (affichés et lus pendant la tenue) ;
   - `etapes.maintien.visualisation` : 1 image mentale (lue au milieu du maintien) ;
   - `etapes.relachement` : 1 à 3 phrases pour sortir en douceur (lues pendant le relâchement).
4. **Personnage semi-3D et minuteur**
   - `personnage.depart` / `personnage.posture` : clés de `P` dans `js/animation.js` ;
     `personnage.expiration` pour un mouvement rythmé (alternance au souffle) ; `personnage.accessoire` : `"mur"`, `"sangle"` ou absent ;
   - `minuteur` : `{ duree: 30–45, cotes: true|false }` pour une tenue, ou `{ respirations: N }` pour un mouvement rythmé.
   - Les couleurs (sauge, terracotta, lin) et le rendu semi-3D sont automatiques pour tout `defineEtirement`.

Facultatif : `adaptations` (clés `genoux`, `dos`, `hanches`, `epaules`, `chevilles`, `nuque`, `debutant`…), `precautions`.

### Procédure

1. Ajouter l'appel `defineEtirement({...})` dans `js/data/etirements.js`, dans la section de sa zone.
2. Choisir les poses parmi celles qui existent ; si aucune ne convient, créer une nouvelle pose dans l'objet `P`
   de `js/animation.js` (articulations H, N, P, K1, F1, K2, F2, E1, W1, E2, W2 ; repère 320 × 200, sol à y = 158,
   personnage de profil tourné vers la droite) et la vérifier visuellement. Garder des longueurs réalistes
   (torse ≈ 50, cuisse et tibia ≈ 41, bras ≈ 27 + 25). Pose de face : l'ajouter à `TOUR` ; dos rond ou creux : à `COURBE`.
   Ces poses pilotent aussi le **coach 3D** : `js/poses3d.js` les passe en trois dimensions. Compléter `D3` quand le profil
   ne suffit pas (jambes croisées, bras écartés, torsion, angle de vue) et `PASSAGES` quand le geste direct traverserait le corps.
   `js/corps.js` ne dessine plus que le personnage de secours (appareil sans WebGL, modèle non chargé).
3. L'ajouter à un programme de `PROGRAMMES_ETIREMENTS` si c'est pertinent (au moins « Étirements complets »).
   Ajouter aussi sa ligne dans `js/gestes.js` (avancée du geste à la fin de chaque phrase d'installation) : c'est ce qui cale le coach sur la voix.
   Mouvement rythmé : renseigner `etapes.souffle: { inspire, expire }` ; `personnage.posture` est la pose d'inspiration, `expiration` celle d'expiration.
4. Incrémenter `VERSION` dans `sw.js` et `APP_VERSION` dans `js/app.js`.
   Enregistrer ses phrases avec les deux voix (voir « Voix enregistrées » plus bas).
5. Tester (aucune alerte « [Modèle étirement] » dans la console, fiche, carte et lecteur corrects), puis commit et push sur `main`.

Poses disponibles : assisJambesTendues, assisTailleur, flexionAvant, papillon, quatrePattes, enfant, coeurFondant, ventre,
sphinx, dosGenouxPlies, dosAllonge, dosPapillon, torsion, jambesMur, escargot, bebeHeureux, debout, cloche, squat, lezard,
pigeon, grenouille, diamant, heros, quadriceps, mollet, brasCroise, triceps, pectoraux, genouxPoitrine, jambeCiel, figure4,
fenteBasse, enfantBras, dosCreux, dosRond, banane, cobra, nuqueLaterale (+ poses chaise : chaiseAssis, chaiseBrasHaut…).

### Exemple minimal

```js
defineEtirement({
  id: "etir-flanc-debout",
  nom: "Flanc debout",
  zone: "haut",
  famille: "Debout, étirement latéral",
  moments: ["debut"],
  themes: ["souplesse", "bureau"],
  racines: "Pieds au sol",
  bienfaits: ["Étire les flancs et les côtes", "Libère la respiration"],
  etapes: {
    installation: ["Debout, pieds écartés de la largeur du bassin.", "Lève le bras droit vers le ciel.", "Penche-toi doucement vers la gauche."],
    maintien: {
      respiration: "Respire dans le flanc droit : à chaque inspiration, les côtes s'ouvrent.",
      reperes: ["Bassin stable", "Épaules basses"],
      visualisation: "Ton corps dessine une demi-lune.",
    },
    relachement: ["Reviens au centre en inspirant et redescends le bras."],
  },
  personnage: { depart: "debout", posture: "flancDebout" }, // nouvelle pose à créer dans P (js/animation.js)
  minuteur: { duree: 30, cotes: true },
}),
```

## Coach 3D

- `js/coach3d.js` : moteur (three.js, squelette, appuis au sol, caméra, lumière) ; `js/personnage3d.js` : lien avec le lecteur, les fiches et les cartes.
- Modèles : `assets/coach/coach-femme.glb` et `coach-homme.glb`, créés avec MakeHuman/MPFB (CC0). Ne pas publier de rig ni d'animation Mixamo.
- three.js r170 (licence MIT) est dans `js/vendor/` : pas de CDN, l'app fonctionne hors ligne.
- Colonne : `COURBE` (js/animation.js) ou `courbe` dans `D3` : négatif = dos rond, positif = dos creux. Toujours vérifier une nouvelle pose de côté
  (`profils([...], { cote: true })`) : ventre, cuisses et genoux dans le bon sens.
- Mains qui tiennent le corps (tête, tibia, mollet) : `tient` dans `D3` (ex. `["nuque", "nuque"]`, `[[1, 0.45, "devant"], [2, 0.45, "devant"]]`), la main suit alors ce qu'elle tient ;
  autres prises : « crane », « tempe », « dos », « cuisse », « derriere », « dessus », « pied », « orteils » (voir `prise()` dans `js/coach3d.js`) ;
  ne pas placer ces mains à l'œil. Exercice qui alterne droite et gauche : deuxième pose avec `miroir: "nomDeLaPose"`.
- `D3` accepte aussi `tete` (tête tournée, en degrés), `paumes: 1` (vers le ciel), `flex`, `ouvert` (pieds relâchés) et `coussin` (bolster sous le dos).
  Une posture qui a sa propre forme a sa propre pose : ne pas emprunter celle d'une autre. Regarder aussi l'entrée (membres, mur et tapis non traversés).
- `tient` accepte aussi « poignet » (tenir l'autre poignet) et un objet `{ os, doigts, paume, souple, plis, pouce }` pour une main orientée précisément ;
  `croises(...)` et `ensemble(...)` (`js/poses3d.js`) : doigts croisés ou mains jointes, la gauche suit la droite. Dans `PASSAGES`, `tient: null` libère les mains.
- Yoga des yeux : `js/regard3d.js` montre le visage du coach en gros plan (regard, paupières séparées, tête, mains, bougie, stylos) à partir des motifs de `js/eyes.js`,
  dont le dessin ne sert plus que de secours. Contrôle : `yeux([["yeux-palming", "tenue", 1000]])` dans `.claude/coach.js`. Il agit en miroir : « à droite » = droite de l'écran.
- Voix et gestes : la voix mène (`js/player.js`). Installation et sortie : `lirePhrase()` dit une phrase à la fois et attend la fin du geste (`js/gestes.js`, `PLANS`, droite/gauche
  échangées au deuxième côté). Tenue : **chaque « Inspire », « Expire » ou direction du regard affiché est prononcé** (`annoncer()`) ; un conseil suit « Expire. » (file `attentes`,
  longs textes découpés par `morceaux()`), et `allure()` étire ce souffle jusqu'à la fin de la phrase. Le texte affiché est toujours celui qu'on entend.
  Yeux : `guide`, `reperesVoix`, `debutVoix` dans `js/data/yeux.js`. Après tout changement : `voix(null)` dans `.claude/voix.js` (aucun COUPE, INCOMPLET, TEXTE, MUET ;
  recharger la page entre deux passages) et les réglages de `.claude/variantes.js`.
- Voix enregistrées : `js/voix.js` lit `assets/voix/<femme|homme>/<posture>.voix` (une phrase = son texte exact), dans un seul lecteur audio débloqué par le toucher.
  **Tout texte lu nouveau ou modifié doit être réenregistré** (marche à suivre : `.claude/voix/LISEZMOI.md`, puis changer `VOIX` dans `sw.js`) ; sinon la voix de l'appareil
  prend le relais pour cette phrase. Une phrase fixe ajoutée dans `js/player.js` va aussi dans `commun` (`.claude/phrases.mjs`). Licences : `assets/voix/LICENCE.txt`, à conserver.
- iPhone : `js/tts.js` confie les phrases une par une, surveille chacune et la relance si elle se bloque. Ne pas utiliser `speechSynthesis.pause()`,
  ni jouer un autre son pendant la voix (cloche, lecteur audio) : il peut la couper. La première phrase part pendant le toucher, sans délai.
  Panne sur un appareil : « Copier le journal de la voix » dans Profil.
- Voix : `js/tts.js` reconnaît le genre des voix par leur prénom (`FEMININES`, `MASCULINES`) ; « Automatique » suit le coach affiché.
- Contacts : `js/contact3d.js` mesure l'épaisseur des membres et du buste ; `degagement()` (`js/coach3d.js`) écarte les bras qui entreraient dans le corps, une fois par geste.
  Les jambes, elles, ne sont pas corrigées : un croisement de jambes se règle par `PASSAGES`. Après toute nouvelle pose : `bilan({ seuil: 3, av: ["femme", "homme"] })`
  (`.claude/bilan.js`) ; restent normaux les pieds joints du papillon, les mains qui tiennent un pied et les bras du bébé heureux contre ses tibias.
- Outils de contrôle non publiés : `.claude/coach.js` (planches de poses, muscles, test de la caméra) et `.claude/controle.js` (sauts, membres sous le tapis).

## Muscles, séances sur mesure, caméra

- `js/data/muscles.js` : muscles étirés / au travail par posture (`:r` ou `:l` pour un seul côté du coach). Nouvel étirement : ajouter sa ligne dans `PAR_POSTURE`
  (sinon les muscles de sa pose sont repris). Les zones du corps sont dans `js/muscles3d.js`.
- `js/data/objectifs.js` + `composer()` dans `js/sequences.js` : séance selon objectif, niveau, durée (à 10 % près) et contraintes du profil.
- `js/camera.js` + `js/posture.js` : correction par la caméra, sur l'appareil. `VERIFIEES` ne contient que des postures mesurées avec `testCamera`
  (`.claude/coach.js`) : ne pas en ajouter sans mesure. `js/vendor/mediapipe/vision_bundle.js` est modifié (statistiques d'usage supprimées) : à refaire si mise à jour,
  et changer alors `CAMERA` dans `sw.js`.

## Autres méthodes

- Yin : `js/data/yin-yoga.js` (photos dans `assets/postures/`, droits confirmés par l'utilisateur).
- Pilates : `js/data/pilates.js` (`definePilates`, poses `pil…` dans `js/animation.js`).
- Yoga sur chaise : `js/data/chaise.js` ; Yoga des yeux : `js/data/yeux.js` + visage du coach `js/regard3d.js` (secours dessiné : `js/eyes.js`).
  Pour ces deux guides tiers : contenu reformulé, illustrations non reproduites.

## Grand écran (télé, appareil couché)

- L'Apple TV n'a pas de navigateur : l'app s'y affiche par AirPlay (recopie de l'écran). Le lecteur passe en grand format dès que l'écran est couché
  (fin de `css/styles.css`, règles en `vmin`) ; les boutons s'effacent après 5 s (`au-calme`, `js/player.js`). Vérifier tout changement du lecteur en 1920 × 1080, 844 × 390 et 390 × 844.
