# Plan d'implémentation --- Musicover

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

-   [ ] Initialiser le dépôt et l'environnement.
-   [ ] Mettre en place les environnements dev/test/prod.
-   [ ] Créer les entités ROOM et Player.
-   [ ] Créer une ROOM avec code à 6 caractères.
-   [ ] Générer QR code et lien.
-   [ ] Rejoindre une ROOM.
-   [ ] Créer sessions temporaires et reconnexion.
-   [ ] Implémenter le lobby et la présence temps réel.
-   [ ] Tester la limite minimale de 3 joueurs.

Livrable : plusieurs appareils peuvent rejoindre une salle et rester
synchronisés.

## 4. Phase 2 --- Identité et sélection musicale

-   [ ] Pseudo et photo obligatoire.
-   [ ] Capture/import photo.
-   [ ] Recadrage.
-   [ ] Accessoires photo (bibliothèque initiale visée : 30--50).
-   [ ] Intégration Apple Music Catalog.
-   [ ] Recherche titre/artiste/album.
-   [ ] Affichage pochettes et métadonnées.
-   [ ] Masquage des titres sans preview.
-   [ ] Ajout/suppression/remplacement.
-   [ ] Interdiction de doublon dans la sélection d'un joueur.
-   [ ] Autorisation du même morceau chez plusieurs joueurs.

Livrable : chaque joueur peut compléter sa sélection privée.

## 5. Phase 3 --- Moteur de jeu

-   [ ] Machine à états de ROOM.
-   [ ] Validation des préconditions de lancement.
-   [ ] Tirage Malicieux.
-   [ ] Génération de la file aléatoire avec contrainte finale.
-   [ ] Début/fin de lecture.
-   [ ] Vote modifiable avant confirmation.
-   [ ] Verrouillage à confirmation.
-   [ ] Échéance serveur de 20 secondes.
-   [ ] Vote leurre du propriétaire.
-   [ ] Calcul mode Basique.
-   [ ] Calcul mode +18.
-   [ ] Journal de score.
-   [ ] Classement en direct.
-   [ ] Révélation progressive.
-   [ ] Pause/reprise.
-   [ ] Redémarrage et passage de morceau par MDJ.

Livrable : partie complète jouable avec données de test et audio simulé.

## 6. Phase 4 --- Audio Apple Music

À développer seulement après validation technique et juridique : - \[ \]
Génération et sécurisation du Developer Token. - \[ \] Lecture d'un
extrait depuis le navigateur MDJ. - \[ \] Synchronisation des événements
de lecture. - \[ \] Gestion des erreurs et titres indisponibles. - \[ \]
Synchronisation du compte à rebours. - \[ \] Pause/reprise. - \[ \]
Vérification sur navigateurs et appareils cibles.

Livrable : lecture fiable depuis l'appareil MDJ uniquement.

## 7. Phase 5 --- Fin de partie et récapitulatif

-   [ ] Fin automatique après dernière musique.
-   [ ] Cérémonie du podium.
-   [ ] Départage par bonnes réponses.
-   [ ] Égalités multiples si le départage ne suffit pas.
-   [ ] Statistiques finales.
-   [ ] Récapitulatif complet sur téléphone.
-   [ ] Conservation jusqu'à fermeture/expiration de ROOM.

## 8. Phase 6 --- Qualité, sécurité et finition

-   [ ] Tests de charge avec plusieurs appareils.
-   [ ] Tests de déconnexion/reconnexion à chaque phase.
-   [ ] Tests de fuite du propriétaire et des votes.
-   [ ] Tests des droits MDJ.
-   [ ] Tests de purge.
-   [ ] Accessibilité et responsive.
-   [ ] Tests sur iOS Safari et Android Chrome.
-   [ ] Logs et supervision sans données sensibles.
-   [ ] Documentation de déploiement et sauvegarde.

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
