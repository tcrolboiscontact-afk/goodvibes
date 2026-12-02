import { normalizeRoomCode, isValidRoomCode, nicknameSchema } from '@musicover/shared';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { HomeModeSwitch, OnlineHome, useHomeMode } from '../components/online/OnlineHome.js';
import { Link, useLocation, useNavigate } from 'react-router';
import { SiteHeader } from '../components/SiteHeader.js';
import { GoogleSignIn, LegalLinks } from '../components/GoogleSignIn.js';
import { accountApi, useAccount } from '../lib/account.js';
import { InstallAppCard } from '../components/InstallAppCard.js';
import { Button, Card, Notice, Screen, TextField } from '../components/ui.js';
import { api, ApiRequestError } from '../lib/api.js';
import { sessions } from '../lib/session.js';

/**
 * Page d'accueil (demande de Tim, 01/12/2026) : menu et compte en haut, gros bouton « Jouer »
 * (créer ou rejoindre une ROOM), puis but, déroulé, points et modes. Textes courts.
 */
export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { account, googleEnabled, loading } = useAccount();
  const [mode, setMode] = useHomeMode();
  const [playOpen, setPlayOpen] = useState(false);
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
  // Message laissé par une ROOM fermée ou disparue.
  const notice = (location.state as { notice?: string } | null)?.notice ?? null;

  function openPlay() {
    setPlayOpen(true);
    requestAnimationFrame(() => {
      playRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      playRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    });
  }

  // Liens du menu : /?jouer ouvre le panneau, /#regles et /#modes défilent jusqu'à la section.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has('jouer')) {
      setMode('friends');
      openPlay();
    } else if (params.has('en-ligne')) setMode('online');
    else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, location.hash]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pseudo invalide');
    setBusy(true);
    setError(null);
    try {
      const res = await api.createRoom(parsed.data);
      sessions.set(res.room.code, {
        playerId: res.playerId,
        token: res.token!,
      });
      // Compte : photo et accessoires par défaut copiés pour cette partie (modifiables ensuite).
      const applied = account
        ? await accountApi
            .applyToRoom(res.room.code, {
              playerId: res.playerId,
              token: res.token!,
            })
            .then((r) => r.applied)
            .catch(() => false)
        : false;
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
    <Screen width="wide">
      {/* Décor : taches de couleur floues, derrière tout le contenu. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="mc-blob -top-32 -left-24 size-96 bg-[#7c5cff]" />
        <div className="mc-blob top-1/3 -right-32 size-[28rem] bg-[#d946ef]" style={{ animationDelay: '-5s' }} />
        <div className="mc-blob -bottom-40 left-1/4 size-96 bg-[#ff7a45]" style={{ animationDelay: '-9s' }} />
      </div>

      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      {notice && <Notice>{notice}</Notice>}

      <HomeModeSwitch mode={mode} onChange={setMode} />

      {mode === 'online' ? (
        <OnlineHome account={account} />
      ) : (
        <>
      <div className="grid items-center gap-10 pb-6 lg:grid-cols-2 lg:gap-16 lg:py-10">
        <section className="flex flex-col items-center gap-8 pt-4 text-center lg:items-start lg:text-left">
          <div className="flex flex-col items-center gap-3 lg:items-start">
            <Equalizer />
            <h1 className="mc-gradient-text text-5xl font-black tracking-tight lg:text-7xl">Goodvibes</h1>
            <p className="text-xl font-semibold lg:text-2xl">À qui appartient cette musique ?</p>
            <p className="max-w-sm text-muted lg:text-lg">
              Chacun glisse ses sons en secret. À vous de deviner qui écoute quoi.
            </p>
          </div>
          <button
            type="button"
            onClick={openPlay}
            aria-expanded={playOpen}
            aria-controls="jouer"
            className="mc-play group flex min-h-20 w-full max-w-xs items-center justify-center gap-3 rounded-full px-8 transition-transform hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-white active:scale-[0.97]"
          >
            <span className="mc-play-fill" aria-hidden />
            <svg aria-hidden="true" className="relative size-8 drop-shadow" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
            </svg>
            <span className="relative flex flex-col items-start leading-tight">
              <span className="text-2xl font-black tracking-wide uppercase">Jouer</span>
              <span className="text-xs font-medium opacity-90">Créer ou rejoindre une partie</span>
            </span>
          </button>
        </section>

        {/* Téléphone : s'ouvre avec le bouton « Jouer ». Ordinateur : toujours visible à côté. */}
        <div ref={playRef} id="jouer" className={`${playOpen ? 'flex' : 'hidden'} scroll-mt-4 flex-col gap-4 lg:flex`}>
          <div role="tablist" aria-label="Jouer" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg/60 p-1 backdrop-blur">
            <TabButton active={tab === 'join'} onClick={() => setTab('join')}>
              Rejoindre
            </TabButton>
            <TabButton active={tab === 'create'} onClick={() => setTab('create')}>
              Créer une ROOM
            </TabButton>
          </div>

          {tab === 'join' ? (
            <Card className="bg-surface/80 backdrop-blur">
              <form onSubmit={onJoin} className="flex flex-col gap-4">
                <p className="text-sm text-muted">Scanne le QR code de l’hôte ou tape son code.</p>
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
            <Card className="bg-surface/80 backdrop-blur">
              <form onSubmit={onCreate} className="flex flex-col gap-4">
                <p className="text-sm text-muted">Tu deviens le maître du jeu : tu lances la musique.</p>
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
        </div>
      </div>

      <div id="regles" className="grid scroll-mt-4 gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col gap-10">
          <Section title="Le but">
            <p className="text-base">
              Démasque les goûts de tes amis. Cache les tiens. <strong>Le meilleur détective gagne.</strong>
            </p>
          </Section>

          <Section title="Les points">
            <ul className="flex flex-col gap-2">
              <Points value="+1">Tu trouves le propriétaire</Points>
              <Points value="+2">C’est ton son et personne ne t’a trouvé</Points>
              <Points value="+1">Moins de la moitié t’a trouvé</Points>
              <Points value="0">La moitié ou plus t’a trouvé</Points>
            </ul>
            <p className="text-muted">Pas de vote, pas de point. Égalité : le plus de bonnes réponses l’emporte.</p>
          </Section>
        </div>

        <Section title="Comment jouer">
          <ol className="flex flex-col gap-4">
            <Step n={1} color="#7c5cff" title="Crée la ROOM">
              Un code et un QR code s’affichent. 3 joueurs minimum.
            </Step>
            <Step n={2} color="#22d3ee" title="Rejoins avec ton téléphone">
              Scanne, choisis un pseudo, prends une photo.
            </Step>
            <Step n={3} color="#d946ef" title="Choisis tes sons">
              En secret. Personne ne voit tes choix.
            </Step>
            <Step n={4} color="#ff7a45" title="Écoute et vote">
              L’extrait passe. 20 secondes pour désigner son propriétaire.
            </Step>
            <Step n={5} color="#facc15" title="Révélation">
              Les masques tombent, les points aussi. Podium à la fin.
            </Step>
          </ol>
        </Section>
      </div>

      <section id="modes" className="flex scroll-mt-4 flex-col gap-4">
        <h2 className="text-2xl font-bold tracking-tight">Les modes</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Mode color="#7c5cff" title="Basique">
            Les points, rien que les points.
          </Mode>
          <Mode color="#ff4d6d" title="+18">
            Des gorgées au lieu des points : Petite soif ou Bois la tasse. « Je passe » toujours possible. Entre
            adultes, avec modération.
          </Mode>
          <Mode color="#d946ef" title="Malicieux">
            Certains reçoivent des sons en plus, en secret. Le doute s’installe.
          </Mode>
          <Mode color="#22d3ee" title="Affichage">
            Téléphones seuls : le son sort sur chaque téléphone. Écran principal : une télé ou un PC affiche la partie
            et diffuse le son.
          </Mode>
        </div>
      </section>

      <Section title="Invité ou compte">
        <p>
          Joue en invité, sans inscription. Avec un compte, Google ou simple identifiant, garde ta photo, tes stats et
          tes succès.
        </p>
        {!account && (
          <div className="mt-1 flex flex-col gap-3 md:max-w-sm">
            {googleEnabled && <GoogleSignIn />}
            <Link
              to="/connexion?mode=inscription"
              className="flex min-h-12 items-center justify-center rounded-xl border border-line bg-bg px-4 text-center font-medium"
            >
              {googleEnabled ? 'Créer un compte sans Google' : 'Créer un compte'}
            </Link>
          </div>
        )}
      </Section>

        </>
      )}

      <footer className="flex flex-col items-center gap-3 pt-2 pb-4 text-center">
        {mode === 'friends' && (
          <Button type="button" onClick={openPlay} className="md:max-w-sm">
            Lancer une partie
          </Button>
        )}
        <InstallAppCard className="w-full md:max-w-sm" />
        <LegalLinks />
      </footer>
    </Screen>
  );
}

function Equalizer() {
  const bars = [
    ['#7c5cff', '0s', 'h-5'],
    ['#d946ef', '-0.3s', 'h-7'],
    ['#ff7a45', '-0.6s', 'h-4'],
    ['#22d3ee', '-0.15s', 'h-6'],
    ['#facc15', '-0.45s', 'h-5'],
  ] as const;
  return (
    <div aria-hidden className="mc-eq flex h-7 items-end gap-1">
      {bars.map(([color, delay, h]) => (
        <span key={color} className={h} style={{ background: color, animationDelay: delay }} />
      ))}
    </div>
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
    <section className="flex flex-col gap-4 text-sm leading-relaxed md:text-base">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Points({ value, children }: { value: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-8 min-w-12 items-center justify-center rounded-full bg-accent/15 px-2 font-bold text-accent tabular-nums">
        {value}
      </span>
      {children}
    </li>
  );
}

function Step({ n, color, title, children }: { n: number; color: string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-black"
        style={{ background: color }}
      >
        {n}
      </span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-muted">{children}</p>
      </div>
    </li>
  );
}

function Mode({ color, title, children }: { color: string; title: string; children: ReactNode }) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-line bg-surface/80 p-5 backdrop-blur"
      style={{ boxShadow: `inset 0 3px 0 ${color}` }}
    >
      <div aria-hidden className="absolute -top-10 -right-10 size-28 rounded-full opacity-25 blur-2xl" style={{ background: color }} />
      <p className="relative text-lg font-bold" style={{ color }}>
        {title}
      </p>
      <p className="relative mt-1 text-sm text-muted md:text-base">{children}</p>
    </div>
  );
}
