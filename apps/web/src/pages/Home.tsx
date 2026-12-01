import { normalizeRoomCode, isValidRoomCode, nicknameSchema } from '@musicover/shared';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Avatar } from '../components/Avatar.js';
import { GoogleSignIn, LegalLinks } from '../components/GoogleSignIn.js';
import { accountApi, useAccount } from '../lib/account.js';
import { Button, Card, Screen, TextField } from '../components/ui.js';
import { api, ApiRequestError } from '../lib/api.js';
import { sessions } from '../lib/session.js';

/**
 * Page d'accueil (demande de Tim, 01/12/2026) : compte en haut, gros bouton central
 * « Jouer » (créer ou rejoindre une ROOM), puis but, déroulé, points et modes.
 */
export function HomePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { account, googleEnabled, loading } = useAccount();
  const [playOpen, setPlayOpen] = useState(params.has('jouer'));
  const [tab, setTab] = useState<'join' | 'create'>('join');
  const playRef = useRef<HTMLDivElement>(null);

  const [nickname, setNickname] = useState('');
  // Pseudo prérempli depuis le compte (modifiable pour cette partie).
  useEffect(() => {
    if (account) setNickname((n) => n || account.nickname);
  }, [account]);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function openPlay() {
    setPlayOpen(true);
    requestAnimationFrame(() => playRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pseudo invalide');
    setBusy(true);
    setError(null);
    try {
      const res = await api.createRoom(parsed.data);
      sessions.set(res.room.code, { playerId: res.playerId, token: res.token! });
      // Compte : photo et accessoires par défaut copiés pour cette partie (modifiables ensuite).
      const applied = account ? await accountApi.applyToRoom(res.room.code, { playerId: res.playerId, token: res.token! }).then((r) => r.applied).catch(() => false) : false;
      navigate(applied ? `/room/${res.room.code}` : `/room/${res.room.code}/profil`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  }

  function onJoin(e: FormEvent) {
    e.preventDefault();
    const normalized = normalizeRoomCode(code);
    if (!isValidRoomCode(normalized)) return setCodeError('Le code fait 6 caractères (lettres et chiffres).');
    navigate(`/r/${normalized}`);
  }

  return (
    <Screen>
      {/* Barre du compte */}
      <nav aria-label="Compte" className="flex min-h-10 items-center justify-between gap-3 text-sm">
        <span className="font-semibold tracking-tight">Musicover</span>
        {loading ? null : account ? (
          <Link to="/compte" className="flex items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1">
            <Avatar nickname={account.nickname} photoUrl={account.photoUrl} composition={account.composition} size={28} />
            Mon compte
          </Link>
        ) : googleEnabled ? (
          <div className="flex items-center gap-2">
            <a href="/api/auth/google" className="rounded-full px-3 py-2 underline-offset-4 hover:underline">
              Se connecter
            </a>
            <a href="/api/auth/google" className="rounded-full bg-fg px-3 py-2 font-medium text-bg">
              Créer un compte
            </a>
          </div>
        ) : (
          <span className="text-muted">Mode invité</span>
        )}
      </nav>

      {/* Accroche + gros bouton central */}
      <section className="flex flex-col items-center gap-6 py-6 text-center">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold tracking-tight">Musicover</h1>
          <p className="text-lg">À qui appartient cette musique ?</p>
          <p className="text-sm text-muted">
            Le jeu musical à jouer ensemble, dans la même pièce. Chacun apporte ses morceaux en secret, les autres
            devinent à qui ils appartiennent.
          </p>
        </div>
        <button
          type="button"
          onClick={openPlay}
          aria-expanded={playOpen}
          aria-controls="jouer"
          className="flex size-44 flex-col items-center justify-center gap-1 rounded-full bg-accent text-white shadow-[0_0_0_10px_color-mix(in_srgb,var(--color-accent)_20%,transparent)] transition hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent active:scale-[0.98]"
        >
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
          <span className="text-2xl font-bold">Jouer</span>
          <span className="text-xs opacity-90">Créer ou rejoindre</span>
        </button>
      </section>

      {playOpen && (
        <div ref={playRef} id="jouer" className="flex scroll-mt-4 flex-col gap-4">
          <div role="tablist" aria-label="Jouer" className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1">
            <TabButton active={tab === 'join'} onClick={() => setTab('join')}>
              Rejoindre une ROOM
            </TabButton>
            <TabButton active={tab === 'create'} onClick={() => setTab('create')}>
              Créer une ROOM
            </TabButton>
          </div>

          {tab === 'join' ? (
            <Card>
              <form onSubmit={onJoin} className="flex flex-col gap-4">
                <p className="text-sm text-muted">Scanne le QR code affiché par le maître du jeu, ou tape son code.</p>
                <TextField
                  label="Code de la ROOM"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setCodeError(null);
                  }}
                  autoCapitalize="characters"
                  autoComplete="off"
                  inputMode="text"
                  maxLength={8}
                  placeholder="ABC234"
                  className="min-h-12 rounded-xl border border-line bg-bg px-4 font-mono text-lg tracking-[0.3em] uppercase outline-none focus:border-accent"
                  error={codeError}
                />
                <Button type="submit">Rejoindre</Button>
              </form>
            </Card>
          ) : (
            <Card>
              <form onSubmit={onCreate} className="flex flex-col gap-4">
                <p className="text-sm text-muted">
                  Tu organises ? Tu deviens le maître du jeu (MDJ) : c’est ton appareil qui diffuse la musique.
                </p>
                <TextField
                  label="Ton pseudo"
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    setError(null);
                  }}
                  maxLength={20}
                  autoComplete="nickname"
                  error={error}
                />
                <Button type="submit" busy={busy}>
                  Créer la ROOM
                </Button>
              </form>
            </Card>
          )}
          {!account && googleEnabled && (
            <p className="text-center text-xs text-muted">
              Tu joues en invité. Avec un compte, tu retrouves ta photo et tes statistiques à chaque partie.
            </p>
          )}
        </div>
      )}

      {/* Explications */}
      <Section title="Le but">
        <p>
          Chaque joueur choisit en secret quelques morceaux. Ils passent un par un sur l’enceinte du maître du jeu,
          et tout le monde vote : <strong>à qui appartient cette musique ?</strong> Trouve les goûts des autres… et
          cache bien les tiens. Le joueur qui a le plus de points à la fin gagne.
        </p>
      </Section>

      <Section title="Comment jouer">
        <ol className="flex flex-col gap-3">
          <Step n={1} title="Le MDJ crée la ROOM">
            Un code à 6 caractères et un QR code s’affichent. Il faut au moins 3 joueurs.
          </Step>
          <Step n={2} title="Les joueurs rejoignent">
            Chacun scanne le QR code (ou tape le code), choisit un pseudo et prend une photo, avec des accessoires s’il
            le veut.
          </Step>
          <Step n={3} title="Chacun choisit ses musiques">
            Recherche par titre, artiste ou album. Personne ne voit ce que les autres ont choisi.
          </Step>
          <Step n={4} title="On écoute et on vote">
            Un extrait passe sur l’appareil du MDJ (les téléphones restent silencieux). Tu as 20 secondes pour désigner
            le propriétaire et confirmer ton vote. Le propriétaire vote aussi, pour brouiller les pistes.
          </Step>
          <Step n={5} title="Révélation et classement">
            On découvre à qui était le morceau, les points tombent, puis manche suivante. À la fin : podium et titres
            (meilleur détective, maître du camouflage…).
          </Step>
        </ol>
      </Section>

      <Section title="Les points">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>
            Tu trouves le bon propriétaire : <strong>+1 point</strong>.
          </li>
          <li>
            C’est ta musique et personne ne t’a trouvé : <strong>+2 points</strong>.
          </li>
          <li>
            Moins de la moitié des autres t’a trouvé : <strong>+1 point</strong>. La moitié ou plus :{' '}
            <strong>0 point</strong>.
          </li>
          <li>Ne pas voter compte comme une mauvaise réponse.</li>
          <li>En cas d’égalité, le plus de bonnes réponses l’emporte ; sinon, plusieurs gagnants.</li>
        </ul>
      </Section>

      <Section title="Les modes">
        <div className="flex flex-col gap-3">
          <Mode title="Basique">Le mode par défaut, avec les points ci-dessus.</Mode>
          <Mode title="+18 (entre adultes)">
            Des gorgées à la place des points. <em>Petite soif</em> : si la moitié des joueurs ou plus te démasque, tu
            bois 1 gorgée. <em>Bois la tasse</em> : si personne ne te trouve, tous les autres boivent 1 gorgée ; sinon
            tu bois une gorgée par joueur qui t’a trouvé. Le bouton « Je passe » est toujours là, sans pénalité. Avec
            modération, et jamais obligatoire.
          </Mode>
          <Mode title="Malicieux">
            Une touche de chaos : un tiers des joueurs, tirés au hasard, ajoute une musique en secret. Variante
            « aléatoire » : chacun reçoit un nombre de musiques tiré au sort entre un minimum et un maximum. Personne ne
            connaît le nombre des autres.
          </Mode>
          <Mode title="Affichage">
            <em>Téléphones seuls</em> : le MDJ joue comme les autres. <em>Écran principal</em> : l’appareil du MDJ
            (télé, ordinateur) affiche la partie pour tout le monde et diffuse le son ; le MDJ ne joue pas.
          </Mode>
        </div>
      </Section>

      <Section title="Invité ou compte">
        <p>
          Pas besoin de compte : on joue en invité, et rien n’est conservé après la partie.
          {googleEnabled &&
            ' Avec un compte Google, tu retrouves ton pseudo, ta photo et tes accessoires, et tu suis tes statistiques de partie en partie.'}
        </p>
        {googleEnabled && !account && <GoogleSignIn className="mt-3" />}
      </Section>

      <footer className="flex flex-col items-center gap-2 pt-2 pb-4 text-center">
        <Button type="button" variant="secondary" onClick={openPlay}>
          Jouer maintenant
        </Button>
        <LegalLinks />
      </footer>
    </Screen>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-11 rounded-lg text-sm font-medium transition ${active ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
    >
      {children}
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 text-sm leading-relaxed">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-semibold text-accent"
      >
        {n}
      </span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-muted">{children}</p>
      </div>
    </li>
  );
}

function Mode({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-muted">{children}</p>
    </Card>
  );
}
