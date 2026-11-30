import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Jeton de reconnexion : 32 octets aléatoires (256 bits), encodé base64url (43 caractères). */
export function generateReconnectToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Hash stocké en base. Un SHA-256 suffit : le jeton a une entropie de 256 bits. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Compare un jeton fourni au hash stocké, en temps constant. */
export function verifyToken(token: string, storedHash: string): boolean {
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
