import { z } from 'zod';
import type { SipInstruction } from './game/scoring.js';
import type { FinalStat } from './game/stats.js';

export type GamePhase = 'PLAYING' | 'VOTING' | 'REVEAL' | 'INTERMISSION' | 'FINISHED';

export interface LeaderboardEntry {
  playerId: string;
  score: number;
  correctAnswers: number;
  rank: number;
}

/** Morceau affiché pendant la manche (sans propriétaire). */
export interface PublicSong {
  title: string;
  artistName: string;
  albumName: string;
  artworkUrl: string | null;
  /** Page du morceau sur Apple Music (mini logo cliquable) ; null en démonstration. */
  appleMusicUrl: string | null;
}

/** Données de révélation : publiées uniquement après la fin du vote. */
export interface RevealData {
  roundNumber: number;
  skipped: boolean;
  ownerId: string;
  /** Votes confirmés des votants éligibles (le vote leurre du propriétaire n'y figure pas). */
  votes: Array<{ voterId: string; guessedId: string }>;
  correctVoterIds: string[];
  ownerPoints: number;
  pointsDelta: Record<string, number>;
  /** Mode +18 uniquement. */
  sips: SipInstruction[] | null;
}

export interface PublicGameState {
  roundNumber: number;
  totalRounds: number;
  phase: GamePhase;
  paused: boolean;
  /** Échéance serveur de la phase (ISO), null en pause ou si aucune. */
  deadlineAt: string | null;
  /** Heure serveur au moment de l'envoi (synchronisation des comptes à rebours). */
  serverNow: string;
  /** Temps restant figé pendant la pause. */
  pausedRemainingMs: number | null;
  /** Écoute : la lecture a démarré chez le MDJ. */
  playbackStarted: boolean;
  /** Durée de l'extrait en cours (ms). */
  listeningDurationMs: number | null;
  song: PublicSong | null;
  /** Joueurs ayant confirmé leur vote (jamais leur choix). */
  confirmedVoterIds: string[];
  reveal: RevealData | null;
  leaderboard: LeaderboardEntry[];
  /** Fin de partie : statistiques et récapitulatif (null sinon). */
  final: FinalSummary | null;
}

/** Lecture côté MDJ uniquement (référence d'extrait, jamais le propriétaire). */
export interface HostPlayback {
  roundNumber: number;
  catalogId: string;
  previewUrl: string | null;
  durationMs: number;
  /** Le MDJ doit (re)lancer la lecture. */
  shouldPlay: boolean;
}

/**
 * Mode téléphones seuls (demande de Tim, 01/12/2026) : chaque joueur entend aussi l'extrait.
 * Envoyé seulement pendant l'écoute ; l'appareil suit le démarrage réel chez le MDJ (`startedAt`).
 */
export interface PhonePlayback {
  roundNumber: number;
  previewUrl: string | null;
  /** Démarrage réel de l'extrait chez le MDJ (ISO, horloge serveur) ; null tant qu'il n'a pas démarré. */
  startedAt: string | null;
}

export interface CurrentVote {
  roundNumber: number;
  guessedPlayerId: string;
  confirmed: boolean;
}

export const castVoteBodySchema = z.object({ guessedPlayerId: z.string().uuid() }).strict();
export const confirmVoteBodySchema = z.object({ guessedPlayerId: z.string().uuid().optional() }).strict();

export const playbackEventSchema = z
  .object({
    roundNumber: z.number().int().positive(),
    event: z.enum(['started', 'ended', 'error']),
    /** Durée réelle de l'extrait mesurée par le lecteur du MDJ (bornée côté serveur). */
    durationMs: z.number().int().min(5_000).max(120_000).optional(),
  })
  .strict();
export type PlaybackEvent = z.infer<typeof playbackEventSchema>;

export const adjustScoreBodySchema = z
  .object({
    playerId: z.string().uuid(),
    delta: z.number().int().min(-100).max(100).refine((d) => d !== 0, 'La correction ne peut pas être nulle'),
    reason: z.string().trim().min(1, 'Motif requis').max(200),
  })
  .strict();

/** Récapitulatif d'une manche (fin de partie). */
export interface RoundRecap {
  roundNumber: number;
  title: string;
  artistName: string;
  artworkUrl: string | null;
  /** Page du morceau sur Apple Music ; null en démonstration. */
  appleMusicUrl: string | null;
  ownerId: string;
  /** PROPOSITION : un morceau passé est affiché « passé », sans points ni statistiques. */
  status: 'played' | 'skipped';
  correctVoterIds: string[];
  ownerPoints: number;
}

/** Données de fin de partie : publiées uniquement quand la partie est terminée. */
export interface FinalSummary {
  stats: FinalStat[];
  rounds: RoundRecap[];
}
