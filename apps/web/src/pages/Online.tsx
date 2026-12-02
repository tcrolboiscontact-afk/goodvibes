import {
  CARD_RARITY_DEFS,
  ONLINE_RULES,
  type Amounts,
  type CardView,
  type OnlineMyState,
  type OnlineRoomState,
  type OnlineStatus,
} from '@musicover/shared';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../components/Avatar.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { CurrencyIcon } from '../components/cosmetics/Currency.js';
import { Confetti } from '../components/game/Confetti.js';
import { CheckIcon, SpeakerIcon, SpeakerOffIcon } from '../components/game/icons.js';
import { TrackCard } from '../components/online/TrackCard.js';
import { Button, Card, Notice, Screen } from '../components/ui.js';
import { useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { formatClock, onlineApi, useOnlineGame, useRemaining } from '../lib/online.js';
import { useOnlineAudio } from '../lib/onlineAudio.js';

/**
 * Mode « Goodvibes en ligne » (demande de Tim, 02/12/2026) : recherche de partie, salle
 * d'attente, 8 extraits en blindtest, cartes à collectionner, classement.
 */
export function OnlinePage() {
  const { account, googleEnabled, loading } = useAccount();
  const game = useOnlineGame();
  const audio = useOnlineAudio(game.state, game.clockOffset);
  const [status, setStatus] = useState<OnlineStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const idle = game.connection === 'idle' || game.connection === 'error' || game.connection === 'left';
  useEffect(() => {
    if (!account || !idle) return;
    onlineApi
      .status()
      .then((s) => {
        setStatus(s);
        setStatusError(null);
      })
      .catch((err: unknown) => setStatusError(errorMessage(err)));
  }, [account, idle, game.state?.phase]);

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
          onSearch={() => {
            audio.unlock();
            game.search();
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
}: {
  status: OnlineStatus | null;
  error: string | null;
  left: boolean;
  connecting: boolean;
  onSearch: () => void;
}) {
  const offset = status ? new Date(status.serverNow).getTime() - Date.now() : 0;
  const wait = useRemaining(status?.nextGameAt ?? null, offset, 1000);
  const cooling = !!status?.nextGameAt && wait > 0;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 py-6 text-center">
      <div className="flex flex-col gap-2">
        <h1 className="mc-gradient-text text-4xl font-black tracking-tight md:text-5xl">En ligne</h1>
        <p className="text-lg font-semibold">8 extraits. Trouve le titre ou l’artiste.</p>
        <p className="text-muted">Chaque son trouvé devient une carte de ta collection.</p>
      </div>
      {left && <Notice>Tu as quitté la partie. Tes cartes gagnées sont gardées.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {status && !status.poolReady && <Notice>Le catalogue en ligne se prépare. Reviens dans quelques minutes.</Notice>}
      {cooling ? (
        <Card className="flex w-full flex-col items-center gap-1">
          <p className="text-sm text-muted">Prochaine partie dans</p>
          <p className="text-3xl font-black tabular-nums">{formatClock(wait)}</p>
          <p className="text-sm text-muted">Une partie en ligne par heure.</p>
        </Card>
      ) : (
        <Button type="button" onClick={onSearch} busy={connecting} disabled={!status?.poolReady} className="max-w-xs text-lg">
          Rechercher une partie
        </Button>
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
type Guess = ReturnType<typeof useOnlineGame>['guess'];

function GameScreen({
  state,
  me,
  clockOffset,
  audio,
  onLeave,
  onGuess,
  onAgain,
}: {
  state: OnlineRoomState;
  me: OnlineMyState | null;
  clockOffset: number;
  audio: Audio;
  onLeave: () => void;
  onGuess: Guess;
  onAgain: () => void;
}) {
  const remaining = useRemaining(state.phaseEndsAt, clockOffset, 200);
  const myId = me?.userId;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      {state.phase !== 'finished' && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold">
            {state.phase === 'lobby' ? 'Salle d’attente' : state.roundNumber > 0 ? `Morceau ${state.roundNumber} / ${state.totalRounds}` : 'C’est parti'}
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
      {state.phase === 'lobby' && <Lobby state={state} remaining={remaining} />}
      {state.phase === 'intro' && (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <p className="text-sm text-muted">{state.ranked ? 'Partie classée' : 'Partie en solo'}</p>
          <p className="text-3xl font-black">Premier extrait dans {Math.ceil(remaining / 1000)} s</p>
          <p className="text-muted">Titre ou artiste : une seule bonne réponse suffit.</p>
        </Card>
      )}
      {state.phase === 'playing' && (
        <Playing key={state.roundNumber} state={state} me={me} remaining={remaining} audio={audio} onGuess={onGuess} />
      )}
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
        <li key={p.userId} className={`flex w-16 flex-col items-center gap-1 text-center text-xs ${p.connected ? '' : 'opacity-40'}`}>
          <span className="relative">
            <Avatar nickname={p.nickname} photoUrl={p.photoUrl} composition={p.composition} size={48} />
            {p.foundCurrent && (
              <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-success text-bg" aria-label="a trouvé">
                <CheckIcon className="size-3.5" />
              </span>
            )}
          </span>
          <span className={`w-full truncate ${p.userId === myId ? 'font-bold' : ''}`}>{p.nickname}</span>
          {state.phase !== 'lobby' && <span className="font-semibold tabular-nums text-muted">{p.correct}</span>}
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

function Lobby({ state, remaining }: { state: OnlineRoomState; remaining: number }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-8 text-center">
      <p className="text-sm text-muted">Recherche de joueurs</p>
      <p className="text-5xl font-black tabular-nums">{Math.ceil(remaining / 1000)}</p>
      <p className="text-muted">
        {state.players.length < 2 ? 'Personne d’autre pour l’instant. La partie part quand même.' : `${state.players.length} joueurs prêts.`}
      </p>
      <p className="text-xs text-muted">Garde la page ouverte : la quitter, c’est quitter la partie.</p>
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
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<{ card: CardView; count: number; gold: number; by: 'title' | 'artist' } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const found = won ?? (me?.found && me.roundNumber === state.roundNumber ? me.cards.at(-1) : null);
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
    if (res.correct) {
      setWon({ card: res.card, count: res.count, gold: res.duplicateGold, by: res.by });
      setFeedback(null);
    } else {
      setText('');
      setShake((n) => n + 1);
      setFeedback({ tone: 'info', text: res.guessesLeft > 0 ? 'Non, essaie encore.' : 'Plus d’essais pour ce morceau.' });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="gv-timebar" aria-hidden>
        <span style={{ transform: `scaleX(${fraction})`, transition: 'transform 0.2s linear' }} />
      </div>
      {!state.audioUrl && <Notice>Pas d’extrait audio en mode démonstration.</Notice>}
      {audio.blocked && (
        <Button type="button" variant="secondary" onClick={audio.retry}>
          Activer le son
        </Button>
      )}
      {won || found ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-2xl font-black text-success">Trouvé !</p>
          {won && (
            <>
              <p className="text-sm text-muted">{won.by === 'title' ? 'Bon titre.' : 'Bon artiste.'} Carte ajoutée à ta collection.</p>
              <TrackCard card={won.card} count={won.count} size="md" reveal animated />
              {won.gold > 0 && <DuplicateGain gold={won.gold} />}
            </>
          )}
          <p className="text-sm text-muted">Les autres cherchent encore…</p>
        </div>
      ) : (
        <form onSubmit={submit} className={`flex flex-col gap-3 ${shake ? 'gv-shake' : ''}`} key={shake}>
          <label htmlFor="online-guess" className="text-center text-lg font-semibold">
            Titre ou artiste ?
          </label>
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
            placeholder="Tape ta réponse"
            className="min-h-14 rounded-2xl border border-line bg-surface px-5 text-center text-lg outline-none focus:border-accent"
          />
          <Button type="submit" busy={busy}>
            Valider
          </Button>
          {feedback && (
            <p role="status" className={`text-center text-sm ${feedback.tone === 'error' ? 'text-danger' : 'text-muted'}`}>
              {feedback.text}
            </p>
          )}
        </form>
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

function Reveal({ card, me, remaining }: { card: CardView; me: OnlineMyState | null; remaining: number }) {
  const mine = me?.cards.find((c) => c.card.trackId === card.trackId);
  const def = CARD_RARITY_DEFS[card.rarity];
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="text-sm font-semibold" style={{ color: def.color }}>
        {mine ? 'Dans ta collection' : 'À retenir pour la prochaine fois'}
      </p>
      <div className="relative" style={{ '--gv-c': def.color } as CSSProperties}>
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

function Results({ state, me, myId, onAgain }: { state: OnlineRoomState; me: OnlineMyState | null; myId: string | undefined; onAgain: () => void }) {
  const results = state.results ?? [];
  const mine = results.find((r) => r.userId === myId);
  const won = mine && !mine.left && mine.rank === 1 && state.ranked;
  return (
    <div className="flex flex-col gap-6">
      {won && <Confetti />}
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-3xl font-black">{won ? 'Victoire !' : 'Partie terminée'}</h1>
        <p className="text-muted">
          {me ? `${me.cards.length} / ${state.totalRounds} morceaux trouvés` : ''}
          {state.ranked ? '' : ' · partie en solo'}
        </p>
      </header>
      {state.ranked && (
        <Card className="flex flex-col gap-2">
          <h2 className="font-bold">Classement</h2>
          <ol className="flex flex-col gap-2">
            {results.map((r) => (
              <li key={r.userId} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${r.userId === myId ? 'bg-accent/15' : ''}`}>
                <span className="flex items-center gap-3">
                  <span className="w-6 text-center font-black tabular-nums">{r.left ? '-' : r.rank}</span>
                  <span className="font-medium">{r.nickname}</span>
                  {r.left && <span className="text-xs text-muted">a quitté</span>}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-sm text-muted tabular-nums">
                    {r.correct} · {(r.totalMs / 1000).toFixed(1)} s
                  </span>
                  {r.reward && <RewardLine reward={r.reward} />}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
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
