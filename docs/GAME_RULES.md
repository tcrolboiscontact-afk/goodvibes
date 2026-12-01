# Règles de jeu --- Musicover

Ce document est la référence des règles métier. Les calculs doivent être
implémentés côté serveur et couverts par des tests unitaires.

## 1. Paramètres configurés par le MDJ

-   Nombre de musiques par joueur : librement défini par le MDJ.
-   Durée d'écoute : non configurable ; durée de l'extrait Apple
    disponible.
-   Durée du vote : 20 secondes.
-   Transition entre manches : 20 secondes.
-   Mode de jeu : Basique ou +18.
-   Variante +18 : « Petite soif » ou « Bois la tasse ».
-   Mode Malicieux : activé ou désactivé.
-   Nombre de musiques en mode Malicieux (demande de Tim, 01/12/2026) :
    « +1 pour un tiers » (règle d'origine, par défaut) ou « aléatoire
    min–max » avec un minimum et un maximum par joueur (voir §4 bis).
-   Configuration d'affichage : écran principal, téléphones, double
    affichage.

## 2. Mode Basique --- points

Pour une musique appartenant à un joueur donné :

-   Les votes des autres joueurs constituent les votes éligibles.
-   Le vote du propriétaire est enregistré mais exclu du dénominateur,
    des bonnes réponses et des points.
-   Chaque joueur ayant correctement identifié le propriétaire gagne
    **+1 point**.
-   Le propriétaire gagne :
    -   **+2 points** si personne ne l'a identifié ;
    -   **+1 point** si au moins une personne, mais moins de 50 % des
        votants éligibles, l'a identifié ;
    -   **0 point** si au moins 50 % des votants éligibles l'ont
        identifié.

La frontière exacte est donc inclusive : exactement 50 % donne 0 point
au propriétaire.

### Précisions

-   Le propriétaire ne peut pas gagner le point de bonne réponse sur sa
    propre musique.
-   Le vote du propriétaire est un leurre, jamais une réponse
    comptabilisée.
-   Les votes sont immuables après confirmation.
-   Aucun vote n'est accepté après la fin du délai.

### Dénominateur des 50 % et non-votants

**VALIDÉ (Tim, 30/11/2026).**

-   Les « votants éligibles » d'une manche sont **tous les joueurs non
    propriétaires présents au lancement de la partie**, qu'ils aient
    voté ou non.
-   Un non-vote (joueur déconnecté, parti après lancement, ou délai
    expiré sans vote confirmé) compte comme une **mauvaise réponse** :
    il reste dans le dénominateur et ne rapporte rien.
-   PROPOSITION : un joueur exclu après lancement est traité comme un
    départ (voir `OPEN_QUESTIONS.md`) et reste donc dans le
    dénominateur.
-   PROPOSITION : un choix sélectionné mais non confirmé à l'échéance
    n'est pas comptabilisé (seule la confirmation rend un vote
    effectif).

Exemple : 6 joueurs au lancement → 5 votants éligibles pour chaque
musique. 2 bonnes réponses, 1 joueur déconnecté sans vote, 2 mauvaises
réponses : 2/5 = 40 % → +1 au propriétaire.

## 3. Mode +18

Le MDJ choisit une variante avant le lancement. Le jeu doit toujours
proposer une option « Je passe », sans pénalité et sans pression à
consommer de l'alcool. Les messages parlent de gorgées, jamais de
verres.

### Petite soif

-   Si au moins 50 % des votants éligibles identifient le propriétaire :
    seul le propriétaire boit 1 gorgée.
-   Sinon : personne ne boit.
-   Les joueurs ayant correctement deviné ne boivent jamais dans cette
    variante.

### Bois la tasse

-   Si personne n'identifie le propriétaire : tous les autres joueurs
    (pas le propriétaire) boivent 1 gorgée.
-   Si au moins un joueur identifie le propriétaire : le propriétaire
    boit autant de gorgées qu'il y a de bonnes réponses ; les autres ne
    boivent rien.

### Messages individuels

Afficher sur les téléphones le nombre de gorgées et la raison. Exemple :
« 3 joueurs t'ont découvert --- 3 gorgées ».

L'option « Je passe » doit rester disponible à tout moment où une
consigne de consommation est affichée. Elle n'a aucun impact sur le
score.

## 4. Mode Malicieux

-   Activable ou désactivable par le MDJ.
-   Tirage après fermeture des inscriptions et juste avant la sélection
    musicale.
-   Tirer aléatoirement `floor(N / 3)` joueurs parmi tous les joueurs
    qui jouent : MDJ inclus en mode téléphones seuls ; MDJ exclu en double
    affichage (VALIDÉ (Tim, 30/11/2026)).
-   Chaque joueur tiré doit choisir exactement une musique
    supplémentaire.
-   Le joueur sait qu'il a une musique supplémentaire.
-   Les autres joueurs ne savent pas qui a été tiré.
-   Maximum : une musique supplémentaire par joueur sélectionné.

Exemples de validation : - 4 joueurs → 1 joueur tiré. - 5 → 1. - 6 →
2. - 8 → 2. - 9 → 3. - 12 → 4. - 15 → 5.

## 4 bis. Mode Malicieux : nombre aléatoire entre un minimum et un maximum

**Demande de Tim (01/12/2026).** Option du mode Malicieux, pour plus
d'aléatoire (ex. un joueur a 2 musiques, un autre 4).

-   Le MDJ choisit, quand le mode Malicieux est activé, entre
    « +1 pour un tiers » (règle §4, par défaut) et « aléatoire min–max ».
-   En « aléatoire min–max », le MDJ règle un minimum et un maximum
    (1 à 30, minimum ≤ maximum, égalité autorisée ; validé côté serveur).
    Valeurs par défaut : 2 et 4 (PROPOSITION, autour des 3 musiques par
    défaut).
-   À la fermeture des inscriptions, chaque joueur qui joue reçoit un
    nombre tiré au sort uniformément dans [minimum, maximum],
    indépendamment des autres. Il n'y a pas de tirage « +1 » en plus.
-   Chacun ne connaît que son propre nombre ; l'état public n'expose que
    la plage choisie, jamais les nombres individuels.
-   Le mode et la plage se règlent avant la fermeture des inscriptions,
    puis sont figés. Le réglage « musiques par joueur » n'est pas utilisé
    dans ce mode.
-   Sans mode Malicieux, la plage est ignorée.

## 5. Égalités

-   Départage initial : le joueur ayant le plus de bonnes réponses
    l'emporte.
-   Si l'égalité persiste après ce critère, conserver une égalité et
    afficher plusieurs gagnants.
-   Ne pas inventer de critère supplémentaire.

## 6. Statistiques finales

Statistiques de divertissement prévues : - Meilleur détective : plus
grand nombre de bonnes réponses. - Maître du camouflage : le moins
souvent découvert comme propriétaire. - Oreille musicale : meilleur
ratio de bonnes réponses. - Le plus populaire : le plus souvent
désigné. - Collectionneur : nombre de musiques soumises. - Série
chanceuse : statistique de série à définir précisément avant
implémentation.

Ces statistiques ne remplacent pas le classement officiel.

### Calcul (implémenté le 30/11/2026)

Seules les manches jouées comptent (les morceaux passés sont exclus). Un
« vote possible » est une manche où le joueur n'était pas propriétaire.
Égalité : tous les ex aequo reçoivent le titre.

-   **Meilleur détective** : nombre de fois où le joueur a désigné le bon
    propriétaire (« a trouvé le bon propriétaire 7 fois sur 9 »).
-   **Maître du camouflage** : pour les morceaux du joueur, part des votes
    qui l'ont démasqué ; le plus faible gagne. Non attribué si même le
    mieux caché a toujours été démasqué.
-   **Oreille musicale** : bonnes réponses ÷ votes possibles (en %).
-   **Le plus populaire** : nombre de fois où le joueur a été désigné par
    les autres, à tort ou à raison.
-   **Collectionneur** : nombre de musiques apportées (bonus Malicieux
    compris).
-   **Série chanceuse** : retirée de la v1 (PROPOSITION).

## 7. Gestion des joueurs et votes

-   Minimum 3 joueurs (sans compter le MDJ en double affichage, où il ne
    joue pas : VALIDÉ (Tim, 30/11/2026)).
-   Aucun maximum fonctionnel fixe ; limite technique configurable.
-   Tous les joueurs présents au lancement votent à chaque manche, y
    compris le propriétaire.
-   Le vote du propriétaire est exclu des calculs.
-   Un vote par joueur et par manche.
-   Modification possible avant confirmation uniquement.
-   Après confirmation, vote définitif.
-   Aucun vote après échéance.
-   Vote écourté — **VALIDÉ (Tim, 30/11/2026)** : dès que tous les votants attendus ont
    confirmé, l'échéance passe à 2 s (jamais plus tard que l'échéance
    initiale). Votants attendus : joueurs de la partie connectés, non
    exclus, non partis, propriétaire compris (son vote leurre compte). Un
    joueur déconnecté ou parti ne bloque pas ; s'il revient avant la fin, il
    redevient attendu. Rien pendant une pause ; réévalué à la reprise. Le
    dénominateur des 50 % ne change pas.

## 7 bis. Nouvelle partie dans la même ROOM

**VALIDÉ (Tim, 30/11/2026)** : voir GAME_DESIGN.md §9. Scores, sélections et tirage Malicieux
repartent de zéro ; joueurs, photos et réglages sont conservés.

## 8. Commandes MDJ

-   Mettre en pause / reprendre à tout moment.
-   Redémarrer une manche en cas de problème technique.
-   Passer une musique indisponible.
-   Exclure un joueur.
-   Corriger un score avec journalisation.
-   Consulter l'état des joueurs et des votes.
-   Les exclusions et corrections doivent être tracées.

## 9. Pause

-   Pause possible à tout moment, y compris pendant l'écoute et le vote.
-   Arrêter la lecture audio.
-   Arrêter les compteurs.
-   Préserver l'état de la manche, les votes et les choix.
-   Notifier tous les joueurs.
-   Reprendre exactement dans l'état sauvegardé.

À DÉCIDER : lorsqu'une lecture audio est interrompue, faut-il reprendre
à la position exacte si le navigateur le permet, ou recommencer
l'extrait depuis le début ? Le comportement doit être déterministe et
documenté.

## 10. File de lecture

La règle de répartition des deux dernières musiques restantes doit être
testée précisément. Ne pas utiliser un simple shuffle sans validation de
la contrainte.
