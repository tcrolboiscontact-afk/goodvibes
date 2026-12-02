import { z } from 'zod';
import { nicknameProblem } from './moderation/nicknameModeration.js';

/**
 * Comptes sans Google (demande de Tim, 02/12/2026) : identifiant + mot de passe.
 * Pas d'e-mail demandé : aucun service d'envoi n'est en place (pas de vérification ni de
 * récupération par e-mail). Le compte Google, lié ensuite, sert de seconde porte d'entrée.
 * Règles partagées entre le client (messages immédiats) et le serveur (source de vérité).
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
/** NIST SP 800-63B : longueur minimale, pas de règles de composition, liste de mots de passe courants. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Forme comparée pour l'unicité : « Tim.Music » et « tim.music » sont le même identifiant. */
export function usernameKey(username: string): string {
  return username.trim().toLowerCase();
}

export const usernameSchema = z
  .string()
  .max(200)
  .transform((s) => s.trim())
  .pipe(
    z
      .string()
      .min(USERNAME_MIN_LENGTH, `Identifiant trop court (${USERNAME_MIN_LENGTH} caractères minimum)`)
      .max(USERNAME_MAX_LENGTH, `Identifiant trop long (${USERNAME_MAX_LENGTH} caractères maximum)`)
      .regex(/^[A-Za-z0-9._-]+$/, 'Identifiant : lettres sans accent, chiffres, point, tiret ou tiret bas.')
      .regex(/[A-Za-z0-9]/, 'L’identifiant doit contenir au moins une lettre ou un chiffre.')
      .superRefine((value, ctx) => {
        // Même filtre que les pseudos (insultes, haine…) : voir moderation/nicknameBlocklist.ts.
        if (nicknameProblem(value)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Cet identifiant n’est pas autorisé. Choisis-en un autre.' });
      }),
  );

/** Mots de passe trop courants, refusés même s'ils font 8 caractères ou plus. */
const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '123123123', '11111111', '00000000', '87654321', '12341234',
  'password', 'password1', 'motdepasse', 'azertyuiop', 'azerty123', 'qwertyuiop', 'qwerty123', 'iloveyou',
  'goodvibes', 'goodvibes1', 'musicover', 'football', 'baseball', 'sunshine', 'princess', 'abcdefgh',
  'abcd1234', 'aaaaaaaa', 'loveyou1', 'jetaime1', 'soleil12', 'doudou12', 'marseille', 'chocolat',
]);

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Mot de passe trop court (${PASSWORD_MIN_LENGTH} caractères minimum)`)
  .max(PASSWORD_MAX_LENGTH, `Mot de passe trop long (${PASSWORD_MAX_LENGTH} caractères maximum)`)
  .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), 'Ce mot de passe est trop courant. Choisis-en un autre.');

/** Le mot de passe ne doit pas être l'identifiant. */
function notUsername<T extends { username: string; password: string }>(v: T, ctx: z.RefinementCtx) {
  if (usernameKey(v.password) === usernameKey(v.username)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: 'Le mot de passe ne doit pas être ton identifiant.' });
  }
}

/** Création de compte : identifiant + mot de passe. Le pseudo initial est l'identifiant. */
export const registerBodySchema = z.object({ username: usernameSchema, password: passwordSchema }).strict().superRefine(notUsername);

/** Connexion : on ne valide que la forme (pas les règles) pour ne rien révéler. */
export const loginBodySchema = z
  .object({ username: z.string().trim().min(1, 'Identifiant requis').max(USERNAME_MAX_LENGTH * 2), password: z.string().min(1, 'Mot de passe requis').max(PASSWORD_MAX_LENGTH) })
  .strict();

/** Compte Google sans mot de passe : ajoute un identifiant et un mot de passe. */
export const addPasswordBodySchema = registerBodySchema;

/** Changement de mot de passe : l'ancien est exigé. */
export const changePasswordBodySchema = z
  .object({ currentPassword: z.string().min(1, 'Mot de passe actuel requis').max(PASSWORD_MAX_LENGTH), newPassword: passwordSchema })
  .strict();

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
