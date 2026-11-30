import { z } from 'zod';

/** Morceau du catalogue tel que présenté au joueur pendant la recherche. */
export interface CatalogSong {
  catalogId: string;
  title: string;
  artistName: string;
  albumName: string;
  /** URL de pochette (gabarit Apple résolu) ou null. */
  artworkUrl: string | null;
  /** Durée de l'extrait en millisecondes, si connue. */
  previewDurationMs: number | null;
}

export const catalogSearchQuerySchema = z.object({ term: z.string().trim().min(1).max(100) });

/** Ajout d'une sélection : le client n'envoie que l'identifiant ; le serveur relit les métadonnées. */
export const addSongBodySchema = z.object({ catalogId: z.string().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/) }).strict();

/** Sélection privée d'un joueur (visible par lui seul). */
export interface OwnSelection {
  id: string;
  catalogId: string;
  title: string;
  artistName: string;
  albumName: string;
  artworkUrl: string | null;
}
