import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from './defaults.js';

const CODE_REGEX = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/**
 * Génère un code de ROOM. `randomInt(max)` doit renvoyer un entier uniforme dans [0, max) ;
 * côté serveur on injecte `crypto.randomInt`.
 */
export function generateRoomCode(randomInt: (max: number) => number): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

/** Normalise une saisie utilisateur : majuscules, sans espaces ni tirets. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

export function isValidRoomCode(code: string): boolean {
  return CODE_REGEX.test(code);
}
