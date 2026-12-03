# Architecture technique --- Goodvibes

## 1. Objectif

Définir une architecture simple et fiable pour une webapp multijoueur en
temps réel. La stack est validée : voir section 8.

## 2. Principes d'architecture

-   Serveur autoritaire : le serveur détient l'état officiel de la ROOM,
    les scores, la file de lecture et les votes.
-   Clients web : interface joueur et interface MDJ.
-   Un seul lecteur audio pilote par ROOM, exécuté dans le navigateur de
    l'appareil MDJ. En mode téléphones seuls, les téléphones des joueurs
    suivent (lecteur suiveur calé sur `startedAt`, horloge serveur).
-   Communication temps réel pour synchroniser les phases, votes,
    compteurs, classement et commandes.
-   Données temporaires avec expiration et purge.
-   Comptes facultatifs (connexion Google, VALIDÉ (Tim, 30/11/2026)) ; mode invité sans compte.
-   Pas de couche générique multi-provider : intégration directe Apple
    Music, conformément au choix produit.

## 3. Composants logiques

### Frontend web

-   Interface joueur responsive.
-   Interface MDJ.
-   Lobby, sélection musicale, vote, révélation, classement, cérémonie.
-   Gestion de photo et accessoires.
-   Lecteur Apple Music uniquement sur le client MDJ.

### Backend applicatif

-   Création et gestion des ROOM.
-   Authentification temporaire par jeton de session.
-   Gestion des joueurs.
-   Gestion de la sélection musicale.
-   Orchestration des états de jeu.
-   File de lecture et randomisation.
-   Gestion des votes et calculs de points.
-   Commandes MDJ.
-   Gestion des reconnexions et expirations.

### Persistance

-   Base de données pour l'état des ROOM, joueurs, sélections, manches,
    votes et événements nécessaires à la reprise.
-   Stockage temporaire des photos et compositions.
-   Suppression à la fermeture/expiration de ROOM, selon politique de
    rétention à définir.

### Temps réel

-   Canal bidirectionnel pour événements de salle.
-   Le serveur émet les transitions d'état.
-   Les clients ne doivent pas être source de vérité pour les délais ou
    scores.
-   Synchronisation basée sur des timestamps serveur et des échéances,
    pas sur un simple compte à rebours local non contrôlé.

## 4. États de ROOM

États indicatifs : - `LOBBY` : inscriptions ouvertes. - `SELECTION` :
inscriptions fermées, sélection musicale. - `READY` : tous les joueurs
ont terminé. - `PLAYING` : écoute en cours. - `VOTING` : vote ouvert. -
`REVEAL` : révélation et calcul. - `INTERMISSION` : transition entre
manches. - `PAUSED` : état suspendu, avec phase précédente conservée. -
`FINISHED` : partie terminée, récapitulatif consultable. - `CLOSED` :
ROOM fermée, purge planifiée.

Le passage d'un état à l'autre doit être contrôlé côté serveur par une
machine à états explicite.

## 4 bis. Source des morceaux (module `apps/server/src/apple-music`)

Une seule intégration Apple, isolée du moteur de jeu (qui ne connaît que
l'interface `AppleMusicCatalog` : `search`, `getSong`). Variable
`MUSIC_SOURCE` :

-   `itunes` (défaut) : API publique iTunes Search d'Apple, sans clé, appelée
    depuis le serveur (`country=FR`, `media=music`, `entity=song`,
    `limit=25`). `trackId` = identifiant du catalogue Apple Music. Pochette
    `artworkUrl100` agrandie en 300×300. Les résultats sans `previewUrl` sont
    filtrés. Cache des recherches 10 min, limite de débit côté serveur
    (18 requêtes/min, Apple tolère ~20/min/IP) : au-delà, file d'attente
    (créneau réservé, 20 s d'attente au plus, puis `CATALOG_RATE_LIMITED`).
    PROPOSITION, développement.
-   Hors démonstration, le catalogue est enveloppé par `withLocalCatalog`
    (`apple-music/localFirstCatalog.ts`, validé par Tim le 03/12/2026) :
    recherche d'abord dans `online_tracks` (mots du titre, de l'artiste et de
    l'album, accents ignorés, extrait vivant), Apple seulement s'il y a moins
    de 10 résultats locaux ; si Apple refuse, les résultats locaux suffisent.
    `getSong` relit aussi un morceau connu sans appel réseau.
-   `apple-music` : API Apple Music officielle (`/v1/catalog/fr/search`),
    jeton développeur JWT ES256 signé côté serveur depuis `APPLE_TEAM_ID`,
    `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY_PATH` (fichier .p8 hors dépôt).
    Choisie automatiquement si ces trois variables existent et que
    `MUSIC_SOURCE` est vide. Inactive pour l'instant (pas de compte).
-   `demo` : catalogue de démonstration hors ligne (métadonnées de morceaux
    connus, sans audio). Utilisé par tous les tests automatiques : aucun test
    n'appelle le réseau.

La durée de l'extrait n'est pas fournie par iTunes : elle sera mesurée par
le lecteur du MDJ au chargement (à défaut, 30 s).

## 5. Lecteur audio

-   Le lecteur est présent uniquement dans l'interface MDJ.
-   Le serveur indique quel morceau doit être lu, mais le navigateur MDJ
    effectue la lecture.
-   Le serveur conserve l'identifiant du morceau et les timestamps de
    début/fin attendus.
-   Le client MDJ renvoie les événements de lecture (démarré, terminé,
    erreur, pause).
-   Le serveur arbitre les transitions ; un événement client ne doit pas
    permettre de falsifier un résultat.
-   Le compte à rebours d'écoute doit être basé sur la durée de
    l'extrait réellement disponible.
-   Prévoir reprise, erreur, timeout et action « passer ».

### Attention Apple

L'API Apple Music Catalog permet la recherche et fournit des métadonnées
et des objets d'aperçu lorsque disponibles. Le mécanisme exact de
lecture doit suivre la documentation et les conditions Apple
applicables. Ne pas supposer que toute URL de preview peut être lue
librement avec un élément audio HTML. Confirmer l'usage autorisé avant
mise en production.

## 6. Gestion des déconnexions

-   Identifiant de joueur stable dans la ROOM, indépendant du pseudo.
-   Jeton de reconnexion aléatoire, long, non devinable, stocké de
    manière sécurisée côté client.
-   Reconnexion restaure l'état exact.
-   Un joueur parti définitivement après le lancement reste dans la
    partie et dans les règles ; il ne peut simplement plus interagir.
-   Les autres joueurs ne doivent pas pouvoir usurper une session de
    joueur.

## 7. Limites et performances

-   Pas de maximum de joueurs fonctionnel fixé.
-   Définir une limite technique configurable par ROOM et globale.
-   Limiter taille et type des images.
-   Compresser/redimensionner les photos.
-   Éviter d'envoyer l'image complète à tous les clients si une
    miniature suffit.
-   Mettre en cache les recherches Apple lorsque les conditions le
    permettent.
-   Prévoir limitation de débit sur recherche, création de ROOM et
    reconnexion.

## 8. Stack technique

**VALIDÉ (Tim, 30/11/2026).**

-   Monorepo TypeScript géré avec pnpm :
    -   `apps/web` : React + Vite + Tailwind CSS (interfaces joueur et
        MDJ).
    -   `apps/server` : Node.js 22 + Fastify (HTTP) + Socket.IO (temps
        réel) + Zod (validation).
    -   `packages/shared` : types, schémas Zod partagés et moteur de jeu
        pur (sans I/O), testable unitairement.
-   Base de données : PostgreSQL, accès via Drizzle ORM, migrations SQL
    versionnées (jamais modifiées une fois appliquées).
-   Hébergement cible : Render (offre gratuite) pour le serveur, Neon
    (offre gratuite) pour PostgreSQL.
-   Photos : stockées dans PostgreSQL (pas de stockage objet externe).
-   Développement local : PostgreSQL installé localement (pas de Docker).
-   Tests : Vitest (unitaires et intégration).

Ne pas introduire de microservices sans besoin mesuré. Les choix
techniques réversibles de détail sont tracés dans `DECISIONS.md`.
