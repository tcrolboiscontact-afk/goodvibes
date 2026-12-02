import { z } from 'zod';
import type { CardView } from '../online/dto.js';
import { LOUNGE_SLOT_IDS, type LoungeSlotId } from './decors.js';

export * from './decors.js';

/**
 * « Ma salle » (demande de Tim, 02/12/2026) : une pièce de profil dans un décor musical, où le
 * joueur expose ses cartes. Visible par ses amis, qui peuvent laisser un « j'aime ».
 * Le serveur revérifie tout : décor possédé, cartes possédées, emplacements VIP.
 */

/** Carte exposée sur un emplacement. */
export interface LoungeCard {
  slot: LoungeSlotId;
  card: CardView;
}

/** Son d'ambiance : une carte possédée, jouée en boucle à la demande du visiteur. */
export interface LoungeAmbient {
  trackId: string;
  title: string;
  artist: string;
}

/** GET /api/lounge et GET /api/friends/:userId/lounge */
export interface LoungeView {
  ownerId: string;
  nickname: string;
  nameEffect: string | null;
  title: string | null;
  vip: boolean;
  /** Avatar en pied du propriétaire, debout dans sa salle. */
  avatarUrl: string;
  /** true : c'est ma salle (édition possible). */
  mine: boolean;
  decor: string;
  cards: LoungeCard[];
  ambient: LoungeAmbient | null;
  likes: number;
  /** Le visiteur a déjà aimé cette salle. */
  likedByMe: boolean;
}

/** Champs absents : inchangés. ambientTrackId null : pas de son. */
export const loungeUpdateSchema = z
  .object({
    decor: z
      .string()
      .regex(/^[a-z0-9_]{1,40}$/)
      .optional(),
    cards: z
      .array(z.object({ slot: z.enum(LOUNGE_SLOT_IDS), trackId: z.string().min(1).max(40) }).strict())
      .max(LOUNGE_SLOT_IDS.length)
      .optional(),
    ambientTrackId: z.string().min(1).max(40).nullable().optional(),
  })
  .strict();
export type LoungeUpdate = z.infer<typeof loungeUpdateSchema>;

/** Réponse d'un « j'aime » (ajout ou retrait). */
export interface LoungeLikeResult {
  likes: number;
  likedByMe: boolean;
}
