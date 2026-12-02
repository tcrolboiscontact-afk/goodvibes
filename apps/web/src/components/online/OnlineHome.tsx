import { CARD_RARITIES, CARD_RARITY_DEFS, ONLINE_PODIUM_REWARD, ONLINE_RULES, type CardView } from '@musicover/shared';
import { useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Account } from '../../lib/account.js';
import { CurrencyIcon } from '../cosmetics/Currency.js';
import { TrackCard } from './TrackCard.js';

export type HomeMode = 'friends' | 'online';
const MODE_KEY = 'goodvibes.home.mode';

/** Mode affiché sur l'accueil, gardé sur l'appareil (entre amis par défaut). */
export function useHomeMode(): [HomeMode, (m: HomeMode) => void] {
  const [mode, setModeState] = useState<HomeMode>(() => {
    try {
      return localStorage.getItem(MODE_KEY) === 'online' ? 'online' : 'friends';
    } catch {
      return 'friends';
    }
  });
  const setMode = useCallback((m: HomeMode) => {
    setModeState(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* stockage indisponible */
    }
  }, []);
  return [mode, setMode];
}

/** Interrupteur « Entre amis / En ligne » : les deux modes sont mis en avant à égalité. */
export function HomeModeSwitch({ mode, onChange }: { mode: HomeMode; onChange: (m: HomeMode) => void }) {
  return (
    <div className="flex justify-center lg:justify-start">
      <div
        role="tablist"
        aria-label="Mode de jeu"
        data-mode={mode}
        className="gv-switch w-full max-w-sm border border-line bg-bg/60 backdrop-blur"
      >
        <span
          aria-hidden
          className="gv-switch-thumb"
          style={{ background: mode === 'online' ? 'linear-gradient(90deg,#22d3ee,#a78bfa)' : 'linear-gradient(90deg,#7c5cff,#d946ef)' }}
        />
        {(
          [
            ['friends', 'Entre amis'],
            ['online', 'En ligne'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => onChange(id)}
            className={`relative z-10 min-h-11 rounded-full text-sm font-bold transition ${mode === id ? 'text-white' : 'text-muted hover:text-fg'}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Cartes d'exemple de l'accueil (morceaux fictifs). */
const SAMPLE: CardView[] = [
  { trackId: 'exemple-1', title: 'Ton prochain tube', artist: 'Artiste mystère', album: 'Premier album', artworkUrl: null, genre: 'Pop', style: 'pop', releaseYear: 2024, rarity: 'hit', popularity: 700_000, appleMusicUrl: null, artistFans: null },
  { trackId: 'exemple-22', title: 'Hymne éternel', artist: 'Légende du rock', album: 'Best of', artworkUrl: null, genre: 'Rock', style: 'rock', releaseYear: 1975, rarity: 'legende', popularity: 990_000, appleMusicUrl: null, artistFans: null },
  { trackId: 'exemple-333', title: 'Pépite cachée', artist: 'Groupe indé', album: 'Maquettes', artworkUrl: null, genre: 'Indé', style: 'rock', releaseYear: 2019, rarity: 'classique', popularity: 880_000, appleMusicUrl: null, artistFans: null },
];

/** Accueil du mode en ligne : concept, déroulé, raretés et récompenses. Textes courts. */
export function OnlineHome({ account }: { account: Account | null }) {
  return (
    <>
      <div className="grid items-center gap-10 pb-6 lg:grid-cols-2 lg:gap-16 lg:py-10">
        <section className="flex flex-col items-center gap-8 pt-4 text-center lg:items-start lg:text-left">
          <div className="flex flex-col items-center gap-3 lg:items-start">
            <h1 className="mc-gradient-text text-5xl font-black tracking-tight lg:text-7xl">Goodvibes</h1>
            <p className="text-xl font-semibold lg:text-2xl">Le blindtest qui remplit ta collection.</p>
            <p className="max-w-sm text-muted lg:text-lg">
              Joue contre le monde, trouve le titre et gagne la carte du son.
            </p>
          </div>
          {account ? (
            <Link
              to="/en-ligne"
              className="mc-play group flex min-h-20 w-full max-w-xs items-center justify-center gap-3 rounded-full px-8 transition-transform hover:scale-[1.04] active:scale-[0.97]"
            >
              <span className="mc-play-fill" aria-hidden />
              <svg aria-hidden="true" className="relative size-8 drop-shadow" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
              </svg>
              <span className="relative flex flex-col items-start leading-tight">
                <span className="text-2xl font-black tracking-wide uppercase">En ligne</span>
                <span className="text-xs font-medium opacity-90">Rechercher une partie</span>
              </span>
            </Link>
          ) : (
            <div className="flex w-full max-w-xs flex-col gap-2">
              <Link to="/connexion?mode=inscription" className="flex min-h-12 items-center justify-center rounded-xl bg-fg font-medium text-bg">
                Créer un compte pour jouer
              </Link>
              <Link to="/connexion" className="text-sm text-muted underline">
                J’ai déjà un compte
              </Link>
              <p className="text-xs text-muted">Compte obligatoire : tes cartes y sont gardées.</p>
            </div>
          )}
        </section>
        <div className="relative mx-auto flex h-80 w-full max-w-md items-center justify-center" aria-hidden>
          {SAMPLE.map((card, i) => (
            <div
              key={card.trackId}
              className="absolute w-40 md:w-44"
              style={{ transform: `translateX(${(i - 1) * 70}px) rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? -14 : 8}px)`, zIndex: i === 1 ? 2 : 1 }}
            >
              <TrackCard card={card} size="sm" animated={i === 1} />
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <Section title="Comment jouer">
          <ol className="flex flex-col gap-4">
            <Step n={1} color="#22d3ee" title="Lance une recherche">
              Jusqu’à {ONLINE_RULES.maxPlayers} joueurs. Départ 30 s après, même seul.
            </Step>
            <Step n={2} color="#a78bfa" title="Écoute">
              {ONLINE_RULES.rounds} extraits de 30 secondes. Juste le son, rien d’autre.
            </Step>
            <Step n={3} color="#f472b6" title="Tape ta réponse">
              Le titre gagne la carte, l’artiste des Disques d’or. Les petites fautes passent.
            </Step>
            <Step n={4} color="#fbbf24" title="Gagne la carte">
              Trouvé : la carte rejoint ta collection. Raté : tu découvres le son.
            </Step>
          </ol>
        </Section>
        <div className="flex flex-col gap-10">
          <Section title="Les raretés">
            <ul className="flex flex-wrap gap-2">
              {CARD_RARITIES.map((r) => (
                <li
                  key={r}
                  className="rounded-full px-3 py-1.5 text-sm font-bold"
                  style={{ background: `color-mix(in srgb, ${CARD_RARITY_DEFS[r].color} 18%, transparent)`, color: CARD_RARITY_DEFS[r].color } as CSSProperties}
                >
                  {CARD_RARITY_DEFS[r].label}
                </li>
              ))}
            </ul>
            <p className="text-muted">Plus un son est écouté, plus sa carte est prestigieuse. Et plus elle est rare à tirer.</p>
          </Section>
          <Section title="Les récompenses">
            <ul className="flex flex-col gap-2">
              <Reward icon={<CurrencyIcon currency="diamond" size={18} />}>
                1er : {ONLINE_PODIUM_REWARD[1]!.gold} Disques d’or et un Disque de diamant
              </Reward>
              <Reward icon={<CurrencyIcon currency="gold" size={18} />}>Podium : des Disques d’or</Reward>
              <Reward icon={<CurrencyIcon currency="gold" size={18} />}>Doublon : des Disques d’or, et tu gardes la carte</Reward>
              <Reward icon={<CurrencyIcon currency="diamond" size={18} />}>Collection complète : Disques d’or et de diamant</Reward>
            </ul>
            <p className="text-muted">Une partie en ligne par heure.</p>
          </Section>
        </div>
      </div>
    </>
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

function Step({ n, color, title, children }: { n: number; color: string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-black" style={{ background: color }}>
        {n}
      </span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-muted">{children}</p>
      </div>
    </li>
  );
}

function Reward({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface">{icon}</span>
      {children}
    </li>
  );
}
