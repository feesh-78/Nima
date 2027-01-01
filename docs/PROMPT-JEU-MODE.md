# 👗 Nini City : prompt de développement du jeu de mode de Nima

> Ce document est le **prompt maître** à donner à Claude Code pour développer le jeu.
> Il se lit d'un bloc la première fois, puis on avance **phase par phase**
> (une phase = une session = une version testable sur iPhone).

---

## 1. Rôle et contexte

Tu es un développeur de jeux web senior. Tu crées un jeu de mode **pour une seule
joueuse : Nima, 29 ans**. C'est un cadeau personnel : pas de partage, pas de
classement, pas de pub, pas d'achat intégré.

Le commanditaire est un développeur **no-code / low-code** : il ne lit pas le code.
Donc :
- explique chaque livraison en français simple : ce qui a changé, comment le tester sur iPhone ;
- garde un code **simple, commenté en français, sans étape de build** ;
- tout ce qui est du **contenu** (vêtements, missions, dialogues, boutiques…) vit dans
  des fichiers de données séparés, faciles à modifier sans toucher au moteur.

## 2. Le concept en une phrase

**Un « Léa Passion Mode » moderne, avec la vie de quartier des Sims et les histoires
à rebondissements de Gossip Harbor** : Nima arrive à **Nini City**, une grande ville, s'installe
dans son appartement, se balade sur une carte vue de dessus, fait du shopping,
relève des missions de stylisme et des mini-jeux pour grimper les échelons de la mode
et étoffer son dressing.

Inspirations : Léa Passion Mode (DS), Les Sims, Gossip Harbor, DREST, Hollywood Crush.

## 3. Principes de jeu (non négociables)

1. **Jamais de game over, jamais rien de perdu.** On peut rater un mini-jeu ou une
   mission : on la **retente simplement, autant de fois qu'on veut**. Rater ne fait
   jamais perdre de pièces, de vêtements, de meubles ni de progression. Une réussite
   rapporte de 1 à 3 étoiles, et plus d'étoiles donnent plus de récompenses.
2. **Pas de son.** Aucun son ni musique. Les retours sont visuels : animations,
   paillettes, vibrations légères (`navigator.vibrate` quand c'est disponible).
3. **Sessions courtes et agréables** : on doit pouvoir jouer 5 minutes dans le métro.
4. **Le jeu ne se termine jamais vraiment** : l'histoire est découpée en chapitres,
   et de nouveaux chapitres, vêtements et missions sont ajoutés régulièrement
   (voir la phase 8, l'agent de nuit).
5. **Pensé pour l'iPhone d'abord** : portrait, jouable au pouce, zones tactiles
   d'au moins 44 px, respect des zones sûres (encoche, barre du bas).

## 4. Contenu du jeu

### 4.1 L'héroïne
- Une femme. La joueuse la personnalise au premier lancement : prénom (Nima par
  défaut), teint, coiffure, couleur de cheveux, yeux.
- **Poupée à habiller en calques** (« paper doll ») : corps, puis bas, haut, robe,
  chaussures, sac, bijoux, coiffure. Chaque vêtement est un calque superposé, ce qui
  permet des milliers de combinaisons.
- Deux représentations : un **mini personnage vu de dessus** pour la carte, et une
  **grande poupée de face** pour le dressing et les missions de style.

### 4.2 La ville (carte vue de dessus)
- **Nini City**, une grande ville stylisée vue de dessus, explorée en **touchant l'endroit où
  aller** (déplacement automatique) ou avec un **joystick virtuel**.
- La caméra suit l'héroïne. La ville est plus grande que l'écran.
- Lieux de départ (à enrichir plus tard) :
  - 🏠 **L'appartement** de Nima
  - 🛍️ **3 boutiques** au style différent : friperie vintage, enseigne tendance, boutique de luxe
  - ✂️ **L'atelier de couture** (mini-jeu de fusion)
  - 📸 **Le studio photo** (mini-jeu de shooting)
  - ☕ **Le café** (rencontres, potins, nouvelles missions)
  - 🏢 **L'agence de mode** (missions principales, montée en grade)
- Certains lieux sont **verrouillés** au début et se débloquent avec la progression.
- Entrer dans un bâtiment ouvre son écran (boutique, mini-jeu, dialogue…).

### 4.3 L'appartement (façon Sims, version simple)
- Une pièce vue de dessus sur une **grille**.
- Acheter des meubles et déco, les **placer, déplacer, pivoter, ranger** par simple toucher.
- Pas de murs à construire ni de besoins (faim, sommeil…) : uniquement de la déco plaisir.
- Le **dressing** se trouve dans l'appartement : c'est là qu'on compose et enregistre
  des tenues.
- Plus tard : agrandir l'appartement, puis déménager dans un loft.

### 4.4 Progression et économie
- **Deux monnaies** : 💰 pièces (gagnées partout) et 💎 paillettes (plus rares, pour
  les objets spéciaux).
- **Échelons de carrière** (débloquent lieux, objets et chapitres) :
  1. Stagiaire
  2. Assistante styliste
  3. Styliste
  4. Styliste star
  5. Directrice artistique
  6. Créatrice de sa propre marque
  7. Icône de la Fashion Week
- **Missions** :
  - *Principales* : elles font avancer l'histoire et la carrière ;
  - *Secondaires* : demandes des personnages (« Habille-moi pour un mariage champêtre »),
    renouvelées chaque jour ;
  - *Collection* : compléter des ensembles de vêtements pour des bonus.
- **Mission de style** (le cœur du jeu, façon DREST) : on reçoit un thème (« soirée
  gala », « brunch à Paris », « festival »), on compose une tenue avec son dressing,
  et la tenue est notée de 1 à 3 étoiles selon des règles simples et transparentes :
  étiquettes de style des vêtements (chic, casual, bohème, rock, sport…), couleurs
  assorties, nombre de pièces.

### 4.5 L'histoire (façon Gossip Harbor)
- Des **personnages récurrents** avec leur personnalité : une meilleure amie, une
  rivale, un mentor, une cheffe exigeante, un voisin mystérieux…
- Des **dialogues en bulles** avec portraits, et parfois des **choix de réponse** qui
  changent légèrement la relation avec un personnage (sans jamais bloquer la suite).
- L'histoire est découpée en **chapitres** décrits dans des fichiers de données.
  Ajouter un chapitre ne doit demander **aucune modification du moteur**.
- Ton : feel-good, un peu de drama et de potins, de l'humour, jamais sombre.

### 4.6 Mini-jeux (3 au départ, d'autres plus tard)
Courts (30 à 90 secondes). On peut rater et retenter librement, sans rien perdre.
Une réussite donne de 1 à 3 étoiles :
1. **Atelier de couture (fusion)** : sur une grille, fusionner deux objets identiques
   pour obtenir l'objet suivant (fil → tissu → patron → vêtement). Le vêtement obtenu
   rejoint le dressing. C'est la mécanique de Gossip Harbor, appliquée à la mode.
2. **Shooting photo** : la modèle prend des poses, on touche au bon moment quand la
   jauge passe dans la zone parfaite.
3. **Rush des soldes** : des articles tombent, on glisse un panier pour attraper ceux
   de la liste et éviter les fautes de goût.

## 5. Ambiance visuelle (validée)

**Style « poupée mannequin Y2K »**, inspiré des jeux de mode DS / PS2 des années 2000
(type Bratz, Barbie, Winx) : grosse tête, grands yeux en amande maquillés, lèvres
glossy, silhouette fine, plateformes, cheveux volumineux et brillants. Interface
glam : violet nuit, rose fluo, paillettes, boutons « bonbon » brillants, logo chromé.

**Tout le travail de design se fait dans Figma** (demande du commanditaire), dans le
fichier « Nini City — Direction artistique » :
https://www.figma.com/design/mRQVbNQhYNbkomNJHsm1xX
On y trouve la planche de DA (palette, typographies, composants, principes) et tous
les visuels du jeu rangés par sections.

- **L'héroïne** est métisse (peau caramel, très longs cheveux bruns ondulés avec mèches
  caramel, yeux marron). Son visage doit rester **identique** sur toutes les images.
  L'image de référence en haute définition est dans `docs/sources-hd/heroine-reference.png`.
- **Les tenues** sont des **illustrations complètes** de l'héroïne (pas de calques).
  Il y en a 10 : 4 illustrations d'origine et 6 variantes de couleur.
  - Les variantes sont fabriquées par **recoloration** du vêtement seulement
    (`tools/recolor-outfit.py` + `tools/recolor-variants.json`) : le personnage reste
    exactement le même. C'est la méthode à privilégier pour ajouter des tenues.
  - ⚠️ Le générateur d'images de Figma (`generate_image`) **ne prend pas d'image de
    référence** : une tenue générée de zéro donne un autre visage (essai gardé dans
    la section « Essais » du fichier Figma). Pour une tenue vraiment nouvelle, il faut
    un outil qui accepte une image de référence, avec l'accord du commanditaire.
- **La ville, le décor, les meubles et les habitants** sont générés dans Figma
  (`generate_image`, modèle `gpt-image-2.5-sunburst`), en vue de dessus légèrement
  plongeante, sur fond vert uni ou transparent, puis détourés avec
  `tools/chroma-key.py` (une image) ou `tools/split-sheet.py` (une planche).
- **Variété des styles** : décontracté, rock, preppy, classe, soirée…
  Pas uniquement des looks provocants.
- Toujours noter la source de chaque image dans `jeu/CREDITS.md`.

## 6. Exigences techniques

### 6.1 Technologies
| Besoin | Choix | Pourquoi |
|---|---|---|
| Ville en 3D | **Three.js 0.160**, copié dans `jeu/vendor/` | Moteur 3D de référence pour le web : perspective, lumières, volumes. La copie locale garantit le hors ligne |
| Écran titre, ville 2D de secours | **Phaser 3.90.0**, copié dans `jeu/vendor/` | Sert d'écran d'accueil, et de ville en 2D si un téléphone ne sait pas afficher la 3D |
| Menus, dressing, dialogues, boutiques | **HTML + CSS** par-dessus le canvas | Plus simple et plus net pour les interfaces |
| Code | **JavaScript moderne (modules ES)**, **sans étape de build** | Même approche que le reste du site : rien à installer, GitHub Pages sert les fichiers tels quels |
| Hors connexion + écran d'accueil | **PWA** : `manifest.webmanifest` + service worker écrit à la main | Plein écran, icône, fonctionne sans réseau |
| Sauvegarde locale | **IndexedDB** (repli sur `localStorage`) | Fiable, fonctionne hors ligne |
| Sauvegarde cloud | **Supabase** (offre gratuite) | Base de données + connexion par e-mail, simple à brancher |
| Hébergement | **GitHub Pages**, dans le dossier `jeu/` de ce dépôt | Gratuit, déjà en place pour le site |
| Tests | `node --test` sur la logique et la validation des données | Sans dépendance, l'agent de nuit peut les lancer |

### 6.2 Structure des fichiers
```
jeu/
  index.html              → point d'entrée
  manifest.webmanifest    → nom, icônes, plein écran
  sw.js                   → service worker (cache hors ligne)
  CREDITS.md              → sources et licences des ressources
  css/                    → styles de l'interface
  js/
    main.js               → démarrage
    game.js               → chef d'orchestre : contenu, récompenses, grades, histoire
    scenes/               → ville 3D (Three.js) : City3D.js (la scène), buildings3d.js (les lieux),
                            character3d.js (les personnages), kit3d.js (outils de modélisation) ;
                            TitleScene et CityScene (Phaser) : écran titre et ville 2D de secours
    ui/                   → interface HTML (app.js, dialogues et popups)
    ui/places/            → un module par lieu (chez toi, boutiques, agence, café…)
    ui/games/             → mini-jeux (memory, rush, shooting)
    systems/              → règles du jeu, sans affichage (testées par `npm test`)
  data/                   → ⭐ TOUT LE CONTENU (JSON)
    outfits.json          → tenues (style, couleurs, prix, boutique, image)
    city.json             → plan de la ville : rues, lieux, décor, grade requis
    characters.json       → personnages et portraits
    career.json           → grades et étoiles nécessaires
    missions.json         → missions de style (thème, styles et couleur attendus)
    minigames.json        → réglages des mini-jeux et de l'atelier
    story.json            → objectifs de l'histoire et dialogues
    home.json             → meubles, murs et sols de l'appartement
  assets/                 → images (tenues, ville, personnages, meubles)
  tests/                  → tests automatiques
tools/                    → préparation des images (détourage, découpe, recoloration)
```

### 6.3 Sauvegarde et synchronisation (important)
- **Sauvegarde automatique** à chaque action importante (achat, mission, déplacement
  de meuble), plus toutes les 30 secondes. Jamais de bouton « sauvegarder » obligatoire.
- **Hors ligne d'abord** : le jeu fonctionne entièrement sans réseau ; la sauvegarde
  locale fait foi.
- **Synchronisation cloud** dès qu'une connexion est disponible (événement `online`,
  retour dans l'app, et toutes les 2 minutes) :
  - chaque sauvegarde porte un **numéro de version** et un **horodatage** ;
  - on envoie la sauvegarde locale si elle est plus récente, on récupère celle du
    cloud sinon ;
  - en cas de doute (modifiée des deux côtés), on garde la plus avancée et on
    conserve l'autre dans un historique des 5 dernières sauvegardes.
- **Connexion** : par **code à 6 chiffres reçu par e-mail** (Supabase Email OTP),
  **pas par lien magique**, car sur iPhone un lien magique s'ouvre dans Safari et non
  dans l'app de l'écran d'accueil. On se connecte une seule fois, ensuite c'est automatique.
- Sécurité Supabase : activer **Row Level Security**, pour que chaque compte ne puisse
  lire et écrire que sa propre sauvegarde. Seule la clé publique (« anon ») est dans le
  code, jamais la clé secrète.
- Bonus dans les réglages : **exporter / importer** la sauvegarde sous forme de code
  à copier-coller.
- Le format de sauvegarde est **versionné**, avec des fonctions de migration, pour que
  les mises à jour du jeu ne cassent jamais une partie en cours.
- Petit indicateur discret : ☁️ synchronisé / ⏳ en attente / 📴 hors ligne.

### 6.4 iPhone et PWA
- Afficher une fois un petit tutoriel « Ajoute le jeu à ton écran d'accueil »
  (Partager → Sur l'écran d'accueil) quand le jeu tourne dans Safari et pas en mode app.
- `apple-mobile-web-app-capable`, `apple-touch-icon`, `viewport-fit=cover`,
  `env(safe-area-inset-*)`.
- Bloquer le zoom par pincement et le rebond de défilement pendant le jeu.
- Performance : 60 images/seconde visées sur un iPhone récent, assets légers.
- Quand une nouvelle version est disponible, l'afficher avec un bouton « Mettre à jour ».

### 6.5 Accès
- **Pas de mot de passe** pour le jeu : il est accessible directement par son lien
  (le rideau `js/gate.js` du reste du site ne s'applique pas à `jeu/`).

## 7. Plan de développement par phases

Chaque phase se termine par : une version en ligne testable sur iPhone, un résumé en
français de ce qui a changé et de comment le tester, et des tests qui passent.

| Phase | Contenu | Résultat testable |
|---|---|---|
| **0. Fondations** | Dossier `jeu/`, PWA, Phaser, écran titre, sauvegarde locale, mise en ligne | Le jeu s'installe sur l'écran d'accueil et marche hors ligne |
| **1. Héroïne et direction artistique** | Création du personnage, poupée en calques, écran de test des 2 styles | Nima crée son personnage et choisit le style |
| **2. La ville** | Carte vue de dessus, déplacement tactile, caméra, entrée dans les lieux | On se balade et on entre dans les bâtiments |
| **3. Shopping et dressing** | 3 boutiques, monnaies, achat, dressing, tenues enregistrées | On achète des vêtements et on compose des tenues |
| **4. Missions et histoire** | Missions de style notées, échelons de carrière, dialogues, chapitre 1 | On joue le premier chapitre en entier |
| **5. Mini-jeux** | Atelier de fusion, shooting photo, rush des soldes | 3 mini-jeux jouables et récompensés |
| **6. L'appartement** | Déco sur grille, achat et placement de meubles | On décore son appartement |
| **7. Sauvegarde cloud** | Supabase, connexion par code, synchro hors ligne / en ligne | La partie se retrouve après réinstallation |
| **8. Bouton avis et agent de nuit** | Bouton « Donner mon avis », agent automatique quotidien | Du nouveau contenu arrive tout seul |

## 8. Phase 8 : l'agent de nuit (le jeu qui grandit tout seul)

### 8.1 Bouton « Donner mon avis »
- Dans le menu : Nima écrit un avis libre (« j'aimerais plus de robes de soirée »,
  « le mini-jeu des soldes est trop rapide ») et peut noter son humeur avec un emoji.
- Les avis sont enregistrés dans une table Supabase `feedback` (ou en local, puis
  envoyés à la prochaine connexion).
- Le jeu envoie aussi des statistiques **anonymes et minimales** : missions jouées,
  mini-jeux préférés, temps de jeu. Elles aident l'agent à choisir quoi améliorer.

### 8.2 La tâche planifiée (Claude Code, chaque nuit vers 3 h, heure de Paris)
Mission de l'agent, dans l'ordre :
1. Lire les nouveaux avis et statistiques.
2. Choisir **une seule amélioration** par nuit, en priorité :
   a) corriger un bug signalé,
   b) répondre à un avis (ajuster une difficulté, ajouter le type de vêtement demandé…),
   c) sinon, faire avancer le contenu : quelques vêtements ou meubles, 2 ou 3 missions
      secondaires, ou une partie du chapitre suivant.
3. Respecter les règles :
   - privilégier les modifications dans `jeu/data/` (contenu) plutôt que dans le moteur ;
   - ne jamais casser une sauvegarde existante (migration si le format change) ;
   - respecter les principes de la section 3 (pas d'échec, pas de son, ton feel-good) ;
   - lancer les tests : si un test échoue, ne rien publier ;
   - laisser une note dans `jeu/data/journal.json`, affichée dans le jeu comme
     « 📰 Les nouveautés du jour ».
4. Proposer le changement (au début : une pull request à valider le matin) et écrire un résumé de
   la nuit dans `jeu/JOURNAL-AGENT.md`.

## 9. Définition de « terminé » pour chaque phase
- Fonctionne dans Safari sur iPhone et en mode app depuis l'écran d'accueil.
- Fonctionne en mode avion après un premier chargement.
- La progression est conservée après fermeture complète de l'app.
- Aucune erreur dans la console.
- Les tests passent.
- Un résumé en français explique comment tester.

## 10. Questions ouvertes (à trancher avant ou pendant le développement)
- [x] **Nom du jeu et de la ville** : **Nini City**
- [x] **Direction artistique** : poupée mannequin Y2K glam (voir section 5)
- [x] **Agent de nuit** : **validation chaque matin au début**. L'agent prépare ses
      changements sur une branche et ouvre une demande de fusion (pull request) ;
      rien n'est publié sans accord. On passera en publication automatique plus tard.
- [x] **Compte Supabase** : le commanditaire en a déjà un (il faudra juste créer le
      projet et donner l'URL et la clé publique à la phase 7)

## 11. Avancement
- [x] **Phase 0 : Fondations** (v0.1.0) : écran titre animé, nouvelle partie avec prénom,
      sauvegarde automatique sur le téléphone, fonctionnement hors ligne, aide
      d'installation sur l'écran d'accueil, bandeau de mise à jour, 11 tests.
- [x] **Phase 1 : Héroïne, dressing et boutique** (v0.2.x) : héroïne illustrée en
      haute définition, dressing, achat avec les pièces, cadeau du jour (+30 pièces),
      interface glam.
- [x] **Phases 2 à 5 : la ville, les boutiques, les missions et les mini-jeux** (v0.3.0) :
      - ville vue de dessus (9 lieux, déplacement au toucher, lieux verrouillés par grade) ;
      - 3 boutiques et 10 tenues ;
      - missions de style à l'Agence (3 missions du jour + mission de l'histoire) ;
      - carrière en 7 grades ;
      - histoire, chapitre 1 : 8 objectifs, dialogues avec Inès, Madame Colette,
        Victoire et Sacha ;
      - 4 mini-jeux : Memory (café), Rush des soldes (boutique), Shooting photo
        (studio), Atelier de fusion avec commandes et énergie.
- [x] **Phase 6 : l'appartement** (v0.4.0) : pièce sur grille 7 × 7, 18 meubles,
      5 murs et 4 sols, achat, pose, déplacement au doigt, retournement, rangement.
- [x] **Ville en 3D** (v0.5.0), inspirée des exemples montrés par le commanditaire :
      sol en perspective, trottoirs en relief, tours du décor aux fenêtres allumées,
      arbres, lampadaires, voitures qui laissent passer les piétons, plage au sud,
      paillettes, caméra qui plonge sur la ville et suit l'héroïne.
- [x] **Tout en vrais volumes** (v0.6.0), à la demande du commanditaire :
      - les 9 lieux, la fontaine, les palmiers et les bancs sont modélisés en 3D, en code
        (`buildings3d.js`), dans l'esprit des illustrations d'origine ;
      - l'héroïne est une poupée 3D articulée (`character3d.js`) : elle marche vraiment
        (jambes, bras, hanches, cheveux), se tourne dans le sens de la marche, pose la main
        sur la hanche au repos, fait coucou quand on la touche ; elle porte en 3D la tenue
        choisie dans le dressing (champ `look` de chaque tenue) ;
      - Inès, Madame Colette, Victoire et Sacha se promènent en ville ; on les touche pour
        leur dire bonjour (bulle de dialogue) ;
      - la loupe change de point de vue : normal, de près (on suit l'héroïne dans la rue),
        de haut ;
      - un bâtiment devient transparent quand l'héroïne passe derrière ;
      - la finesse d'affichage baisse toute seule si le téléphone peine ;
      - la ville 2D (Phaser) reste en secours si la 3D est indisponible.
- [x] **Personnages 3D plus proches des illustrations** (v0.6.1) :
      silhouettes lisses (formes de révolution), tête au menton fin, grands yeux en amande
      avec eye-liner, lèvres en relief, chevelure en mèches ondulées avec mèches plus claires,
      mains, pieds articulés, reflets (cheveux, satin, lèvres), liseré de lumière,
      clignement des yeux, jupes plissées, robes sirène, trench avec ceinture.
- [x] **v0.7.0** : mises à jour automatiques de l'app (appliquées sur l'écran d'accueil ou quand on
      quitte l'app), atelier sans attente (réserve d'énergie grande et vite rechargée : l'énergie qui
      bloque est le premier reproche fait aux jeux de fusion), et nouveau mini-jeu d'alignement
      « Le grand tri vintage » à la friperie (12 niveaux, objectifs à remplir, difficulté réglée par
      simulation pour rester détendue).
- [x] **v0.8.0** : relations avec les habitants et chapitre 2.
      - Carnet « Mes relations » (menu ☰) : on discute chaque jour avec Inès, Madame Colette,
        Victoire et Sacha en ville (+1 point, une fois par jour et par personne), une mission
        réussie pour quelqu'un compte aussi. Chaque palier débloque un titre, une scène et un
        cadeau. On ne perd jamais de points (`data/friends.json`, `js/systems/friends.js`).
      - Chapitre 2 « La robe disparue » : 11 étapes, fausse piste du sabotage, rivale nuancée,
        secret de Madame Colette, annonce de la réouverture du Palais des Défilés.
      - Nouvel objectif d'histoire `talk` (parler à un habitant, en ville ou dans son lieu) ;
        une étoile s'affiche au-dessus de l'habitant à aller voir.
      - Sauvegarde en version 5 (champ `friends`), migration automatique.
- [x] **v0.9.0** : « Conseil cliente » et nouvelles tenues.
      - Mini-jeu « Conseil cliente » chez Glam & Co, inspiré des jeux de boutique de mode : une
        cliente décrit une occasion (le style est à deviner), parfois une couleur, et son budget ;
        on lui propose une tenue de la réserve. Chaque refus explique pourquoi. Trois clientes
        par séance (`js/systems/clients.js`, réglages dans `minigames.json`).
      - 8 nouvelles tenues (variantes de couleur) : 18 au total, réparties dans les 3 boutiques.
- [x] **v1.0.0** : le Palais des Défilés ouvre (grade Styliste).
      - « Duel de style » contre Victoire : 3 manches, un thème par manche, on choisit une tenue
        de son dressing, le jury note comme pour une mission et la meilleure note l'emporte.
        Les thèmes sont toujours tirés parmi ceux que le dressing permet de réussir
        (`js/systems/duel.js`, thèmes dans `minigames.json`).
      - Chapitre 3 « Le Palais des Défilés » : 8 étapes, de l'épreuve d'écoute en boutique au
        grand soir du défilé ; fin sur l'invitation à la Fashion Week.
- [x] **v1.2.0 : la très grande ville.** Le plan passe de 1120 x 1960 à 3000 x 4420 (environ
      six fois plus étendu), fabriqué par `tools/build-city.py`.
      - 8 quartiers : Centre-ville, Parc des Cerisiers (avec un lac), Quartier des Arts,
        Les Hauteurs, Le Campus, Quartier d'affaires, Les Lilas, La Plage (jetée, ponton).
      - 98 immeubles du décor selon le quartier, alignés au sud de chaque pâté de maisons pour
        ne pas cacher la rue ; 13 monuments à découvrir en s'approchant (grande roue, phare,
        carrousel, musée, cinéma, théâtre…), certains animés ; chaque découverte est récompensée.
      - Trésors : 28 gemmes par jour à ramasser en se promenant (`js/systems/explore.js`).
      - Plan de la ville (bouton en bas à gauche, qui affiche aussi le quartier) : lieux connus,
        « ? » pour les lieux à découvrir, taxi vers un lieu connu en le touchant deux fois.
      - L'héroïne court sur les longs trajets. Sauvegarde en version 6 (champ `explore`).
- [x] **v1.3.0 : déplacement au doigt.** On pose le doigt et on le glisse : l'héroïne avance
      dans cette direction tant qu'on le garde posé (une manette apparaît sous le doigt), court
      si on glisse loin, longe les murs, et entre dans un lieu en passant sur le cercle devant
      sa porte. Le toucher simple (sol, bâtiment, habitant) fonctionne toujours.
- [x] **v1.4.0 : salon de beauté et succès.**
      - Salon Bulle (Quartier des Arts) : coupe, couleur des cheveux, lèvres, fard, yeux, avec
        un aperçu 3D que l'on fait tourner. On essaie librement, on ne paie que ce qui change.
        Choix et prix dans `data/beauty.json`, règles dans `js/systems/beauty.js`.
      - Succès : 27 objectifs à long terme (`data/achievements.json`,
        `js/systems/achievements.js`), débloqués automatiquement avec leur récompense ;
        liste dans le menu « Mes succès ». Sauvegarde en version 7 (`beauty`, `achievements`).
- [x] **v1.5.0 : chapitre 4 « La Fashion Week ».** 12 étapes qui font traverser la grande
      ville (Musée de la Mode, Salon Bulle, Phare au bout de la jetée, trésors à ramasser).
      Trois nouveaux types d'objectif dans `js/systems/story.js` : `reach` (s'approcher d'un
      monument), `beauty` (valider un look au salon), `pickups` (ramasser des trésors, comptés
      depuis le début de l'étape). Le monument visé porte une étoile en ville et sur le plan.
- [x] **v1.6.0 : chapitre 5 « Ma propre marque ».** 12 étapes.
      - La joueuse crée sa marque à l'Agence : nom (nettoyé, 18 caractères), emblème, couleur
        (`data/brand.json`, `js/systems/brand.js`, `js/ui/brand.js`). L'Atelier porte ensuite
        son nom en ville, l'étiquette apparaît dans le profil, et les dialogues l'utilisent
        avec `{brand}`.
      - Nouveaux types d'objectif : `brand` (marque créée) et `found` (nombre de lieux découverts).
      - Une récompense peut offrir des tenues (`reward.outfits`). Deux tenues « signature »
        (`gift` dans `outfits.json`, jamais en boutique) sont offertes à la fin du chapitre.
        Recettes de recoloration dans `tools/recolor-variants.json`.
      - Sauvegarde en version 8 (`brand`).
- [x] **v1.7.0 : l'immobilier, façon mini Sims.**
      - Quatre résidences en ville où l'on entre (`res-lilas`, `res-voiles`, `tour-azur`, `villa` dans
        `tools/build-city.py`, modèles 3D `residence()` dans `buildings3d.js`), 10 logements à acheter.
      - Contenu dans `data/estate.json` (résidences, logements, 12 locataires), règles dans
        `js/systems/estate.js`, écrans dans `js/ui/places/estate.js`, menu ☰ → « Mes biens ».
      - Un logement acheté est livré vide ; on le décore avec l'éditeur de l'appartement
        (`openDeco` accepte maintenant une autre pièce : taille, catalogue, lecture et écriture).
        Chaque meuble posé donne des points de confort, d'où 0 à 3 étoiles.
      - Pour louer : un lit posé et au moins 1 étoile. Trois candidats par jour, chacun avec un
        souhait (un meuble) : souhait comblé = loyer +20 %. Premier loyer versé à la signature,
        puis un loyer par jour réel (accumulé sur 3 jours au plus). À la fin du bail le locataire
        part avec un mot et des paillettes ; le logement et ses meubles restent : rien n'est perdu.
      - 7 nouveaux succès (`estates`, `tenants`, `rent`). Sauvegarde en version 9 (`estate`).
- [x] **v1.7.1 : visage de poupée pour les personnages 3D** (`js/scenes/character3d.js`).
      - Le visage suit les illustrations : menton fin (`HEAD_DOLL`, profil lissé), yeux en amande
        relevés vers la tempe, paupière maquillée, eye-liner ailé et cils (`dollEye`), sourcils fins
        et arqués, petit nez, grande bouche en cœur avec reflet. Les garçons gardent la mâchoire
        large (`HEAD_BOY`) et leurs yeux d'origine.
      - Correction : en ville, le visage se lève vers la caméra (`lookUp`) ; les cheveux longs,
        attachés à la tête, basculaient vers l'avant et recouvraient le buste. Ils restent
        maintenant à la verticale dans le dos.
- [x] **Phase 7 : sauvegarde en ligne** (préparée en v1.1.0, activée en v1.7.2).
      - Fait : `js/systems/cloud.js` (règles), `js/ui/cloud-sync.js` (synchronisation),
        menu ☰ → « Sauvegarde en ligne » (code secret NINI-XXXX-XXXX-XXXX-XXXX à noter),
        écran d'accueil → « Retrouver ma partie avec un code ». Pas de compte ni de mot de passe.
        Entre deux téléphones, on garde la partie dont le dernier vrai changement (`changedAt`)
        est le plus récent ; hors connexion rien ne bloque, l'envoi se fait plus tard.
      - Sécurité (janvier 2027) : `docs/supabase-nini-city.sql` isole chaque partie par RLS
        (sécurité au niveau des lignes). Une requête ne voit que la ligne dont l'empreinte
        correspond au code secret fourni ; sans code, la table paraît vide. Les deux fonctions
        `nini_save` / `nini_load` s'exécutent avec les droits du jeu (`security invoker`) et
        ne contournent donc pas ces règles. Supprimer une ligne est interdit.
      - Sauvegardes locales : « Retrouver ma partie » demande confirmation s'il y a déjà une
        partie sur le téléphone, la met en copie de secours, l'envoie en ligne sous son propre
        code et garde ce code noté (menu ☰ → Sauvegarde en ligne). Retaper son propre code ne
        fait jamais revenir la partie en arrière.
      - Tests : `tools/cloud-local/start.sh` monte une « mini Supabase » locale (PostgreSQL +
        PostgREST, le moteur d'API de Supabase). Avec les variables qu'il affiche, `npm test`
        lance en plus `tests/cloud-live.test.js` (envoi, restauration, isolation par l'API) et
        `tests/cloud-rls.test.js` (règles RLS dans la base) ; `tools/cloud-local/e2e-cloud.cjs`
        rejoue le tout dans le jeu avec trois téléphones simulés. Sans ces variables, ces
        tests sont passés et le reste tourne comme avant.
      - Projet Supabase « Nima » créé (gratuit, région Paris) après mise en pause de l'ancien
        projet `mywishlist`, avec l'accord du commanditaire. `docs/supabase-nini-city.sql` y est
        installé. Vérifié sur le vrai projet : règles RLS dans la base, puis envoi, restauration
        et isolation par l'API avec la clé publique, et accès depuis le site du jeu (CORS).
        L'avis de sécurité de Supabase ne signale rien.
      - Activée en v1.7.2 : `jeu/data/cloud.json` contient l'adresse du projet et sa clé publique
        (« publishable »). Vérifié dans le jeu contre le vrai projet : envoi, code affiché,
        restauration sur un second téléphone, reprise de la partie la plus récente, isolation.
        Pour relancer les tests sur le vrai projet depuis cette machine : `NODE_USE_ENV_PROXY=1`
        devant `node --test tests/cloud-live.test.js`, puis supprimer les lignes de test.
- [ ] **Phase 8 : bouton avis et agent de nuit** : après la phase 7.

Idées pour la suite (non commencées) : chapitre 2 de l'histoire, Palais des Défilés
(lieu déjà sur la carte, verrouillé), habitants qui se promènent en ville, nouvelles
tenues, export / import de la sauvegarde, sons (non voulus pour l'instant).

## 12. Ajouter du contenu (guide rapide, aussi pour l'agent de nuit)

Tout se fait dans `jeu/data/`, sans toucher au moteur. `npm test` vérifie la cohérence.

| Pour ajouter… | Fichier | À savoir |
|---|---|---|
| une tenue | `outfits.json` | champ `look` = son apparence en 3D dans la ville (voir ci-dessous) ; `tags` = styles (`decontracte`, `rock`, `preppy`, `chic`, `classe`, `soiree`), `colors`, `shop` (`boutique`, `friperie`, `luxe`), image 800 × 1200 en WebP préparée avec `tools/prepare-character.py` ou `tools/recolor-outfit.py` |
| une mission | `missions.json` | `styles` (2 points), `okStyles` (1 point), `color` facultative (1 point). Le test vérifie qu'une tenue du jeu permet les 3 étoiles |
| une étape d'histoire | `story.json` | `chapter` = numéro du chapitre (déclaré dans `chapters`) ; une entrée dans `steps` (objectif + récompense) et ses dialogues dans `dialogues`. Types d'objectif : voir `js/systems/story.js` |
| un personnage | `characters.json` | portrait détouré dans `assets/characters/` ; `look` = son apparence 3D ; `lines` = ce qu'il dit quand on le touche en ville |
| une relation avec un habitant | `friends.json` | `home` (lieu où on le trouve), un titre et une scène (dialogue + cadeau) par palier de `levels` |
| un habitant qui se promène | `city.json` | liste `walkers` : `id` du personnage + `route` (points du plan où il va, en boucle) |
| un lieu | `city.json` | son modèle 3D dans `js/scenes/buildings3d.js` (une fonction du même nom que son `id`, ajoutée à `MODELS`) ; sprite dans `assets/city/` pour la ville 2D de secours, position de la porte (`x`, `y`), `minRank`. Pour qu'on puisse y entrer : un module dans `js/ui/places/`, déclaré dans `js/ui/app.js` |
| un quartier, un monument, un immeuble, un arbre… | `tools/build-city.py` | le plan `city.json` est **fabriqué** par ce script : on modifie ses listes puis on le relance (ne pas éditer `city.json` à la main). Un monument a aussi son modèle 3D dans `buildings3d.js` |
| un meuble | `home.json` | `w` × `h` = cases occupées, `size` = largeur de l'image en cases, `flat` pour un tapis |
| un grade | `career.json` | `xp` = étoiles nécessaires |

**Apparence 3D (`look`)** d'une tenue ou d'un personnage :

```json
{
  "top": { "type": "tee | sweater | blouse | bustier | jacket", "color": "#ffffff", "crop": true },
  "coat": "#d9b98f",
  "bottom": { "type": "flare | slim | skirt | gown", "color": "#8fb8e8", "color2": "#8a5a3a" },
  "socks": "#ffffff",
  "shoes": { "type": "sneakers | heels | loafers", "color": "#ffffff" },
  "extras": { "bag": "#1c1420", "clutch": "#e0b354", "headband": "#e0b354", "hoops": "#e0b354",
              "earrings": "#f2c14e", "necklace": "#e0b354", "glasses": "#1c1420" }
}
```

Pour un personnage, on ajoute `skin`, `hair`, `hair2` (mèches), `hairStyle`
(`long`, `bob`, `ponytail`, `beanie`), `eyes`, `lips`, `shadow` (fard), `brows` (sourcils) et `build` (`"m"`
pour une silhouette masculine). `hair2` est facultatif (par défaut : la couleur des cheveux éclaircie) ;
`extras.fringe: false` retire la frange d'un carré. Les tests (`tests/city3d.test.js`) vérifient ces champs.

Après toute modification : augmenter la version (`js/version.js` et `sw.js`), ajouter
les nouveaux fichiers à `PRECACHE` dans `sw.js`, lancer `npm test`.

---

## ▶️ Prompt pour continuer

> Lis `docs/PROMPT-JEU-MODE.md` en entier, puis regarde où en est le dossier `jeu/`
> (section 11). Réalise ensuite : **[décris ici ce que tu veux ajouter]**.
> Règles : contenu dans `jeu/data/`, visuels créés dans Figma (section 5), testable
> sur iPhone, `npm test` qui passe, résumé en français simple à la fin.
