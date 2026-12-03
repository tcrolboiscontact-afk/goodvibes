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

17. ~~Éditeur et contact~~ Réglé : Riann Chagaar, tcrolbois.contact@gmail.com (`apps/web/src/lib/legal.ts`). Textes à faire relire : ce n'est pas un avis juridique.
18. ~~Âge minimum du compte~~ Réglé : 15 ans (validé par Tim).
19. ~~Accueil sans Google~~ Réglé : « Mode invité » seulement (validé par Tim).

## Succès et cosmétiques (01/12/2026)

20. Liste des 22 succès, seuils, raretés et styles codés (voir `packages/shared/src/achievements.ts` et la garde-robe). À ajuster selon tes envies.
21. Un succès acquis reste acquis même si tu effaces ton historique. OK ?

## Boutique et Disques (01/12/2026)

22. Gains et prix proposés (`packages/shared/src/shop/economy.ts`) : partie 20 dorés + 3 par bonne réponse + 30/20/10 pour le podium, 1 diamant par victoire, plafond 400 dorés et 3 diamants par 24 h ; prix 150 / 400 / 1 000 dorés, 25 et 60 diamants. À ajuster.
23. Conversion dorés vers diamants : aucune pour l'instant. En veux-tu une ?
24. Les invités ne gagnent rien. OK ?
25. (Réglé) Comptes Créateur : plus aucun script SQL à lancer, le serveur reconnaît les deux codes amis tout seul. Pour en ajouter un, il suffit de l'ajouter dans `apps/server/src/accounts/creators.ts`.

## Comptes sans Google (02/12/2026)

26. Compte sans Google = identifiant + mot de passe, sans e-mail (aucun service d'envoi gratuit en place). Conséquence : un mot de passe oublié ne peut pas être récupéré, sauf si un compte Google a été lié. Plus tard, on pourra ajouter un e-mail facultatif de récupération (il faudra un service d'envoi, par exemple Brevo ou Resend en offre gratuite). OK pour l'instant ?
27. Un compte Google déjà utilisé par un autre compte Goodvibes ne peut pas être lié (pas de fusion de deux comptes). OK ?

## Goodvibes en ligne (02/12/2026)

28. Raretés proposées : Face B, Single, Hit, Tube, Classique, Légende, réparties selon la popularité Deezer dans le catalogue (3 % Légende, 6 % Classique, 11 % Tube, 18 % Hit, 27 % Single, 35 % Face B). Tirage garanti : 1 Tube ou plus (70 / 22 / 8 %) et 2 Single ou Hit par partie. OK ?
29. Montants proposés : podium 40 / 25 / 15 Disques d'or (+1 diamant au 1er), doublon 2 à 20 dorés selon la rareté, collection complétée 50 à 600 dorés + 1 à 3 diamants. Pas de podium en solo ni sans bonne réponse. À ajuster ?
30. Récompenses de collection : seulement des Disques pour l'instant. Veux-tu aussi des cosmétiques (par exemple un titre « Collectionneur ») ?
31. Quitter l'appli : 3 s de tolérance avant d'être sorti de la partie (pour une notification). OK ?
32. Une partie quittée en salle d'attente (avant le départ) ne compte pas dans la limite d'une heure. OK ?
33. Bonus artiste : 15 Disques d'or pour un artiste confidentiel (moins de 20 000 fans Deezer) jusqu'à 2 pour une star (15 millions de fans), 6 si inconnu. Le bonus compte aussi après avoir trouvé le titre. OK ?
34. Invitation en ligne : la salle d'attente reste ouverte au moins 30 s après une invitation, 2 minutes au plus au total (sinon l'ami n'a pas le temps d'arriver). OK ?
35. Série de jours : +5 % de chances de Tube, Classique et Légende par jour d'affilée à partir du 2e jour, jusqu'à +30 % au bout de 7 jours ; un jour manqué remet à zéro ; jour compté à l'heure de Paris ; à plusieurs, moyenne des bonus des joueurs. OK, ou plus fort (par exemple +10 %/jour, plafond +50 %) ?
36. Raretés : sans série, un Classique tombe environ 1 partie sur 13 et une Légende 1 partie sur 57 (voir `docs/EN_LIGNE.md`). Ça te va, ou encore plus rare ?
37. Styles de la collection : 16 styles (Jeux vidéo, Films & séries, Rap, R&B, Électro, Metal, Rock, Variété, K-pop, Latino, Afro, Jazz, Classique, Country, Enfants, Pop). Un style à ajouter ou fusionner ?
38. Succès et cosmétiques du mode en ligne (02/12/2026, docs/COSMETIQUES.md section 7) : 24 succès (de 1 partie à 200 parties, de 10 à 1 500 cartes, 1 et 10 Légendes, 10 collections, 3 victoires d'affilée, partie parfaite…). (Les cadres de carte ont été retirés le 02/12.) Objectifs, récompenses et prix (barème habituel par rareté) à ajuster ?
39. VIP (docs/VIP.md) : diamants x1,5 arrondis au plus proche (1 donne 2, 2 donne 3) ; manches bonus hors classement (carte gagnée, podium sur les 8 manches seulement). OK ?
40. [RÉPONDU 02/12/2026 : « ça me va », seuil de 80 % et choix libre VALIDÉS] Carte offerte VIP du mois : possible dès 80 % de la collection, et on choisit n'importe quelle silhouette (même une Légende). OK, ou seulement une carte au hasard ?

## Ma salle, avatar et coffres (02/12/2026, docs/MA_SALLE.md)

41. Ma salle : Disquaire à 400 Disques dorés, 6 cadres pour tous et 2 de plus pour les VIP, visite réservée aux amis, pas de notification quand on reçoit un j'aime. OK ?
42. Avatar : pièces offertes à tous (6 teintes de peau, 3 visages, 4 coiffures, couleur de cheveux libre parmi 12, T-shirt et sweat), les autres en boutique au barème habituel (150 / 400 / 1 000 dorés, 25 / 60 diamants). Les accessoires emoji posés sur la photo ne s'appliquent pas à l'avatar. OK ?
43. Coffres : 1 coffre au gagnant d'une partie en ligne à plusieurs ; seul, 2 % de chances ; il faut au moins 1 bonne réponse. Contenu : toujours 60 à 150 Disques dorés ; 70 % de chances d'un cosmétique qu'on n'a pas (Commun 45 %, Rare 32 %, Épique 16 %, Légendaire 6 %, Mythique 1 %), sinon 3 à 8 diamants ; 25 % de chances d'une carte en plus. Les VIP gagnent x2 / x1,5 sur les Disques du coffre. 4 pièces « coffre seulement » pour commencer (Club coucher de soleil, Sweat néon, Perfecto doré, Casque en or). OK, ou plus/moins généreux ?
44. Meubles et VIP : 3 places par salle (2 meubles au sol de part et d'autre de l'avatar, 1 enseigne néon au mur qui remplace celle du décor) ; Plante offerte, autres meubles au barème habituel ; exclusivités VIP : Salon VIP, Piano à queue doré, Jukebox diamant, Néon diamant, Costume diamant, Combinaison glacier, Couronne diamant, Chaîne diamant. Plus de places (par exemple 1 de plus pour les VIP) ou d'autres meubles à ajouter ?

## Avatar illustré Higgsfield (03/12/2026, docs/AVATAR.md)

45. Avatar illustré (124 pièces) : tout est en PROPOSITION. Offerts à tous : 6 teintes, 14 couleurs de cheveux, 8 coiffures, 2 hauts, 2 bas, 2 paires de chaussures. Raretés réparties sur les autres pièces (prix au barème habituel 150 / 400 / 1 000 dorés, 25 / 60 diamants). Coffres seulement : Sweat néon, Baskets running, Bonnet grenouille, Pendentifs vinyle, Pendentif note. Exclusivités VIP : Couronne, Chaîne dorée, Lunettes futuristes, Kimono streetwear. Les anciennes pièces achetées donnent leurs équivalents (par exemple ancien perfecto = nouvelle veste + jean), sans remboursement en Disques. OK, ou d'autres choix (pièces offertes, prix, remboursement) ?
46. Couleur des vêtements (03/12/2026) : 16 couleurs au choix, gratuites, sur les 70 pièces qui ont une couleur unie (une seule zone par pièce : la couleur dominante). OK gratuit, ou payant / réservé à certaines raretés ?

## Salles illustrées (03/12/2026, docs/SALLES_ILLUSTREES.md)

47. Salles illustrées : déblocage des décors proposé (Chambre d'ado offerte et décor par défaut ; Garage, Disquaire, Karaoké, Studio et Boîte de nuit en boutique ; Backstage en coffres seulement ; Toit-terrasse et Scène de concert par succès ; Salon VIP pour les VIP ; ceux qui ont la Boîte de nuit la gardent), 16 meubles et 4 néons en plus au barème habituel, forme et palier des trophées selon le succès (bronze à diamant selon la rareté de sa récompense). OK ?
