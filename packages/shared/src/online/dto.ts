import type { OnlineStreak } from './streak.js';
import type { MusicStyleKey } from './styles.js';
import { z } from 'zod';
import type { CompositionItem } from '../cosmetics.js';
import type { EmoteConfig, EmoteSend, EmoteShown } from '../emotes.js';
import type { EmoteAck } from '../events.js';
import type { Amounts } from '../shop/economy.js';
import type { VipGiftStatus, VipPerksStatus } from '../vip.js';
import type { CardRarity } from './rarity.js';
import { ONLINE_RULES } from './rules.js';

/** Carte découverte (morceau révélé). */
export interface CardView {
  trackId: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  genre: string | null;
  /** Style musical regroupé (Rap, Pop, Rock, Jeux vidéo…). */
  style: MusicStyleKey;
  releaseYear: number | null;
  rarity: CardRarity;
  /** Popularité Deezer (0 à 1 000 000), null si inconnue. */
  popularity: number | null;
  /** Lien Apple Music du morceau. */
  appleMusicUrl: string | null;
  /** Fans Deezer de l'artiste, null si inconnu. */
  artistFans: number | null;
}

/** Carte possédée dans la collection. */
export interface OwnedCard extends CardView {
  /** Exemplaires possédés (multiplicateur affiché au-delà de 1). */
  count: number;
  firstFoundAt: string;
}

/** Morceau non découvert d'une collection : silhouette, sans indice utile au blindtest. */
export interface HiddenCard {
  /** Position dans la collection (pas l'identifiant du morceau). */
  slot: number;
  rarity: CardRarity;
  /** Indices réservés aux VIP (choix de Tim, 02/12/2026) : style musical et année de sortie. */
  style?: MusicStyleKey;
  releaseYear?: number | null;
}

export type CollectionKind = 'artist' | 'album' | 'theme' | 'genre';

export interface CollectionSummary {
  key: string;
  kind: CollectionKind;
  name: string;
  /** Précision (artiste d'un album), null sinon. */
  subtitle: string | null;
  /** Pochette ou photo d'illustration (une carte déjà découverte, sinon null). */
  coverUrl: string | null;
  /** Jusqu'à 4 pochettes des cartes découvertes (mosaïque). */
  coverUrls: string[];
  /** Photo de l'artiste (collections d'artiste, Deezer), visible même sans carte. */
  artistPictureUrl: string | null;
  /** Nombre de cartes par rareté dans la collection (aperçu de ce qui reste à trouver). */
  rarityCounts: Partial<Record<CardRarity, number>>;
  total: number;
  owned: number;
  completed: boolean;
  reward: Amounts;
}

export interface CollectionDetail extends CollectionSummary {
  cards: Array<{ owned: true; card: OwnedCard } | { owned: false; card: HiddenCard }>;
  /** Carte offerte du mois (VIP), null pour les autres. */
  vipGift?: VipGiftStatus | null;
}

export interface CollectionOverview {
  /** Carte choisie comme musique de victoire (null : aucune). */
  victoryTrackId: string | null;
  cards: OwnedCard[];
  totalTracks: number;
  collections: CollectionSummary[];
}

/** GET /api/online/status */
export interface OnlineStatus {
  /** Date à partir de laquelle une nouvelle partie est possible (null : tout de suite). */
  nextGameAt: string | null;
  /** Morceaux jouables dans le catalogue en ligne. */
  poolSize: number;
  poolReady: boolean;
  serverNow: string;
  /** Délai entre deux parties pour ce compte (1 h, 30 s pour le compte de test). */
  cooldownMs: number;
  /** Invitations d'amis en cours. */
  invitations: OnlineInvitation[];
  /** Série de jours d'affilée et bonus de rareté de la prochaine partie. */
  streak: OnlineStreak;
  /** Statut VIP actif du compte. */
  vip: boolean;
  /** Parties possibles par heure glissante (1, ou 3 pour un VIP). */
  gamesPerHour: number;
  /** Parties encore possibles dans l'heure (VIP). */
  gamesLeft: number;
  /** Avantages VIP du jour (null : pas VIP). */
  vipPerks: VipPerksStatus | null;
}

/** Recherche de partie : options réservées aux VIP (vérifiées par le serveur). */
export interface OnlineSearchOptions {
  /** Utiliser la partie bonus du jour (quand les parties de l'heure sont jouées). */
  dailyBonus?: boolean;
  /** Partie 100 % dans ce style musical (1 par jour). */
  style?: MusicStyleKey | null;
}

/** Invitation d'un ami dans une partie en ligne (valable pendant la salle d'attente). */
export interface OnlineInvitation {
  id: string;
  fromNickname: string;
  createdAt: string;
  expiresAt: string;
}

export interface OnlinePlayerView {
  userId: string;
  nickname: string;
  photoUrl: string | null;
  composition: CompositionItem[];
  connected: boolean;
  correct: number;
  /** Le joueur a trouvé le morceau en cours (sans dire quoi). */
  foundCurrent: boolean;
  /** Cosmétiques équipés (clés du catalogue). */
  title: string | null;
  nameEffect: string | null;
  banner: string | null;
  frame: string | null;
  podium: string | null;
  /** Statut VIP (logo diamant). */
  vip: boolean;
}

/** VIP qui offre les manches bonus (animation avant la première manche bonus). */
export interface OnlineBonusSponsor {
  userId: string;
  nickname: string;
  photoUrl: string | null;
  title: string | null;
  nameEffect: string | null;
  frame: string | null;
}

/** bonus : animation « manches bonus offertes par les VIP » avant la première manche bonus. */
export type OnlinePhase = 'lobby' | 'intro' | 'playing' | 'reveal' | 'bonus' | 'finished';

/** État public d'une partie en ligne : jamais le titre ni l'artiste avant la révélation. */
export interface OnlineRoomState {
  roomId: string;
  phase: OnlinePhase;
  serverNow: string;
  /** Fin de la phase en cours (départ en salle d'attente). */
  phaseEndsAt: string | null;
  /** Début de l'extrait en cours (synchronisation du son). */
  playingStartedAt: string | null;
  roundNumber: number;
  totalRounds: number;
  /** Manches normales (8) ; les suivantes sont des manches bonus VIP, hors classement. */
  mainRounds: number;
  /** VIP qui offrent les manches bonus (vide : pas de manche bonus). */
  bonusSponsors: OnlineBonusSponsor[];
  ranked: boolean;
  /** Partie au style choisi par un VIP (null : tous les styles). */
  style: MusicStyleKey | null;
  players: OnlinePlayerView[];
  /** Son du morceau en cours, puis du suivant pendant la révélation (préchargement). */
  audioUrl: string | null;
  nextAudioUrl: string | null;
  /** Morceau révélé (phase reveal seulement). */
  reveal: CardView | null;
  results: OnlineResult[] | null;
  /** Fin de partie : musique de victoire du gagnant (partie à plusieurs), jouée pour toute la salle. */
  victoryMusic: VictoryMusic | null;
}

/** Musique de victoire choisie par un joueur parmi ses cartes (demande de Tim, 02/12/2026). */
export interface VictoryMusic {
  title: string;
  artist: string;
  /** Pseudo du gagnant qui l'a choisie. */
  nickname: string;
  /** Extrait relayé par le serveur (jeton), jamais l'adresse d'origine. */
  audioUrl: string;
}

/** État privé du joueur. */
export interface OnlineMyState {
  userId: string;
  roundNumber: number;
  /** Titre trouvé pour le morceau en cours (la carte est gagnée). */
  found: { ms: number } | null;
  /** Artiste reconnu pour le morceau en cours (bonus versé). */
  artistFound: { gold: number } | null;
  /** Disques d'or gagnés dans la partie grâce aux artistes reconnus. */
  artistGold: number;
  guessesLeft: number;
  /** Cartes gagnées pendant cette partie (dans l'ordre). */
  cards: Array<{ roundNumber: number; card: CardView; count: number; duplicateGold: number }>;
  /** Morceaux révélés non trouvés (pour mémorisation). */
  missed: Array<{ roundNumber: number; card: CardView }>;
  /** Compte de test (code ami de Tim) : morceau en cours, pour vérifier le jeu. Jamais pour les autres. */
  peek: { title: string; artist: string } | null;
  /** Amis que j'ai invités dans cette salle d'attente (identifiants de compte). */
  invited: string[];
}

export interface OnlineResult {
  userId: string;
  nickname: string;
  rank: number;
  correct: number;
  totalMs: number;
  left: boolean;
  reward: Amounts | null;
  /** Coffre gagné (victoire à plusieurs, ou petite chance en solo ; 02/12/2026). */
  chest: boolean;
}

export type GuessResult =
  | { ok: true; correct: true; by: 'title'; ms: number; card: CardView; count: number; duplicateGold: number }
  | { ok: true; correct: false; artist: { gold: number } | null; guessesLeft: number }
  | { ok: false; error: string; message: string };

export const onlineJoinSchema = z.object({ inviteId: z.string().uuid() }).strict();
export const onlineSearchSchema = z
  .object({
    dailyBonus: z.boolean().optional(),
    style: z.string().max(20).nullable().optional(),
  })
  .strict();
export const onlineInviteSchema = z.object({ userId: z.string().uuid() }).strict();
export const onlineGuessSchema = z.object({ text: z.string().min(1).max(ONLINE_RULES.guessMaxLength) }).strict();

export type OnlineAck = { ok: true } | { ok: false; error: string; message: string };

export interface OnlineServerToClient {
  'online.state': (state: OnlineRoomState) => void;
  'online.me': (state: OnlineMyState) => void;
  /** Fin de la recherche / déconnexion forcée (autre session, partie annulée…). */
  'online.closed': (payload: { reason: string; message: string }) => void;
  /** Emotes, comme en partie entre amis (`playerId` = identifiant du compte). */
  'emote.shown': (emote: EmoteShown) => void;
  'emote.config': (config: EmoteConfig) => void;
}

export interface OnlineClientToServer {
  'online.search': (payload: OnlineSearchOptions, ack: (res: OnlineAck) => void) => void;
  /** Rejoindre la salle d'attente d'un ami qui m'a invité. */
  'online.join': (payload: { inviteId: string }, ack: (res: OnlineAck) => void) => void;
  /** Inviter un ami dans ma salle d'attente. */
  'online.invite': (payload: { userId: string }, ack: (res: OnlineAck) => void) => void;
  'online.cancel': (ack: (res: OnlineAck) => void) => void;
  'online.guess': (payload: { text: string }, ack: (res: GuessResult) => void) => void;
  'emote.send': (payload: EmoteSend, ack: (res: EmoteAck) => void) => void;
}
