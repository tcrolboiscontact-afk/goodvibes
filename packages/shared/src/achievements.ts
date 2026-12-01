/**
 * Succès et cosmétiques de pseudo (demande de Tim, 01/12/2026).
 *
 * Réservés aux comptes Google : chaque succès est calculé côté serveur à partir de l'historique
 * des parties terminées (`PlayerGameRecord`) et débloque un cosmétique : un **titre** (étiquette
 * affichée à côté du pseudo) ou un **effet de pseudo** (couleur / animation du pseudo).
 * Le joueur équipe au plus un titre et un effet dans sa garde-robe ; les autres joueurs les voient
 * en partie (salon, classement, vote, révélation, cérémonie).
 *
 * Liste, raretés et styles : choix réversibles (voir docs/DECISIONS.md).
 */
import { z } from 'zod';
import { computeAccountStats, type PlayerGameRecord } from './game/history.js';
import type { StatKey } from './game/stats.js';
import { cosmeticId, type CosmeticKind, type Rarity } from './shop/types.js';
import { findCosmetic, type AnyCosmetic } from './shop/index.js';

/** Titre affiché à côté du pseudo ; son style dépend de sa rareté. */
export interface TitleCosmetic {
  kind: 'title';
  key: string;
  label: string;
  rarity: Rarity;
  /** false : pas en vente (les récompenses de succès ne le sont jamais). */
  forSale?: boolean;
  /** Caché : n'apparaît qu'à ceux qui le possèdent (cosmétiques des créateurs). */
  hidden?: boolean;
}

/** Effet appliqué au pseudo (couleur, dégradé, animation). Rendu par une classe CSS côté client. */
export interface NameEffectCosmetic {
  kind: 'nameEffect';
  key: string;
  label: string;
  rarity: Rarity;
  description: string;
  forSale?: boolean;
  hidden?: boolean;
}

export type NameCosmetic = TitleCosmetic | NameEffectCosmetic;

const title = (key: string, label: string, rarity: Rarity): TitleCosmetic => ({ kind: 'title', key, label, rarity });
const effect = (key: string, label: string, rarity: Rarity, description: string): NameEffectCosmetic => ({
  kind: 'nameEffect',
  key,
  label,
  rarity,
  description,
});

export const TITLES: readonly TitleCosmetic[] = [
  title('rookie', 'Nouveau venu', 'common'),
  title('regular', 'Habitué', 'common'),
  title('partygoer', 'Fêtard', 'common'),
  title('podium', 'Abonné au podium', 'rare'),
  title('detective', 'Détective', 'rare'),
  title('chameleon', 'Caméléon', 'rare'),
  title('golden_ear', 'Oreille d’or', 'rare'),
  title('star', 'Star', 'rare'),
  title('record_dealer', 'Disquaire', 'rare'),
  title('conductor', 'Chef d’orchestre', 'rare'),
  title('champion', 'Champion', 'epic'),
  title('music_lover', 'Mélomane', 'epic'),
  title('untouchable', 'Intouchable', 'legendary'),
  title('flawless', 'Sans-faute', 'legendary'),
  // En boutique (demande de Tim, 01/12/2026).
  title('resident_dj', 'DJ résident', 'rare'),
  title('vip', 'VIP', 'epic'),
  title('icon', 'Icône', 'legendary'),
  title('living_myth', 'Mythe vivant', 'mythic'),
  // Réservé aux comptes créateurs (demande de Tim, 01/12/2026), invisible pour les autres.
  { kind: 'title', key: 'creator', label: 'Créateur', rarity: 'mythic', hidden: true },
];

export const NAME_EFFECTS: readonly NameEffectCosmetic[] = [
  effect('gold', 'Doré', 'rare', 'Pseudo en or, avec un reflet qui passe'),
  effect('wave', 'Vague', 'rare', 'Les lettres ondulent comme un égaliseur'),
  effect('neon', 'Néon', 'epic', 'Pseudo lumineux qui pulse'),
  effect('ember', 'Braise', 'epic', 'Pseudo en flammes'),
  effect('holo', 'Holographique', 'epic', 'Reflets nacrés changeants'),
  effect('ghost', 'Fantôme', 'epic', 'Pseudo qui apparaît et disparaît'),
  effect('glitch', 'Glitch', 'epic', 'Pseudo brouillé façon écran cassé'),
  effect('rainbow', 'Arc-en-ciel', 'legendary', 'Toutes les couleurs, en mouvement'),
  // En boutique (demande de Tim, 01/12/2026).
  effect('frost', 'Givre', 'epic', 'Pseudo glacé qui scintille'),
  effect('cosmic', 'Cosmique', 'mythic', 'Une galaxie entière dans tes lettres'),
  { kind: 'nameEffect', key: 'creator', label: 'Créateur', rarity: 'mythic', description: 'Lave rouge en fusion, réservée aux créateurs du jeu', hidden: true },
];

export const TITLE_KEYS = TITLES.map((t) => t.key);
export const NAME_EFFECT_KEYS = NAME_EFFECTS.map((e) => e.key);

export function findTitle(key: string | null | undefined): TitleCosmetic | null {
  return (key && TITLES.find((t) => t.key === key)) || null;
}

export function findNameEffect(key: string | null | undefined): NameEffectCosmetic | null {
  return (key && NAME_EFFECTS.find((e) => e.key === key)) || null;
}

export interface AchievementDef {
  key: string;
  name: string;
  /** Condition, formulée pour le joueur. */
  description: string;
  /** Objectif chiffré (1 pour un exploit ponctuel). */
  target: number;
  reward: { kind: CosmeticKind; key: string };
}

const a = (key: string, name: string, description: string, target: number, kind: CosmeticKind, reward: string): AchievementDef => ({
  key,
  name,
  description,
  target,
  reward: { kind, key: reward },
});

/** Seuil des succès liés aux titres de fin de partie. */
export const AWARD_ACHIEVEMENT_TARGET = 3;
/** Morceau « fantôme » : personne ne l'a trouvé, avec au moins ce nombre de votants. */
export const GHOST_MIN_VOTERS = 3;
/** Partie « sans-faute » : toutes les bonnes réponses, avec au moins ce nombre de votes. */
export const FLAWLESS_MIN_GUESSES = 5;
/** « Grande tablée » : partie avec au moins ce nombre de joueurs. */
export const BIG_PARTY_PLAYERS = 8;
/** « Stade plein » : partie avec au moins ce nombre de joueurs. */
export const HUGE_PARTY_PLAYERS = 12;

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  a('first_game', 'Premiers pas', 'Terminer une partie', 1, 'title', 'rookie'),
  a('games_10', 'Habitué', 'Terminer 10 parties', 10, 'title', 'regular'),
  a('big_party', 'Grande tablée', `Jouer une partie à ${BIG_PARTY_PLAYERS} joueurs ou plus`, 1, 'title', 'partygoer'),
  a('first_win', 'Première victoire', 'Gagner une partie', 1, 'nameEffect', 'gold'),
  a('podiums_10', 'Abonné au podium', 'Finir 10 fois dans les 3 premiers', 10, 'title', 'podium'),
  a('award_detective', 'Fin limier', `Être « Meilleur détective » ${AWARD_ACHIEVEMENT_TARGET} fois`, AWARD_ACHIEVEMENT_TARGET, 'title', 'detective'),
  a('award_camouflage', 'Insaisissable', `Être « Maître du camouflage » ${AWARD_ACHIEVEMENT_TARGET} fois`, AWARD_ACHIEVEMENT_TARGET, 'title', 'chameleon'),
  a('award_ear', 'Oreille absolue', `Être « Oreille musicale » ${AWARD_ACHIEVEMENT_TARGET} fois`, AWARD_ACHIEVEMENT_TARGET, 'title', 'golden_ear'),
  a('award_popular', 'Tête d’affiche', `Être « Le plus populaire » ${AWARD_ACHIEVEMENT_TARGET} fois`, AWARD_ACHIEVEMENT_TARGET, 'title', 'star'),
  a('award_collector', 'Bac à vinyles', `Être « Collectionneur » ${AWARD_ACHIEVEMENT_TARGET} fois`, AWARD_ACHIEVEMENT_TARGET, 'title', 'record_dealer'),
  a('host_5', 'Chef d’orchestre', 'Être maître du jeu de 5 parties', 5, 'title', 'conductor'),
  a('artists_25', 'Éclectique', 'Apporter des morceaux de 25 artistes différents', 25, 'nameEffect', 'wave'),
  a('games_50', 'Pilier de soirée', 'Terminer 50 parties', 50, 'nameEffect', 'neon'),
  a('streak_3', 'En feu', 'Gagner 3 parties d’affilée', 3, 'nameEffect', 'ember'),
  a('correct_100', 'Flair', 'Trouver 100 fois le bon propriétaire', 100, 'nameEffect', 'holo'),
  a('ghost_song', 'Fantôme', `Apporter un morceau que personne ne trouve (${GHOST_MIN_VOTERS} votants ou plus)`, 1, 'nameEffect', 'ghost'),
  a('malicious_win', 'Coup de maître', 'Gagner une partie en mode Malicieux', 1, 'nameEffect', 'glitch'),
  a('wins_10', 'Collection de trophées', 'Gagner 10 parties', 10, 'title', 'champion'),
  a('songs_100', 'Mélomane', 'Apporter 100 morceaux', 100, 'title', 'music_lover'),
  a('streak_5', 'Intouchable', 'Gagner 5 parties d’affilée', 5, 'title', 'untouchable'),
  a('flawless', 'Sans-faute', `Trouver tous les propriétaires d’une partie (${FLAWLESS_MIN_GUESSES} votes ou plus)`, 1, 'title', 'flawless'),
  a('grand_slam', 'Grand chelem', 'Remporter au moins une fois chacun des 5 titres de fin de partie', 5, 'nameEffect', 'rainbow'),
  // Récompenses visuelles exclusives (demande de Tim, 01/12/2026).
  a('podiums_3', 'Sur la boîte', 'Finir 3 fois dans les 3 premiers', 3, 'frame', 'bronze_ring'),
  a('correct_25', 'Bonne pioche', 'Trouver 25 fois le bon propriétaire', 25, 'emote', 'detective'),
  a('host_20', 'Maestro', 'Être maître du jeu de 20 parties', 20, 'banner', 'stage_lights'),
  a('huge_party', 'Stade plein', `Jouer une partie à ${HUGE_PARTY_PLAYERS} joueurs ou plus`, 1, 'podium', 'stadium'),
  a('games_100', 'Légende de soirée', 'Terminer 100 parties', 100, 'banner', 'legend'),
  a('wins_25', 'Dynastie', 'Gagner 25 parties', 25, 'frame', 'laurel'),
];

export const ACHIEVEMENT_KEYS = ACHIEVEMENTS.map((x) => x.key);

export function findAchievement(key: string): AchievementDef | null {
  return ACHIEVEMENTS.find((x) => x.key === key) ?? null;
}

export function rewardOf(def: AchievementDef): AnyCosmetic | null {
  return findCosmetic(def.reward.kind, def.reward.key);
}

/** Succès qui débloque un cosmétique donné (null : cosmétique de boutique). */
export function achievementFor(kind: CosmeticKind, key: string): AchievementDef | null {
  return ACHIEVEMENTS.find((x) => x.reward.kind === kind && x.reward.key === key) ?? null;
}

/** Identifiants (« kind:key ») des cosmétiques débloqués par une liste de succès. */
export function rewardIds(achievementKeys: readonly string[]): string[] {
  return achievementKeys
    .map(findAchievement)
    .filter((d): d is AchievementDef => d !== null)
    .map((d) => cosmeticId(d.reward.kind, d.reward.key));
}

/** Valeur actuelle de chaque succès (non plafonnée), calculée à partir de l'historique du compte. */
export function achievementValues(records: readonly PlayerGameRecord[]): Record<string, number> {
  const s = computeAccountStats(records);
  const has = (cond: boolean) => (cond ? 1 : 0);
  const awardKinds = (Object.keys(s.awards) as StatKey[]).filter((k) => s.awards[k] > 0).length;
  return {
    first_game: s.gamesPlayed,
    games_10: s.gamesPlayed,
    games_50: s.gamesPlayed,
    big_party: has((s.biggestGame ?? 0) >= BIG_PARTY_PLAYERS),
    huge_party: has((s.biggestGame ?? 0) >= HUGE_PARTY_PLAYERS),
    games_100: s.gamesPlayed,
    wins_25: s.gamesWon,
    podiums_3: s.podiums,
    correct_25: s.correctGuesses,
    host_20: s.hostedGames,
    first_win: s.gamesWon,
    wins_10: s.gamesWon,
    podiums_10: s.podiums,
    streak_3: s.bestWinStreak,
    streak_5: s.bestWinStreak,
    award_detective: s.awards.detective,
    award_camouflage: s.awards.camouflage,
    award_ear: s.awards.ear,
    award_popular: s.awards.popular,
    award_collector: s.awards.collector,
    grand_slam: awardKinds,
    host_5: s.hostedGames,
    artists_25: s.distinctArtists,
    songs_100: s.songsBrought,
    correct_100: s.correctGuesses,
    ghost_song: has(
      records.some((g) => g.songs.some((x) => !x.skipped && x.voterCount >= GHOST_MIN_VOTERS && x.foundCount === 0)),
    ),
    malicious_win: has(records.some((g) => g.malicious && g.rank === 1)),
    flawless: has(
      records.some((g) => g.guessOpportunities >= FLAWLESS_MIN_GUESSES && g.correctGuesses === g.guessOpportunities),
    ),
  };
}

/** Succès dont la condition est remplie par l'historique. */
export function earnedAchievementKeys(records: readonly PlayerGameRecord[]): string[] {
  const values = achievementValues(records);
  return ACHIEVEMENTS.filter((d) => (values[d.key] ?? 0) >= d.target).map((d) => d.key);
}

/** Cosmétiques débloqués par une liste de succès. */
export function unlockedCosmetics(achievementKeys: readonly string[]): { titles: string[]; nameEffects: string[] } {
  const defs = achievementKeys.map(findAchievement).filter((d): d is AchievementDef => d !== null);
  return {
    titles: defs.filter((d) => d.reward.kind === 'title').map((d) => d.reward.key),
    nameEffects: defs.filter((d) => d.reward.kind === 'nameEffect').map((d) => d.reward.key),
  };
}

export interface AchievementProgress {
  key: string;
  current: number;
  target: number;
  /** Date de déblocage (ISO), null si pas encore débloqué. */
  unlockedAt: string | null;
}

export interface EquippedCosmetics {
  title: string | null;
  nameEffect: string | null;
  banner: string | null;
  frame: string | null;
  podium: string | null;
}

export const NO_COSMETICS: EquippedCosmetics = { title: null, nameEffect: null, banner: null, frame: null, podium: null };

/** Réponse de GET /api/account/achievements. */
export interface AccountAchievements {
  achievements: AchievementProgress[];
  equipped: EquippedCosmetics;
}

/** Champs absents : inchangés. null : retirer. */
export const equipCosmeticsBodySchema = z
  .object({
    title: z.string().max(40).nullable().optional(),
    nameEffect: z.string().max(40).nullable().optional(),
    banner: z.string().max(40).nullable().optional(),
    frame: z.string().max(40).nullable().optional(),
    podium: z.string().max(40).nullable().optional(),
  })
  .strict();
export type EquipCosmeticsBody = z.infer<typeof equipCosmeticsBodySchema>;
