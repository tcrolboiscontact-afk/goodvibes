# Questions pour Tim

Liste regroupée des points à confirmer. Le développement continue avec un
comportement par défaut (PROPOSITION) en attendant ; voir aussi
`OPEN_QUESTIONS.md`.

## Environnement

- Installer Node 22 et PostgreSQL 17 (je n'ai pas le droit de les installer moi-même sur le PC).

## Propositions à valider (comportement par défaut déjà codé ou prévu)

1. Reprise audio après pause : l'extrait recommence depuis le début. OK ?
2. Titre et artiste affichés pendant l'écoute. OK ?
3. Pochette visible pendant l'écoute, le vote et la révélation. OK ?
4. Rétention : ROOM fermée automatiquement 24 h après la fin de partie ou 24 h d'inactivité ; photos supprimées à la fermeture ; tout le reste supprimé 24 h après. OK ?
5. Statistique « série chanceuse » retirée de la v1. OK ?
6. Morceau passé : aucun point, exclu des statistiques, affiché « passé » au récapitulatif. OK ?
7. Exclusion après lancement = départ (reste dans les calculs). OK ?
8. Même morceau choisi par deux joueurs : joué deux fois. OK ?
9. Pause automatique si le MDJ se déconnecte pendant l'écoute ou le vote. OK ?
10. File de lecture : seule contrainte = les deux dernières musiques ont des propriétaires différents. OK ?
11. Un choix de vote non confirmé à la fin des 20 s ne compte pas (= non-vote). OK ?
12. Pseudos uniques dans une ROOM (sans tenir compte des majuscules). OK ?
