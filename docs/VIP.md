# Statut VIP

Demandé par Tim le 02/12/2026. Abonnement prévu à **2,99 € par mois**. Le paiement Stripe sera branché plus tard. Pour l'instant, le statut est donné ou retiré uniquement par un administrateur.

## Avantages (VALIDÉS par Tim)

| Avantage | Détail | Où |
|---|---|---|
| Parties en ligne | 3 par heure glissante (au lieu de 1) | `VIP_RULES.onlineGamesPerHour`, `onlineEngine.nextGameAt` |
| Manches bonus | Dès qu'un VIP est dans la partie (seul ou non) : une manche bonus par VIP présent au départ, **2 au plus**, pour **toute la salle** | `bonusRoundsFor`, `onlineEngine.start` |
| Chances des manches bonus | Tube, Classique et Légende **x2** sur ces manches seulement (ex. une Légende passe d'environ 0,15 % à 0,3 % par tirage) | `VIP_RULES.bonusHighRarityBoost`, `drawTracks(…, { highBoost })` |
| Animation | Avant la première manche bonus (6 s) : « Offert par les VIP », photo, pseudo, effet et titre de chaque VIP | phase `bonus`, `BonusIntro` dans `Online.tsx` |
| Gains | x2 en Disques d'or et x1,5 en Disques de diamant sur tous les gains : succès, bonnes réponses (doublons), artiste, podium, collections complétées, parties entre amis | `credit()` dans `wallet.ts` |
| Cosmétiques exclusifs | 1 par catégorie : bannière « Club Diamant », contour « Diamant VIP », animation de podium « Pluie de diamants », emote « Diamant », titre « VIP Diamant », effet de pseudo « Diamant » | `vip: true` dans les catalogues |
| Logo diamant | À côté du pseudo partout : compte, amis, salle d'attente, parties (entre amis et en ligne), classements, écran de fin | `StyledName vip`, `VipBadge` |

Les comptes administrateurs gardent leur délai spécial (30 s ou 1 min) même s'ils sont VIP. Les cosmétiques exclusifs restent possédés tant que le statut est actif. À l'expiration, ils sont retirés de l'affichage, comme un cosmétique non possédé.

## Avantages ajoutés le 02/12/2026 (idées 1, 3 et 4 retenues par Tim)

| Avantage | Détail | Où |
|---|---|---|
| Partie bonus du jour | Une toutes les 24 h (délai glissant depuis la dernière), possible même quand les 3 parties de l'heure sont jouées. Comptée seulement si la partie démarre | bouton « Jouer ma partie bonus du jour » ; `vipPerks.dailyGameReadyAt` |
| Carte offerte du mois | VALIDÉ par Tim (02/12/2026) : une carte manquante au choix (touche une silhouette) dans une collection possédée à **80 %** au moins et pas terminée. Une par mois, heure de Paris | `POST /api/collection/:key/gift` |
| Indices sur les silhouettes | Style musical et année de sortie des cartes manquantes (jamais le titre ni l'artiste) | `detail(…, hints)` |
| Partie au style choisi | Une par jour (heure de Paris) : partie 100 % dans un style. La salle ne réunit que ceux qui ont choisi ce style, ou les amis invités. Si le catalogue manque de morceaux dans ce style, la partie est complétée avec d'autres styles | `drawTracks(…, { style })` |

Les usages sont enregistrés dans `vip_perk_uses` (migration 0015), de façon unique par jour ou par mois.

## Ma salle et avatar (02/12/2026, docs/MA_SALLE.md)

Exclusivités VIP (possédées tant que le statut est actif, masquées sans être effacées à
l'expiration) : décor **Salon VIP**, **2 cadres de cartes en plus**, meubles **Piano à queue
doré** et **Jukebox diamant**, enseigne **Néon diamant VIP**, avatar **Costume diamant**,
**Combinaison glacier**, **Couronne diamant**, **Chaîne diamant**. Jamais dans les coffres.

## Valeurs par défaut (PROPOSITION, à valider)


- **Diamants x1,5 arrondis au plus proche** : 1 donne 2, 2 donne 3, 3 donne 5 (4,5 arrondi), 4 donne 6.
- **Manches bonus hors classement** : la carte est gagnée et l'artiste rapporte ses Disques d'or, mais le podium ne compte que les 8 manches normales. Cela reste juste pour les joueurs non VIP de la salle.
- Plafond de 24 h des parties entre amis : un VIP touche le double du plafond.
- Durées proposées dans l'interface admin : 1 mois, 3 mois, 1 an ou sans fin.
- Notification « partie de nouveau disponible » : envoyée 1 h après la dernière partie, comme pour les autres comptes.

## Interface admin

- Elle est cachée à l'adresse **`/coulisses`** : aucun lien n'y mène.
- Elle est réservée par le serveur aux codes amis **7E09-5153** et **F03B-6785** (`ADMIN_FRIEND_CODES` dans `apps/server/src/accounts/vip.ts`).
- Pour tout autre compte, la page affiche « Page introuvable » et les routes `/api/admin/*` répondent 404.
- Fonctionnement : on cherche un compte par son code ami, on choisit une durée, on clique sur « Rendre VIP ». Les VIP actifs sont listés, avec un bouton « Retirer ».
- Chaque commande exige le jeton CSRF et est journalisée dans la table `admin_actions` (qui, quoi, pour qui, quand).

## Données (migration 0014)

- `user_profiles.vip_since`, `vip_until` (vide : sans fin) et `vip_source` (`admin` ou `stripe`). Le statut est actif si `vip_since` est renseigné et que `vip_until` est vide ou à venir.
- `admin_actions` : journal des commandes d'administration.
- Stripe, plus tard : le webhook d'abonnement remplira `vip_source = 'stripe'` et repoussera `vip_until` à chaque paiement. Les identifiants client et abonnement Stripe iront dans une nouvelle table, avec une nouvelle migration.

## Pour tous les joueurs : « Ajouter en ami » en fin de partie

- L'écran de fin d'une partie en ligne liste les joueurs de la partie, avec un bouton « Ajouter en ami » (ou « Accepter en ami », « Demande envoyée », « Ami »).
- Le serveur vérifie que les deux comptes ont joué une même partie en ligne dans les dernières 24 h (`POST /api/online/players/:userId/friend`). Aucun code ami n'est exposé.
