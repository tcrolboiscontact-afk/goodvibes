# Vision produit --- Goodvibes

## 1. Concept

Goodvibes est un jeu de soirée musical multijoueur en présentiel. Chaque
joueur constitue une sélection de morceaux. Le jeu diffuse ces morceaux
dans un ordre aléatoire et les participants doivent identifier leur
propriétaire.

Le jeu doit être immédiatement compréhensible, rapide à rejoindre et
amusant à jouer en groupe.

## 2. Objectifs

-   Faire découvrir ou redécouvrir des musiques.
-   Créer des moments de surprise, de bluff et de discussion.
-   Permettre à tous les joueurs de participer depuis leur téléphone.
-   Donner au MDJ le contrôle de la session sans rendre son rôle
    contraignant.
-   Offrir une expérience fluide même si un joueur perd temporairement
    sa connexion.

## 3. Public et contexte

-   Public : adultes et groupes d'amis.
-   Usage principal : parties en présentiel.
-   Minimum : 3 joueurs.
-   Aucun maximum fonctionnel défini ; une limite technique configurable
    côté serveur est nécessaire.
-   Application initialement conçue comme une webapp responsive.

## 4. Principes produit

1.  **Une ROOM temporaire** : chaque partie vit dans sa ROOM. Compte
    facultatif (Google, avec historique et statistiques personnelles) ou
    mode invité, voir ci-dessous.
2.  **Le MDJ participe** : il joue comme les autres et dispose en plus
    des commandes de gestion.
3.  **Confidentialité des choix** : personne ne doit connaître le
    propriétaire d'un morceau avant sa révélation.
4.  **Une seule source audio pilote** : l'appareil du MDJ lance la
    musique. En mode téléphones seuls, les téléphones des joueurs jouent
    aussi l'extrait, calés sur lui (Tim, 01/12/2026).
5.  **Contrôle humain** : le MDJ peut mettre en pause, reprendre,
    relancer une manche, passer un morceau indisponible et exclure un
    joueur.
6.  **Simplicité** : interface sobre, épurée, moderne et mobile-first.
7.  **Pas de persistance sociale** : pas de profils publics, historiques ou
    statistiques inter-sessions.

## 5. Périmètre fonctionnel

### Inclus

-   Création et configuration de ROOM.
-   Code de salle à 6 caractères et QR code.
-   Inscription avec pseudo et photo obligatoire.
-   Personnalisation temporaire de la photo avec accessoires.
-   Recherche et sélection de morceaux Apple Music.
-   Masquage des morceaux sans extrait audio exploitable.
-   Sélection musicale configurable par le MDJ.
-   Tirage aléatoire des musiques avec contrainte de répartition finale.
-   Lecture des extraits depuis l'appareil du MDJ.
-   Vote, révélation, score et classement.
-   Modes Basique, +18 et Malicieux.
-   Pause, reprise, exclusion et commandes MDJ.
-   Cérémonie finale et récapitulatif de partie.

### Hors périmètre actuel

-   Historique de parties lié aux comptes.
-   Profils publics.
-   Historique de parties entre sessions.
-   Classements globaux.
-   Application native dédiée.
-   Lecture complète des morceaux.
-   Plusieurs fournisseurs musicaux ou couche générique multi-provider.

**Comptes facultatifs — VALIDÉ (Tim, 30/11/2026)** (remplace « pas de compte permanent ») :
on peut jouer en **invité** (comme avant, sans compte) ou se connecter avec
un **compte Google**. Le compte ne garde que l'identifiant Google, l'e-mail,
un pseudo, une photo et des accessoires par défaut (modifiables), préremplis
en rejoignant une ROOM. Toujours aucun historique de parties, aucune
statistique inter-sessions, aucun profil public.

## 6. Identité

-   Nom du produit : **Goodvibes**.
-   Direction visuelle : minimaliste, sobre, moderne et premium.
-   Thèmes : sombre par défaut, mode clair disponible.
-   Animations : discrètes et fluides ; effets festifs réservés aux
    moments clés.
-   Le logo n'est pas prioritaire et ne doit pas bloquer le
    développement.

## 7. Critères de réussite

-   Un groupe peut créer une salle et rejoindre la partie sans aide.
-   Les sélections et votes restent confidentiels.
-   Tous les clients voient les mêmes phases et résultats.
-   Les interruptions réseau ne détruisent pas l'état de la partie.
-   Les scores sont reproductibles et vérifiables.
-   Une partie se termine automatiquement après la dernière musique.
