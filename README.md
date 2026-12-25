# Crispy Winner

Prototype original de football automobile 3D jouable dans le navigateur, inspiré de Rocket League. Le projet utilise Three.js, TypeScript et Vite, avec une arène et des modèles générés procéduralement.

## Rendu et fluidité

- Géométrie statique regroupée, pads instanciés et ombres 1024p pour réduire les draw calls.
- Physique 120 Hz et cible 120 FPS sur écran compatible ; la fréquence réelle dépend de la dalle et du GPU.
- Résolution adaptative sur GPU et mode performance automatique pour les rendus logiciels.
- Stadium néon blue/orange, tribunes, écrans avec score en direct, pads de boost, traînée du ballon et particules de but.

## Aperçu du gameplay

![Partie automatisée avec conduite, nitro et but](docs/gameplay.gif)

[Voir la vidéo MP4](docs/gameplay.mp4) · [Capture d’écran du but](docs/gameplay.png)

## Lancer le jeu

```bash
npm install
npm run dev
```

Ouvrir l’adresse locale affichée par Vite. Le serveur de développement écoute uniquement sur `127.0.0.1`.

## Contrôles

| Action | Clavier | Tactile |
| --- | --- | --- |
| Accélérer | `W`, `Z` ou flèche haut | `GAZ` |
| Freiner / reculer | `S` ou flèche bas | `FREIN` |
| Diriger | `A`/`Q`, `D` ou flèches | `←` / `→` |
| Sauter | `Espace` | `SAUT` |
| Nitro | `Shift` | `NITRO` |
| Pause | `Échap` ou `P` | Bouton `Ⅱ` |

## Règles

- Le match dure deux minutes.
- Le joueur bleu défend le but cyan et attaque le but orange.
- L’adversaire est contrôlé par une IA qui poursuit le ballon et utilise le nitro.
- Les pads jaunes rechargent le nitro avant de réapparaître quelques secondes plus tard.
- Après chaque but, les voitures et le ballon sont réinitialisés.
- Le meilleur score remporte le match ; une égalité est possible.

## Vérifications

```bash
npm test
npm run build
```

Les tests couvrent l’accélération, la direction, le saut, le nitro, les pads de boost, les rebonds, les collisions, la détection des buts, l’IA et le chrono.

## Structure

- `src/game/physics.ts` : physique arcade déterministe et collisions.
- `src/game/Game.ts` : boucle de jeu, état du match, entrées et caméra.
- `src/game/views.ts` : arène, voitures, ballon, éclairage et effets 3D.
- `src/game/effects.ts` : traînée du ballon et particules de but.
- `src/main.ts` : interface, écrans et commandes tactiles.
- `src/game/physics.test.ts` : tests unitaires.
