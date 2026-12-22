# Format de niveau (zones)

Une zone = un fichier JSON dans `src/zones/`, déclaré dans `src/zones/index.ts` (ordre de progression).
Le jeu lit et valide chaque fichier au chargement (`parseZone` dans `src/game/zone.ts`). Une erreur donne le fichier et le champ fautif, et fait échouer `npm test` donc la CI.

Conventions : 1 unité = 1 mètre, **Y vers le haut**. Rotations en **radians**, ordre XYZ (comme Three.js). Un vecteur s'écrit `[x, y, z]` ou `{ "x": …, "y": …, "z": … }`.

Les **textes** (noms des secrets, étiquettes, indices du carnet, nom de la région) ne sont **pas** dans les niveaux : ils sont dans `src/text/textes-fr.json` (Narrative Designer), reliés par l'`id` du secret et de la zone.

## Squelette

```json
{
  "format": 1,
  "id": "plancher",
  "name": "Plancher",
  "unlockAt": 0,
  "surface": "wood",
  "killY": -10,
  "spawns": { "default": [0, 0.5, 0], "depuis-malle": [-6, 0.5, -2] },
  "blocks": [],
  "secrets": [],
  "decors": [],
  "props": [],
  "portals": [],
  "switches": [],
  "nooks": [],
  "meches": []
}
```

| Champ | Obligatoire | Rôle |
|---|---|---|
| `format` | oui | Toujours `1`. |
| `id` | oui | Minuscules, chiffres, tirets. Sert aussi de clé pour l'art, le son et les textes. |
| `name` | oui | Nom de secours (le nom affiché vient des textes). |
| `draft` | non (false) | Zone provisoire : le contrôle des niveaux ne donne que des avertissements. À retirer quand la zone est terminée. |
| `unlockAt` | non (0) | Nombre total de secrets trouvés (toutes zones) qui réveille la zone. |
| `surface` | non (`wood`) | Matière par défaut des blocs. |
| `palette`, `music` | non (= `id`) | Clés pour l'art et le son, si une zone doit en partager une autre. |
| `killY` | non (-10) | Sous cette hauteur, Bouli est tombé et revient au dernier point sûr. |
| `spawns` | oui | Points d'apparition (position du centre de Bouli, rayon 0,5). `default` est obligatoire. |

Matières (`surface`) : `wood`, `felt`, `cardboard`, `paper`, `wool`, `fabric`, `wicker`, `clay`, `metal`.

## `blocks` : tout ce qui a une collision

Trois formes, au choix (`shape`, par défaut `box`) :

```json
{ "shape": "flat", "x": [-9, 10], "z": [-5, 5], "top": 0 }
{ "shape": "flat", "x": [18, 21], "z": [-5, 5], "top": 4, "bottom": 0 }
{ "shape": "ramp", "from": [10, 0, 0], "to": [18, 4, 0], "width": 10 }
{ "shape": "box", "center": [0, 1, 0], "size": [2, 2, 2], "rotation": [0, 0.5, 0] }
```

- `flat` : plateau aligné sur les axes ; `bottom` vaut `top - 1` par défaut.
- `ramp` : pente dont la ligne du milieu du dessus va de `from` à `to`, dans n'importe quelle direction horizontale ; `thickness` vaut 1 par défaut.
- `box` : pavé libre (`center`, `size` complète, `rotation`).

Options communes : `kind` (`ground` par défaut, ou `bounce` = rebond), `surface`, `model` (clé d'art qui dessine le bloc à la place du pavé), `visible: false` (collision invisible, par exemple sous un prop), `requires` (id d'interrupteur : le bloc n'existe qu'une fois l'interrupteur activé, pour un pont ou un passage), `hiddenWhen` (id d'interrupteur : le bloc disparaît, collision et rendu, une fois l'interrupteur activé ; voir « Objet fermé / ouvert » plus bas).

## `secrets`

```json
{ "id": "plancher-01", "type": "hidden", "position": [80, 0.6, -1], "nook": 1 }
{ "id": "bureau-07", "type": "trigger", "position": [3, 0.6, 2], "nook": 2, "requires": "plaque-encrier" }
```

- `id` : unique dans **tout le jeu**, identique à celui des textes (`plancher-01` … `etabli-15`).
- `type` : `hidden`, `momentum`, `bounce`, `trigger`, `combo`.
- `position` : centre du secret ; il est trouvé quand Bouli le touche (rayon 0,35 + 0,5).
- `nook` : numéro du recoin (voir `nooks`).
- `requires` : interrupteur à activer avant que le secret apparaisse.

## `decors` : cachettes sans collision

```json
{ "center": [80, 1, -0.5], "size": [3, 2, 3], "model": "buisson" }
```

`center`/`size` décrivent la boîte de la cachette ; un `model` y est posé par son bas (bas de la boîte = `center.y - size.y / 2`). Bouli passe au travers. Par défaut c'est une cachette (`hideout: true`) : un indice turquoise est posé dessus, et elle **reste opaque** quand elle cache Bouli (la silhouette de Bouli s'affiche à travers), pour ne pas révéler le secret. `hideout: false` pour un décor traversable qui ne cache rien.

## `props` : objets purement visuels

```json
{ "model": "tabouret", "position": [4, 0, -3], "rotation": [0, 0.3, 0], "scale": 1 }
```

`model` est une clé de `src/art/models.ts`. Origine au centre, bas à y = 0. Un prop qui passe devant Bouli devient transparent ; s'il cache un secret, mettre `"hideout": true` : il reste alors opaque et la silhouette de Bouli s'affiche à travers (règle du Game Director). Pas de collision : ajouter un `block` (souvent `visible: false`) si le joueur doit pouvoir s'y cogner. Une clé inconnue s'affiche en cube gris avec un avertissement dans la console.

## `portals` : passages entre zones

```json
{ "to": "malle", "spawn": "depuis-plancher", "center": [-6, 1, -4.2], "size": [1.6, 2, 1.2], "model": "porte-malle" }
```

Entrer dans la boîte `center`/`size` fait passer dans la zone `to`, au point `spawn` de celle-ci, **si elle est réveillée**. Sinon le joueur voit « … dort encore ». Ne pas poser un point d'arrivée dans une boîte de portail.

## `switches` : déclencheurs

```json
{ "id": "plaque-encrier", "kind": "plate", "position": [10, 0.15, 0], "size": [1, 0.3, 1] }
{ "id": "levier-tiroir", "kind": "lever", "position": [2, 0.5, 4], "pushDir": { "x": 1, "z": 0 } }
```

`kind` : `plate` (Bouli posé dessus), `button` (simple contact), `lever` (poussé assez vite dans `pushDir`). Un interrupteur activé le reste et est sauvegardé. Règles : `src/game/switches.ts`.

### Objet fermé / ouvert (`requires` et `hiddenWhen`)

`blocks`, `decors` et `props` acceptent tous deux options liées à un interrupteur :

- `requires: "<id>"` : affiché seulement une fois l'interrupteur activé ;
- `hiddenWhen: "<id>"` : affiché jusqu'à ce que l'interrupteur soit activé, puis caché.

Sur un bloc, la collision suit l'affichage. Un objet caché ne passe plus devant Bouli pour la caméra. Pour un tiroir qui s'ouvre, on pose les deux versions au même endroit :

```json
{ "model": "tiroir-ferme",  "position": [4, 0, 2], "hiddenWhen": "levier-tiroir" }
{ "model": "tiroir-ouvert", "position": [4, 0, 2], "requires": "levier-tiroir" }
```

Les ids sont vérifiés par `npm test` ; mettre le même interrupteur dans `requires` et `hiddenWhen` est refusé (l'objet ne serait jamais visible).

## `nooks` et `meches`

```json
"nooks": [{ "id": 1, "center": [0, 0, 0], "radius": 12 }],
"meches": [{ "nook": 1, "position": [3, 0, -2], "rotation": [0, 1.2, 0] }]
```

Un recoin sert au réveil des couleurs et regroupe ses secrets. Si `nooks` est rempli, chaque `nook` des secrets et des Monsieur Mèche doit y exister.

## Contrôle automatique des niveaux

`npm run check:levels` vérifie chaque zone (`npm run check:structure` : tout sauf le hasard ; `npm run check:hasard` : le hasard seul ; `npm test` fait tout sauf le hasard). En CI, le hasard tourne dans un job à part (« hasard »), en parallèle du job « check », et il est bloquant comme lui :

- nombre de secrets de la structure validée : Plancher 6, Malle, Jouets, Bureau et Établi 15 (66 au total) ;
- pour une région de 15 : 3 recoins (`nooks`) de 5 secrets ;
- identifiants `<zone>-01` … ; seuils `unlockAt` atteignables avec les secrets des zones ouvertes avant ; fin douce (45) atteignable ;
- physique (vraie physique Rapier) : chaque point d'arrivée pose Bouli sur un sol, hors des portails ; aucun secret enfoui dans un bloc ; il reste de la place pour que Bouli touche chaque secret ; avertissement si un secret n'a aucun sol dessous.

- hasard (critère du Game Director) : depuis **chaque** point d'arrivée, aucun secret ne doit être touché dans plus de **15 %** de parcours aléatoires (c'est le pire point d'arrivée qui compte, pas la moyenne). 50 parcours de 90 s depuis chaque arrivée, seedés (graine 7) donc reproductibles, avec la vraie physique et les interrupteurs. Le rapport donne, pour chaque secret, le taux depuis chaque arrivée. Entre 10 % et 15 %, avertissement « proche du seuil » (jamais bloquant) : sur 50 parcours, un taux de 15 % varie d'environ ± 5 points, donc vérifier ces secrets en local avec plus de parcours : `HASARD_RUNS=150 npm run check:hasard` (150 parcours par arrivée). Code : `src/world/randomRuns.ts`, un fichier par zone dans `src/zones/hasard/` (calculés en parallèle ; le coût grandit avec le nombre d'arrivées, donc une zone à beaucoup d'arrivées se répartit sur plusieurs fichiers `<zone>-1.test.ts` … `<zone>-N.test.ts` avec `randomRunSuite(zone, k, N)`, comme le Plancher, sans changer les mesures). Pas lancé par `npm test`.

Zone `"draft": true` : avertissements seulement (annotations jaunes sur la PR). Sans `draft` : erreurs, la CI échoue.
Ces contrôles n'essaient pas de jouer le chemin jusqu'au secret : pour ça, écrire un test de parcours comme `src/world/ZoneWorld.test.ts`.
Les comptes attendus sont dans `src/game/levelCheck.ts` (`EXPECTED_SECRETS`).

## Visualiseur de zone

```
npm run dev
http://localhost:5173/viewer.html?zone=malle
```

En ligne : https://mazklaus.github.io/rouler-trouver/viewer.html

Caméra libre (clic gauche tourner, clic droit déplacer, molette zoom, F tout cadrer). Affiche les secrets avec leur id, type et recoin et leur rayon de contact, les recoins, les points d'arrivée, les portails, les interrupteurs, les collisions invisibles et les blocs conditionnels, et le résultat du contrôle pour la zone. Options : interrupteurs activés, zone endormie. La page se recharge à chaque sauvegarde du JSON.

## Tester une zone

```
npm run dev
http://localhost:5173/?zone=malle            démarre dans la Malle, même endormie
http://localhost:5173/?zone=malle&spawn=depuis-plancher
http://localhost:5173/?reset                 nouvelle partie
http://localhost:5173/?zone=plancher&fin     rejoue la séquence de fin (sans toucher à la sauvegarde)
http://localhost:5173/?chrono                temps de chaque secret et de chaque zone dans la console (carnet exclu)
```

## Fin douce : `trapdoor` (Plancher)

Décision du Game Director (2026-12-22) : il n'y a pas de zone « Trappe ». La fin se joue sur place, dans le Plancher.

```json
"trapdoor": { "position": [3, 0, -8], "edge": [3, 0.5, -6.2], "spawn": "vers-trappe" }
```

- `position` / `rotation` : le modèle `trappe-fin` (DA, `src/art/fin.ts`), posé par son bas.
- `edge` : le bord de la lumière, où Bouli roule pendant la séquence.
- `spawn` : le point d'arrivée utilisé si la fin se déclenche dans une autre région, ou si Bouli est à plus de 3,5 m du bord.

Au 45e secret (`ENDING_AT`), la lampe la plus proche éclaire la trappe, la trappe s'entrouvre, Bouli roule au bord de la lumière puis tourne sur lui-même, et le joueur reprend la main (`src/game/ending.ts`). Il n'y a aucun texte pendant la séquence. Avant la fin, rouler sur la trappe affiche son étiquette (`trapdoor:near`). Après la fin, le carnet gagne une page « La trappe ».

## Pour le code : les accroches

- **Bus d'évènements** (`src/game/events.ts`, créé dans `src/main.ts`) : `zone:enter`, `zone:unlocked`, `portal:locked`, `secret:found`, `secret:nearest` (chaque image), `switch:pressed`, `ball:jump`, `ball:bounce`, `ball:land` (avec `impact`), `ball:respawn`, `ball:roll` (vitesse et matière, chaque image), `notebook:toggle`, `ending` (seuil de la fin douce), `trapdoor:near` (Bouli sur la trappe fermée). Son et UI s'y abonnent sans toucher à la scène.
- **Progression** (`src/game/progress.ts`) : secrets trouvés, interrupteurs, zone courante, réveil par zone (`wake`), sauvegarde dans `localStorage`.
- **Art** (`src/art/models.ts`) : registre `MODELS` ; `applyWake(w, zone)` est appelé pour la région chargée (`'current'`) et pour les autres zones (1 si ouverte, 0 sinon).
- **Rendu d'une zone** : `src/scenes/ZoneView.ts` (expose `meches` et `occluders`) ; **physique** : `src/world/ZoneWorld.ts` ; **scène** : `src/scenes/GameScene.ts`.
