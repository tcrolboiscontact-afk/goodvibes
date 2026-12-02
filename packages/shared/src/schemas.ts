import { z } from 'zod';
import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from './defaults.js';
import { sanitizeNickname } from './nickname.js';
import { nicknameProblem } from './moderation/nicknameModeration.js';
import { isValidRoomCode, normalizeRoomCode } from './roomCode.js';

export const nicknameSchema = z
  .string()
  .max(200)
  .transform(sanitizeNickname)
  .pipe(
    z
      .string()
      .min(NICKNAME_MIN_LENGTH, 'Pseudo requis')
      .max(NICKNAME_MAX_LENGTH, `Pseudo trop long (${NICKNAME_MAX_LENGTH} caractères maximum)`)
      .superRefine((value, ctx) => {
        if (!value) return;
        // Insultes, haine, caractères bizarres : voir moderation/nicknameBlocklist.ts.
        const problem = nicknameProblem(value);
        if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem });
      }),
  );

export const roomCodeSchema = z
  .string()
  .max(20)
  .transform(normalizeRoomCode)
  .refine(isValidRoomCode, 'Code de ROOM invalide');

export const createRoomBodySchema = z.object({ nickname: nicknameSchema }).strict();
export const joinRoomBodySchema = z.object({ nickname: nicknameSchema }).strict();

export const updateProfileBodySchema = z.object({ nickname: nicknameSchema }).strict();

export const uuidSchema = z.string().uuid();

/** Jeton de reconnexion : base64url de 32 octets → 43 caractères. */
export const reconnectTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const reconnectBodySchema = z.object({ playerId: uuidSchema, token: reconnectTokenSchema }).strict();

export const socketAuthSchema = z.object({
  roomCode: roomCodeSchema,
  playerId: uuidSchema,
  token: reconnectTokenSchema,
});

export type CreateRoomBody = z.infer<typeof createRoomBodySchema>;
export type JoinRoomBody = z.infer<typeof joinRoomBodySchema>;
export type ReconnectBody = z.infer<typeof reconnectBodySchema>;
export type SocketAuth = z.infer<typeof socketAuthSchema>;
