# Goodvibes en ligne (collection)

Mode demandé par Tim le 02/12/2026. Le mode « Entre amis » est inchangé.

## Règles validées par Tim

- Compte obligatoire (pas d'invité), une seule connexion en ligne par compte.
- Une partie en ligne par heure, comptée depuis le **début** de la dernière partie (vérifié par le serveur, table `online_participations`).
- « Rechercher une partie » : le serveur place le joueur dans une salle de 1 à 5 joueurs. La partie démarre 30 s après l'arrivée du premier joueur, même seul.
- 8 morceaux tirés au hasard, extraits de 30 s, son seul : titre, artiste et pochette cachés.
- Réponse type blindtest : trouver le titre **ou** l'artiste suffit. Version simplifiée acceptée (sans « feat. », mention de version, parenthèses, accents, casse) et petites fautes tolérées.
- Trouvé : la carte du morceau rejoint la collection. Raté : le morceau est révélé (et listé à la fin) pour le retenir.
- Quitter la page ou l'appli = quitter la partie : seule la suite est perdue, les cartes gagnées restent.
- Pause entre deux morceaux avec une animation de découverte selon la rareté.
- À plusieurs : classement par bonnes réponses, puis rapidité (somme des temps de réponse). Le podium gagne des Disques d'or, seul le 1er gagne un Disque de diamant.
- Rareté selon la popularité Deezer. Doublon : Disques d'or, l'exemplaire est gardé (futur échange) et un multiplicateur « x2 » s'affiche.
- Collections générées automatiquement, suivies en pourcentage, récompensées à la complétion. Morceaux non découverts en silhouette, sans indice.
- Accueil : interrupteur « Entre amis / En ligne », chaque mode a ses explications.

## Valeurs par défaut (PROPOSITION, à valider)

Toutes réglables à un seul endroit :

| Sujet | Valeur | Fichier |
| --- | --- | --- |
| Raretés | Face B, Single, Hit, Tube, Classique, Légende | `packages/shared/src/online/rarity.ts` |
| Seuils Deezer (`rank`) | 0 / 450 000 / 650 000 / 780 000 / 870 000 / 940 000 | idem |
| Tirage | la rareté d'abord (34 / 27 / 19 / 11 / 6 / 3 %), puis un morceau au hasard dedans ; pas deux fois le même artiste dans une partie | idem |
| Doublon | 2 / 3 / 5 / 8 / 12 / 20 Disques d'or selon la rareté | idem |
| Podium | 1er 40 dorés + 1 diamant, 2e 25, 3e 15 ; seulement à 2 joueurs ou plus et avec au moins une bonne réponse ; un joueur parti n'est pas classé | `packages/shared/src/online/rules.ts` |
| Collection complétée | 15 dorés par morceau (entre 50 et 600) + 1 à 3 diamants selon la taille | idem |
| Durées | intro 5 s, extrait 30 s, pause 8 s ; l'extrait s'arrête 1,5 s après que tout le monde a trouvé | idem |
| Essais | 25 par morceau, une réponse toutes les 300 ms au plus | idem |
| Arrivées | plus d'arrivée dans une salle à moins de 3 s du départ | idem |
| Quitter l'appli | 3 s de tolérance (notification, écran verrouillé brièvement) avant de quitter la partie | `apps/web/src/lib/online.ts` |
| Tailles de collection | artiste et album : 4 morceaux minimum, thème : 3, genre : 12 | `apps/server/src/online/collections.ts` |

Les gains en ligne ne comptent pas dans le plafond de 24 h des parties entre amis (la limite d'une partie par heure les borne déjà).

## Catalogue (pool)

Construit par le serveur, en arrière-plan, quand il est vide (moins de 200 morceaux jouables) ou vieux d'une semaine :

1. classements Apple Music « les plus écoutés » de 16 pays (100 titres chacun) ;
2. titres les plus populaires de ~240 artistes (recherche iTunes) ;
3. thèmes : Minecraft, Disney, Noël, Jeux vidéo ;
4. popularité Deezer de chaque morceau (champ `rank`) → rareté.

Apple tolère ~20 appels par minute : la première construction prend environ 20 à 30 minutes, puis le mode s'ouvre dès 8 morceaux jouables. Le travail est enregistré au fil de l'eau : si le serveur s'endort (Render gratuit), il reprend au réveil.

**Ajouter des morceaux** : une ligne dans `apps/server/src/online/poolSources.ts` (artiste, thème ou titre précis), puis attendre la reconstruction hebdomadaire ou lancer `pnpm --filter @musicover/server pool:build`. Rien n'est jamais supprimé (un morceau peut être désactivé avec la colonne `enabled`).

Doublons : un même titre chez le même artiste (single, album, « Remastered »…) ne fait qu'une carte.

En démonstration (`MUSIC_SOURCE=demo`), le catalogue de démonstration est utilisé, sans son.

## Sécurité

- Le titre, l'artiste et l'adresse de l'extrait ne quittent jamais le serveur avant la révélation. Le son passe par `/api/online/audio/<jeton>` : jeton aléatoire par manche, valable pour les seuls joueurs de la partie, quelques dizaines de secondes. Le serveur ne relaie que des extraits Apple (`*.apple.com`, `*.mzstatic.com`), avec plages d'octets (Safari).
- Réponses, temps (horloge serveur), classement, cartes et Disques sont calculés par le serveur. Gains idempotents (journal `wallet_transactions` : motifs `online`, `card`, `collection`).
- Silhouettes de collection : seule la rareté est envoyée, pas l'identifiant du morceau.
- Temps réel : espace Socket.IO `/online`, authentifié par le cookie de session du compte, origine vérifiée.

## Limites connues

- Parties en mémoire : un redémarrage du serveur pendant une partie l'interrompt (les cartes déjà gagnées et l'heure consommée restent).
- Un seul serveur (Render) : à revoir si un jour plusieurs instances tournent.
- La rareté suit la popularité Deezer au moment où le morceau entre au catalogue.
