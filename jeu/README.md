# 👗 Nini City

Le jeu de mode de Nima : une app web à installer sur l'écran d'accueil de l'iPhone.
Le cahier des charges complet est dans [`docs/PROMPT-JEU-MODE.md`](../docs/PROMPT-JEU-MODE.md).

## 📱 Jouer sur iPhone

1. Ouvre l'adresse du jeu dans **Safari** : `…/jeu/` (le site + `/jeu/`).
2. Touche **Partager** ⬆︎ puis **« Sur l'écran d'accueil »**.
3. Lance **Nini City** depuis son icône : plein écran, marche sans connexion.

## 🧪 Lancer les tests

```bash
cd jeu
npm test
```

Aucune installation nécessaire (Node.js 20 ou plus suffit).

## 🗂️ Organisation

```
index.html            → la page du jeu
sw.js                 → fonctionnement hors ligne (liste des fichiers à garder)
manifest.webmanifest  → nom et icône de l'app
css/game.css          → le style (couleurs et polices dans :root)
js/main.js            → démarrage
js/game.js            → chef d'orchestre (contenu, récompenses, grades, histoire)
js/scenes/            → la ville en 3D (Three.js) : City3D.js (scène), buildings3d.js (lieux), character3d.js (personnages), kit3d.js (outils) ;
                        TitleScene et CityScene (Phaser) : écran titre et ville 2D de secours
js/ui/                → interface (app.js, dialogues, popups)
js/ui/places/         → un module par lieu de la ville
js/ui/games/          → mini-jeux
js/systems/           → règles du jeu et sauvegarde (sans affichage, testées)
data/                 → ⭐ tout le contenu : tenues, ville, missions, histoire, meubles…
assets/               → images (tenues, ville, personnages, meubles)
vendor/               → Three.js 0.160 et Phaser 3.90.0 (copies locales pour le hors ligne)
tests/                → tests automatiques
```

Pour ajouter une tenue, une mission, un meuble ou une étape d'histoire : voir la
section 12 de [`docs/PROMPT-JEU-MODE.md`](../docs/PROMPT-JEU-MODE.md).

Deux fichiers ne servent plus et peuvent être supprimés : `js/ui/screens.js` et
`js/systems/content.js` (ancienne interface de la version 0.2).

## ⚠️ Règles pour toute modification

1. **Augmenter la version** dans `js/version.js` **et** `sw.js` (identiques).
   Sans ça, les iPhone gardent l'ancienne version en mémoire.
2. **Tout nouveau fichier** doit être ajouté à la liste `PRECACHE` de `sw.js`.
3. **Ne jamais casser une sauvegarde** : si le format change, ajouter une migration
   dans `js/systems/save-format.js`.
4. `npm test` doit passer (il vérifie les points 1 et 2).
