# Points à décider --- Musicover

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

### 2. Stack technique

**Statut : À DÉCIDER**

Choisir : - framework frontend ; - backend ; - base de données ; -
technologie temps réel ; - hébergement ; - stockage temporaire des
photos.

Critères : simplicité, faible coût, compatibilité Claude Code, temps
réel fiable, facilité de maintenance.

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

## Décisions déjà validées --- rappel

-   Nom : Musicover.
-   Webapp mobile-first.
-   Minimum 3 joueurs.
-   ROOM avec code à 6 caractères et QR code.
-   Pseudo et photo obligatoire.
-   Photo importée ou prise au téléphone, recadrable et décorée.
-   Pas de profils permanents.
-   MDJ participe comme joueur.
-   Apple Music API retenue comme source musicale.
-   Extraits diffusés uniquement depuis l'appareil du MDJ.
-   Morceaux sans extrait masqués.
-   Pas de suggestions musicales aléatoires.
-   Nombre de morceaux librement défini par le MDJ.
-   Doublons autorisés entre joueurs, interdits dans la sélection d'un
    même joueur.
-   Sélection modifiable avant lancement.
-   Vote : 20 secondes ; transition : 20 secondes.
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
-   Cérémonie podium et récapitulatif sur téléphone.
-   Égalité départagée par nombre de bonnes réponses ; si égalité
    persistante, plusieurs gagnants.
-   Mode +18 : Petite soif / Bois la tasse ; option Je passe sans
    pénalité.
-   Mode Malicieux : `floor(N/3)` joueurs tirés au sort, une musique
    supplémentaire.
-   Direction artistique épurée, moderne, premium ; sombre par défaut et
    clair disponible.
