import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Hash des mots de passe : scrypt (intégré à Node, aucune dépendance native), recommandé par
 * l'OWASP. Paramètres : N = 2^15, r = 8, p = 1 (32 Mio, environ 100 ms) : un bon compromis pour
 * l'hébergement gratuit (512 Mio de mémoire). Ils sont écrits dans le hash : on pourra les
 * relever plus tard sans casser les comptes existants (rehash à la connexion).
 * Format : scrypt$N$r$p$selBase64$hashBase64.
 */
const DEFAULT = { N: 2 ** 15, r: 8, p: 1 };
const KEY_LENGTH = 32;

function derive(password: string, salt: Buffer, o: { N: number; r: number; p: number }): Promise<Buffer> {
  const options: ScryptOptions = { N: o.N, r: o.r, p: o.p, maxmem: 128 * o.N * o.r * 2 };
  return new Promise((resolve, reject) => {
    // NFKC : le même mot de passe tapé sur deux claviers donne le même hash (NIST SP 800-63B).
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, DEFAULT);
  return `scrypt$${DEFAULT.N}$${DEFAULT.r}$${DEFAULT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !n || !r || !p || !salt || !hash) return false;
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  if (![params.N, params.r, params.p].every((x) => Number.isInteger(x) && x > 0) || params.N > 2 ** 20) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await derive(password, Buffer.from(salt, 'base64'), params);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Le hash utilise-t-il des paramètres plus faibles que ceux d'aujourd'hui ? */
export function needsRehash(stored: string): boolean {
  const [, n, r, p] = stored.split('$');
  return Number(n) < DEFAULT.N || Number(r) < DEFAULT.r || Number(p) < DEFAULT.p;
}

/** Hash factice : vérifié quand l'identifiant n'existe pas, pour un temps de réponse identique. */
let dummy: Promise<string> | null = null;
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword(randomBytes(16).toString('hex'));
  return dummy;
}
