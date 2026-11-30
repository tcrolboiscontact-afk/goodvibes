/**
 * Durées des phases. VALIDÉ : vote 20 s, transition 20 s.
 * PROPOSITION : durée de la révélation et délai d'attente du démarrage de la lecture.
 */
export const VOTING_DURATION_MS = 20_000;

/**
 * VALIDÉ (Tim, 30/11/2026) : dès que tous les votants attendus ont confirmé, l'échéance du vote
 * est ramenée à maintenant + 2 s (jamais plus tard que l'échéance initiale).
 */
export const VOTE_ALL_CONFIRMED_GRACE_MS = 2_000;
export const INTERMISSION_DURATION_MS = 20_000;

/** PROPOSITION : temps laissé à la révélation progressive avant la transition. */
export const REVEAL_DURATION_MS = 8_000;

/**
 * Si le lecteur du MDJ ne signale pas le début de lecture dans ce délai, le serveur démarre
 * quand même le compte à rebours (évite une partie bloquée).
 */
export const PLAYBACK_START_TIMEOUT_MS = 10_000;

/** Durée d'écoute de secours si la durée de l'extrait est inconnue. */
export const FALLBACK_PREVIEW_DURATION_MS = 30_000;

/**
 * PROPOSITION (reprise audio après pause) : l'extrait reprend depuis le début.
 * Les temps restants de vote et de transition sont figés pendant la pause puis restitués.
 */
export const RESUME_AUDIO_FROM_START = true;

/** PROPOSITION : pause automatique si le MDJ se déconnecte pendant l'écoute ou le vote. */
export const AUTO_PAUSE_ON_HOST_DISCONNECT = true;

/** PROPOSITION : titre et artiste affichés pendant l'écoute. */
export const SHOW_TITLE_DURING_LISTENING = true;

/**
 * Annonce avant chaque extrait : la pochette et les informations s'affichent et l'extrait se
 * précharge, puis la lecture démarre. L'échéance d'écoute part du démarrage réel.
 */
export const ANNOUNCE_DURATION_MS = 3_000;
