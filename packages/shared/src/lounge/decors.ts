import type { VisualBase } from '../shop/catalog.js';
import { DECOR_ART, type DecorArt, type Quad } from './art.js';

/**
 * DÉCORS DE « MA SALLE » (demande de Tim, 02/12/2026 ; salles illustrées du 03/12/2026).
 * Mode d'emploi : docs/SALLES_ILLUSTREES.md.
 *
 * Un décor = une illustration Higgsfield (lumières éteintes + calque « lumières » animé) dans
 * `apps/web/public/lounge/v1/decor/`, et ses mesures (cadres, étagère, places au sol) dans
 * `art.ts`, produites par le script de découpe. Le palier (1 à 4) règle les animations.
 */

/**
 * Emplacements muraux. Les mêmes identifiants dans tous les décors : changer de décor garde les
 * cartes posées. Les deux derniers (les plus proches du centre) sont réservés aux VIP.
 */
export const LOUNGE_SLOT_IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type LoungeSlotId = (typeof LOUNGE_SLOT_IDS)[number];
export const VIP_SLOT_IDS: readonly LoungeSlotId[] = ['g', 'h'];

export interface WallSlot {
  id: LoungeSlotId;
  /** Coins du cadre (haut gauche, haut droit, bas droit, bas gauche), en % de la scène. */
  quad: Quad;
  /** Réservé aux VIP. */
  vip?: boolean;
}

/** Effets animés en CSS (transform et opacity seulement), choisis par décor. */
export const DECOR_FX = ['dust', 'twinkle', 'flicker', 'disco', 'beams', 'lasers', 'haze', 'clouds', 'sparkles', 'confetti', 'curtain'] as const;
export type DecorFx = (typeof DECOR_FX)[number];

/** Palier de prestige : 1 simple … 4 spectaculaire (vitesse et nombre des animations). */
export type DecorTier = 1 | 2 | 3 | 4;

export interface DecorCosmetic extends VisualBase {
  kind: 'decor';
  tier: DecorTier;
  /** Couleur de la lumière d'ambiance posée sur les meubles et l'avatar (reflet). */
  accent: string;
  fx: readonly DecorFx[];
}

const decor = (r: Omit<DecorCosmetic, 'kind'>): DecorCosmetic => ({ kind: 'decor', ...r });

/** Décor installé tant que le joueur n'en a pas choisi un autre (offert à tous). */
export const DEFAULT_DECOR = 'bedroom';

/**
 * Raretés, prix et déblocages : PROPOSITION (question 47). Clés existantes inchangées (club,
 * vinyl_shop, vip_lounge, club_sunset) : les achats et les salles déjà décorées sont gardés.
 */
export const DECORS: readonly DecorCosmetic[] = [
  decor({ key: 'bedroom', label: 'Chambre d’ado', rarity: 'common', tier: 1, accent: '#fde68a', fx: ['twinkle', 'dust'], description: 'Guirlande lumineuse, casque sur le bureau et ciel du soir', starter: true }),
  decor({ key: 'garage', label: 'Garage du groupe', rarity: 'common', tier: 1, accent: '#fdba74', fx: ['twinkle', 'dust'], description: 'Là où tous les groupes commencent : ampoules, tapis et tags' }),
  decor({ key: 'vinyl_shop', label: 'Disquaire', rarity: 'rare', tier: 2, accent: '#fb923c', fx: ['flicker', 'dust'], description: 'Bacs de vinyles, briques et néon rouge' }),
  decor({ key: 'karaoke', label: 'Salle de karaoké', rarity: 'rare', tier: 2, accent: '#e879f9', fx: ['disco', 'flicker'], description: 'Banquettes, néons et lumière qui tourne' }),
  decor({ key: 'studio', label: 'Studio d’enregistrement', rarity: 'epic', tier: 2, accent: '#93c5fd', fx: ['flicker', 'dust'], description: 'Console de mixage, cabine de chant et voyant rouge' }),
  decor({ key: 'club', label: 'Boîte de nuit', rarity: 'epic', tier: 3, accent: '#e879f9', fx: ['disco', 'beams', 'haze'], description: 'Boule à facettes, cabine de DJ et piste lumineuse' }),
  // Seulement dans les coffres (02/12/2026).
  decor({ key: 'club_sunset', label: 'Club coucher de soleil', rarity: 'epic', tier: 3, accent: '#fb923c', fx: ['disco', 'beams', 'haze'], description: 'La boîte de nuit aux couleurs du soleil couchant, trouvée dans un coffre', chest: true }),
  // Débloqué par un succès (récompense dans achievements.ts).
  decor({ key: 'rooftop', label: 'Toit-terrasse', rarity: 'legendary', tier: 3, accent: '#fdba74', fx: ['clouds', 'twinkle', 'dust'], description: 'La ville au coucher du soleil, guirlandes et palmiers' }),
  decor({ key: 'backstage', label: 'Backstage', rarity: 'legendary', tier: 4, accent: '#93c5fd', fx: ['curtain', 'flicker', 'dust'], description: 'Caisses de tournée, miroir de loge et la scène derrière le rideau', chest: true }),
  // Débloqué par un succès (récompense dans achievements.ts).
  decor({ key: 'concert_stage', label: 'Scène de concert', rarity: 'legendary', tier: 4, accent: '#a78bfa', fx: ['beams', 'lasers', 'haze', 'confetti'], description: 'L’écran géant, les projecteurs et la fumée : à toi la scène' }),
  // Exclusivité VIP (étape 4).
  decor({ key: 'vip_lounge', label: 'Salon VIP', rarity: 'mythic', tier: 4, accent: '#fbbf24', fx: ['sparkles', 'flicker', 'confetti'], description: 'Velours, lustre en cristal et marbre doré, réservé aux VIP', vip: true, forSale: false }),
];

export function findDecor(key: string | null | undefined): DecorCosmetic | null {
  return (key && DECORS.find((d) => d.key === key)) || null;
}

/** Dessin et mesures d'un décor (décor par défaut si inconnu). */
export function decorArt(key: string | null | undefined): DecorArt {
  const d = findDecor(key) ?? findDecor(DEFAULT_DECOR)!;
  return DECOR_ART[d.key]!;
}

/** Emplacements muraux d'un décor, dans l'ordre a à h. */
export function decorSlots(key: string | null | undefined): WallSlot[] {
  const art = decorArt(key);
  return LOUNGE_SLOT_IDS.map((id) => ({ id, quad: art.frames[id], ...(VIP_SLOT_IDS.includes(id) ? { vip: true } : {}) }));
}

/** Emplacements utilisables : les emplacements VIP seulement pour un VIP actif. */
export function usableSlots(decorKey: string | null | undefined, vip: boolean): readonly WallSlot[] {
  return decorSlots(decorKey).filter((s) => vip || !s.vip);
}
