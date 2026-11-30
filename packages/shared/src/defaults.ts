/**
 * Constantes de jeu.
 *
 * Les valeurs marquées VALIDÉ viennent des specs. Celles marquées PROPOSITION
 * sont des comportements par défaut en attente de confirmation par Tim
 * (voir docs/OPEN_QUESTIONS.md) : elles sont regroupées ici pour être faciles à changer.
 */

/** VALIDÉ : minimum de joueurs pour fermer les inscriptions et lancer. */
export const MIN_PLAYERS = 3;

/** Limite technique par défaut (configurable côté serveur). */
export const DEFAULT_MAX_PLAYERS_PER_ROOM = 50;

/** VALIDÉ : longueur du code de ROOM. */
export const ROOM_CODE_LENGTH = 6;

/** Alphabet du code de ROOM, sans caractères ambigus (0/O, 1/I). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Bornes du pseudo (choix réversible, voir docs/DECISIONS.md). */
export const NICKNAME_MIN_LENGTH = 1;
export const NICKNAME_MAX_LENGTH = 20;

/**
 * PROPOSITION (rétention) : fermeture automatique 24 h après la fin de partie ou 24 h
 * d'inactivité ; photos supprimées à la fermeture ; tout le reste supprimé 24 h après.
 */
export const ROOM_AUTO_CLOSE_AFTER_MS = 24 * 3600_000;
export const ROOM_PURGE_AFTER_CLOSE_MS = 24 * 3600_000;
/** Fréquence de la tâche de purge côté serveur. */
export const PURGE_INTERVAL_MS = 10 * 60_000;
