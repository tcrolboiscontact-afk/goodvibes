# Salles illustrées (plan du 03/12/2026)

Demande de Tim (03/12/2026) : redessiner « Ma salle » avec Higgsfield dans le style de l'avatar,
meubles mieux intégrés aux décors (presque 3D), une étagère à trophées dans chaque salle pour
exposer des succès, plusieurs décors déblocables plus ou moins prestigieux.

Consignes de génération : `/mnt/project-files/salles-higgsfield/CONSIGNES_HIGGSFIELD_SALLES.md`
(environ 75 images, générées par Tim avec ses générations illimitées). **Rien n'est encore
développé** : ce document fixe la mécanique avant d'écrire le code.

## 1. Décisions de Tim (03/12/2026)

- Vue **de face, légère perspective** (mur du fond face à nous, murs de côté en biais).
- **10 décors** du plus simple au plus prestigieux : Chambre d'ado, Garage du groupe, Disquaire,
  Salle de karaoké, Studio d'enregistrement, Boîte de nuit, Toit-terrasse au coucher du soleil,
  Backstage, Scène de concert, Salon VIP ; le Club coucher de soleil (coffres) est gardé.
- **Trophées** : 5 exposés pour tous, + 2 pour les VIP.
- **Meubles au sol** : 4 à 8 places selon le décor (au lieu de 2), plus l'enseigne au mur.
- **Animations** : bien présentes et plus spectaculaires dans les salles prestigieuses ; rien de
  fade ni de plat. La contrainte « jamais laggy sur téléphone » (02/12) reste valable.

## 2. Mécanique

- **Salle de base** générée une fois, vide (étagère, 8 cadres vides, place de l'enseigne, sol
  libre). Chaque décor est une **retouche** de cette base : même géométrie à peu près.
- **Mesures par décor** (script de découpe, fichier `packages/shared/src/lounge/layouts/<clé>.json`) :
  4 coins de chaque cadre (`a` à `h`, la carte est posée en perspective par `matrix3d`), 7 places
  de l'étagère (`t1` à `t7`, `t6` et `t7` VIP), places au sol (`left`, `right` toujours présentes,
  puis `s3` à `s8`) avec leur échelle, ancre de l'enseigne, ancres des effets (boule à facettes,
  projecteurs, écrans). Un décor mal généré (cadre ou étagère manquant) est refait.
- **Lumières** : chaque décor existe allumé et éteint ; la différence donne un calque
  « lumières » (WebP transparent) que le CSS fait pulser, clignoter ou balayer (opacité,
  transform). Même principe pour les meubles lumineux (jukebox, borne d'arcade…).
- **Objets** (meubles, néons, trophées) : dessinés seuls sur fond uni, découpés automatiquement.
  Mise à l'échelle selon la place (hauteur réelle du meuble dans une table, avatar = 1,65 m),
  ombre de contact et lumière d'ambiance de la couleur du décor ajoutées par le CSS.
  Néons sur fond noir, affichés en `mix-blend-mode: screen`.
- **Trophées** : 9 formes dessinées en argent, teintées par dégradé (comme les cheveux) en bronze,
  argent, or ou diamant. Forme selon le thème du succès (victoires : coupe ; podiums : médaille ;
  animation : micro ; séries et parties parfaites : étoile ; nombre de parties : note ; cartes et
  collections : cartes ; mode en ligne : casque ; artistes et morceaux : disque ; Légendes :
  couronne). Palier selon la rareté de la récompense du succès (Commun bronze, Rare argent, Épique
  or, Légendaire et Mythique diamant). Nom du succès affiché par le jeu au toucher.
- **Ordre d'affichage** : décor, calque lumières, cartes, trophées, enseigne, meubles du fond,
  avatar et meubles de devant triés par profondeur, effets de premier plan (fumée, poussières,
  confettis).
- **Profondeur** : léger décalage des plans quand on fait glisser la salle (parallaxe, transform
  seulement).

## 3. Animations par palier (PROPOSITION)

| Palier | Décors | Effets |
| --- | --- | --- |
| 1 | Chambre d'ado, Garage | guirlandes qui scintillent, lampe qui respire, poussières dans la lumière |
| 2 | Disquaire, Karaoké, Studio | néons qui grésillent, écran qui ondule, voyants et VU-mètres, lumière tournante |
| 3 | Boîte de nuit, Club coucher de soleil, Toit-terrasse | reflets de boule à facettes qui tournent, faisceaux qui balayent, sol LED, nuages et lumières de la ville |
| 4 | Backstage, Scène de concert, Salon VIP | projecteurs mobiles, lasers, écran géant animé, confettis ou paillettes à l'entrée, scintillement de l'or et du lustre, travelling d'entrée |

Budget à remesurer (Pixel 5 simulé, processeur ralenti 6 fois) : 60 images/s visé ; au plus 25
animations continues au palier 4, `transform` et `opacity` seulement, en pause hors écran et
coupées avec « réduire les animations ». Poids visé sur téléphone : décor 100 à 150 Ko, calque
lumières 40 Ko, meuble 15 à 25 Ko, trophée 5 Ko.

## 4. Déblocage (PROPOSITION, question 47)

| Décor | Clé | Rareté | Comment |
| --- | --- | --- | --- |
| Chambre d'ado | `bedroom` | Commun | offert, nouveau décor par défaut |
| Garage du groupe | `garage` | Commun | boutique |
| Disquaire | `vinyl_shop` | Rare | boutique (existant) |
| Salle de karaoké | `karaoke` | Rare | boutique |
| Studio d'enregistrement | `studio` | Épique | boutique |
| Boîte de nuit | `club` | Épique | boutique ; reste à tous ceux qui l'ont aujourd'hui (offerte jusqu'ici) |
| Club coucher de soleil | `club_sunset` | Épique | coffres (existant) |
| Toit-terrasse | `rooftop` | Légendaire | succès dédié |
| Backstage | `backstage` | Légendaire | coffres seulement |
| Scène de concert | `concert_stage` | Légendaire | succès (100 parties) |
| Salon VIP | `vip_lounge` | Mythique | VIP (existant) |

Meubles : les 8 existants (mêmes clés) + 16 nouveaux (pouf, canapé, enceinte, batterie, basse,
pied de micro, bac de vinyles, lampadaire, borne d'arcade, télé rétro, table de DJ, lampe à lave,
gramophone, fauteuil velours, micro d'or VIP, harpe dorée VIP). Néons : les 5 existants + 4
(casque, vinyle, étoile, couronne). Prix au barème habituel.

## 5. Données à prévoir

- Migration 0021 : `user_lounges.trophies` (JSON `[{ slot, achievement }]`), revérifié à la
  lecture (succès obtenu, places VIP).
- `user_lounges.furniture` passe de `{ left, right, sign }` à `{ left, right, s3…s8, sign }` sans
  migration des données existantes (`left` et `right` existent dans tous les décors). Une place
  absente du décor choisi est masquée et gardée, comme les cadres VIP.
- Passage de la Boîte de nuit offerte au décor payant : les comptes existants la gardent (droits
  ajoutés par la migration).
- Images dans `apps/web/public/lounge/v1/` ; ne jamais changer une clé de décor ou de meuble.
