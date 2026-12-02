import type { FastifyInstance } from 'fastify';
import { DomainError } from '../errors.js';
import { requirePlayer, type HttpDeps } from '../http/deps.js';

/**
 * Musique de fête pour l'écran de fin : quelques titres festifs connus, de styles variés,
 * résolus via le catalogue Apple (extrait de 30 s, jamais téléchargé ni hébergé).
 * Même risque juridique que les autres extraits (OPEN_QUESTIONS.md §1).
 */
export const CELEBRATION_TRACKS: ReadonlyArray<{ term: string; artist: string }> = [
  { term: 'Daft Punk One More Time', artist: 'daft punk' },
  { term: 'Kool and the Gang Celebration', artist: 'kool' },
  { term: 'Queen We Are the Champions', artist: 'queen' },
  { term: 'Pharrell Williams Happy', artist: 'pharrell' },
  { term: 'Earth Wind and Fire September', artist: 'earth' },
  { term: 'Mark Ronson Uptown Funk', artist: 'ronson' },
  { term: 'Gloria Gaynor I Will Survive', artist: 'gaynor' },
  { term: 'Avicii Levels', artist: 'avicii' },
];

export interface CelebrationTrack {
  title: string;
  artistName: string;
  previewUrl: string;
  /** Musique de victoire choisie par le champion (pseudo), sinon absent. */
  chosenBy?: string;
}

/** Musique de victoire d'un champion (compte), ou null. */
export type VictoryTrackOf = (userId: string) => Promise<{ title: string; artist: string; previewUrl: string } | null>;

/** Réservé au MDJ : son appareil est le seul à diffuser du son. */
export async function registerCelebrationRoute(
  app: FastifyInstance,
  deps: HttpDeps,
  randomIndex: (n: number) => number,
  champions?: (roomId: string) => Promise<Array<{ userId: string; nickname: string }>>,
  victoryTrackOf?: VictoryTrackOf,
) {
  app.get('/api/rooms/:code/celebration', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { room, player } = await requirePlayer(deps, req);
    if (room.hostPlayerId !== player.id) throw new DomainError('FORBIDDEN', 'Réservé au MDJ.');
    // Musique de victoire du champion (demande de Tim, 02/12/2026) : une de ses cartes du mode en ligne.
    if (champions && victoryTrackOf) {
      for (const c of await champions(room.id).catch(() => [])) {
        const t = await victoryTrackOf(c.userId).catch(() => null);
        if (t && /^https:\/\//.test(t.previewUrl)) {
          const track: CelebrationTrack = { title: t.title, artistName: t.artist, previewUrl: t.previewUrl, chosenBy: c.nickname };
          return { track };
        }
      }
    }
    const start = randomIndex(CELEBRATION_TRACKS.length);
    // Deux essais au plus (quota Apple) : si rien n'est trouvé ou hors ligne, pas de musique.
    for (let k = 0; k < 2; k++) {
      const pick = CELEBRATION_TRACKS[(start + k) % CELEBRATION_TRACKS.length]!;
      try {
        const results = await deps.catalog.search(pick.term, 5);
        const hit = results.find((r) => r.artistName.toLowerCase().includes(pick.artist)) ?? results[0];
        if (!hit) continue;
        const song = await deps.catalog.getSong(hit.catalogId);
        if (song?.previewUrl && /^https:\/\//.test(song.previewUrl)) {
          const track: CelebrationTrack = { title: song.title, artistName: song.artistName, previewUrl: song.previewUrl };
          return { track };
        }
      } catch {
        /* réseau ou quota : on tente le suivant, puis on abandonne */
      }
    }
    return { track: null };
  });
}
