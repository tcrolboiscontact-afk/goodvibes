# Plan d'implémentation --- Musicover

> **Avancement (30/11/2026)** : phases 1 à 5 réalisées (phase 4 en développement isolé) (lecture des extraits Apple
> en développement via un élément audio du navigateur MDJ ; MusicKit en phase 4).
> Les comportements marqués PROPOSITION sont listés dans `OPEN_QUESTIONS.md`.

## 1. Règle générale

Développer par étapes verticales et testables. Ne pas construire toutes
les interfaces avant de valider le modèle de jeu et la synchronisation.
Ne pas coder les fonctionnalités dont les décisions structurantes sont
encore ouvertes.

## 2. Phase 0 --- Décisions et fondations

-   [ ] Choisir frontend, backend, base de données et hébergement.
-   [ ] Définir le modèle de déploiement et les coûts.
-   [ ] Vérifier juridiquement l'utilisation d'Apple Music dans ce jeu.
-   [ ] Vérifier les conditions et modalités techniques du Developer
    Token.
-   [ ] Définir la durée de rétention et la purge.
-   [ ] Définir le comportement de reprise audio après pause.
-   [ ] Clarifier l'algorithme de contrainte de fin de file musicale.

Livrable : décisions techniques et risques levés.

## 3. Phase 1 --- Squelette et ROOM

-   [x] Initialiser le dépôt et l'environnement.
-   [ ] Mettre en place les environnements dev/test/prod.
-   [x] Créer les entités ROOM et Player.
-   [x] Créer une ROOM avec code à 6 caractères.
-   [x] Générer QR code et lien.
-   [x] Rejoindre une ROOM.
-   [x] Créer sessions temporaires et reconnexion.
-   [x] Implémenter le lobby et la présence temps réel.
-   [x] Tester la limite minimale de 3 joueurs.

Livrable : plusieurs appareils peuvent rejoindre une salle et rester
synchronisés.

## 4. Phase 2 --- Identité et sélection musicale

-   [x] Pseudo et photo obligatoire.
-   [x] Capture/import photo.
-   [x] Recadrage.
-   [x] Accessoires photo (bibliothèque initiale visée : 30--50).
-   [x] Succès et cosmétiques de pseudo pour les comptes (titres, effets, garde-robe ; demande de Tim, 01/12/2026).
-   [x] Intégration Apple Music Catalog (recherche iTunes Search en développement ; API Apple Music préparée).
-   [x] Recherche titre/artiste/album.
-   [x] Affichage pochettes et métadonnées.
-   [x] Masquage des titres sans preview.
-   [x] Ajout/suppression/remplacement.
-   [x] Interdiction de doublon dans la sélection d'un joueur.
-   [x] Autorisation du même morceau chez plusieurs joueurs.

Livrable : chaque joueur peut compléter sa sélection privée.

## 5. Phase 3 --- Moteur de jeu

-   [x] Machine à états de ROOM.
-   [x] Validation des préconditions de lancement.
-   [x] Tirage Malicieux.
-   [x] Génération de la file aléatoire avec contrainte finale.
-   [x] Début/fin de lecture.
-   [x] Vote modifiable avant confirmation.
-   [x] Verrouillage à confirmation.
-   [x] Échéance serveur de 20 secondes.
-   [x] Vote leurre du propriétaire.
-   [x] Calcul mode Basique.
-   [x] Calcul mode +18.
-   [x] Journal de score.
-   [x] Classement en direct.
-   [x] Révélation progressive.
-   [x] Pause/reprise.
-   [x] Redémarrage et passage de morceau par MDJ.

Livrable : partie complète jouable avec données de test et audio simulé.

## 6. Phase 4 --- Audio Apple Music

À développer seulement après validation technique et juridique.

> **État (30/11/2026)** : intégration de développement isolée réalisée (jeton développeur signé côté serveur, MusicKit JS sur l'appareil du MDJ, durée d'extrait mesurée, repli audio). Inactive tant que les identifiants Apple ne sont pas configurés ; validation juridique toujours ouverte ; rien n'est déployé.

 - \[ \]
Génération et sécurisation du Developer Token. - \[ \] Lecture d'un
extrait depuis le navigateur MDJ. - \[ \] Synchronisation des événements
de lecture. - \[ \] Gestion des erreurs et titres indisponibles. - \[ \]
Synchronisation du compte à rebours. - \[ \] Pause/reprise. - \[ \]
Vérification sur navigateurs et appareils cibles.

Livrable : lecture fiable depuis l'appareil MDJ uniquement.

## 7. Phase 5 --- Fin de partie et récapitulatif

-   [x] Fin automatique après dernière musique.
-   [x] Cérémonie du podium.
-   [x] Départage par bonnes réponses.
-   [x] Égalités multiples si le départage ne suffit pas.
-   [x] Statistiques finales.
-   [x] Récapitulatif complet sur téléphone.
-   [x] Conservation jusqu'à fermeture/expiration de ROOM.

## 8. Phase 6 --- Qualité, sécurité et finition

-   [ ] Tests de charge avec plusieurs appareils (25 connexions simultanées testées automatiquement ; essai réel à faire).
-   [x] Tests de déconnexion/reconnexion à chaque phase.
-   [x] Tests de fuite du propriétaire et des votes.
-   [x] Tests des droits MDJ.
-   [x] Tests de purge.
-   [ ] Accessibilité et responsive.
-   [ ] Tests sur iOS Safari et Android Chrome (à faire par Tim sur de vrais téléphones).
-   [x] Logs et supervision sans données sensibles.
-   [x] Documentation de déploiement et sauvegarde.

## 9. Tests métier indispensables

-   Exactement 50 % de bonnes réponses donne 0 point au propriétaire.
-   0 bonne réponse donne +2 au propriétaire.
-   Une bonne réponse sur un nombre de votes inférieur à 50 % donne +1
    au propriétaire.
-   Le propriétaire ne gagne jamais le point de bonne réponse sur sa
    propre musique.
-   Son vote leurre est ignoré.
-   Un vote confirmé ne peut plus être modifié.
-   Un vote tardif est refusé.
-   Un joueur parti après lancement reste dans les calculs.
-   Une déconnexion temporaire restaure l'état.
-   Malicieux tire `floor(N/3)` joueurs.
-   Le nombre de titres par joueur respecte exactement la configuration
    MDJ, plus le bonus Malicieux éventuel.
-   Les deux dernières musiques restantes ne peuvent pas avoir le même
    propriétaire, selon la règle à formaliser.
-   Pause/reprise conserve les données et les échéances attendues.
