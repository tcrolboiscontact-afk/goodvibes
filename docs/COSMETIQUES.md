# Créer des cosmétiques --- Goodvibes

Guide pour ajouter des bannières, contours, animations de podium et emotes,
y compris avec tes propres dessins. Aucune connaissance en code n'est
nécessaire pour la plupart des cas : on remplit une ligne dans un fichier.

## 1. Où sont les choses

| Quoi | Où |
| --- | --- |
| La liste des cosmétiques (le « catalogue ») | `packages/shared/src/shop/catalog.ts` |
| Titres et effets de pseudo | `packages/shared/src/achievements.ts` (listes `TITLES` et `NAME_EFFECTS`) |
| Prix et gains de Disques | `packages/shared/src/shop/economy.ts` |
| Tes images | `apps/web/public/cosmetics/banners/`, `frames/`, `podiums/`, `emotes/` |
| Les animations toutes faites | `apps/web/src/cosmetics.css` et `apps/web/src/components/cosmetics/` |

## 2. Ajouter un cosmétique en une ligne

Chaque cosmétique est une ligne du catalogue. Exemple de bannière :

```ts
banner({ key: 'plage', label: 'Plage', rarity: 'rare', preset: 'gradient', colors: ['#38bdf8', '#fde68a', '#f97316'], description: 'Fin de journée au bord de l’eau' }),
```

- `key` : identifiant unique, en minuscules, chiffres et `_`. **Ne jamais le
  changer une fois en ligne**, sinon ceux qui l'ont achetée la perdent.
- `label` : le nom affiché.
- `rarity` : `common`, `rare`, `epic`, `legendary` ou `mythic`. Elle fixe le
  prix par défaut et la couleur du cadre dans la boutique.
- `preset` : le rendu (voir la liste plus bas).
- `colors` : 2 à 5 couleurs (format `#rrggbb`). Le rendu choisit où les mettre.
- `description` : une phrase courte.
- `forSale: false` : exclusivité, ne s'achète pas (à réserver aux succès).
- `hidden: true` : cosmétique caché, absent de la boutique de ceux qui ne l'ont pas (ex. le titre « Créateur », donné d'office aux comptes Créateur).
- `price: { currency: 'diamond', amount: 99 }` : prix particulier.
- `asset: 'banners/plage.webp'` : ton image (rendu `image`).

Pour qu'un cosmétique soit la récompense d'un succès, ajoute le succès dans
`ACHIEVEMENTS` (`achievements.ts`) avec la catégorie et la clé ; il quitte
alors automatiquement la boutique.

Les tests (`pnpm test`) vérifient le catalogue : clé unique, rendu connu,
couleurs présentes, image au bon format.

## 3. Rendus prédéfinis

| Catégorie | Rendus | Ce que tu fournis |
| --- | --- | --- |
| Bannière | `gradient` (dégradé fixe), `waves`, `checker`, `equalizer`, `synthwave`, `aurora`, `galaxy` | des couleurs |
| Bannière | `image` | une image |
| Contour | `ring` (anneau fixe), `spin` (anneau qui tourne), `pulse`, `vinyl`, `flames`, `orbit`, `diamond` | des couleurs (`orbit` : un emoji en `glyph`) |
| Contour | `image` | une image |
| Podium | `confetti`, `balloons`, `fireworks`, `lightning`, `supernova` | des couleurs |
| Podium | `rain` | un emoji (`glyph`) ou une image de particule (`asset`) |
| Emote | `pop`, `bounce`, `spin`, `shake`, `drop`, `launch`, `disco`, `burst` | un emoji (`glyph`), et une image si tu veux |

Un même rendu avec d'autres couleurs donne un nouveau cosmétique : c'est le
moyen le plus rapide d'en créer.

## 4. Tes dessins : formats et tailles

Format conseillé : **WebP** (léger). PNG accepté. Fond transparent quand
c'est indiqué. Garde les fichiers petits : le jeu doit rester fluide sur
téléphone.

| Catégorie | Taille | Poids max | Remarques |
| --- | --- | --- | --- |
| Bannière | 1200 × 300 px (ratio 4:1) | 150 Ko | Le texte s'affiche à gauche, sur un voile sombre : garde le côté gauche calme. Prévois que le bord droit peut être coupé sur téléphone. |
| Contour | 512 × 512 px, fond transparent | 80 Ko | La photo occupe le cercle central d’environ 350 px de diamètre ; dessine l'anneau autour (l'image déborde un peu de la photo). Le centre doit rester transparent. |
| Particule de podium | 128 × 128 px, fond transparent | 30 Ko | Un seul petit objet (disque, étoile, pétale). Le jeu le multiplie et l'anime. |
| Emote | 256 × 256 px, fond transparent | 60 Ko | Lisible en très petit (24 px). WebP animé possible, 2 s maximum. |

Nomme le fichier comme la clé (`plage.webp` pour `key: 'plage'`), dépose-le
dans le bon dossier, puis ajoute la ligne avec `preset: 'image'` (ou `rain`
pour une particule) et `asset: 'banners/plage.webp'`.

## 5. Les animations les plus folles

Les rendus `galaxy`, `aurora`, `diamond`, `orbit`, `supernova`,
`lightning`, `fireworks`, `disco` et `burst` sont faits pour les raretés
légendaire et mythique. Pour un rendu entièrement nouveau (une idée
d'animation que ces presets ne couvrent pas), décris-le ou dessine un
storyboard de 3 ou 4 images : il faudra un peu de code (CSS dans
`cosmetics.css`, ou une fonction de particules dans `PodiumEffect.tsx`).

## 6. Règles de fluidité (à respecter pour tout nouveau rendu)

- N'animer que `transform` et `opacity` ; pas de flou ni d'ombre animés.
- Peu d'éléments animés par cosmétique (une quinzaine au plus).
- Les particules passent par le canvas de `PodiumEffect`, plafonnées.
- Tout s'arrête hors écran et avec le réglage « réduire les animations ».
