# Musicover --- Documentation de développement

Cette documentation constitue la référence produit et technique de
Musicover. Elle est destinée aux développeurs et à Claude Code.

## Présentation

Musicover est un jeu musical multijoueur en présentiel. Un joueur crée
une ROOM et devient maître du jeu (MDJ). Chaque participant choisit des
musiques via Apple Music. Les extraits sont diffusés uniquement depuis
l'appareil du MDJ. Après chaque écoute, les joueurs devinent à qui
appartient la musique.

Le jeu est pensé d'abord pour les smartphones, avec un écran principal
facultatif. Il ne nécessite pas de comptes utilisateurs permanents.

## Documents

  Fichier                    Contenu
  -------------------------- ----------------------------------------------
  `VISION.md`                Vision, objectifs et périmètre
  `GAME_DESIGN.md`           Parcours et déroulement du jeu
  `GAME_RULES.md`            Règles, points, modes et cas particuliers
  `UX_UI.md`                 Interfaces, affichages et direction visuelle
  `TECH_ARCHITECTURE.md`     Architecture cible et exigences techniques
  `DATA_MODEL.md`            Données, entités et cycle de vie
  `API_SECURITY.md`          API, confidentialité et sécurité
  `IMPLEMENTATION_PLAN.md`   Phasage de réalisation et tests
  `OPEN_QUESTIONS.md`        Décisions restantes et risques à lever
  `CLAUDE.md`                Consignes de travail pour Claude Code

## Statut des décisions

-   **VALIDÉ** : décision explicitement prise.
-   **PROPOSITION** : recommandation à confirmer.
-   **À DÉCIDER** : information manquante, ne pas inventer.
-   **RISQUE / À VÉRIFIER** : point pouvant bloquer la mise en
    production.

## Règles de travail

1.  Lire `CLAUDE.md` et les documents concernés avant toute
    modification.
2.  Ne jamais modifier une règle validée sans demande explicite.
3.  Ne jamais transformer une proposition ou un point à décider en
    décision validée.
4.  Toute évolution doit mettre à jour les documents concernés.
5.  Les règles de jeu et les calculs de score doivent être testés
    automatiquement.
6.  Ne jamais exposer au client l'association secrète entre un morceau
    et son propriétaire.
7.  Ne pas commencer par une architecture complexe ou distribuée :
    privilégier une application simple, fiable et maintenable.

## Démarrage du développement

La stack est validée (voir `docs/TECH_ARCHITECTURE.md`). Les documents
de spec sont dans `docs/`. Les choix techniques de détail sont tracés
dans `docs/DECISIONS.md`.

Voir la section « Développement local » ci-dessous.
