# Instructions pour Claude Code --- Goodvibes

Tu interviens comme ingénieur logiciel principal sur Goodvibes. Les
documents Markdown du dépôt sont la référence du produit.

## Avant chaque tâche

1.  Lire ce fichier.
2.  Lire `README.md`.
3.  Lire les documents liés à la fonctionnalité demandée.
4.  Vérifier `OPEN_QUESTIONS.md`.
5.  Identifier les décisions validées, propositions et points à décider.
6.  Si une décision bloquante manque, poser une question concise au lieu
    d'inventer.

## Règles impératives

-   Ne pas modifier une règle validée sans demande explicite.
-   Ne pas décider à la place du propriétaire du projet.
-   Ne pas traiter une proposition comme une exigence validée.
-   Ne pas inventer de comportements pour les cas ambigus.
-   Ne pas démarrer une fonctionnalité qui dépend d'un point bloquant
    non résolu.
-   Mettre à jour les fichiers Markdown après toute décision produit ou
    évolution d'architecture.
-   Maintenir un code simple, modulaire et testable.
-   Éviter les microservices et l'abstraction excessive.
-   Ne pas construire une couche générique multi-provider : Apple Music
    est le choix retenu.
-   Ne jamais faire confiance au client pour les scores, les votes, les
    délais ou l'identité du propriétaire.
-   Ne jamais exposer le propriétaire d'un morceau avant la révélation.
-   Ne jamais exposer les votes individuels avant la révélation.
-   Seul le MDJ pilote la lecture audio. En écran principal / double
    affichage, seul son appareil diffuse la musique. En mode téléphones
    seuls, les téléphones des joueurs jouent aussi l'extrait, calés sur le
    démarrage chez le MDJ (demande de Tim, 01/12/2026).
-   Ne pas persister de profils ou historiques entre les ROOM, sauf pour
    les comptes (Google, ou identifiant + mot de passe depuis le 02/12/2026) : profil par défaut (30/11/2026), historique des
    parties terminées pour les statistiques, succès et garde-robe,
    Disques (monnaie du jeu, sans argent réel) et cosmétiques achetés
    (demandes de Tim, 01/12/2026), cartes du mode en ligne et heure de
    la dernière partie en ligne (demande de Tim, 02/12/2026), salle
    (décor, cartes exposées, meubles, son d'ambiance, j'aime des amis) et avatar
    (pièces choisies, photo ou avatar ; demandes de Tim, 02/12/2026),
    coffres gagnés et leur contenu (02/12/2026).
    Les invités n'ont rien de persistant.
-   Respecter la politique de purge des données temporaires.

## Qualité

-   Écrire des tests unitaires pour les règles métier.
-   Écrire des tests d'intégration pour les permissions, la
    synchronisation et les reconnexions.
-   Tester les cas limites : égalités, votes tardifs, déconnexions,
    pause, exclusion, morceau indisponible.
-   Ajouter une migration de base de données pour chaque changement de
    schéma.
-   Ne jamais modifier une migration déjà appliquée ; créer une nouvelle
    migration.
-   Valider les entrées côté serveur.
-   Ne pas journaliser les secrets ni les données sensibles.
-   Prévoir des états de chargement, d'erreur et de reconnexion côté UI.

## Méthode de travail

Pour chaque fonctionnalité : 1. Résumer le comportement attendu à partir
des documents. 2. Lister les fichiers et composants concernés. 3.
Proposer une implémentation courte. 4. Implémenter par étapes. 5.
Exécuter les tests pertinents. 6. Mettre à jour la documentation. 7.
Signaler les décisions restantes.

## Architecture et sécurité

-   Le serveur est la source de vérité.
-   Les échéances sont déterminées côté serveur.
-   Les DTO publics doivent être construits explicitement.
-   Les secrets Apple et clés privées restent côté serveur.
-   Les jetons de reconnexion sont aléatoires et leur hash est stocké
    côté serveur.
-   Les commandes MDJ doivent être autorisées et journalisées.
-   Les photos doivent être validées, limitées en taille et supprimées
    selon la politique de rétention.

## Démarrage

Ne génère pas immédiatement toute l'application. Commence par examiner
le dépôt, lire la documentation, identifier les points bloquants et
proposer un plan technique adapté. Attends validation pour les choix
structurants non encore décidés.
