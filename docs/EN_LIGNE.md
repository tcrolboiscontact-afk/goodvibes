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
- Plus la rareté est haute, plus elle est rare ; les hautes raretés ont été rendues deux fois plus rares le 02/12/2026 (« Double les valeurs de rareté »).
- Titre trouvé : l'artiste reste caché (carte « Artiste à trouver… ») jusqu'à la fin de l'extrait, et l'extrait continue tant que tout le monde n'a pas trouvé titre **et** artiste, même en solo (02/12/2026). Le serveur n'envoie l'artiste, l'album et la pochette qu'une fois l'artiste trouvé ou la manche terminée.
- Série de jours : jouer en ligne chaque jour augmente les chances de meilleures cartes, avec une limite (02/12/2026, barème ci-dessous).
- Collection rangée : cartes filtrables par style musical et triables, collections par type (artistes, albums, styles, thèmes) avec recherche (02/12/2026).
- Cosmétiques équipés visibles et emotes actives en partie en ligne, comme entre amis (bannière, contour, pseudo, titre ; podium du gagnant joué pour toute la salle ). Succès dédiés : voir docs/COSMETIQUES.md section 7.
- Un ami peut t'inviter dans sa partie en ligne (même limite d'une heure, 5 joueurs au plus).
- Collection d'un ami (demande de Tim, 02/12/2026) : onglet « Cartes » de son profil, ses cartes et ses collections en lecture seule (silhouettes sans indice pour les cartes qu'il n'a pas), extraits écoutables. Routes `/api/friends/:userId/cards…`, amitié vérifiée par le serveur.
- Notifications sur téléphone (au choix dans Mon compte) : partie en ligne de nouveau disponible, invitation d'un ami (en ligne ou entre amis).
- Collection : toucher une carte possédée fait écouter son extrait (lecture / pause, un seul à la fois).
- Compte de test (code ami 7E09-5153, celui de Tim) : 30 s entre deux parties et un petit œil qui affiche titre et artiste du morceau en cours. Codes 7E4K-NRGJ, F03B-6785 et WKXZ-PAHW : 1 min entre deux parties, sans l'œil (02/12/2026). Décidé côté serveur (`apps/server/src/accounts/creators.ts`), invisible pour les autres.
- Accueil : interrupteur « Entre amis / En ligne », chaque mode a ses explications.
- Bandes originales (jeux vidéo, films, séries, animés, Disney) : le nom de l'œuvre débloque aussi la carte (« Zelda », « Harry Potter »), tiré de l'album sans « Original Soundtrack » ni volume, plus la licence reconnue dans nos sources (02/12/2026, `apps/server/src/online/works.ts`, `matchWork`).
- Musique de victoire : une carte de sa collection, jouée pour toute la salle quand on gagne une partie à plusieurs (02/12/2026, voir docs/COSMETIQUES.md section 9).
- Notifications : cloche dans l'en-tête du site (ordinateur et téléphone) pour les activer ou les couper sur l'appareil, en plus de Mon compte (02/12/2026).

## Valeurs par défaut (PROPOSITION, à valider)

Toutes réglables à un seul endroit :

| Sujet | Valeur | Fichier |
| --- | --- | --- |
| Raretés | Face B, Single, Hit, Tube, Classique, Légende | `packages/shared/src/online/rarity.ts` |
| Répartition des raretés | selon le classement de popularité Deezer **dans le catalogue** : les 3 % les plus écoutés en Légende, puis 6 % Classique, 11 % Tube, 18 % Hit, 27 % Single, 35 % Face B (recalculé après chaque notation). **Par univers (Tim, 02/12/2026)** : les musiques de jeux vidéo et de films & séries (animés, Disney compris) ont leur propre classement avec la même répartition, les plus écoutées de leur univers deviennent Légende (`rarityUniverse` dans `apps/server/src/online/works.ts`, appliqué au démarrage du serveur) | idem |
| Tirage | 1 carte Tube ou plus garantie (Tube 94 %, Classique 5 %, Légende 1 %), 2 cartes Single ou Hit garanties (Single 84 %, Hit 16 %), les 5 autres selon les poids Face B 60,6 / Single 30,9 / Hit 6 / Tube 1,75 / Classique 0,6 / Légende 0,15 % ; ordre mélangé ; pas deux fois le même artiste | idem |
| Série de jours | +5 % par jour d'affilée à partir du 2e jour, plafond +30 % (7 jours) ; multiplie les chances de Tube, Classique et Légende (cartes libres et carte garantie) ; jour = date à Paris du début de la partie ; un jour sans partie remet la série à zéro ; à plusieurs, moyenne des bonus des joueurs | `STREAK_RULES` dans `rarity.ts`, `streak.ts` |
| Bonus artiste | 15 dorés (moins de 20 000 fans Deezer) à 2 dorés (15 millions de fans et plus), échelle logarithmique ; 6 si inconnu | idem |
| Invitations | la salle d'attente reste ouverte au moins 30 s après une invitation, 2 min au plus au total | `packages/shared/src/online/rules.ts` |
| Doublon | 2 / 3 / 5 / 8 / 12 / 20 Disques d'or selon la rareté | idem |
| Podium | 1er 40 dorés + 1 diamant, 2e 25, 3e 15 ; seulement à 2 joueurs ou plus et avec au moins une bonne réponse ; un joueur parti n'est pas classé | `packages/shared/src/online/rules.ts` |
| Collection complétée | 15 dorés par morceau (entre 50 et 600) + 1 à 3 diamants selon la taille | idem |
| Durées | intro 5 s, extrait 30 s, pause 8 s ; l'extrait s'arrête 1,5 s après que tout le monde a trouvé | idem |
| Essais | 25 par morceau, une réponse toutes les 300 ms au plus | idem |
| Arrivées | plus d'arrivée dans une salle à moins de 3 s du départ | idem |
| Quitter l'appli | 3 s de tolérance (notification, écran verrouillé brièvement) avant de quitter la partie | `apps/web/src/lib/online.ts` |
| Tailles de collection | artiste et album : 4 morceaux minimum, thème : 3, style : 8 | `apps/server/src/online/collections.ts` |
| Styles musicaux | 16 styles déduits du genre iTunes et des thèmes : Jeux vidéo, Films & séries, Rap, R&B, Électro, Metal, Rock, Variété, K-pop, Latino, Afro, Jazz, Classique, Country, Enfants, Pop (le reste : « Autres », sans collection) | `packages/shared/src/online/styles.ts` |
| Collections d'artiste | regroupées par artiste principal (« A feat. B » et « A & B » comptent pour A) ; albums « Various Artists » / compilations exclus | `collections.ts` |

### Chances par partie (simulation de 10 000 parties, 02/12/2026)

Sans série :

| Rareté | Part des cartes | Cartes par partie | Au moins une dans la partie |
| --- | --- | --- | --- |
| Face B | 37,9 % | 3,0 | 99 % |
| Single | 40,3 % | 3,2 | presque toujours |
| Hit | 7,8 % | 0,63 | 1 partie sur 2 |
| Tube | 12,8 % | 1,03 | 94,5 % |
| Classique | 1,0 % | 0,08 | 1 partie sur 13 |
| Légende | 0,22 % | 0,018 | 1 partie sur 57 |

Avec la série au maximum (+30 %) : Classique 1 partie sur 12, Légende 1 partie sur 51. Avant le 02/12 : Classique dans 43 % des parties, Légende dans 21 %. Test : `apps/server/test/online.test.ts` (« simulation de 10 000 parties »).

Les gains en ligne ne comptent pas dans le plafond de 24 h des parties entre amis (la limite d'une partie par heure les borne déjà).

## Catalogue (pool)

Construit par le serveur, en arrière-plan, quand il est vide (moins de 200 morceaux jouables) ou vieux d'une semaine :

1. musiques de jeux vidéo (143 licences : Zelda, Mario, Pokémon, Final Fantasy, Minecraft, Undertale…) et thèmes (Disney, Films & séries, Animés & dessins animés, Noël) ;
2. jusqu'à 60 titres de chacun des ~1 090 artistes : ~510 francophones de toutes les générations et ~580 artistes du monde entier (recherche iTunes, artiste vérifié mot pour mot : « Jul » n'attrape plus « Julien Doré ») ;
3. classements Apple Music « les plus écoutés » de 32 pays ;
4. popularité Deezer de chaque morceau (`rank`) et fans/photo de chaque artiste → rareté, bonus artiste, photo des collections d'artiste.

Ordre de grandeur visé : 30 000 à 50 000 morceaux. Apple tolère ~20 appels par minute : la construction complète prend 1 à 2 heures de serveur éveillé, puis la notation Deezer quelques heures. Le mode s'ouvre dès 8 morceaux et s'enrichit au fil de l'eau. Chaque source terminée est notée (table `online_pool_builds`) : si le serveur s'endort (Render gratuit), la construction reprend exactement où elle en était au réveil, et le serveur revérifie toutes les 6 h.

**Correctif du 02/12/2026 (« que des Face B »)** : quand Deezer refusait un appel (quota dépassé, réponse `{"error":{"code":4}}` avec un code 200, ou réseau), le morceau était enregistré avec une popularité nulle, donc Face B pour toujours. Désormais un échec laisse le morceau « à noter » (il sera renoté), seul un morceau vraiment absent de Deezer est marqué `-1`, et la migration 0010 remet à noter tous les morceaux notés 0. Les raretés ne dépendent plus de seuils fixes mais de la place dans le classement du catalogue : la répartition est toujours la bonne.

**Pour aller plus vite** (facultatif) : depuis le PC, `DATABASE_URL=<adresse Neon> pnpm --filter @musicover/server pool:build` remplit la même base sans dépendre du réveil de Render.

**Ajouter des morceaux** : une ligne dans `apps/server/src/online/poolSources.ts` (artiste, thème ou titre précis), puis redéployer : au démarrage (et toutes les 6 h), le serveur voit les sources jamais parcourues et va chercher **seulement celles-là**, sans attendre la reconstruction hebdomadaire. `pnpm --filter @musicover/server pool:build` fait la même chose depuis le PC. Rien n'est jamais supprimé (un morceau peut être désactivé avec la colonne `enabled`).

Doublons : un même titre chez le même artiste (single, album, « Remastered »…) ne fait qu'une carte.

En démonstration (`MUSIC_SOURCE=demo`), le catalogue de démonstration est utilisé, sans son.

## Sécurité

- Le titre, l'artiste et l'adresse de l'extrait ne quittent jamais le serveur avant la révélation. Le son passe par `/api/online/audio/<jeton>` : jeton aléatoire par manche, valable pour les seuls joueurs de la partie, quelques dizaines de secondes. Le serveur ne relaie que des extraits Apple (`*.apple.com`, `*.mzstatic.com`), avec plages d'octets (Safari).
- Réponses, temps (horloge serveur), classement, cartes et Disques sont calculés par le serveur. Gains idempotents (journal `wallet_transactions` : motifs `online`, `card`, `collection`, `artist`).
- Le morceau en cours (`peek`) n'est envoyé qu'au compte de test, choisi par le serveur d'après le code ami.
- Extraits relayés gardés en mémoire jusqu'à 80 Mo (les plus anciens sortent d'abord). Un extrait disparu chez Apple (404/410) marque le morceau `preview_dead_at` (migration 0020) : il n'est plus tiré, un autre le remplace au tirage suivant, mais il reste dans les collections ; il revient si la mise à jour du catalogue trouve un nouvel extrait (validé par Tim, 03/12/2026).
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
