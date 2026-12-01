# Questions pour Tim

Liste regroupée des points à confirmer. Le développement continue avec un
comportement par défaut (PROPOSITION) en attendant ; voir aussi
`OPEN_QUESTIONS.md`.

## Environnement

- (Réglé) Node 22 et PostgreSQL 17 installés.
- Pour `pnpm dev` : créer la base et le fichier `.env` (voir DEMARRAGE.md).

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
13. Mode +18 : les points sont-ils aussi comptés (classement) en plus des gorgées ? (codé : oui)
14. Révélation : 8 s puis 20 s de transition, OK ? Ou la révélation fait-elle partie des 20 s ?
15. ~~Vote écourté ?~~ Réglé : 2 s dès que tous les joueurs connectés ont voté (validé le 30/11).
16. Relancer une manche efface les votes de cette manche. OK ?

## Accueil et pages légales (01/12/2026)

17. CGU / confidentialité : nom de l'éditeur et e-mail de contact à fournir (champs entre crochets dans `apps/web/src/lib/legal.ts`). Textes à faire relire : ce n'est pas un avis juridique.
18. Âge minimum pour créer un compte : 15 ans (majorité numérique en France) proposé. OK ?
19. Sans Google activé, l'accueil affiche « Mode invité » à la place des boutons de compte. OK, ou préférer un bouton grisé « bientôt » ?
