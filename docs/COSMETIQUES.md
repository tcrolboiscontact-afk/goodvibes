# Créer des cosmétiques --- Goodvibes

Guide pour ajouter des bannières, contours, animations de podium et emotes,
y compris avec tes propres dessins. Aucune connaissance en code n'est
nécessaire pour la plupart des cas : on remplit une ligne dans un fichier.

## 1. Où sont les choses

| Quoi | Où |
| --- | --- |
| La liste des cosmétiques (le « catalogue ») | `packages/shared/src/shop/catalog.ts` |
| Titres et effets de pseudo | `packages/shared/src/achievements.ts` (listes `TITLES` et `NAME_EFFECTS`) |
| Décors, meubles et pièces d'avatar de Ma salle | `packages/shared/src/lounge/decors.ts`, `lounge/furniture.ts`, `avatar/catalog.ts` (guide : `docs/MA_SALLE.md`) |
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
| Bannière | `gradient` (dégradé fixe), `waves`, `checker`, `equalizer`, `synthwave`, `aurora`, `galaxy`, `broadcast` (ondes radio), `cards` (cartes qui volent) | des couleurs |
| Bannière | `image` | une image |
| Contour | `ring` (anneau fixe), `spin` (anneau qui tourne), `pulse`, `vinyl`, `flames`, `orbit`, `diamond`, `signal` (ondes), `cards` (cartes en orbite) | des couleurs (`orbit` : un emoji en `glyph`) |
| Contour | `image` | une image |
| Podium | `confetti`, `balloons`, `fireworks`, `lightning`, `supernova`, `cards` (cartes qui tombent en se retournant ; légendaire : explosion au centre) | des couleurs |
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

## 7. Cosmétiques et succès du mode en ligne (02/12/2026)

La catégorie « cadre de carte » a été **retirée** le 02/12/2026 (Tim : les
contours de rareté des cartes suffisent). Les achats ont été remboursés en Disques
(migration 0012, motif `refund`). Ses 5 succès donnent désormais un nouvel effet
de pseudo (voir section 8).

En partie en ligne, les autres voient ta bannière (derrière ta vignette et ta
ligne du classement), ton contour, ton pseudo stylé, ton titre et tes emotes.
L'animation de podium du gagnant est jouée pour toute la salle.

24 succès « En ligne » (liste dans `achievements.ts`, repérés par `mode: 'online'`) :
parties jouées, cartes différentes, cartes Tube / Classique / Légende, nuancier
des 6 raretés, collections complétées, doublons, exemplaires d'une même carte,
artistes reconnus, victoires, podiums, séries et partie parfaite (8/8). Ils se
calculent côté serveur à la fin de chaque partie en ligne
(`apps/server/src/accounts/onlineStats.ts`) et s'affichent sur l'écran de fin.
Une victoire ou un podium ne compte qu'à 2 joueurs ou plus.

Nouveautés en boutique : bannières Fréquence et Main gagnante, contours Onde
radio et Quinte royale, podium Averse de cartes, emotes Casque, Joker, Poste
radio et Boule de cristal, titres Animateur radio et Requin des cartes, effet
Coucher de soleil.
Objectifs, récompenses et prix : PROPOSITION (question 38 de QUESTIONS_POUR_TIM.md).

## 8. Effets de pseudo animés lettre par lettre (02/12/2026)

Demande de Tim : de vraies animations, pas seulement d'autres couleurs. Chaque
lettre est un élément animé (`apps/web/src/name-effects.css`, rendu dans
`PlayerName.tsx`), coupé avec « réduire les animations ».

| Effet | Rareté | Ce qui bouge | Obtention |
| --- | --- | --- | --- |
| Karaoké | rare | lettres qui s'allument une à une, bulle qui saute dessus | succès « Premières cartes » |
| Rebond | rare | chaque lettre saute et s'écrase | succès « Auditeur fidèle » |
| Pirouette | épique | tour complet de chaque lettre, en cascade | succès « Nuancier » |
| Disco | épique | couleurs qui sautent de lettre en lettre, éclats | succès « Discothèque » |
| Caisson de basses | épique | le pseudo cogne sur le temps, onde de choc | boutique |
| Apesanteur | épique | lettres qui flottent et tournent | boutique |
| Décodage | légendaire | lettres brouillées qui se recomposent (toutes les 5 s) | boutique |
| Partition | légendaire | lettres qui dansent, notes qui s'envolent | succès « Panthéon » |

Prix et répartition : PROPOSITION.

## 9. Musique de victoire (02/12/2026)

Dans la Collection, une carte possédée peut devenir ta **musique de victoire**
(bouton dans la vue de la carte). Elle joue quand tu gagnes : à la fin d'une
partie en ligne à plusieurs (sur tous les téléphones de la salle, extrait relayé
par le serveur avec un jeton) et à la cérémonie d'une partie entre amis si tu es
champion avec ton compte (à la place de la musique de fête, sur l'appareil qui
diffuse le son). Le serveur revérifie que la carte est toujours à toi
(`user_profiles.victory_track_id`, migration 0013).


## 10. Exclusivités VIP (02/12/2026)

Un cosmétique par catégorie, marqué `vip: true` (ni en vente, ni récompense de succès). Il est possédé tant que le statut VIP est actif (voir docs/VIP.md).

| Catégorie | Clé | Nom |
|---|---|---|
| Bannière | `vip_diamond` | Club Diamant (rendu galaxie, tons diamant) |
| Contour | `vip_diamond` | Diamant VIP (rendu diamant) |
| Podium | `vip_diamond` | Pluie de diamants (rendu supernova) |
| Emote | `vip_diamond` | Diamant 💎 (rendu éclat) |
| Titre | `vip_diamond` | VIP Diamant (mythique) |
| Effet de pseudo | `diamond` | Diamant : reflet bleuté et éclats qui scintillent (`name-effects.css`) |

Le titre « VIP » vendu en boutique depuis le 01/12 reste en vente : il n'est pas lié au statut.

## Décors débloqués par un succès (03/12/2026, PROPOSITION, question 47)

| Succès | Condition | Récompense |
| --- | --- | --- |
| Sold out (`stage_100`) | Terminer 100 parties, entre amis et en ligne confondus | Décor Scène de concert |
| Vue imprenable (`online_podiums_25`) | Finir 25 fois sur le podium en ligne | Décor Toit-terrasse |

Chaque succès obtenu peut aussi être exposé comme trophée dans « Ma salle »
(`docs/SALLES_ILLUSTREES.md`).
