# Avatar illustré (refonte du 03/12/2026)

Demande de Tim (03/12/2026) : refaire toutes les pièces de l'avatar avec Higgsfield, dans le style
de ses images d'inspiration (personnage anime streetwear, vert, orange, pastels), avec beaucoup de
pièces qui vont ensemble, visibles sur PC et téléphone et stockées sur nos serveurs.

Les prix, raretés, pièces offertes, pièces de coffre et exclusivités VIP ci-dessous sont des
**PROPOSITIONS** (question 45 de `QUESTIONS_POUR_TIM.md`).

## 1. Principe

- Toutes les pièces ont été dessinées par Higgsfield (seedream v5 pro, 2:3) **à partir du même
  mannequin** (job `7bfa5353-68d6-47b3-be2b-96ec988879f4`, 832 × 1248, de face, chauve, débardeur et
  short gris, fond blanc). Chaque pièce est une retouche de ce mannequin : en comparant chaque
  image au mannequin, on découpe la pièce, et toutes les pièces tombent exactement au même endroit.
- Consignes de génération : `/mnt/project-files/avatar-higgsfield/CONSIGNES_HIGGSFIELD.md` (124
  pièces, 11 messages), table code → job : `jobs.txt` dans le même dossier.
- **Couches** (de l'arrière vers l'avant) : cheveux de derrière, corps (6 teintes de peau),
  bas, chaussures (devant le bas pour les collants et leggings, retour de Tim du 03/12), haut, cou, visage (lunettes…), oreilles, cheveux de devant, chapeau.
- **Cheveux** : dessinés en gris argent, recolorés à l'affichage par un dégradé (trait, ombre,
  teinte, reflet) : 14 couleurs, sans image en plus (`HAIR_PALETTES`).
- **Chapeaux qui couvrent la tête** : un masque (`HAT-xx-mask.png`) cache les cheveux sous le
  chapeau.

- **« Aucun »** : toutes les couches peuvent rester vides sauf la peau (demande de Tim, 03/12).
  Une pièce perdue (fin du VIP) est remplacée par celle par défaut pour la coiffure, le haut, le
  bas et les chaussures, retirée pour le reste.
- **Couleur des vêtements** (demande de Tim, 03/12) : 70 pièces ont une zone de couleur unie
  détectée automatiquement (la teinte vive dominante, ou le noir / blanc / gris dominant), fichier
  `CODE-zone.webp` en gris, recolorée comme les cheveux par 16 couleurs (`CLOTH_PALETTES`).
  Gratuit (PROPOSITION, question 46). Dans le code : `top_20~5` = kimono, couleur 5.
- **Animation** : respiration et léger balancement en CSS (`.gv-avatar-idle`, transform seulement)
  dans Ma salle et l'éditeur ; en pause avec la scène de Ma salle hors écran ; coupée si le
  téléphone demande moins d'animations. Clignement des yeux prévu quand Tim aura généré les yeux
  fermés (`CONSIGNES_HIGGSFIELD_2.md`).

## 2. Fichiers et poids

- Images : `apps/web/public/avatar/v2/` (WebP transparent 512 × 768, qualité 82) : `CODE.webp`,
  `HAIR-xx-front.webp` (+ `-back.webp` pour les cheveux longs), `body-1..6.webp`,
  `HAT-xx-mask.png`. Poids moyen d'une pièce : quelques dizaines de Ko, chargée une seule fois
  (cache du navigateur).
- **Image composée par le serveur** : `/api/avatar/<code>.webp` (pastille 256 × 256) et
  `?crop=full` (en pied 320 × 480). Le serveur empile les couches avec `sharp`, garde les 400
  dernières images en mémoire et le navigateur les garde un an (adresse immuable). Les listes, le
  podium, la salle d'attente n'affichent donc qu'**une petite image** par joueur.
- **Éditeur et boutique** : les couches sont empilées dans la page (`AvatarView`) pour un aperçu
  immédiat ; les cheveux sont recolorés par un filtre SVG.
- Code compact : `2.peau.coiffure.couleur.haut.bas.chaussures.chapeau.oreilles.cou.visage`
  (`-` pour une couche vide). Les anciens codes et avatars SVG (avant le 03/12) sont relus et
  convertis (`packages/shared/src/avatar/legacy.ts`), les anciennes adresses `.svg` redirigent
  vers la nouvelle image.
- **Pièces achetées avant le 03/12** : chaque ancienne pièce donne les nouvelles pièces
  équivalentes (`LEGACY_AVATAR_GRANTS`), sans rien racheter.

## 3. Ajouter une pièce

1. Générer l'image avec Higgsfield **en retouche du mannequin** (même modèle, même format, même
   consigne de cadrage que dans `CONSIGNES_HIGGSFIELD.md`), sans rien changer au corps ni au fond.
2. Donner le code (par exemple `TOP-25`) et le job à Claude : la découpe (script
   `build.py`, bac à sable Higgsfield) produit le WebP, la boîte (`bbox`) et le masque éventuel.
3. Ajouter la ligne dans `AVATAR_ITEMS` (`packages/shared/src/avatar/catalog.ts`) :

```ts
item('top', 'TOP-25', { key: 'top_25', label: 'Coupe-vent menthe', rarity: 'rare', bbox: [120, 140, 392, 410] }),
```

- `starter: true` : offert à tous ; `chest: true` : seulement dans les coffres ; `vip: true,
  forSale: false` : exclusivité VIP ; `back: true` (cheveux longs) ; `hidesHair: true` (chapeau
  avec masque).
- **Ne jamais changer une clé ni un fichier une fois en ligne** (les avatars enregistrés y
  renvoient). Pour tout régénérer, changer de dossier (`v3`) et `AVATAR_ASSET_BASE`.

Pièces à refaire (génération ratée, 03/12) : TOP-03, TOP-06, TOP-21, TOP-24
(`/mnt/project-files/avatar-higgsfield/CONSIGNES_HIGGSFIELD_2.md`). SVG : déconseillé (vectorisation
lourde, formes non rangées par zone, pose non garantie au pixel près) ; test facultatif de 3 pièces
dans le même fichier.

Les tests vérifient que chaque pièce a ses images, une boîte valide, une clé unique, et que
l'avatar par défaut n'utilise que des pièces offertes.
