# Points à décider --- Goodvibes

Ce document évite que Claude Code invente des décisions produit ou
techniques.

## Bloquants avant mise en production

### 1. Autorisation Apple Music

**Statut : RISQUE / À VÉRIFIER**

Le choix technique Apple Music est validé par l'utilisateur. Cependant,
l'autorisation d'utiliser des extraits dans un jeu de divertissement
autonome n'est pas établie. La promotion ou découverte indirecte des
titres ne suffit pas à conclure que l'usage est autorisé.

Action : obtenir une confirmation écrite d'Apple ou une licence adaptée
avant mise en production. Construire l'intégration derrière un module
clairement isolé du moteur de jeu, sans créer pour autant une
architecture multi-provider.

**PROPOSITION (développement, 30/11/2026)** : en attendant un compte Apple
Developer, la recherche utilise l'API publique **iTunes Search** d'Apple
(sans clé, appelée par le serveur uniquement ; identifiants = ceux du
catalogue Apple Music ; extraits `previewUrl` fournis par Apple, jamais
téléchargés ni réhébergés). L'API Apple Music officielle (jeton développeur
JWT) est prête et s'active dès que les identifiants Apple sont configurés.
Le risque juridique ci-dessus reste **ouvert** : rien n'est publié ni
déployé. Vérifier aussi les conditions d'usage de l'API iTunes Search
(limite d'environ 20 requêtes par minute) avant toute mise en ligne.

**Musique de fête de fin de partie (30/11/2026)** : elle utilise aussi des
extraits Apple (recherche iTunes, 30 s, jamais téléchargés) : même risque
juridique que le reste.

### 2. Stack technique

**Statut : VALIDÉ (Tim, 30/11/2026)**

-   Frontend : React + Vite + Tailwind CSS.
-   Backend : Node.js 22 + Fastify + Zod.
-   Temps réel : Socket.IO.
-   Base de données : PostgreSQL + Drizzle ORM, migrations versionnées.
-   Hébergement : Render gratuit (serveur) + Neon gratuit (PostgreSQL).
-   Photos : stockées dans PostgreSQL.
-   Organisation : monorepo pnpm (`apps/web`, `apps/server`,
    `packages/shared`).

Détail dans `TECH_ARCHITECTURE.md` section 8.

### 3. Reprise audio après pause

**Statut : À DÉCIDER**

Lorsqu'une manche est mise en pause pendant la lecture : - reprendre à
la position exacte si supportée ; - ou recommencer l'extrait depuis le
début.

Le comportement doit être identique pour tous les cas et expliqué aux
joueurs.

### 4. Contrainte des deux dernières musiques

**Statut : À FORMALISER**

Décision utilisateur : les deux dernières musiques non jouées ne doivent
jamais appartenir au même joueur. Un joueur peut toutefois avoir deux
musiques consécutives ailleurs dans la file.

Préciser le sens exact si plusieurs morceaux restent à jouer et comment
l'algorithme évite les impasses.

## Autres décisions à prendre

### 5. Écran principal pendant l'écoute

**Statut : À DÉCIDER**

La pochette est affichée pendant l'écoute. Décider si le titre et le nom
de l'artiste sont visibles ou masqués pour éviter de donner la réponse.

### 6. Présélections / presets MDJ

**Statut : PROPOSITION**

Des presets avaient été évoqués (soirée classique, compétitive, +18,
malicieuse), mais ils ne sont pas validés. Ne pas les implémenter sans
confirmation.

### 7. Durée de rétention

**Statut : À DÉCIDER**

Le récapitulatif reste accessible jusqu'à fermeture de ROOM. Une période
de récupération après fermeture a été évoquée ; sa durée exacte reste à
définir.

### 8. Statistique « série chanceuse »

**Statut : À DÉFINIR**

Définir précisément le calcul ou retirer cette statistique de la
première version.

### 9. Événement de lecture indisponible

**Statut : PARTIELLEMENT DÉFINI**

Le MDJ peut passer un morceau indisponible. Définir si le morceau est
marqué comme passé et comment cela est reflété dans le récapitulatif et
les statistiques.

### 10. Affichage de la pochette

**Statut : VALIDÉ PARTIELLEMENT**

La pochette est visible pendant l'écoute. Définir si elle apparaît aussi
pendant la phase de vote et la révélation.

### 11. Emotes en direct

**Statut : À DÉCIDER (non bloquant)**

La fonctionnalité est livrée avec des choix par défaut (voir
`DECISIONS.md`). Restent des choix produit : emotes aussi dans le lobby
et pendant la sélection (aujourd'hui : seulement pendant la partie) ;
possibilité pour le MDJ de couper un seul joueur (aujourd'hui : tout le
monde ou personne) ; coupure conservée après un redémarrage du serveur
(aujourd'hui : non, réactivées).

## Décisions déjà validées --- rappel

-   Nom : Goodvibes.
-   Webapp mobile-first.
-   Minimum 3 joueurs.
-   ROOM avec code à 6 caractères et QR code.
-   Pseudo et photo obligatoire.
-   Photo importée ou prise au téléphone, recadrable et décorée.
-   Comptes facultatifs avec connexion Google, mode invité toujours
    disponible ; pas de profil public (VALIDÉ (Tim, 30/11/2026), remplace « pas
    de profils permanents »). Historique des parties et statistiques pour
    les comptes (demande de Tim, 01/12/2026).
-   MDJ participe comme joueur en mode téléphones seuls ; en double
    affichage, son appareil est l'écran principal et il ne joue pas
    (VALIDÉ (Tim, 30/11/2026)).
-   Apple Music API retenue comme source musicale.
-   Extraits diffusés uniquement depuis l'appareil du MDJ.
-   Morceaux sans extrait masqués.
-   Pas de suggestions musicales aléatoires.
-   Nombre de morceaux librement défini par le MDJ.
-   Doublons autorisés entre joueurs, interdits dans la sélection d'un
    même joueur.
-   Sélection modifiable avant lancement.
-   Vote : 20 secondes ; transition : 20 secondes. Vote écourté à 2 s dès
    que tous les votants attendus (connectés) ont confirmé (VALIDÉ (Tim, 30/11/2026)).
-   Compte à rebours visuel pendant écoute et vote.
-   Pochette visible pendant l'écoute.
-   Votes modifiables avant confirmation, définitifs après confirmation.
-   Révélation progressive.
-   Classement visible en permanence.
-   Panneau MDJ permanent.
-   Pause à tout moment.
-   Reconnexion avec récupération d'état.
-   Un joueur parti après lancement reste intégralement dans la partie,
    mais ne peut plus interagir.
-   Fin automatique après toutes les musiques.
-   Nouvelle partie dans la même ROOM : joueurs, photos, réglages
    conservés ; sélections, scores, tirage Malicieux remis à zéro ;
    inscriptions rouvertes ; données de la partie précédente supprimées
    (VALIDÉ (Tim, 30/11/2026)).
-   Cérémonie podium et récapitulatif sur téléphone.
-   Égalité départagée par nombre de bonnes réponses ; si égalité
    persistante, plusieurs gagnants.
-   Mode +18 : Petite soif / Bois la tasse ; option Je passe sans
    pénalité.
-   Mode Malicieux : `floor(N/3)` joueurs tirés au sort, une musique
    supplémentaire ; option « aléatoire min–max » (demande de Tim,
    01/12/2026, GAME_RULES §4 bis).
-   Direction artistique épurée, moderne, premium ; sombre par défaut et
    clair disponible.

## Comportements par défaut implémentés --- PROPOSITION

**Statut : PROPOSITION (non validé).** Pour avancer sans bloquer, le code
applique les recommandations ci-dessous comme comportement par défaut.
Chacune est isolée dans une constante ou un réglage serveur
(`packages/shared/src/defaults.ts`) pour pouvoir être changée
facilement. Aucune n'est VALIDÉE tant que Tim ne l'a pas confirmée.

| Sujet (n°) | Comportement par défaut proposé |
|---|---|
| Reprise audio après pause (3) | L'extrait reprend depuis le début ; le temps restant de vote ou de transition est figé pendant la pause puis restitué. |
| Contrainte des deux dernières musiques (4) | Une file est valide si `owner(avant-dernière) != owner(dernière)`. Génération par mélange aléatoire puis rejet des files invalides ; impossible seulement si tous les morceaux appartiennent au même joueur. Testé avec fast-check. |
| Titre et artiste pendant l'écoute (5) | Affichés. |
| Rétention (7) | Fermeture automatique de la ROOM 24 h après la fin de partie ou 24 h d'inactivité ; photos purgées à la fermeture ; le reste des données purgé 24 h après la fermeture. |
| Série chanceuse (8) | Statistique retirée de la première version. |
| Morceau passé / indisponible (9) | Statut `skipped`, aucun point, exclu des statistiques, affiché « passé » dans le récapitulatif. |
| Pochette (10) | Visible pendant l'écoute, le vote et la révélation. |
| Exclusion après lancement | Traitée comme un départ : le joueur reste dans les calculs et le dénominateur, ses morceaux sont joués. |
| Même morceau chez deux joueurs | Joué deux fois (une manche par sélection). |
| Déconnexion du MDJ | Pause automatique si le MDJ se déconnecte pendant l'écoute ou le vote. |
| Presets MDJ (6) | Non implémentés. |
| Points en mode +18 | Les points du mode Basique sont aussi comptés en mode +18 (classement), les gorgées s'ajoutent. |
| Vote non confirmé à l'échéance | Ne compte pas (non-vote, donc mauvaise réponse). |
| Durée de la révélation | 8 s de révélation, puis 20 s de transition (validé) avant la manche suivante. |
| Relancer une manche | Efface les votes de la manche et relance l'écoute depuis le début. |
| Lancement sans signal du lecteur | Si le lecteur du MDJ ne signale pas le début de lecture en 10 s, le compte à rebours démarre quand même. |
| Lecture des extraits en développement | Élément audio du navigateur du MDJ avec l'URL d'extrait fournie par Apple (jamais téléchargée ni réhébergée) ; MusicKit en phase 4. |
