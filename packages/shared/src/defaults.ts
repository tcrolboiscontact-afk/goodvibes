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
