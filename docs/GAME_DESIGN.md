# Game Design --- Goodvibes

## 1. Acteurs

### MDJ (maître du jeu)

-   Crée la ROOM.
-   Configure les règles avant le lancement.
-   En mode « téléphones seuls » : participe comme joueur normal
    (pseudo, photo, sélection musicale, votes et score).
-   En double affichage (écran principal) — **VALIDÉ (Tim, 30/11/2026)** : son appareil
    devient uniquement l'écran principal ; le MDJ ne joue pas (ni photo,
    ni sélection, ni vote, ni place au classement) et n'est compté ni dans
    le minimum de 3 joueurs ni dans le tirage Malicieux. Il garde toutes
    les commandes et c'est son appareil qui diffuse la musique.
-   Dispose des commandes de gestion de la partie.

### Joueur

-   Rejoint une ROOM via QR code ou code à 6 caractères.
-   Choisit un pseudo et, s'il le veut, une photo (facultative depuis le 02/12/2026 : sans photo, son avatar s'affiche).
-   Sélectionne ses morceaux.
-   Écoute les extraits diffusés par le MDJ.
-   Vote pour le propriétaire supposé de chaque morceau.

## 1 bis. Invité ou compte

**Comptes facultatifs — VALIDÉ (Tim, 30/11/2026)** (remplace « pas de compte permanent ») :
on peut jouer en **invité** (comme avant, sans compte) ou se connecter avec
un **compte Google**. Le compte garde l'identifiant Google, l'e-mail,
un pseudo, une photo et des accessoires par défaut (modifiables), préremplis
en rejoignant une ROOM. Aucun profil public.

**Historique et statistiques du compte — demande de Tim (01/12/2026)**
(remplace « aucun historique de parties ») : à la fin de chaque partie, le
serveur enregistre pour chaque joueur connecté à un compte un instantané de
sa partie (score, rang, bonnes réponses, démasquage, titres de fin de
partie, morceaux apportés). Rien n'est conservé sur les autres joueurs, et
les invités n'ont aucun historique. La page « Mon compte » affiche :
parties jouées et gagnées (égalité au rang 1 = victoire), taux de victoire,
podiums, meilleur score, rang moyen, série de victoires (en cours et
record), taux de bonne réponse, taux de camouflage, musiques différentes
apportées, artistes favoris, morceaux les plus apportés, « meilleure
planque » (morceau le moins souvent démasqué), titres de fin de partie
obtenus et les 10 dernières parties. Le joueur peut effacer son historique
sans supprimer son compte ; la suppression du compte efface tout.
Le choix précis des statistiques est une PROPOSITION. Genres musicaux : non
disponibles pour l'instant (le catalogue ne les enregistre pas).

**Succès et cosmétiques — demande de Tim (01/12/2026)** : réservés aux
comptes Google. 22 succès calculés par le serveur à partir de l'historique
(parties jouées, victoires, séries, podiums, titres de fin de partie, MDJ,
artistes différents, morceau jamais trouvé, partie sans faute, victoire en
Malicieux…). Chaque succès débloque **un** cosmétique : un **titre**
(étiquette à côté du pseudo, 14 au total) ou un **effet de pseudo** (couleur
ou animation du pseudo, 8 au total). Raretés : commun, rare, épique,
légendaire. Dans sa **garde-robe** (page « Mon compte »), le joueur équipe
au plus un titre et un effet, ou les retire. Les autres joueurs les voient
en partie : salon, vote, révélation, récapitulatif, classement, podium et
écran principal. Les succès débloqués par une partie sont annoncés au seul
joueur concerné sur l'écran de fin. Un succès acquis le reste, même si
l'historique est effacé (la suppression du compte efface tout). Un succès
déjà rempli par un historique antérieur est débloqué à la première visite
de la page. Liste, seuils, raretés et styles : PROPOSITION
(`packages/shared/src/achievements.ts`).

Amis (demande de Tim, 01/12/2026) : chaque compte a un code ami de 8
caractères (page « Amis », lien de partage `/ami/CODE`). Une demande
acceptée rend deux comptes amis ; deux demandes croisées suffisent. La
liste d'amis montre qui est en partie (avec le code de la ROOM), en ligne
(activité dans les 90 dernières secondes) ou hors ligne, et donne accès à
leurs statistiques et succès. Dans le lobby, un joueur connecté peut
inviter ses amis : l'invité voit un bandeau « X t'invite dans sa partie »
(15 min) et rejoint en un geste. Les invités sans compte n'ont pas d'amis.

PROPOSITION : en rejoignant une ROOM avec un compte, le pseudo et la photo
du compte sont préremplis et restent modifiables pour la partie sans
toucher au profil (case « enregistrer aussi comme photo par défaut »). Le
nom affiché par Google sert seulement de pseudo initial.

## 2. Création et entrée dans une ROOM

1.  Le MDJ crée une ROOM.
2.  Le serveur génère un code à 6 caractères et un QR code / lien de
    connexion.
3.  Les joueurs rejoignent la salle.
4.  Chaque joueur choisit un pseudo et ajoute une photo.
5.  La photo peut être prise avec l'appareil photo du téléphone ou
    importée.
6.  Le joueur peut recadrer/ajuster sa photo et y ajouter des
    accessoires.
7.  Le MDJ ferme les inscriptions lorsqu'il le souhaite.
8.  Aucun nouveau joueur ne peut rejoindre après le début de la partie.

Les identités, photos et données de session sont temporaires.

## 3. Personnalisation photo

-   Photo facultative (changement demandé par Tim le 02/12/2026, auparavant obligatoire) :
    sans photo, l'avatar en couches du compte s'affiche, ou un avatar tiré au hasard pour un
    invité. Un compte peut aussi choisir de montrer son avatar à la place de sa photo
    (voir docs/MA_SALLE.md).
-   Import ou prise de photo directe.
-   Recadrage et ajustement.
-   Bibliothèque initiale envisagée : environ 30 à 50 accessoires
    (lunettes, chapeaux, moustaches, couronnes, etc.).
-   Accessoires repositionnables et redimensionnables.
-   Les photos et compositions sont propres à la ROOM.

## 4. Sélection musicale

-   Recherche par titre, artiste ou album.
-   Affichage du titre, de l'artiste et de la pochette.
-   Les morceaux sans extrait audio exploitable sont masqués.
-   Pas de suggestions musicales aléatoires.
-   Le MDJ choisit librement le nombre de morceaux demandé à chaque
    joueur.
-   Le joueur peut supprimer ou remplacer ses choix avant le lancement.
-   Un même morceau peut être choisi par plusieurs joueurs.
-   Un joueur ne peut pas sélectionner deux fois le même morceau.
-   Le propriétaire d'un morceau doit rester secret jusqu'à la
    révélation.
-   L'interface ne doit jamais afficher ou transmettre aux autres
    clients une association morceau-propriétaire.

### Lancement

Le MDJ peut lancer la partie lorsque : - tous les joueurs ont terminé
leur sélection ; - chaque joueur a atteint le nombre demandé par le MDJ
; - chaque sélection est toujours éligible à la lecture (extrait
disponible).

Si un joueur n'a pas terminé, le MDJ peut attendre ou exclure ce joueur
avant le lancement.

## 5. Déroulement d'une manche

1.  Annonce de la manche : « À qui appartient cette musique ? »
2.  Lecture de l'extrait sur l'appareil du MDJ.
3.  Affichage de la pochette pendant l'écoute.
4.  Compte à rebours visuel pendant l'écoute.
5.  Phase de vote de 20 secondes.
6.  Chaque joueur choisit un joueur et confirme son vote.
7.  Le joueur peut modifier son choix tant qu'il ne l'a pas confirmé.
8.  Après confirmation, le vote est définitif.
9.  À expiration du délai, aucun nouveau vote n'est accepté.
10. Révélation progressive.
11. Calcul et affichage des points.
12. Mise à jour du classement.
13. Transition de 20 secondes vers la manche suivante.

Tous les joueurs, y compris le propriétaire du morceau, doivent
soumettre un vote. Le vote du propriétaire est un leurre et est exclu de
tous les calculs.

## 6. Audio

-   Fournisseur retenu : Apple Music API / ressources Apple Music.
-   Un seul lecteur audio pilote par ROOM : l'appareil du MDJ. En mode téléphones seuls, les téléphones des joueurs jouent aussi l'extrait, calés sur lui (VALIDÉ, Tim, 01/12/2026).
-   Les téléphones des autres joueurs ne diffusent pas la musique.
-   La durée d'écoute n'est pas configurable : utiliser la durée réelle
    de l'aperçu fourni par Apple (généralement autour de 30 secondes,
    sans la présumer pour chaque titre).
-   Le compte à rebours d'écoute doit être synchronisé avec la lecture
    réelle.
-   Prévoir les erreurs, interruptions, indisponibilités et reprises.
-   Les morceaux sans extrait sont masqués avant sélection.
-   **Risque juridique à lever** : l'autorisation d'utiliser les
    extraits Apple Music dans un jeu de divertissement autonome doit
    être confirmée. La découverte musicale indirecte ne vaut pas
    automatiquement autorisation.

## 7. Ordre des musiques

-   Ordre aléatoire.
-   Un joueur peut avoir deux morceaux joués consécutivement.
-   Contrainte validée par l'utilisateur : il est strictement impossible
    que les deux dernières musiques non encore jouées de la playlist
    soient attribuées à la même personne.
-   La formulation exacte de cette contrainte doit être traduite en test
    automatisé avant implémentation.
-   Le serveur construit et conserve la file de lecture ; ne pas
    déléguer la logique de tirage à Apple Music.

## 8. Classement

-   Classement visible en permanence, pendant l'écoute, le vote, les
    révélations et les transitions.
-   Actualisé après chaque révélation.
-   Podium provisoire : or, argent, bronze.
-   Chaque téléphone affiche le classement.
-   Si écran principal : classement latéral sur cet écran.

## 9. Fin de partie

La partie se termine automatiquement lorsque toutes les musiques
sélectionnées ont été jouées ou passées par le MDJ.

Cérémonie : 1. Podium vide. 2. Révélation de la troisième place. 3.
Révélation de la deuxième place. 4. Révélation du champion avec
suspense. 5. Animation de victoire et confettis. 6. Affichage des
statistiques finales.

Chaque joueur peut ensuite consulter le récapitulatif complet sur son
téléphone jusqu'à la fermeture de la ROOM.

### Rejouer dans la même ROOM — **VALIDÉ (Tim, 30/11/2026)**

En fin de partie, le MDJ peut lancer une **nouvelle partie** sans créer de
ROOM. Conservés : la ROOM, son code, les joueurs, leurs photos et
accessoires, les réglages (modifiables avant de relancer). Remis à zéro :
sélections, file de lecture, manches, votes, scores et journal de score ;
le tirage Malicieux est refait. Les inscriptions se rouvrent (le MDJ peut
accueillir de nouveaux joueurs ou en exclure). Les données de la partie
précédente sont supprimées à la relance : son récapitulatif n'est plus
consultable. Les joueurs partis restent listés jusqu'à exclusion par le
MDJ.

## 10. Déconnexion et départ

### Déconnexion temporaire

-   Reconnexion possible.
-   Récupération de la même identité, photo, sélections, score et votes.
-   Identifiant technique stable indépendant du pseudo.
-   Reconnexion via lien/QR ou mécanisme sécurisé de reprise.

### Départ permanent après lancement

-   Ne rien supprimer ni réattribuer.
-   Conserver le profil et la photo visibles.
-   Conserver le score.
-   Continuer à jouer toutes les musiques sélectionnées, y compris
    celles de ce joueur.
-   Le joueur reste pris en compte dans les règles de vote.
-   Il ne peut simplement plus interagir.

## 11. Configurations d'affichage

Trois configurations sont prévues : 1. Écran principal uniquement. 2.
Téléphones individuels uniquement. 3. Double affichage : écran principal
et téléphones.

Les configurations 2 et 3 sont prioritaires. Le jeu doit rester jouable
sur les téléphones sans écran principal.

**VALIDÉ (Tim, 30/11/2026)** : la configuration se choisit avant la fermeture des
inscriptions. Avec un écran principal (configurations 1 et 3), l'appareil
du MDJ est l'écran principal et le MDJ ne joue pas ; avec les téléphones
seuls, le MDJ joue comme les autres.
