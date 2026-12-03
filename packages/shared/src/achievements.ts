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
import { CARD_RARITIES, type CardRarity } from './online/rarity.js';
import { ONLINE_RULES } from './online/rules.js';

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
  /** Réservé aux VIP (possédé tant que le statut est actif). */
  vip?: boolean;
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
  vip?: boolean;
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
  // Mode en ligne (02/12/2026) : en boutique, puis récompenses de succès.
  title('radio_host', 'Animateur radio', 'rare'),
  title('card_shark', 'Requin des cartes', 'epic'),
  title('on_air', 'En direct', 'common'),
  title('archivist', 'Archiviste', 'rare'),
  title('broken_record', 'Disque rayé', 'rare'),
  title('encyclopedia', 'Encyclopédie', 'rare'),
  title('legend_hunter', 'Chasseur de légendes', 'epic'),
  title('perfect_pitch', 'Oreille parfaite', 'legendary'),
  // Réservé aux comptes créateurs (demande de Tim, 01/12/2026), invisible pour les autres.
  { kind: 'title', key: 'creator', label: 'Créateur', rarity: 'mythic', hidden: true },
  // Exclusivité VIP (demande de Tim, 02/12/2026).
  { kind: 'title', key: 'vip_diamond', label: 'VIP Diamant', rarity: 'mythic', forSale: false, vip: true },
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
  // Mode en ligne (02/12/2026).
  effect('sunset', 'Coucher de soleil', 'rare', 'Dégradé chaud qui glisse lentement'),
  effect('signal', 'Signal', 'epic', 'Un balayage radar traverse ton pseudo'),
  effect('jackpot', 'Jackpot', 'epic', 'Pseudo qui défile comme une machine à sous dorée'),
  effect('airwave', 'Sur les ondes', 'legendary', 'Ondes lumineuses, reflet et égaliseur sous le pseudo'),
  // Effets animés lettre par lettre (demande de Tim, 02/12/2026) : du mouvement, pas qu'une couleur.
  effect('karaoke', 'Karaoké', 'rare', 'Les lettres s’allument une à une, une bulle rebondit dessus'),
  effect('bounce', 'Rebond', 'rare', 'Chaque lettre saute à son tour et s’écrase en retombant'),
  effect('spin', 'Pirouette', 'epic', 'Les lettres font un tour complet sur elles-mêmes, en cascade'),
  effect('disco', 'Disco', 'epic', 'Chaque lettre change de couleur au rythme, éclats de lumière autour'),
  effect('bass', 'Caisson de basses', 'epic', 'Le pseudo cogne sur le temps, une onde de choc part derrière'),
  effect('float', 'Apesanteur', 'epic', 'Les lettres flottent et tournent doucement, chacune à son rythme'),
  effect('scramble', 'Décodage', 'legendary', 'Les lettres se brouillent puis se remettent en place une à une'),
  effect('notes', 'Partition', 'legendary', 'Les lettres dansent et des notes de musique s’envolent du pseudo'),
  { kind: 'nameEffect', key: 'creator', label: 'Créateur', rarity: 'mythic', description: 'Lave rouge en fusion, réservée aux créateurs du jeu', hidden: true },
  // Exclusivité VIP (demande de Tim, 02/12/2026).
  { kind: 'nameEffect', key: 'diamond', label: 'Diamant', rarity: 'mythic', description: 'Pseudo taillé dans le diamant : éclats bleutés et reflets qui scintillent', forSale: false, vip: true },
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
  /** Mode qui fait progresser le succès. */
  mode: AchievementMode;
}

export type AchievementMode = 'friends' | 'online';
export const ACHIEVEMENT_MODE_LABEL: Record<AchievementMode, string> = { friends: 'Entre amis', online: 'En ligne' };

const a = (key: string, name: string, description: string, target: number, kind: CosmeticKind, reward: string): AchievementDef => ({
  key,
  name,
  description,
  target,
  reward: { kind, key: reward },
  mode: 'friends',
});
const o = (key: string, name: string, description: string, target: number, kind: CosmeticKind, reward: string): AchievementDef => ({
  ...a(key, name, description, target, kind, reward),
  mode: 'online',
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
  a('stage_100', 'Sold out', 'Terminer 100 parties, entre amis et en ligne confondus', 100, 'decor', 'concert_stage'),
  a('wins_25', 'Dynastie', 'Gagner 25 parties', 25, 'frame', 'laurel'),
  // Mode « Goodvibes en ligne » (demande de Tim, 02/12/2026). PROPOSITION : objectifs et récompenses.
  o('online_first', 'Sur les ondes', 'Terminer une partie en ligne', 1, 'title', 'on_air'),
  o('online_games_10', 'Auditeur fidèle', 'Terminer 10 parties en ligne', 10, 'nameEffect', 'bounce'),
  o('online_games_50', 'Abonné à vie', 'Terminer 50 parties en ligne', 50, 'banner', 'airwaves'),
  o('online_games_200', 'Radio libre', 'Terminer 200 parties en ligne', 200, 'nameEffect', 'airwave'),
  o('cards_10', 'Premières cartes', 'Découvrir 10 cartes différentes', 10, 'nameEffect', 'karaoke'),
  o('cards_100', 'Classeur', 'Découvrir 100 cartes différentes', 100, 'title', 'archivist'),
  o('cards_500', 'Discothèque', 'Découvrir 500 cartes différentes', 500, 'nameEffect', 'disco'),
  o('cards_1500', 'Bibliothèque sonore', 'Découvrir 1 500 cartes différentes', 1500, 'banner', 'card_wall'),
  o('card_tube', 'Tube en poche', 'Découvrir une carte Tube ou plus rare', 1, 'emote', 'hot'),
  o('cards_classique_5', 'Grands classiques', 'Découvrir 5 cartes Classique', 5, 'frame', 'card_orbit'),
  o('card_legende', 'Chasseur de légendes', 'Découvrir une carte Légende', 1, 'title', 'legend_hunter'),
  o('cards_legende_10', 'Panthéon', 'Découvrir 10 cartes Légende', 10, 'nameEffect', 'notes'),
  o('all_rarities', 'Nuancier', `Posséder au moins une carte de chacune des ${CARD_RARITIES.length} raretés`, CARD_RARITIES.length, 'nameEffect', 'spin'),
  o('collection_1', 'Collection complète', 'Compléter une collection', 1, 'emote', 'medal'),
  o('collections_10', 'Conservateur', 'Compléter 10 collections', 10, 'podium', 'card_storm'),
  o('duplicates_25', 'Jamais deux sans trois', 'Obtenir 25 doublons', 25, 'emote', 'twins'),
  o('copies_5', 'Disque rayé', 'Avoir 5 exemplaires d’une même carte', 5, 'title', 'broken_record'),
  o('artists_50', 'Encyclopédie', 'Reconnaître 50 fois l’artiste', 50, 'title', 'encyclopedia'),
  o('artists_300', 'Puits de science', 'Reconnaître 300 fois l’artiste', 300, 'nameEffect', 'signal'),
  o('online_win', 'Premier de la salle', 'Gagner une partie en ligne à 2 joueurs ou plus', 1, 'frame', 'signal'),
  o('online_podiums_10', 'Devant la scène', 'Finir 10 fois sur le podium en ligne (2 joueurs ou plus)', 10, 'banner', 'on_air'),
  // Décors de Ma salle débloqués par un succès (salles illustrées, 03/12/2026, PROPOSITION question 47).
  o('online_podiums_25', 'Vue imprenable', 'Finir 25 fois sur le podium en ligne (2 joueurs ou plus)', 25, 'decor', 'rooftop'),
  o('online_wins_10', 'Roi des ondes', 'Gagner 10 parties en ligne', 10, 'podium', 'card_rain'),
  o('online_streak_3', 'Inarrêtable', 'Gagner 3 parties en ligne d’affilée', 3, 'nameEffect', 'jackpot'),
  o('online_perfect', 'Oreille parfaite', `Trouver les ${ONLINE_RULES.rounds} titres d’une partie en ligne`, 1, 'title', 'perfect_pitch'),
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

/** Statistiques du mode en ligne utiles aux succès (calculées par le serveur, voir computeOnlineStats). */
export interface OnlineAchievementStats {
  /** Parties en ligne terminées. */
  games: number;
  /** Victoires et podiums dans les parties classées (2 joueurs ou plus). */
  wins: number;
  podiums: number;
  bestWinStreak: number;
  /** Parties où tous les titres ont été trouvés. */
  perfectGames: number;
  /** Cartes différentes possédées, au total et par rareté. */
  distinctCards: number;
  cardsByRarity: Record<CardRarity, number>;
  /** Exemplaires en trop (doublons gagnés) et exemplaires de la carte la plus multipliée. */
  duplicates: number;
  maxCopies: number;
  collectionsCompleted: number;
  /** Bonus « artiste reconnu » obtenus. */
  artistsFound: number;
}

const zeroRarities = (): Record<CardRarity, number> =>
  Object.fromEntries(CARD_RARITIES.map((r) => [r, 0])) as Record<CardRarity, number>;

export const NO_ONLINE_STATS: OnlineAchievementStats = {
  games: 0,
  wins: 0,
  podiums: 0,
  bestWinStreak: 0,
  perfectGames: 0,
  distinctCards: 0,
  cardsByRarity: zeroRarities(),
  duplicates: 0,
  maxCopies: 0,
  collectionsCompleted: 0,
  artistsFound: 0,
};

export interface OnlineStatsInput {
  /** Parties en ligne terminées, de la plus ancienne à la plus récente. rank null : partie quittée. */
  games: ReadonlyArray<{ rank: number | null; correct: number; players: number }>;
  /** Cartes possédées regroupées par rareté : cartes différentes, exemplaires, maximum d'une carte. */
  cards: ReadonlyArray<{ rarity: string; distinct: number; copies: number; maxCopies: number }>;
  collectionsCompleted: number;
  artistsFound: number;
}

/** Agrège les données du mode en ligne d'un compte. Une partie quittée casse la série de victoires. */
export function computeOnlineStats(input: OnlineStatsInput): OnlineAchievementStats {
  const out: OnlineAchievementStats = { ...NO_ONLINE_STATS, cardsByRarity: zeroRarities() };
  let streak = 0;
  for (const g of input.games) {
    out.games++;
    if (g.correct >= ONLINE_RULES.rounds) out.perfectGames++;
    const ranked = g.players >= 2;
    if (!ranked) continue;
    if (g.rank === 1) {
      out.wins++;
      streak++;
      out.bestWinStreak = Math.max(out.bestWinStreak, streak);
    } else streak = 0;
    if (g.rank !== null && g.rank <= 3 && g.correct > 0) out.podiums++;
  }
  for (const c of input.cards) {
    const rarity = (CARD_RARITIES as readonly string[]).includes(c.rarity) ? (c.rarity as CardRarity) : CARD_RARITIES[0];
    out.cardsByRarity[rarity] += c.distinct;
    out.distinctCards += c.distinct;
    out.duplicates += Math.max(0, c.copies - c.distinct);
    out.maxCopies = Math.max(out.maxCopies, c.maxCopies);
  }
  out.collectionsCompleted = input.collectionsCompleted;
  out.artistsFound = input.artistsFound;
  return out;
}

/** Valeurs des succès du mode en ligne. */
function onlineAchievementValues(s: OnlineAchievementStats): Record<string, number> {
  const atLeast = (r: CardRarity) => CARD_RARITIES.slice(CARD_RARITIES.indexOf(r)).reduce((n, k) => n + s.cardsByRarity[k], 0);
  return {
    online_first: s.games,
    online_games_10: s.games,
    online_games_50: s.games,
    online_games_200: s.games,
    cards_10: s.distinctCards,
    cards_100: s.distinctCards,
    cards_500: s.distinctCards,
    cards_1500: s.distinctCards,
    card_tube: atLeast('tube'),
    cards_classique_5: s.cardsByRarity.classique,
    card_legende: s.cardsByRarity.legende,
    cards_legende_10: s.cardsByRarity.legende,
    all_rarities: CARD_RARITIES.filter((r) => s.cardsByRarity[r] > 0).length,
    collection_1: s.collectionsCompleted,
    collections_10: s.collectionsCompleted,
    duplicates_25: s.duplicates,
    copies_5: s.maxCopies,
    artists_50: s.artistsFound,
    artists_300: s.artistsFound,
    online_win: s.wins,
    online_podiums_10: s.podiums,
    online_podiums_25: s.podiums,
    online_wins_10: s.wins,
    online_streak_3: s.bestWinStreak,
    online_perfect: s.perfectGames,
  };
}

/**
 * Valeur actuelle de chaque succès (non plafonnée), calculée à partir de l'historique du compte
 * (parties entre amis) et des statistiques du mode en ligne.
 */
export function achievementValues(records: readonly PlayerGameRecord[], online: OnlineAchievementStats = NO_ONLINE_STATS): Record<string, number> {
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
    stage_100: s.gamesPlayed + online.games,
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
    ...onlineAchievementValues(online),
  };
}

/** Succès dont la condition est remplie par l'historique et le mode en ligne. */
export function earnedAchievementKeys(records: readonly PlayerGameRecord[], online: OnlineAchievementStats = NO_ONLINE_STATS): string[] {
  const values = achievementValues(records, online);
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
  /** Statut VIP actif (logo diamant à côté du pseudo). Calculé par le serveur, jamais équipable. */
  vip?: boolean;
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
