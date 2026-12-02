# Ma salle, avatar et coffres

Demandé par Tim le 02/12/2026. Chaque joueur a une **salle** : une pièce de profil dans un décor
musical, où il expose ses cartes du mode en ligne. Ses amis la visitent depuis son profil et
peuvent laisser un « j'aime ». Ordre de réalisation : 1) Ma salle, 2) avatar, 3) coffres,
4) meubles et contenu VIP.

Sommaire : 1. Choix techniques · 2. Ma salle · 3. Avatar · 4. Coffres · 5. Meubles et contenu
VIP · 6. Ajouter un habit · 7. Ajouter un décor · 8. Ajouter un meuble · 9. Valeurs par défaut.

## 1. Choix techniques et budget de fluidité

Contrainte de Tim : « 3D très légère, rien de laggy ni de lourd, surtout sur téléphone ».

**Rendu 2,5D en CSS pur, sans bibliothèque 3D.** La salle est une scène 16:9 dessinée en CSS
(mur, sol en perspective, objets du décor), avec les pochettes posées en positions absolues.
three.js aurait coûté plus de 150 Ko compressés, un canvas WebGL qui chauffe les téléphones et
des modèles 3D à fabriquer : écarté. Le relief vient d'une seule transformation fixe (le sol
incliné), d'ombres et de dégradés.

| Règle | Valeur | Mesuré (02/12/2026) |
| --- | --- | --- |
| Poids de la page Ma salle (chargée seulement à l'ouverture) | 30 Ko compressés au plus | **9,5 Ko** (JS 6,4 Ko + CSS 3,1 Ko) |
| Images à télécharger pour un décor | aucune (CSS) ; image facultative de Tim : WebP 120 Ko max | 0 |
| Animations continues par scène | 15 au plus, `transform` et `opacity` seulement | 11 (7 dans le Salon VIP meublé) |
| Éléments dans la scène | 150 au plus | 34 (66 avec 2 meubles et une enseigne) |
| Fluidité sur téléphone lent (Pixel 5 simulé, processeur ralenti 6 fois) | 60 images/s, aucune image de plus de 50 ms | **60 images/s**, pire image 17 ms |
| Temps d'affichage de la salle (même téléphone ralenti) | moins de 1 s | 0,42 s |

Garde-fous dans le code (`apps/web/src/components/lounge/LoungeScene.tsx`, `apps/web/src/lounge.css`) :

- toutes les animations se mettent **en pause** quand la scène sort de l'écran ou que l'onglet
  est caché (`data-paused`), et sont **coupées** avec le réglage « réduire les animations » du
  téléphone ;
- les vignettes de la boutique et du choix de décor sont **figées** (aucune animation) ;
- les pochettes sont chargées en 300 px, paresseusement (`loading="lazy"`) ;
- sur téléphone, la salle garde une largeur de 640 px et se parcourt du doigt (sinon les
  pochettes seraient trop petites) ; elle s'ouvre centrée ;
- le son d'ambiance ne démarre qu'au toucher (règle des navigateurs), en boucle à 40 % du
  volume, et se coupe quand on quitte la page ou l'onglet.

Étape 4 (Salon VIP, piano, jukebox et néon, même téléphone ralenti) : **60 images/s**, pire
image 17 ms, salle affichée en 0,49 s ; page Ma salle 9,5 Ko compressés (JS 5,8 + CSS 3,9).

Mesure refaite à chaque étape (script Playwright : profil Pixel 5, ralentissement 6x, images
par seconde sur 5 s, temps du fil principal, nombre d'animations actives).

## 2. Ma salle (étape 1, 02/12/2026)

- **Page** `/salle` (bouton « Ma salle » dans Mon compte). Visite d'un ami : bouton
  « Visiter sa salle » sur son profil (`/amis/:id/salle`), réservée aux amis (vérifié par le serveur).
- **Décors** : Boîte de nuit (offerte à tous) et Disquaire (en boutique). Un décor s'achète en
  Disques dorés ou de diamant, depuis la boutique (catégorie « Décors ») ou directement depuis
  « Changer de décor ».
- **Cartes au mur** : 6 emplacements par décor (affiches scotchées, cadres, pochettes de vinyle
  avec le disque qui dépasse), **+2 emplacements VIP**. Seules ses propres cartes ; une carte une
  seule fois. Changer de décor garde les cartes (mêmes emplacements a à h dans tous les décors).
- **Rareté visible** : halo de la couleur de rareté dès Tube ; reflet qui passe pour Classique ;
  reflet plus rapide et lueur qui respire pour Légende.
- **J'aime** : un par ami et par salle, retirable. Le propriétaire voit le total.
- **Son d'ambiance** : une de ses cartes (comme la musique de victoire), jouée en boucle quand
  le visiteur touche « Mettre l'ambiance ». Le son passe par le serveur, qui vérifie que la
  carte appartient bien au propriétaire de la salle.
- **Toujours revérifié à la lecture** : décor possédé, cartes possédées, statut VIP. Un VIP
  expiré garde ses cartes en base mais les emplacements VIP sont masqués ; s'il redevient VIP,
  il les retrouve.

Données (migration 0016) : `user_lounges` (décor, cartes posées en JSON, son d'ambiance) et
`lounge_likes` (un j'aime par couple propriétaire / visiteur). Routes : `GET/PUT /api/lounge`,
`GET /api/friends/:id/lounge`, `POST/DELETE /api/friends/:id/lounge/like`.

## 3. Avatar en couches (étape 2, 02/12/2026)

- **Page** `/avatar` (bouton « Mon avatar » dans Mon compte ; toucher l'avatar dans Ma salle).
- **7 couches** : peau, visage, coiffure (+ 12 couleurs au choix, gratuites), tenue, bijoux,
  lunettes, casque et chapeau. Les trois dernières peuvent rester vides.
- **Aperçu immédiat** : on peut essayer une pièce qu'on n'a pas ; il faut l'acheter pour
  enregistrer (bouton prix sous la pièce, ou boutique, catégorie « Avatar »).
- **Photo ou avatar** : le joueur choisit ce que voient les autres (en ligne, amis, salle
  d'attente, podium, parties entre amis). **Sans photo, l'avatar la remplace toujours** : la
  photo n'est plus obligatoire pour jouer entre amis. Un invité sans compte et sans photo reçoit
  un avatar tiré au hasard (toujours le même pour lui dans la ROOM).
- **Dans Ma salle**, l'avatar est debout au premier plan.
- **Légèreté** : l'avatar est un dessin SVG généré par le code (2 à 4 Ko), sans animation. Son
  image a une adresse qui décrit les pièces (`/api/avatar/<code>.svg`) : le navigateur la garde
  en cache un an et ne la retélécharge jamais. Les pièces exclusives VIP (étape 4) disparaissent de
  l'affichage quand le statut expire.

Données (migration 0017) : `user_profiles.avatar` (pièces choisies), `user_profiles.picture`
(`photo` ou `avatar`), `players.avatar_code` (avatar du compte copié à l'entrée dans une ROOM).

## 4. Coffres (étape 3, 02/12/2026)

- **Gagner un coffre** : remporter une partie en ligne à plusieurs (1er du classement). Seul dans
  une partie en ligne : **2 % de chances**. Dans les deux cas, il faut au moins une bonne
  réponse. Un seul coffre par partie et par joueur (vérifié en base).
- **Jamais vendus** : ni en Disques, ni en argent réel (public 15 ans et plus).
- **Ouvrir** : page `/coffres` (bouton « Mes coffres » dans Mon compte, avec le nombre en
  attente ; encart « Coffre gagné ! » sur l'écran de fin de partie). On touche le coffre : il
  tremble pendant que le serveur tire le contenu, le couvercle s'ouvre, la lumière et les
  étincelles jaillissent, puis le butin arrive un par un.
- **Contenu** (tiré par le serveur à l'ouverture, jamais par le téléphone) :
  - toujours **60 à 150 Disques dorés** ;
  - **70 %** : un cosmétique que le joueur n'a pas encore (décor, pièce d'avatar, titre, effet,
    bannière, contour, podium, emote), Commun 45 %, Rare 32 %, Épique 16 %, Légendaire 6 %,
    Mythique 1 % ; jamais une exclusivité VIP, un cadeau de départ, un cosmétique caché ou une
    récompense de succès. Tout possédé : 300 Disques dorés à la place. Sinon (**30 %**) : **3 à 8
    Disques de diamant** ;
  - **25 %** : une carte du mode en ligne en plus (mêmes chances qu'en partie ; doublon = Disques
    dorés comme d'habitude).
  - Un VIP reçoit x2 en or et x1,5 en diamant, comme pour tous ses gains.
- **Pièces « coffre seulement »** (`chest: true`) : Club coucher de soleil (décor), Sweat néon,
  Perfecto doré, Casque en or. Dans la boutique, elles affichent « Coffres ».
- **Sûreté** : l'ouverture réserve la ligne d'un seul coup (toucher deux fois n'ouvre qu'une
  fois), le contenu est gardé pour l'historique (10 derniers coffres affichés).
- **Légèreté** : coffre en SVG (2 Ko), animation CSS (transform et opacity seulement, 13
  éléments animés, rien quand l'onglet est caché, coupée avec « réduire les animations »),
  page chargée à la demande (4 Ko compressés + la boutique déjà en cache). Mesure sur Pixel 5
  ralenti 6 fois pendant toute l'ouverture : 56 images/s en moyenne, 2 images au-dessus de
  50 ms (au moment où le butin s'affiche).

Valeurs dans `packages/shared/src/chests/index.ts` (`CHEST_RULES`), une ligne par réglage.
Données (migration 0018) : `user_chests` (source, partie, date, ouverture, contenu). Routes :
`GET /api/account/chests`, `POST /api/account/chests/:id/open`.

## 5. Meubles et contenu VIP (étape 4, 02/12/2026)

- **3 places par salle**, dans tous les décors : **au sol à gauche**, **au sol à droite** (de
  part et d'autre de l'avatar) et **l'enseigne au mur** (un néon qui remplace celle du décor).
  Bouton « Meubles » dans Ma salle : poser ce qu'on a, acheter le reste d'un geste.
- **Meubles** : Plante verte (offerte), Platines vinyles, Guitare électrique (Rare), Synthétiseur,
  Jukebox (Épique), Ampli vintage (coffres seulement). **Enseignes** : Néon cœur (Commun), Néon
  note, Néon éclair (Rare), Néon ON AIR (Épique). Prix au barème habituel ; aussi dans les coffres.
- **Exclusivités VIP** : décor **Salon VIP** (velours, lustre, scène et cordon doré), **Piano à
  queue doré**, **Jukebox diamant**, **Néon diamant VIP**, et pour l'avatar **Costume diamant**,
  **Combinaison glacier**, **Couronne diamant**, **Chaîne diamant**. Plus les **2 cadres de
  cartes VIP** (étape 1). Comme le reste, elles disparaissent de l'affichage quand le statut
  expire et reviennent s'il est renouvelé.
- **Revérifié à la lecture** : meuble possédé et à la bonne place, sinon la place reste vide. Le
  même meuble ne peut pas être posé des deux côtés.
- **Légèreté** : chaque meuble est un petit dessin SVG (moins de 1 Ko) ; seuls le jukebox
  (lumières) et l'enseigne (grésillement) s'animent, en opacité.

Données (migration 0019) : `user_lounges.furniture` (`{ left, right, sign }`). La route
`PUT /api/lounge` accepte `furniture: { left?, right?, sign? }` (null pour vider).

## 6. Ajouter un habit (ou toute pièce d'avatar)

### Même dessin, autres couleurs (une ligne, aucun code)

Dans `packages/shared/src/avatar/catalog.ts`, liste `AVATAR_ITEMS` :

```ts
item('outfit', { key: 'hoodie_pink', label: 'Sweat rose', rarity: 'rare', preset: 'hoodie', colors: ['#ec4899', '#1f2937', '#ffffff'], description: 'Sweat à capuche rose' }),
```

- 1er argument : la couche (`body`, `face`, `hair`, `outfit`, `jewelry`, `glasses`, `headwear`).
- `preset` : le dessin, parmi ceux de la couche (`AVATAR_PRESETS`) : par exemple pour les tenues
  `tee`, `hoodie`, `band_tee`, `jacket`, `tracksuit`, `dress`, `suit`, `sequin`.
- `colors` : tenues = haut, bas, détail ; lunettes et casques = couleur principale, accent ;
  bijoux = métal (+ disque pour le médaillon) ; peau = teinte.
- `starter: true` : offert à tous ; `vip: true` : exclusivité VIP ; `chest: true` : seulement
  dans les coffres.
- **Ne jamais changer une clé une fois en ligne.**

### Nouveau dessin

Le dessin est du SVG dans `packages/shared/src/avatar/render.ts` (une fonction par couche, cadre
de 200 × 300 : tête centrée en 100, 86, épaules vers y = 150, pieds vers y = 285). Si tu dessines
une pièce toi-même (Figma, Inkscape…), exporte-la **en SVG simple** (formes pleines, sans
image intégrée, sans texte), dans ce même cadre de 200 × 300, et je l'intègre : elle restera
aussi légère.

Les tests vérifient chaque pièce : clé unique, dessin connu, couleurs valides, SVG sans script ni
lien, moins de 6 Ko.

## 7. Ajouter un décor

### Même dessin, autres couleurs (une ligne, aucun code)

Dans `packages/shared/src/lounge/decors.ts`, liste `DECORS` :

```ts
decor({ key: 'club_rouge', label: 'Club rouge', rarity: 'epic', preset: 'club', colors: ['#1a0505', '#ef4444', '#f59e0b', '#2a0a0a'], description: 'Ambiance feutrée et néons rouges' }),
```

- `key` : identifiant unique (minuscules, chiffres, `_`). **Ne jamais le changer une fois en
  ligne.**
- `preset` : le dessin (`club` ou `vinyl_shop`).
- `colors` : 4 couleurs dans l'ordre **mur, accent 1, accent 2, sol**.
- `rarity` fixe le prix par défaut (comme les autres cosmétiques) ; `price` pour un prix
  particulier ; `vip: true` pour une exclusivité VIP ; `chest: true` pour un décor à
  trouver seulement dans les coffres.

### Nouveau dessin (studio, loft, salle de concert, karaoké…)

Il faut un peu de code, ou un dessin de Tim :

1. ajouter le nom du dessin dans `DECOR_PRESETS` et ses emplacements dans `DECOR_LAYOUTS`
   (positions en % de la scène, les mêmes identifiants a à h, g et h réservés aux VIP) ;
2. dessiner le décor dans `apps/web/src/lounge.css` (classes `.lg-<preset>`) et ses objets dans
   `Ornaments` (`LoungeScene.tsx`).

**Si tu dessines toi-même le fond** : une image **1600 × 900 px** (16:9), **WebP, 120 Ko au
plus**, sans les cartes (elles sont posées par le jeu), avec des murs dégagés aux endroits des
cadres. Le sol commence à 74 % de la hauteur. Dépose-la dans
`apps/web/public/cosmetics/decors/` et dis-moi où tu veux les 8 cadres : je fais le reste.

Les tests (`pnpm test`) vérifient chaque décor : 4 couleurs, emplacements dans le mur, mêmes
identifiants partout, emplacements VIP g et h.

## 8. Ajouter un meuble ou une enseigne

### Même dessin, autres couleurs (une ligne, aucun code)

Dans `packages/shared/src/lounge/furniture.ts`, liste `FURNITURE` :

```ts
floor({ key: 'jukebox_rose', label: 'Jukebox rose', rarity: 'epic', preset: 'jukebox', colors: ['#9d174d', '#f9a8d4'], description: 'Le jukebox en rose bonbon' }),
sign({ key: 'neon_live', label: 'Néon LIVE', rarity: 'rare', preset: 'text', text: 'LIVE', colors: ['#22c55e', '#ffffff'], description: 'En direct' }),
```

- `floor(...)` : meuble au sol (places gauche et droite) ; `sign(...)` : enseigne au mur.
- `preset` : le dessin. Au sol : `plant`, `turntables`, `guitar`, `synth`, `jukebox`, `amp`,
  `piano`. Enseignes : `heart`, `note`, `bolt`, `diamond`, `text` (avec `text: 'MOT'`, 12
  caractères au plus).
- `colors` : 2 couleurs, **principale puis accent** (pour un néon : couleur du tube, puis cœur
  lumineux).
- `starter: true` offert à tous, `vip: true` (+ `forSale: false`) exclusivité VIP, `chest: true`
  seulement dans les coffres. **Ne jamais changer une clé une fois en ligne.**

### Nouveau dessin

Une fonction SVG de plus dans `apps/web/src/components/lounge/Furniture.tsx` (cadre de 160 de
haut, largeur au choix dans `FLOOR_WIDTH`), puis le nom dans `FURNITURE_PRESETS`. Si tu
dessines toi-même un meuble, exporte-le **en SVG simple** (formes pleines, sans image ni texte),
160 px de haut, posé sur le bas du cadre : je l'intègre.

Les tests vérifient chaque meuble : dessin connu pour sa place, 2 couleurs valides, texte pour
une enseigne `text`.

## 9. Valeurs par défaut (PROPOSITION, à valider par Tim)

- Disquaire : rareté Rare, **400 Disques dorés** (barème habituel).
- 6 emplacements de cartes pour tous, **+2 pour les VIP**.
- Un j'aime par ami, retirable ; pas de notification quand on reçoit un j'aime.
- Seuls les amis visitent une salle (pas de visite publique).
- Avatar : 6 teintes, 3 visages, 4 coiffures, 2 tenues offerts ; le reste au barème habituel
  (question 42).
- Coffres : gagnant d'une partie à plusieurs, 2 % en solo, contenu ci-dessus (question 43).
- Meubles : Plante offerte, le reste au barème habituel ; 3 places (2 au sol, 1 enseigne) ;
  contenu VIP ci-dessus (question 44).
