# Goodvibes en ligne (collection)

Mode demandé par Tim le 02/12/2026. Le mode « Entre amis » est inchangé.

## Règles validées par Tim

- Compte obligatoire (pas d'invité), une seule connexion en ligne par compte.
- Une partie en ligne par heure, comptée depuis le **début** de la dernière partie (vérifié par le serveur, table `online_participations`).
- « Rechercher une partie » : le serveur place le joueur dans une salle de 1 à 5 joueurs. La partie démarre 30 s après l'arrivée du premier joueur, même seul.
- 8 morceaux tirés au hasard, extraits de 30 s, son seul : titre, artiste et pochette cachés.
- Réponse type blindtest : **seul le titre débloque la carte** (changé par Tim le 02/12/2026). Trouver l'artiste rapporte 2 à 15 Disques d'or selon sa notoriété (une fois par morceau, hors classement), avant ou après le titre. Version simplifiée acceptée (sans « feat. », mention de version, parenthèses, accents, casse) et petites fautes tolérées.
- Trouvé : la carte du morceau rejoint la collection. Raté : le morceau est révélé (et listé à la fin) pour le retenir.
- Quitter la page ou l'appli = quitter la partie : seule la suite est perdue, les cartes gagnées restent.
- Pause entre deux morceaux avec une animation de découverte selon la rareté.
- À plusieurs : classement par bonnes réponses, puis rapidité (somme des temps de réponse). Le podium gagne des Disques d'or, seul le 1er gagne un Disque de diamant.
- Rareté selon la popularité Deezer. Doublon : Disques d'or, l'exemplaire est gardé (futur échange) et un multiplicateur « x2 » s'affiche.
- Collections générées automatiquement, suivies en pourcentage, récompensées à la complétion. Morceaux non découverts en silhouette, sans indice.
- Chaque partie : au moins une carte Tube ou plus (de plus en plus rare vers Légende) et au moins 2 cartes Single ou Hit (02/12/2026).
- Cosmétiques équipés visibles et emotes actives en partie en ligne, comme entre amis.
- Un ami peut t'inviter dans sa partie en ligne (même limite d'une heure, 5 joueurs au plus).
- Notifications sur téléphone (au choix dans Mon compte) : partie en ligne de nouveau disponible, invitation d'un ami (en ligne ou entre amis).
- Collection : toucher une carte possédée fait écouter son extrait (lecture / pause, un seul à la fois).
- Compte de test (code ami 7E09-5153, celui de Tim) : 30 s entre deux parties et un petit œil qui affiche titre et artiste du morceau en cours. Décidé côté serveur (`apps/server/src/accounts/creators.ts`), invisible pour les autres.
- Accueil : interrupteur « Entre amis / En ligne », chaque mode a ses explications.

## Valeurs par défaut (PROPOSITION, à valider)

Toutes réglables à un seul endroit :

| Sujet | Valeur | Fichier |
| --- | --- | --- |
| Raretés | Face B, Single, Hit, Tube, Classique, Légende | `packages/shared/src/online/rarity.ts` |
| Répartition des raretés | selon le classement de popularité Deezer **dans le catalogue** : les 3 % les plus écoutés en Légende, puis 6 % Classique, 11 % Tube, 18 % Hit, 27 % Single, 35 % Face B (recalculé après chaque notation) | idem |
| Tirage | 1 carte Tube ou plus garantie (Tube 70 %, Classique 22 %, Légende 8 %), 2 cartes Single ou Hit garanties, le reste selon les poids 34 / 27 / 19 / 11 / 6 / 3 % ; ordre mélangé ; pas deux fois le même artiste | idem |
| Bonus artiste | 15 dorés (moins de 20 000 fans Deezer) à 2 dorés (15 millions de fans et plus), échelle logarithmique ; 6 si inconnu | idem |
| Invitations | la salle d'attente reste ouverte au moins 30 s après une invitation, 2 min au plus au total | `packages/shared/src/online/rules.ts` |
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

1. musiques de jeux vidéo (64 licences : Zelda, Mario, Pokémon, Final Fantasy, Minecraft, Undertale…) et thèmes (Disney, Noël) ;
2. jusqu'à 50 titres de chacun des ~720 artistes : ~350 francophones de toutes les générations et ~370 stars mondiales (recherche iTunes, artiste vérifié mot pour mot : « Jul » n'attrape plus « Julien Doré ») ;
3. classements Apple Music « les plus écoutés » de 16 pays ;
4. popularité Deezer de chaque morceau (`rank`) et fans/photo de chaque artiste → rareté, bonus artiste, photo des collections d'artiste.

Ordre de grandeur visé : 15 000 à 25 000 morceaux. Apple tolère ~20 appels par minute : la construction complète prend 1 à 2 heures de serveur éveillé, puis la notation Deezer quelques heures. Le mode s'ouvre dès 8 morceaux et s'enrichit au fil de l'eau. Chaque source terminée est notée (table `online_pool_builds`) : si le serveur s'endort (Render gratuit), la construction reprend exactement où elle en était au réveil, et le serveur revérifie toutes les 6 h.

**Correctif du 02/12/2026 (« que des Face B »)** : quand Deezer refusait un appel (quota dépassé, réponse `{"error":{"code":4}}` avec un code 200, ou réseau), le morceau était enregistré avec une popularité nulle, donc Face B pour toujours. Désormais un échec laisse le morceau « à noter » (il sera renoté), seul un morceau vraiment absent de Deezer est marqué `-1`, et la migration 0010 remet à noter tous les morceaux notés 0. Les raretés ne dépendent plus de seuils fixes mais de la place dans le classement du catalogue : la répartition est toujours la bonne.

**Pour aller plus vite** (facultatif) : depuis le PC, `DATABASE_URL=<adresse Neon> pnpm --filter @musicover/server pool:build` remplit la même base sans dépendre du réveil de Render.

**Ajouter des morceaux** : une ligne dans `apps/server/src/online/poolSources.ts` (artiste, thème ou titre précis), puis attendre la reconstruction hebdomadaire ou lancer `pnpm --filter @musicover/server pool:build`. Rien n'est jamais supprimé (un morceau peut être désactivé avec la colonne `enabled`).

Doublons : un même titre chez le même artiste (single, album, « Remastered »…) ne fait qu'une carte.

En démonstration (`MUSIC_SOURCE=demo`), le catalogue de démonstration est utilisé, sans son.

## Sécurité

- Le titre, l'artiste et l'adresse de l'extrait ne quittent jamais le serveur avant la révélation. Le son passe par `/api/online/audio/<jeton>` : jeton aléatoire par manche, valable pour les seuls joueurs de la partie, quelques dizaines de secondes. Le serveur ne relaie que des extraits Apple (`*.apple.com`, `*.mzstatic.com`), avec plages d'octets (Safari).
- Réponses, temps (horloge serveur), classement, cartes et Disques sont calculés par le serveur. Gains idempotents (journal `wallet_transactions` : motifs `online`, `card`, `collection`, `artist`).
- Le morceau en cours (`peek`) n'est envoyé qu'au compte de test, choisi par le serveur d'après le code ami.
- Écoute en Collection : `/api/collection/cards/<id>/audio` vérifie que la carte est possédée ; une silhouette n'a pas d'identifiant côté client.
- Invitations : amitié vérifiée par le serveur ; rejoindre respecte la limite d'une heure et les 5 places.
- Notifications : abonnements par appareil (table `push_subscriptions`, supprimés avec le compte ou quand le navigateur les révoque) ; adresse HTTPS obligatoire ; protection CSRF.
- Silhouettes de collection : seule la rareté est envoyée, pas l'identifiant du morceau.
- Temps réel : espace Socket.IO `/online`, authentifié par le cookie de session du compte, origine vérifiée.

## Notifications (Web Push)

À configurer sur Render (variables d'environnement), sinon le réglage reste masqué :

- `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY` : générées une fois avec `npx web-push generate-vapid-keys` (la clé privée reste secrète, jamais dans le dépôt) ;
- `VAPID_SUBJECT` (facultatif) : `mailto:` + une adresse de contact, ou l'adresse du site (par défaut `PUBLIC_BASE_URL`).

Sur iPhone, les notifications ne marchent que depuis l'appli ajoutée à l'écran d'accueil (iOS 16.4 ou plus). « Partie disponible » est envoyée par une vérification toutes les 30 s : si le serveur Render gratuit dort à ce moment-là, elle part à son réveil (au plus 6 h après). Pour qu'elle arrive à l'heure, un service gratuit qui appelle le site toutes les 10 minutes (par exemple cron-job.org) garde le serveur éveillé.

## Limites connues

- Parties en mémoire : un redémarrage du serveur pendant une partie l'interrompt (les cartes déjà gagnées et l'heure consommée restent).
- Un seul serveur (Render) : à revoir si un jour plusieurs instances tournent.
- La rareté suit la popularité Deezer au moment où le morceau entre au catalogue.
