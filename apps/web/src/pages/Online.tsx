import {
  CARD_RARITY_DEFS,
  ONLINE_RULES,
  cardRarityRank,
  type Amounts,
  type CardView,
  type OnlineInvitation,
  type OnlineMyState,
  type OnlinePlayerView,
  type OnlineRoomState,
  type OnlineStatus,
  type OnlineSearchOptions,
  type MusicStyleKey,
  MUSIC_STYLES,
  type OnlineStreak,
  type VictoryMusic,
  STREAK_RULES,
  VIP_RULES,
  type OnlineBonusSponsor,
  type PublicPlayer,
} from '@musicover/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../components/Avatar.js';
import { ErrorBoundary } from '../components/ErrorBoundary.js';
import { StyledName, TitleTag, VipBadge } from '../components/PlayerName.js';
import { EmoteLayer } from '../components/emotes/EmoteLayer.js';
import { EmotePicker } from '../components/emotes/EmotePicker.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { CurrencyIcon } from '../components/cosmetics/Currency.js';
import { BannerBackdrop } from '../components/cosmetics/Banner.js';
import { OnlineNewAchievements, OnlineWinnerEffect } from '../components/online/OnlineCosmetics.js';
import { CheckIcon, EyeIcon, EyeOffIcon, SpeakerIcon, SpeakerOffIcon, TrophyIcon } from '../components/game/icons.js';
import { TrackCard } from '../components/online/TrackCard.js';
import { ChestArt } from '../components/chests/ChestArt.js';
import { Button, Card, Notice, Screen } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { PHONE_DISPLAY, useEmotes } from '../lib/emotes.js';
import { useFriends } from '../lib/friends.js';
import { formatClock, measureOffset, onlineApi, useOnlineGame, useRemaining } from '../lib/online.js';
import type { RoomSocket } from '../lib/useRoomSocket.js';
import { useOnlineAudio } from '../lib/onlineAudio.js';

/**
 * Mode « Goodvibes en ligne » (demande de Tim, 02/12/2026) : recherche de partie, salle
 * d'attente, 8 extraits en blindtest, cartes à collectionner, classement.
 */
export function OnlinePage() {
  const { account, googleEnabled, loading } = useAccount();
  const game = useOnlineGame();
  const audio = useOnlineAudio(game.state, game.clockOffset);
  const emotes = useEmotes(game.socket as unknown as RoomSocket | null, PHONE_DISPLAY);
  const [status, setStatus] = useState<(OnlineStatus & { offset: number }) | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const idle = game.connection === 'idle' || game.connection === 'error' || game.connection === 'left';
  const loadStatus = useCallback(() => {
    onlineApi
      .status()
      .then((s) => {
        // Écart d'horloge mesuré une seule fois par réponse (compte à rebours fluide).
        setStatus({ ...s, offset: measureOffset(s.serverNow) });
        setStatusError(null);
      })
      .catch((err: unknown) => setStatusError(errorMessage(err)));
  }, []);
  useEffect(() => {
    if (!account || !idle) return;
    loadStatus();
    // Invitations d'amis et fin du délai : rafraîchis régulièrement et au retour sur la page.
    const onVisible = () => document.visibilityState === 'visible' && loadStatus();
    const t = setInterval(onVisible, 15_000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [account, idle, game.state?.phase, loadStatus]);

  const inGame = !!game.state && (game.connection === 'searching' || game.connection === 'in-game' || game.state.phase === 'finished');

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      {loading ? (
        <p className="text-muted">Chargement…</p>
      ) : !account ? (
        <SignInFirst />
      ) : inGame && game.state ? (
        <GameScreen
          state={game.state}
          me={game.me}
          clockOffset={game.clockOffset}
          audio={audio}
          emotes={emotes}
          onInvite={game.invite}
          onLeave={game.leave}
          onGuess={game.guess}
          onAgain={() => game.leave()}
        />
      ) : (
        <OnlineLobby
          status={status}
          error={game.error ?? statusError}
          left={game.connection === 'left'}
          connecting={game.connection === 'connecting' || game.connection === 'searching'}
          onSearch={(opts) => {
            audio.unlock();
            game.search(opts);
          }}
          onJoin={(id) => {
            audio.unlock();
            game.join(id);
          }}
          onDismiss={(id) => {
            void onlineApi.dismissInvitation(id).catch(() => undefined).then(loadStatus);
          }}
        />
      )}
    </Screen>
  );
}

function SignInFirst() {
  return (
    <Card className="mx-auto flex w-full max-w-md flex-col gap-4 text-center">
      <h1 className="text-2xl font-bold">Joue en ligne</h1>
      <p className="text-muted">Un compte est nécessaire : tes cartes et tes Disques y sont gardés.</p>
      <Link to="/connexion?mode=inscription" className="flex min-h-12 items-center justify-center rounded-xl bg-fg font-medium text-bg">
        Créer un compte
      </Link>
      <Link to="/connexion" className="text-sm text-muted underline">
        J’ai déjà un compte
      </Link>
    </Card>
  );
}

function OnlineLobby({
  status,
  error,
  left,
  connecting,
  onSearch,
  onJoin,
  onDismiss,
}: {
  status: (OnlineStatus & { offset: number }) | null;
  error: string | null;
  left: boolean;
  connecting: boolean;
  onSearch: (opts?: OnlineSearchOptions) => void;
  onJoin: (inviteId: string) => void;
  onDismiss: (inviteId: string) => void;
}) {
  const wait = useRemaining(status?.nextGameAt ?? null, status?.offset ?? 0, 500);
  const cooling = !!status?.nextGameAt && wait > 0;
  const hourly = (status?.cooldownMs ?? ONLINE_RULES.cooldownMs) >= ONLINE_RULES.cooldownMs;
  const [style, setStyle] = useState<MusicStyleKey | ''>('');
  const perks = status?.vipPerks ?? null;
  const dailyWait = useRemaining(perks?.dailyGameReadyAt ?? null, status?.offset ?? 0, 1000);
  const dailyReady = !!perks && (!perks.dailyGameReadyAt || dailyWait <= 0);
  const vipOpts = (dailyBonus: boolean): OnlineSearchOptions => ({ dailyBonus, style: style && perks?.styleGameAvailable ? style : null });
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 py-6 text-center">
      <div className="flex flex-col gap-2">
        <h1 className="mc-gradient-text text-4xl font-black tracking-tight md:text-5xl">En ligne</h1>
        <p className="text-lg font-semibold">8 extraits. Trouve le titre.</p>
        <p className="text-muted">Chaque titre trouvé devient une carte de ta collection. L’artiste rapporte des Disques d’or en bonus. Musique de jeu vidéo, de film ou de série : le nom du jeu ou du film suffit.</p>
      </div>
      {left && <Notice>Tu as quitté la partie. Tes cartes gagnées sont gardées.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {status?.invitations.map((inv) => (
        <InvitationCard key={inv.id} invitation={inv} offset={status.offset} disabled={cooling || connecting} onJoin={onJoin} onDismiss={onDismiss} />
      ))}
      {status?.streak && <StreakCard streak={status.streak} />}
      {perks && (
        <Card className="flex w-full flex-col gap-2 text-left">
          <p className="flex items-center gap-1.5 font-semibold">
            <VipBadge /> Partie au style de ton choix
          </p>
          {perks.styleGameAvailable ? (
            <>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as MusicStyleKey | '')}
                aria-label="Style de la partie"
                className="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm"
              >
                <option value="">Tous les styles (partie normale)</option>
                {MUSIC_STYLES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted">Une par jour. Les autres joueurs de la salle auront choisi le même style, ou seront tes amis invités.</p>
            </>
          ) : (
            <p className="text-sm text-muted">Déjà jouée aujourd’hui. Reviens demain !</p>
          )}
        </Card>
      )}
      {status && !status.poolReady && <Notice>Le catalogue en ligne se prépare. Reviens dans quelques minutes.</Notice>}
      {cooling ? (
        <Card className="flex w-full flex-col items-center gap-1">
          <p className="text-sm text-muted">Prochaine partie dans</p>
          <p className="text-3xl font-black tabular-nums">{formatClock(wait)}</p>
          {perks && (
            <Button type="button" onClick={() => onSearch(vipOpts(true))} busy={connecting} disabled={!dailyReady || !status?.poolReady} className="mt-3 max-w-xs">
              {dailyReady ? 'Jouer ma partie bonus du jour' : `Partie bonus dans ${formatClock(dailyWait)}`}
            </Button>
          )}
          <p className="text-sm text-muted">{hourly ? (status?.vip ? `VIP : ${status.gamesPerHour} parties en ligne par heure.` : 'Une partie en ligne par heure.') : `Compte de test : ${(status?.cooldownMs ?? 0) >= 60_000 ? `${Math.round((status?.cooldownMs ?? 0) / 60_000)} min` : `${Math.round((status?.cooldownMs ?? 0) / 1000)} s`} entre deux parties.`}</p>
        </Card>
      ) : (
        <div className="flex w-full flex-col items-center gap-2">
          <Button type="button" onClick={() => onSearch(perks ? vipOpts(false) : {})} busy={connecting} disabled={!status?.poolReady} className="max-w-xs text-lg">
            Rechercher une partie
          </Button>
          {status?.vip && status.gamesPerHour > 1 && (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <VipBadge /> VIP : encore {status.gamesLeft} partie{status.gamesLeft > 1 ? 's' : ''} sur {status.gamesPerHour} cette heure, avec manche bonus.
            </p>
          )}
        </div>
      )}
      <Link to="/collection" className="font-medium text-accent underline">
        Voir ma collection
      </Link>
      <ul className="grid w-full gap-3 text-left text-sm sm:grid-cols-3">
        <Rule color="#22d3ee" title="1 à 5 joueurs">
          La partie part 30 s après ton arrivée, même seul.
        </Rule>
        <Rule color="#a78bfa" title="Le plus rapide gagne">
          Bonnes réponses d’abord, puis vitesse. Podium en Disques d’or, Disque de diamant pour le 1er.
        </Rule>
        <Rule color="#ff4d6d" title="Reste jusqu’au bout">
          Quitter la page, c’est quitter la partie. Tu gardes tes cartes.
        </Rule>
      </ul>
    </div>
  );
}

/** Série de jours d'affilée et bonus de rareté de la prochaine partie (calculés par le serveur). */
function StreakCard({ streak }: { streak: OnlineStreak }) {
  const maxed = streak.bonusPct >= STREAK_RULES.maxPct;
  const title =
    streak.days === 0
      ? 'Joue chaque jour pour lancer ta série'
      : `Série de ${streak.days} jour${streak.days > 1 ? 's' : ''}`;
  const hint = streak.bonusPct > 0
    ? `Prochaine partie : +${streak.bonusPct} % de chances de Tube, Classique et Légende${maxed ? ' (maximum)' : ''}.`
    : streak.playedToday
      ? 'Reviens demain : +5 % de chances de meilleures cartes.'
      : `+${STREAK_RULES.perDayPct} % de chances de meilleures cartes par jour d’affilée, jusqu’à +${STREAK_RULES.maxPct} %.`;
  return (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface/80 px-4 py-3 text-left" style={{ boxShadow: 'inset 3px 0 0 #fb923c' }}>
      <span aria-hidden className="text-3xl">🔥</span>
      <p className="min-w-0 flex-1">
        <strong>{title}</strong>
        <span className="block text-sm text-muted">{hint}</span>
      </p>
      {streak.bonusPct > 0 && <span className="rounded-full bg-orange-500/15 px-3 py-1 text-sm font-bold text-orange-400 tabular-nums">+{streak.bonusPct} %</span>}
    </div>
  );
}

function InvitationCard({
  invitation,
  offset,
  disabled,
  onJoin,
  onDismiss,
}: {
  invitation: OnlineInvitation;
  offset: number;
  disabled: boolean;
  onJoin: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const left = useRemaining(invitation.expiresAt, offset, 500);
  if (left <= 0) return null;
  return (
    <Card className="mc-slide-up flex w-full flex-wrap items-center gap-3 text-left">
      <p className="min-w-48 flex-1">
        <strong>{invitation.fromNickname}</strong> t’invite dans sa partie en ligne.
        <span className="block text-sm text-muted">Départ dans {Math.ceil(left / 1000)} s</span>
      </p>
      <button type="button" onClick={() => onDismiss(invitation.id)} className="min-h-11 px-2 text-sm text-muted">
        Non merci
      </button>
      <Button type="button" onClick={() => onJoin(invitation.id)} disabled={disabled} className="w-auto px-5">
        Rejoindre
      </Button>
    </Card>
  );
}

function Rule({ color, title, children }: { color: string; title: string; children: ReactNode }) {
  return (
    <li className="rounded-2xl border border-line bg-surface/80 p-4" style={{ boxShadow: `inset 0 3px 0 ${color}` }}>
      <p className="font-bold" style={{ color }}>
        {title}
      </p>
      <p className="mt-1 text-muted">{children}</p>
    </li>
  );
}

type Audio = ReturnType<typeof useOnlineAudio>;
type Emotes = ReturnType<typeof useEmotes>;
type Invite = ReturnType<typeof useOnlineGame>['invite'];

/** Joueurs en ligne au format attendu par le calque d'emotes. */
function asPublicPlayers(players: OnlinePlayerView[]): PublicPlayer[] {
  return players.map((p) => ({ ...p, id: p.userId }) as unknown as PublicPlayer);
}
type Guess = ReturnType<typeof useOnlineGame>['guess'];

function GameScreen({
  state,
  me,
  clockOffset,
  audio,
  emotes,
  onInvite,
  onLeave,
  onGuess,
  onAgain,
}: {
  state: OnlineRoomState;
  me: OnlineMyState | null;
  clockOffset: number;
  audio: Audio;
  emotes: Emotes;
  onInvite: Invite;
  onLeave: () => void;
  onGuess: Guess;
  onAgain: () => void;
}) {
  const remaining = useRemaining(state.phaseEndsAt, clockOffset, 200);
  const myId = me?.userId;
  const players = useMemo(() => asPublicPlayers(state.players), [state.players]);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {state.phase !== 'finished' && !emotes.hidden && <EmoteLayer items={emotes.items} players={players} variant="phone" />}
      {state.phase !== 'finished' && <EmotePicker emotes={emotes} isHost={false} canSend />}
      {state.phase !== 'finished' && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold">
            {state.phase === 'lobby'
              ? 'Salle d’attente'
              : state.phase === 'bonus'
                ? 'Manches bonus'
                : state.roundNumber > state.mainRounds
                  ? `Manche bonus ${state.roundNumber - state.mainRounds} / ${state.totalRounds - state.mainRounds}`
                  : state.roundNumber > 0
                    ? `Morceau ${state.roundNumber} / ${state.mainRounds}`
                    : 'C’est parti'}
            {state.style && <span className="ml-2 font-normal text-muted">· {MUSIC_STYLES.find((m) => m.key === state.style)?.label}</span>}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => audio.setMuted(!audio.muted)}
              aria-label={audio.muted ? 'Remettre le son' : 'Couper le son'}
              className="flex size-10 items-center justify-center rounded-full border border-line hover:bg-surface"
            >
              {audio.muted ? <SpeakerOffIcon className="size-5" /> : <SpeakerIcon className="size-5" />}
            </button>
            <button type="button" onClick={onLeave} className="rounded-full border border-line px-4 py-2 hover:bg-surface">
              Quitter
            </button>
          </div>
        </div>
      )}
      <Players state={state} myId={myId} />
      {state.phase === 'lobby' && <Lobby state={state} me={me} remaining={remaining} onInvite={onInvite} />}
      {state.phase === 'intro' && (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <p className="text-sm text-muted">{state.ranked ? 'Partie classée' : 'Partie en solo'}</p>
          <p className="text-3xl font-black">Premier extrait dans {Math.ceil(remaining / 1000)} s</p>
          <p className="text-muted">Le titre gagne la carte. L’artiste rapporte des Disques d’or.</p>
          {state.bonusSponsors.length > 0 && (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-cyan-500">
              <VipBadge /> {state.totalRounds - state.mainRounds} manche{state.totalRounds - state.mainRounds > 1 ? 's' : ''} bonus offerte{state.totalRounds - state.mainRounds > 1 ? 's' : ''} par les VIP à la fin
            </p>
          )}
        </Card>
      )}
      {state.phase === 'playing' && (
        <Playing key={state.roundNumber} state={state} me={me} remaining={remaining} audio={audio} onGuess={onGuess} />
      )}
      {state.phase === 'bonus' && <BonusIntro sponsors={state.bonusSponsors} rounds={state.totalRounds - state.mainRounds} />}
      {state.phase === 'reveal' && state.reveal && <Reveal key={state.roundNumber} card={state.reveal} me={me} remaining={remaining} />}
      {state.phase === 'finished' && <Results state={state} me={me} myId={myId} onAgain={onAgain} />}
    </div>
  );
}

function Players({ state, myId }: { state: OnlineRoomState; myId: string | undefined }) {
  if (state.phase === 'finished') return null;
  return (
    <ul className="flex flex-wrap justify-center gap-3" aria-label="Joueurs">
      {state.players.map((p) => (
        <li
          key={p.userId}
          className={`relative isolate flex w-20 flex-col items-center gap-1 overflow-hidden rounded-xl text-center text-xs ${p.banner ? 'px-1 py-1.5 text-white' : ''} ${p.connected ? '' : 'opacity-40'}`}
        >
          {p.banner && <BannerBackdrop bannerKey={p.banner} />}
          <span className="relative">
            <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={48} frame={p.frame} liteFrame />
            {p.foundCurrent && (
              <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-success text-bg" aria-label="a trouvé">
                <CheckIcon className="size-3.5" />
              </span>
            )}
          </span>
          <span className={`w-full truncate ${p.userId === myId ? 'font-bold' : ''}`}>
            <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
          </span>
          {p.title && <TitleTag titleKey={p.title} />}
          {state.phase !== 'lobby' && <span className={`font-semibold tabular-nums ${p.banner ? '' : 'text-muted'}`}>{p.correct}</span>}
        </li>
      ))}
      {state.phase === 'lobby' &&
        Array.from({ length: ONLINE_RULES.maxPlayers - state.players.length }, (_, i) => (
          <li key={`vide-${i}`} className="flex w-16 flex-col items-center gap-1 text-xs text-muted">
            <span className="size-12 rounded-full border-2 border-dashed border-line" />
            <span>…</span>
          </li>
        ))}
    </ul>
  );
}

function Lobby({ state, me, remaining, onInvite }: { state: OnlineRoomState; me: OnlineMyState | null; remaining: number; onInvite: Invite }) {
  return (
    <>
    <Card className="flex flex-col items-center gap-2 py-8 text-center">
      <p className="text-sm text-muted">Recherche de joueurs</p>
      <p className="text-5xl font-black tabular-nums">{Math.ceil(remaining / 1000)}</p>
      <p className="text-muted">
        {state.players.length < 2 ? 'Personne d’autre pour l’instant. La partie part quand même.' : `${state.players.length} joueurs prêts.`}
      </p>
      <p className="text-xs text-muted">Garde la page ouverte : la quitter, c’est quitter la partie.</p>
    </Card>
    {state.players.length < ONLINE_RULES.maxPlayers && <InviteFriends state={state} me={me} onInvite={onInvite} />}
    </>
  );
}

/** Inviter ses amis dans la salle d'attente (la partie attend un peu plus). */
function InviteFriends({ state, me, onInvite }: { state: OnlineRoomState; me: OnlineMyState | null; onInvite: Invite }) {
  const { data } = useFriends();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const inRoom = new Set(state.players.map((p) => p.userId));
  const friends = (data?.friends ?? []).filter((f) => !inRoom.has(f.userId));
  if (!data || friends.length === 0) return null;
  const invited = new Set(me?.invited ?? []);
  const order = { online: 0, in_game: 1, offline: 2 } as const;
  friends.sort((a, b) => order[a.presence] - order[b.presence] || a.nickname.localeCompare(b.nickname, 'fr'));
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-bold">Inviter des amis</h2>
        <p className="text-sm text-muted">Ils reçoivent une invitation (et une notification s’ils l’ont activée). La partie les attend un peu.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {friends.slice(0, 12).map((f) => (
          <li key={f.userId} className="flex items-center gap-3">
            <Avatar nickname={f.nickname} photoUrl={f.photoUrl} size={36} frame={f.equipped.frame} liteFrame />
            <span className="min-w-0 flex-1 truncate">
              <StyledName nickname={f.nickname} effect={f.equipped.nameEffect} vip={f.equipped.vip} />
              <span className="block text-xs text-muted">{f.presence === 'online' ? 'En ligne' : f.presence === 'in_game' ? 'En partie' : 'Hors ligne'}</span>
            </span>
            <button
              type="button"
              disabled={invited.has(f.userId) || busy === f.userId}
              onClick={async () => {
                setBusy(f.userId);
                const res = await onInvite(f.userId);
                setBusy(null);
                setMessage(res.ok ? null : res.message);
              }}
              className="min-h-10 rounded-full border border-line px-4 text-sm font-medium hover:bg-surface disabled:opacity-60"
            >
              {invited.has(f.userId) ? 'Invité' : 'Inviter'}
            </button>
          </li>
        ))}
      </ul>
      {message && <p className="text-sm text-danger">{message}</p>}
    </Card>
  );
}

function Playing({
  state,
  me,
  remaining,
  audio,
  onGuess,
}: {
  state: OnlineRoomState;
  me: OnlineMyState | null;
  remaining: number;
  audio: Audio;
  onGuess: Guess;
}) {
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'info' | 'gold'; text: string } | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<{ card: CardView; count: number; gold: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sameRound = me?.roundNumber === state.roundNumber;
  const lastCard = me?.cards.at(-1);
  // L'état serveur d'abord : il dévoile l'artiste dès qu'il est trouvé.
  const fromMe = me?.found && sameRound && lastCard?.roundNumber === state.roundNumber ? { card: lastCard.card, count: lastCard.count, gold: lastCard.duplicateGold } : null;
  const found = fromMe ?? won;
  const artistFound = sameRound ? me?.artistFound : null;
  const done = !!found && !!artistFound;
  const fraction = Math.min(1, remaining / ONLINE_RULES.snippetMs);

  useEffect(() => inputRef.current?.focus({ preventScroll: true }), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const res = await onGuess(value);
    setBusy(false);
    if (!res.ok) return setFeedback({ tone: 'error', text: res.message });
    setText('');
    if (res.correct) {
      setWon({ card: res.card, count: res.count, gold: res.duplicateGold });
      setFeedback(artistFound ? null : { tone: 'info', text: 'Bonus : tape aussi l’artiste pour gagner des Disques d’or.' });
    } else if (res.artist) {
      setFeedback({
        tone: 'gold',
        text: found ? `Bon artiste ! +${res.artist.gold} Disques d’or.` : `Bon artiste ! +${res.artist.gold} Disques d’or. Trouve le titre pour gagner la carte.`,
      });
    } else {
      setShake((n) => n + 1);
      setFeedback({ tone: 'info', text: res.guessesLeft > 0 ? 'Non, essaie encore.' : 'Plus d’essais pour ce morceau.' });
    }
    inputRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="gv-timebar" aria-hidden>
        <span style={{ transform: `scaleX(${fraction})`, transition: 'transform 0.2s linear' }} />
      </div>
      {me?.peek && <Peek peek={me.peek} />}
      {!state.audioUrl && <Notice>Pas d’extrait audio en mode démonstration.</Notice>}
      {audio.blocked && (
        <Button type="button" variant="secondary" onClick={audio.retry}>
          Activer le son
        </Button>
      )}
      {found && (
        <div className="-mx-5 flex flex-col items-center gap-3 overflow-hidden px-5 py-2 text-center md:mx-0">
          <p className="text-2xl font-black text-success">Trouvé !</p>
          {won && <p className="text-sm text-muted">Carte ajoutée à ta collection.</p>}
          <TrackCard card={found.card} count={found.count} size="md" reveal animated={!!won} />
          {found.gold > 0 && <DuplicateGain gold={found.gold} />}
          {done && <p className="text-sm text-muted">Les autres cherchent encore…</p>}
        </div>
      )}
      {!done && (
        <form onSubmit={submit} className={`flex flex-col gap-3 ${shake ? 'gv-shake' : ''}`} key={shake}>
          <label htmlFor="online-guess" className="text-center text-lg font-semibold">
            {found ? 'Bonus : l’artiste ?' : 'Quel est le titre ?'}
          </label>
          {found && <p className="-mt-2 text-center text-xs text-muted">Encore {Math.ceil(remaining / 1000)} s pour le trouver. Il sera dévoilé à la fin de l’extrait.</p>}
          {!found && (
            <p className="-mt-2 text-center text-xs text-muted">
              {artistFound ? `Artiste trouvé : +${artistFound.gold} Disques d’or.` : 'L’artiste rapporte aussi des Disques d’or.'}
            </p>
          )}
          <input
            ref={inputRef}
            id="online-guess"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={ONLINE_RULES.guessMaxLength}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            placeholder={found ? 'Nom de l’artiste' : 'Titre de la musique'}
            className="min-h-14 rounded-2xl border border-line bg-surface px-5 text-center text-lg outline-none focus:border-accent"
          />
          <Button type="submit" busy={busy} variant={found ? 'secondary' : undefined}>
            Valider
          </Button>
        </form>
      )}
      {feedback && (
        <p
          role="status"
          className={`flex items-center justify-center gap-1.5 text-center text-sm ${
            feedback.tone === 'error' ? 'text-danger' : feedback.tone === 'gold' ? 'font-semibold text-[#fbbf24]' : 'text-muted'
          }`}
        >
          {feedback.tone === 'gold' && <CurrencyIcon currency="gold" size={16} />}
          {feedback.text}
        </p>
      )}
    </div>
  );
}

/** Compte de test uniquement (le serveur n'envoie `peek` qu'à lui) : morceau en cours, masqué par défaut. */
function Peek({ peek }: { peek: { title: string; artist: string } }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex items-center justify-center gap-2 text-xs text-muted">
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? 'Masquer la réponse' : 'Voir la réponse (compte de test)'}
        title="Compte de test"
        className="flex size-8 items-center justify-center rounded-full border border-line hover:bg-surface"
      >
        {shown ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
      </button>
      {shown && (
        <span>
          <strong className="text-fg">{peek.title}</strong> · {peek.artist}
        </span>
      )}
    </div>
  );
}

function DuplicateGain({ gold }: { gold: number }) {
  return (
    <p className="flex items-center gap-1.5 text-sm font-semibold">
      Doublon : +{gold} <CurrencyIcon currency="gold" size={16} /> Disques d’or
    </p>
  );
}

/** Cadre de carte équipé par le joueur (posé sur ses propres cartes seulement). */
function Reveal({ card, me, remaining }: { card: CardView; me: OnlineMyState | null; remaining: number }) {
  const mine = me?.cards.find((c) => c.card.trackId === card.trackId);
  const def = CARD_RARITY_DEFS[card.rarity];
  return (
    // Les rayons et l'éclat débordent largement de la carte : coupés au bord de l'écran, sinon
    // Safari sur iPhone élargit la page et dézoome (signalé par Tim, 03/12/2026).
    <div className="-mx-5 flex flex-col items-center gap-3 overflow-hidden px-5 py-2 text-center md:mx-0">
      <p className="text-sm font-semibold" style={{ color: def.color }}>
        {mine ? 'Dans ta collection' : 'À retenir pour la prochaine fois'}
      </p>
      <div className="relative" style={{ '--gv-c': def.color } as CSSProperties}>
        {cardRarityRank(card.rarity) >= 3 && <span className="gv-reveal-rays" aria-hidden />}
        {card.rarity !== 'faceb' && <span className="gv-reveal-burst" aria-hidden />}
        <div className={mine ? '' : 'opacity-80 grayscale-[35%]'}>
          <TrackCard card={card} count={mine?.count ?? 1} size="lg" reveal animated />
        </div>
      </div>
      {mine && mine.duplicateGold > 0 && <DuplicateGain gold={mine.duplicateGold} />}
      <p className="text-xs text-muted">Suite dans {Math.ceil(remaining / 1000)} s</p>
    </div>
  );
}

function RewardLine({ reward }: { reward: Amounts }) {
  return (
    <span className="flex items-center gap-2 text-sm font-semibold">
      +{reward.gold} <CurrencyIcon currency="gold" size={14} />
      {reward.diamond > 0 && (
        <>
          +{reward.diamond} <CurrencyIcon currency="diamond" size={14} />
        </>
      )}
    </span>
  );
}

/**
 * Musique de victoire du gagnant (une de ses cartes, demande de Tim, 02/12/2026), jouée sur
 * chaque téléphone de la salle à la fin de la partie, avec fondu d'entrée et bouton pour couper.
 */
function VictoryMusicPlayer({ music }: { music: VictoryMusic }) {
  const [muted, setMuted] = useState(false);
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = new Audio(music.audioUrl);
    ref.current = el;
    el.volume = 0;
    let vol = 0;
    const fade = setInterval(() => {
      vol = Math.min(0.6, vol + 0.05);
      el.volume = vol;
      if (vol >= 0.6) clearInterval(fade);
    }, 120);
    void el.play().catch(() => setMuted(true));
    return () => {
      clearInterval(fade);
      el.pause();
      ref.current = null;
    };
  }, [music.audioUrl]);
  function toggle() {
    const el = ref.current;
    if (!el) return;
    if (muted) {
      el.volume = 0.6;
      void el.play().catch(() => undefined);
    } else el.pause();
    setMuted(!muted);
  }
  return (
    <div className="mc-slide-up mx-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-amber-300/50 bg-amber-300/10 px-4 py-3">
      <TrophyIcon className="size-6 shrink-0 text-amber-300" />
      <p className="min-w-0 flex-1 text-sm">
        <span className="block text-muted">Musique de victoire de {music.nickname}</span>
        <strong className="block truncate">
          {music.title} · {music.artist}
        </strong>
      </p>
      <button type="button" onClick={toggle} className="flex size-11 items-center justify-center rounded-full hover:bg-surface" aria-label={muted ? 'Écouter' : 'Couper la musique'}>
        {muted ? <SpeakerOffIcon className="size-5" /> : <SpeakerIcon className="size-5" />}
      </button>
    </div>
  );
}

function Results({ state, me, myId, onAgain }: { state: OnlineRoomState; me: OnlineMyState | null; myId: string | undefined; onAgain: () => void }) {
  const results = state.results ?? [];
  const mine = results.find((r) => r.userId === myId);
  const won = mine && !mine.left && mine.rank === 1 && state.ranked;
  const byId = new Map(state.players.map((p) => [p.userId, p]));
  // Champion(s) de la salle : leur animation de podium est jouée pour tout le monde.
  const champions = state.ranked ? results.filter((r) => !r.left && r.rank === 1 && r.reward).map((r) => byId.get(r.userId)).filter((p) => !!p) : [];
  return (
    <div className="flex flex-col gap-6">
      <ErrorBoundary fallback={null}>
        <OnlineWinnerEffect podiums={champions.map((p) => p.podium)} fallback={!!won} />
      </ErrorBoundary>
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-3xl font-black">{won ? 'Victoire !' : 'Partie terminée'}</h1>
        <p className="text-muted">
          {me ? `${me.cards.length} / ${state.totalRounds} morceaux trouvés` : ''}
          {state.totalRounds > state.mainRounds ? ` (dont ${state.totalRounds - state.mainRounds} bonus VIP)` : ''}
          {state.ranked ? '' : ' · partie en solo'}
        </p>
      </header>
      {state.victoryMusic && <VictoryMusicPlayer music={state.victoryMusic} />}
      {mine?.chest && (
        <Link
          to="/coffres"
          className="flex items-center gap-3 rounded-2xl border-2 border-amber-400/70 bg-amber-400/10 p-3 font-semibold hover:bg-amber-400/20"
        >
          <ChestArt className="ch-mini w-14 shrink-0" />
          <span className="flex flex-col">
            <span>{state.ranked ? 'Coffre gagné !' : 'Coup de chance : un coffre !'}</span>
            <span className="text-sm font-normal text-muted">Touche pour l’ouvrir</span>
          </span>
        </Link>
      )}
      {state.ranked && (
        <Card className="flex flex-col gap-2">
          <h2 className="font-bold">Classement</h2>
          <ol className="flex flex-col gap-2">
            {results.map((r) => (
              <li
                key={r.userId}
                className={`relative isolate flex items-center justify-between gap-3 overflow-hidden rounded-xl px-3 py-2 ${byId.get(r.userId)?.banner ? 'text-white' : ''} ${r.userId === myId ? 'bg-accent/15 ring-2 ring-accent/60' : ''}`}
              >
                {byId.get(r.userId)?.banner && <BannerBackdrop bannerKey={byId.get(r.userId)?.banner} />}
                <span className="flex min-w-0 items-center gap-3">
                  <span className="w-6 text-center font-black tabular-nums">{r.left ? '-' : r.rank}</span>
                  {byId.get(r.userId) && (
                    <Avatar nickname={r.nickname} photoUrl={byId.get(r.userId)!.photoUrl} composition={byId.get(r.userId)!.composition} size={36} frame={byId.get(r.userId)!.frame} liteFrame />
                  )}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">
                      <StyledName nickname={r.nickname} effect={byId.get(r.userId)?.nameEffect} vip={byId.get(r.userId)?.vip} />
                    </span>
                    {byId.get(r.userId)?.title && <TitleTag titleKey={byId.get(r.userId)?.title} />}
                  </span>
                  {r.left && <span className="text-xs opacity-75">a quitté</span>}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-sm tabular-nums opacity-75">
                    {r.correct} · {(r.totalMs / 1000).toFixed(1)} s
                  </span>
                  {r.reward && <RewardLine reward={r.reward} />}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <OnlineNewAchievements />
      <PlayedWith state={state} myId={myId} />
      {me && me.cards.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-bold">Cartes gagnées</h2>
          <div className="gv-grid">
            {me.cards.map((c) => (
              <TrackCard key={c.roundNumber} card={c.card} count={c.count} size="sm" />
            ))}
          </div>
        </section>
      )}
      {me && me.missed.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">À retenir</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {me.missed.map((m) => (
              <li key={m.roundNumber} className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2">
                <span className="truncate">
                  <strong>{m.card.title}</strong> <span className="text-muted">· {m.card.artist}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold" style={{ color: CARD_RARITY_DEFS[m.card.rarity].color }}>
                  {CARD_RARITY_DEFS[m.card.rarity].label}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link to="/collection" className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-fg px-4 font-medium text-bg">
          Ma collection
        </Link>
        <Button type="button" variant="secondary" onClick={onAgain} className="flex-1">
          Retour
        </Button>
      </div>
    </div>
  );
}

/**
 * Animation avant les manches bonus (demande de Tim, 02/12/2026) : on voit les VIP qui les offrent
 * à toute la salle (photo, pseudo, titre), avec les chances de haute rareté doublées.
 */
function BonusIntro({ sponsors, rounds }: { sponsors: OnlineBonusSponsor[]; rounds: number }) {
  return (
    <Card className="mc-vip-intro relative isolate flex flex-col items-center gap-5 overflow-hidden py-10 text-center">
      <span aria-hidden className="mc-vip-intro-rays" />
      <VipBadge size="md" />
      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold tracking-widest text-cyan-400 uppercase">Offert par {sponsors.length > 1 ? 'les VIP' : 'un VIP'}</p>
        <p className="text-3xl font-black">
          {rounds} manche{rounds > 1 ? 's' : ''} bonus !
        </p>
        <p className="text-sm text-muted">Pour toute la salle. Chances de Tube, Classique et Légende multipliées par {VIP_RULES.bonusHighRarityBoost}. Hors classement.</p>
      </div>
      <ul className="flex flex-wrap justify-center gap-4">
        {sponsors.map((v, i) => (
          <li key={v.userId} className="mc-vip-sponsor flex w-36 flex-col items-center gap-2" style={{ '--i': i } as CSSProperties}>
            <Avatar nickname={v.nickname} photoUrl={v.photoUrl} composition={[]} size={72} frame={v.frame} />
            <span className="max-w-full truncate font-bold">
              <StyledName nickname={v.nickname} effect={v.nameEffect} vip />
            </span>
            {v.title && <TitleTag titleKey={v.title} />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Joueurs croisés dans la partie, avec « Ajouter en ami » (demande de Tim, 02/12/2026). Le serveur
 * vérifie que vous avez bien joué ensemble ; aucun code ami n'est affiché.
 */
function PlayedWith({ state, myId }: { state: OnlineRoomState; myId: string | undefined }) {
  const { data, refresh } = useFriends();
  const [sent, setSent] = useState<Record<string, 'PENDING' | 'ACCEPTED' | 'error'>>({});
  const others = state.players.filter((p) => p.userId !== myId);
  if (others.length === 0) return null;
  const friendIds = new Set((data?.friends ?? []).map((f) => f.userId));
  const pendingIds = new Set((data?.outgoing ?? []).map((r) => r.userId));
  const incomingIds = new Set((data?.incoming ?? []).map((r) => r.userId));
  async function add(userId: string) {
    try {
      const res = await onlineApi.addPlayerFriend(userId);
      setSent((m) => ({ ...m, [userId]: res.status }));
      void refresh();
    } catch {
      setSent((m) => ({ ...m, [userId]: 'error' }));
    }
  }
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="font-bold">Joueurs de la partie</h2>
      <ul className="flex flex-col gap-2">
        {others.map((p) => {
          const state = friendIds.has(p.userId) || sent[p.userId] === 'ACCEPTED' ? 'friend' : pendingIds.has(p.userId) || sent[p.userId] === 'PENDING' ? 'pending' : 'none';
          return (
            <li key={p.userId} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={36} frame={p.frame} liteFrame />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">
                    <StyledName nickname={p.nickname} effect={p.nameEffect} vip={p.vip} />
                  </span>
                  {p.title && <TitleTag titleKey={p.title} />}
                </span>
              </span>
              {state === 'friend' ? (
                <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
                  <CheckIcon className="size-4" /> Ami
                </span>
              ) : state === 'pending' ? (
                <span className="shrink-0 text-sm text-muted">Demande envoyée</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void add(p.userId)}
                  className="shrink-0 rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:bg-surface"
                >
                  {incomingIds.has(p.userId) ? 'Accepter en ami' : sent[p.userId] === 'error' ? 'Réessayer' : 'Ajouter en ami'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
