import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { LegalLinks } from '../components/GoogleSignIn.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Screen } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { LEGAL } from '../lib/legal.js';

function Mail() {
  return (
    <a href={`mailto:${LEGAL.contactEmail}`} className="underline">
      {LEGAL.contactEmail}
    </a>
  );
}

/**
 * Pages légales (demande de Tim, 01/12/2026) : /CGU et /confidentialites.
 * Textes rédigés comme base de travail ; ce n'est pas un avis juridique.
 */
function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  const { account, googleEnabled, loading } = useAccount();
  return (
    <Screen width="prose">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted">Dernière mise à jour : {LEGAL.updatedAt}</p>
      </header>
      <article className="flex flex-col gap-6 text-sm leading-relaxed md:text-base">{children}</article>
      <LegalLinks className="pb-4" />
    </Screen>
  );
}

function S({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>;
}

export function TermsPage() {
  return (
    <LegalLayout title="Conditions générales d’utilisation">
      <S title="1. Objet">
        <p>
          Goodvibes est un jeu musical gratuit, à jouer à plusieurs dans un même lieu, depuis un navigateur web. Les
          présentes conditions encadrent l’utilisation du site et du jeu. En utilisant Goodvibes, en invité comme avec
          un compte, tu les acceptes.
        </p>
      </S>

      <S title="2. Éditeur">
        <p>
          Le site est édité par {LEGAL.publisher}. Contact : <Mail />.
        </p>
      </S>

      <S title="3. Accès au jeu">
        <List>
          <li>Le jeu est gratuit. Il est fourni « en l’état », sans garantie de disponibilité permanente.</li>
          <li>
            On peut jouer en <strong>invité</strong>, sans compte. Le <strong>compte</strong> est facultatif : il se crée
            avec un identifiant et un mot de passe, ou par une connexion Google quand elle est proposée. Les deux peuvent
            être liés.
          </li>
          <li>
            Un compte est réservé aux personnes d’au moins 15 ans. En dessous, l’accord d’un parent est nécessaire.
          </li>
          <li>
            Le mode <strong>+18</strong> est réservé aux adultes. Il ne doit jamais être utilisé avec des mineurs.
          </li>
        </List>
      </S>

      <S title="4. Le compte">
        <p>
          Le compte garde ton pseudo, ta photo et tes accessoires par défaut, ainsi que l’historique de tes parties
          terminées pour tes statistiques, ta collection de cartes du mode en ligne, ton avatar, ta salle et tes coffres. Tu peux ajouter des amis avec leur code : ils voient alors ta présence, tes
          statistiques, tes succès, tes cartes et ta salle. Tu peux effacer ton historique ou supprimer ton compte à tout moment depuis
          la page « Mon compte » ; la suppression est définitive. Tu es responsable de l’accès à ton compte : garde ton mot de passe
          secret (il ne peut pas être récupéré sans compte Google lié) et l’accès à ton compte Google.
        </p>
      </S>

      <S title="5. Règles de bonne conduite">
        <p>En jouant, tu t’engages à ne pas :</p>
        <List>
          <li>
            utiliser une photo ou un pseudo choquant, haineux, discriminatoire, à caractère sexuel ou portant atteinte
            aux droits d’autrui ;
          </li>
          <li>prendre ou utiliser la photo d’une autre personne sans son accord ;</li>
          <li>harceler les autres joueurs, y compris avec les emotes ;</li>
          <li>tenter de perturber le service, de contourner ses protections ou d’accéder aux données des autres.</li>
        </List>
        <p>
          Le maître du jeu peut exclure un joueur de sa ROOM. L’éditeur peut fermer une ROOM ou supprimer un compte en
          cas d’abus.
        </p>
      </S>

      <S title="6. Mode +18 et alcool">
        <p>
          Le mode +18 propose des gorgées à la place des points. Il est réservé aux adultes et reste entièrement
          facultatif : le bouton « Je passe » est toujours disponible, sans aucune pénalité. Personne ne doit être
          poussé à boire. L’abus d’alcool est dangereux pour la santé, à consommer avec modération. Ne prends pas le
          volant après avoir bu. Chaque joueur reste responsable de sa consommation.
        </p>
      </S>

      <S title="7. Musique">
        <p>
          La recherche de morceaux, les pochettes et les extraits proviennent du catalogue d’Apple (Apple Music /
          iTunes). Les extraits sont lus sur l’appareil du maître du jeu et, en mode téléphones seuls, sur les téléphones des joueurs, dans le cadre d’une partie privée.
          Les droits sur les morceaux, pochettes et marques appartiennent à leurs titulaires ; Goodvibes n’est ni
          affilié à Apple ni approuvé par Apple. Les extraits ne doivent pas être enregistrés ni rediffusés.
          Le lien « Écouter sur Apple Music » affiché avec chaque morceau ouvre sa page sur le site d’Apple, qui
          applique alors ses propres conditions et sa propre politique de confidentialité.
          Les photos d’artistes affichées sur les profils proviennent de Deezer ; Goodvibes n’est pas affilié à
          Deezer.
        </p>
      </S>

      <S title="8. Contenus des joueurs">
        <p>
          Tu restes propriétaire de ta photo. Tu autorises seulement son affichage aux autres joueurs de ta ROOM pendant
          la partie (et, avec un compte, sa conservation comme photo par défaut). Les photos de partie sont supprimées à
          la fermeture de la ROOM.
        </p>
      </S>

      <S title="9. Responsabilité">
        <p>
          L’éditeur fait de son mieux pour que le jeu fonctionne correctement, sans pouvoir le garantir. Il ne peut pas
          être tenu responsable d’une interruption du service, d’une perte de partie en cours, ni de l’usage que les
          joueurs font du jeu, notamment de leur consommation d’alcool.
        </p>
      </S>

      <S title="10. Données personnelles">
        <p>
          Le traitement de tes données est décrit dans la{' '}
          <Link to="/confidentialites" className="underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </S>

      <S title="11. Modifications et droit applicable">
        <p>
          Ces conditions peuvent évoluer ; la date de mise à jour figure en haut de la page. Elles sont soumises au
          droit français. En cas de litige, une solution amiable sera recherchée avant toute action.
        </p>
      </S>
    </LegalLayout>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Politique de confidentialité">
      <S title="En bref">
        <List>
          <li>
            En invité, rien n’est conservé après la partie : tout est supprimé au plus tard 24 h après sa fermeture.
          </li>
          <li>Avec un compte, on garde ton profil par défaut et tes statistiques, jusqu’à ce que tu les supprimes.</li>
          <li>Aucune publicité, aucun traceur publicitaire, aucune revente de données.</li>
        </List>
      </S>

      <S title="1. Responsable du traitement">
        <p>
          {LEGAL.publisher}, éditeur de Goodvibes. Contact pour toute question ou demande : <Mail />.
        </p>
      </S>

      <S title="2. Données traitées">
        <p>
          <strong>Pendant une partie (invités et comptes)</strong>
        </p>
        <List>
          <li>ton pseudo, ta photo et ses accessoires ;</li>
          <li>les morceaux que tu choisis, tes votes, tes points et les résultats de la partie ;</li>
          <li>
            un identifiant de joueur et un jeton de reconnexion (seule une empreinte du jeton est gardée sur le serveur)
            ;
          </li>
          <li>
            le journal des commandes du maître du jeu (lancement, pause, exclusion…). Les emotes ne sont pas
            enregistrées : elles s’affichent puis disparaissent.
          </li>
        </List>
        <p>
          <strong>Avec un compte, en plus</strong>
        </p>
        <List>
          <li>
            sans Google : ton identifiant de connexion et une empreinte de ton mot de passe (hash scrypt salé, jamais
            le mot de passe lui-même), et le nombre d’échecs de connexion récents (protection contre les essais) ;
          </li>
          <li>
            avec Google : l’identifiant de ton compte Google, ton adresse e-mail et ton nom affiché (qui sert de pseudo
            initial) ;
          </li>
          <li>ton pseudo, ta photo et tes accessoires par défaut ;</li>
          <li>
            l’historique de tes parties terminées : score, rang, bonnes réponses, titres obtenus et morceaux apportés.
            Rien n’est conservé sur les autres joueurs de la partie.
          </li>
          <li>
            tes amis : ton code ami, tes demandes d’amis, ta dernière activité (pour afficher « en ligne ») et les
            invitations reçues dans une partie.
          </li>
          <li>
            les notifications, si tu les actives : l’adresse d’envoi fournie par ton navigateur pour chaque appareil
            et tes choix (partie en ligne disponible, invitations). Supprimées en les désactivant ou avec le compte.
          </li>
        </List>
        <p>
          <strong>Données techniques</strong> : adresse IP et informations de connexion, utilisées pour faire
          fonctionner le service et le protéger (limitation des abus).
        </p>
      </S>

      <S title="3. Pourquoi et sur quelle base">
        <List>
          <li>Faire fonctionner le jeu et ton compte : exécution du service que tu demandes.</li>
          <li>Afficher tes statistiques : exécution du service lié à ton compte.</li>
          <li>Sécuriser le service et prévenir les abus : intérêt légitime de l’éditeur.</li>
        </List>
      </S>

      <S title="4. Durées de conservation">
        <List>
          <li>
            Partie : une ROOM se ferme quand le maître du jeu le décide, ou automatiquement 24 h après la fin de la
            partie ou 24 h sans activité. Les photos de partie sont supprimées dès la fermeture, tout le reste 24 h
            après.
          </li>
          <li>
            Compte : conservé tant que tu ne le supprimes pas. La suppression depuis « Mon compte » efface immédiatement
            compte, photo, accessoires et historique. Tu peux aussi effacer seulement ton historique.
          </li>
          <li>Session de connexion : 30 jours, ou jusqu’à la déconnexion.</li>
          <li>Invitation dans une partie : 15 minutes au plus.</li>
        </List>
      </S>

      <S title="5. Qui voit tes données">
        <List>
          <li>
            Les autres joueurs de ta ROOM voient ton pseudo et ta photo. Tes votes et tes morceaux restent secrets
            jusqu’à la révélation de chaque manche.
          </li>
          <li>
            En ligne, les autres joueurs de ta partie voient ton pseudo, ta photo, tes cosmétiques équipés et ton score. Ta collection de cartes
            n’est visible que par tes amis.
          </li>
          <li>
            Tes amis, et eux seuls, voient ton pseudo, ta photo, ton titre, si tu es en ligne ou en partie (avec le code
            de la ROOM), tes statistiques, tes succès, tes cartes et ta salle (où ils peuvent laisser un j’aime). Ils ne voient ni ton e-mail ni ton historique détaillé. Retirer
            un ami coupe cet accès aussitôt.
          </li>
          <li>Il n’y a pas de profil public : sans être ton ami, personne n’accède à ton compte.</li>
          <li>
            Prestataires techniques : l’hébergeur du site (Render, serveurs en Europe, à Francfort), la base de données
            (Neon), Google pour la connexion, et Apple, dont les serveurs fournissent la recherche de morceaux, les
            pochettes et les extraits, et Deezer, dont les serveurs fournissent les photos d’artistes des profils et la
            popularité des morceaux du mode en ligne (ils
            reçoivent donc l’adresse IP de l’appareil qui les charge ; le serveur ne transmet à Deezer que des noms
            d’artistes). Certains sont des
            sociétés américaines : un transfert hors de l’Union européenne est possible, encadré par les garanties
            prévues par le RGPD (Data Privacy Framework ou clauses contractuelles types).
          </li>
        </List>
      </S>

      <S title="6. Cookies et stockage local">
        <p>
          Goodvibes n’utilise que des éléments strictement nécessaires au fonctionnement, sans mesure d’audience ni
          publicité :
        </p>
        <List>
          <li>
            <code>mc_session</code> : garde ta connexion à ton compte (30 jours) ;
          </li>
          <li>
            <code>mc_oauth</code> : sécurise la connexion avec Google (10 minutes) ;
          </li>
          <li>
            stockage local du navigateur : ton jeton de joueur pour revenir dans une partie, et ta préférence
            d’affichage des emotes.
          </li>
        </List>
        <p>
          Ces éléments sont exemptés de consentement. Les effacer te déconnecte ou te fait perdre ta place dans une
          partie en cours.
        </p>
      </S>

      <S title="7. Tes droits">
        <p>
          Tu peux accéder à tes données, les corriger, les supprimer, en demander une copie, t’opposer à un traitement
          ou en demander la limitation. Le pseudo, la photo, l’historique et le compte se gèrent directement depuis «
          Mon compte » ; pour le reste, écris à <Mail />. Tu peux aussi saisir la CNIL (www.cnil.fr).
        </p>
      </S>

      <S title="8. Mineurs">
        <p>
          Le compte est réservé aux personnes d’au moins 15 ans ; en dessous, l’accord d’un parent est nécessaire. Le
          mode +18 est réservé aux adultes.
        </p>
      </S>

      <S title="9. Sécurité">
        <p>
          Connexions chiffrées (HTTPS), jetons aléatoires dont seule l’empreinte est stockée, cookies protégés
          (httpOnly, Secure, SameSite), protection contre les requêtes intersites, données de partie supprimées
          automatiquement.
        </p>
      </S>

      <S title="10. Modifications">
        <p>Cette politique peut évoluer ; la date de mise à jour figure en haut de la page.</p>
      </S>
    </LegalLayout>
  );
}
