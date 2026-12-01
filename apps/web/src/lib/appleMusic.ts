/**
 * Lien de promotion Apple Music affiché à chaque morceau (demande de Tim, 01/12/2026).
 *
 * Seules les pages https://music.apple.com/ sont acceptées : le lien vient du serveur, mais on ne
 * rend jamais une adresse arbitraire cliquable.
 */
export function safeAppleMusicHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'music.apple.com' ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Badge officiel « Écouter sur Apple Music » (fichier SVG fourni par Apple, non modifié).
 * Il suffit de déposer le fichier téléchargé sur le site Apple Marketing Tools à cet emplacement :
 * apps/web/src/assets/brand/apple-music-badge.svg. Sans ce fichier, un repli textuel sobre s'affiche.
 */
const badges = import.meta.glob<string>('../assets/brand/apple-music-badge.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});
export const OFFICIAL_BADGE_URL: string | null = Object.values(badges)[0] ?? null;
