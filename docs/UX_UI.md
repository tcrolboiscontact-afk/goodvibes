# UX / UI --- Goodvibes

## 1. Principes

-   Mobile-first : l'expérience principale se déroule sur les
    téléphones.
-   Interface épurée, sobre, moderne et premium.
-   Mode sombre par défaut ; mode clair disponible.
-   Typographie lisible, hiérarchie visuelle claire, espaces généreux.
-   Peu de couleurs et pas d'effets décoratifs omniprésents.
-   Animations discrètes et fluides.
-   Effets festifs réservés aux moments importants : podium, victoire,
    confettis.
-   Interface responsive pour l'écran du MDJ et les écrans principaux
    éventuels.

## 2. Thèmes

-   Thème sombre par défaut.
-   Thème clair optionnel.
-   Les deux thèmes doivent conserver le même contraste, la même
    hiérarchie et les mêmes états de composants.
-   La préférence peut être locale à l'appareil ; aucune identité
    persistante n'est requise.

Palette finale : À DÉFINIR. Éviter de figer les couleurs avant une
première maquette.

## 2 bis. Accueil, invitation et pages légales (demande de Tim, 01/12/2026)

-   Accueil (`/`) : barre du compte en haut (« Mon compte » si connecté ;
    « Se connecter » et « Créer un compte » si Google est activé ; sinon
    « Mode invité »), gros bouton rond central « Jouer » qui ouvre deux
    onglets Rejoindre (code) / Créer une ROOM (pseudo), puis le but, le
    déroulé en 5 étapes, les points, les modes (Basique, +18, Malicieux,
    affichage), invité ou compte, liens légaux.
-   Invitation (`/r/CODE`, QR code ou lien) : « Entrer en invité » ; si
    Google est activé côté serveur et que le joueur n'est pas connecté,
    bouton « Continuer avec Google » qui le ramène sur l'invitation ;
    sinon rien n'est affiché. Connecté : pseudo, photo et accessoires du
    compte repris.
-   Pages `/CGU` et `/confidentialites` (textes de travail, pas un avis
    juridique ; nom de l'éditeur et e-mail de contact à compléter dans
    `apps/web/src/lib/legal.ts`). Liées depuis l'accueil, l'invitation et
    « Mon compte ».

## 3. Écrans joueur

1.  Rejoindre une ROOM.
2.  Saisie du code / accès via QR.
3.  Choix du pseudo.
4.  Prise/import de photo.
5.  Recadrage et personnalisation de la photo.
6.  Attente dans le lobby.
7.  Sélection musicale.
8.  Attente du lancement.
9.  Écoute et compte à rebours.
10. Vote.
11. Révélation progressive.
12. Classement permanent.
13. Résultats finaux et statistiques.
14. Récapitulatif complet.

## 4. Écran de sélection musicale

Chaque résultat affiche : - Pochette. - Titre. - Artiste. - Action
d'ajout.

Ne pas afficher les résultats sans extrait audio exploitable. Pas de
recommandations aléatoires. Afficher clairement les morceaux déjà
sélectionnés par le joueur et empêcher leur ajout en double.

Le joueur peut supprimer/remplacer ses choix avant lancement.

## 5. Écran d'écoute

-   Pochette de l'album affichée pendant l'écoute.
-   Titre et artiste : À DÉCIDER (ne pas afficher si cela révèle trop
    d'informations).
-   Compte à rebours visuel synchronisé avec la lecture.
-   Classement visible en permanence.
-   Mode téléphones seuls : chaque téléphone joue aussi l'extrait, calé sur
    le MDJ, avec un bouton « Couper le son » par téléphone (Tim, 01/12/2026).
    Écran principal : pas de son sur les téléphones des joueurs.
-   Seul le MDJ contrôle le lecteur audio.

## 6. Écran de vote

-   Afficher pseudo et photo de chaque joueur.
-   Sélection tactile d'un joueur.
-   Indicateur clair du choix courant.
-   Bouton de confirmation.
-   Compte à rebours de 20 secondes.
-   Modification du choix avant confirmation.
-   Après confirmation, afficher un état verrouillé.
-   Ne jamais révéler les votes des autres avant la phase de révélation.
-   Le vote du propriétaire est accepté côté serveur comme leurre et
    exclu du calcul.

## 7. Révélation progressive

Ordre : 1. Révéler le propriétaire. 2. Mettre en évidence les bonnes
réponses. 3. Afficher les votes individuels. 4. Afficher les points
gagnés avec une animation. 5. Actualiser le classement.

Les animations doivent rester rapides et ne pas ralentir la partie.

## 8. Classement

-   Visible pendant toutes les phases.
-   Actualisé après chaque révélation.
-   Top 3 mis en valeur : or, argent, bronze.
-   Sur téléphone : classement consultable et lisible sans masquer
    l'action principale.
-   Sur écran principal : panneau latéral si l'espace le permet.

## 8 bis. Écran principal (double affichage)

**VALIDÉ (Tim, 30/11/2026)** : l'appareil du MDJ est l'écran principal, sans profil, sans
sélection ni vote. Format paysage 16/9, sans défilement : au centre en
grand la pochette, le titre, l'artiste et le compte à rebours ; à gauche
une colonne fine d'icônes discrètes pour les commandes MDJ (infobulle,
confirmation des actions destructrices) ; à droite le classement en grand
avec hiérarchie (podium or, argent, bronze). Dans le lobby : code de salle
et QR code bien visibles. C'est lui qui diffuse la musique.

## 8 bis bis bis. Amis (demande de Tim, 01/12/2026)

-   Lien « Amis » dans l'en-tête, avec une pastille (demandes reçues +
    invitations).
-   Page `/amis` : demandes reçues, liste d'amis (pastille de présence,
    « Rejoindre » si sa ROOM est ouverte, ligne cliquable vers son profil),
    code ami avec bouton de partage, ajout par code, demandes envoyées.
-   Profil d'un ami `/amis/:id` : onglets Stats et Succès, en lecture
    seule ; « Retirer de mes amis ».
-   Lobby : carte « Inviter des amis » (Inviter, Invité, Déjà là).
-   Bandeau d'invitation en bas de l'écran hors partie : « Plus tard » ou
    « Rejoindre ».
-   Rafraîchissement toutes les 30 s tant que la page est visible.

## 8 bis bis. Succès et cosmétiques de pseudo

Demande de Tim (01/12/2026), comptes Google uniquement.

-   **Garde-robe** (page « Mon compte », onglet « Succès », `?onglet=succes#garde-robe`) : aperçu du
    pseudo équipé, liste des titres puis des effets ; ce qui est débloqué
    se touche pour l'équiper (re-toucher pour retirer), le reste est grisé
    avec un cadenas et la condition à remplir. Sous la garde-robe : la
    liste des succès avec barre de progression et date de déblocage.
-   **Titres** : étiquette arrondie à côté (ou sous, sur téléphone) du
    pseudo. Commun : contour discret ; rare : cyan ; épique : dégradé
    violet avec un reflet qui passe ; légendaire : dégradé or-rose animé
    et halo.
-   **Effets de pseudo** : Doré (reflet), Vague (lettres qui ondulent),
    Néon (lueur qui pulse), Braise (flammes), Holographique, Fantôme
    (apparaît/disparaît, jamais sous 45 % d'opacité), Glitch, Arc-en-ciel.
-   Où ils s'affichent : salon (titre sous le pseudo), vote, révélation,
    récapitulatif, classement (titre masqué dans la version compacte),
    podium, champion, lobby de l'écran principal. Pas dans les phrases
    (« X a voté Y ») ni dans les commandes MDJ.
-   `prefers-reduced-motion` : toutes les animations sont coupées, les
    couleurs restent.
-   Fin de partie : encart « Succès débloqué ! » sous la cérémonie, visible
    du seul joueur concerné, avec lien vers la garde-robe.

## 8 ter. Emotes en direct

Demande de Tim (01/12/2026). Pendant la partie (écoute, vote, révélation,
transition, pause, cérémonie), chaque joueur peut envoyer une emote. Elle
apparaît collée à sa photo (ou son initiale) et à son pseudo, puis
s'envole, sur tous les téléphones et sur l'écran principal.

-   Téléphone : bouton rond « Réagir » en bas à droite (zone du pouce),
    plateau de 8 emotes en grille 4×2, cibles d'au moins 48 px.
-   Écran principal : les emotes montent dans la zone centrale, sans
    masquer le classement ; avatar plus grand.
-   Anti-flood visible : boutons grisés et message « Doucement !
    Recharge en cours… » pendant l'attente.
-   Plafond d'affichage : 6 emotes à la fois sur téléphone (2 par
    joueur), 14 sur l'écran principal (3 par joueur) ; les plus
    anciennes disparaissent d'abord. Durée de vie : 2,8 s.
-   Le MDJ coupe ou rétablit les emotes pour tous (interrupteur dans le
    plateau sur téléphone, icône barrée dans la colonne de l'écran
    principal). Les joueurs voient « Emotes coupées par le MDJ ».
-   Chacun peut masquer les emotes sur son propre appareil (préférence
    locale).
-   Accessibilité : avec `prefers-reduced-motion`, pas d'envol, une pile
    fixe qui disparaît ; le calque est ignoré des lecteurs d'écran, les
    boutons ont un libellé (« Bravo », « Mort de rire »…).

Choix réversibles (jeu d'emotes, limites, durées) : voir
`docs/DECISIONS.md`.

## 9. Interface MDJ

Panneau de contrôle permanent, sans quitter l'écran de jeu : - Pause /
reprise. - Redémarrer la manche. - Passer une musique. - Exclure un
joueur. - État des connexions. - État des sélections et votes. -
Correction de score avec confirmation et journalisation.

Les actions destructrices (exclusion, redémarrage, correction) doivent
demander confirmation.

## 10. Cérémonie finale

-   Podium vide au départ.
-   Révélation troisième, puis deuxième, puis premier.
-   Suspense avant le champion.
-   Confettis / animation de victoire.
-   Statistiques finales.
-   Récapitulatif accessible sur chaque téléphone jusqu'à fermeture de
    la ROOM.

## 11. Accessibilité et ergonomie

-   Zones tactiles suffisamment grandes.
-   Contrastes conformes aux bonnes pratiques WCAG.
-   Ne pas communiquer une information uniquement par la couleur.
-   États de chargement, erreur, reconnexion et attente toujours
    explicites.
-   Prévoir les petits écrans et les appareils peu puissants.
