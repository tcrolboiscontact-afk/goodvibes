/**
 * Styles musicaux des cartes (demande de Tim, 02/12/2026 : « que tout ne soit pas en fouillis ») :
 * les genres Apple Music, très nombreux et en plusieurs langues, sont regroupés en quelques styles
 * clairs. Le premier style dont le motif correspond l'emporte (ordre important).
 * PROPOSITION : liste et regroupements réglables ici. Clés utilisées dans les collections.
 */
export const MUSIC_STYLES = [
  { key: 'jeux-video', label: 'Musiques de jeux vidéo', match: /video ?game|jeux? vid|game music/i },
  { key: 'films', label: 'Films & séries', match: /soundtrack|bande originale|musique de film|film|tv|television|t[ée]l[ée]vision|musical|anime|disney/i },
  { key: 'rap', label: 'Rap & Hip-hop', match: /rap|hip.?hop|drill|trap|grime/i },
  { key: 'rnb', label: 'R&B & Soul', match: /r&b|rnb|soul|funk|gospel|motown/i },
  { key: 'electro', label: 'Électro & Dance', match: /electro|[ée]lectronique|dance|house|techno|edm|trance|dubstep|drum|disco/i },
  { key: 'metal', label: 'Métal', match: /metal|hardcore|punk/i },
  { key: 'rock', label: 'Rock', match: /rock|alternative|alternatif|indie|ind[ée]|grunge|new wave/i },
  { key: 'variete', label: 'Chanson & Variété française', match: /vari[ée]t[ée]|chanson|french pop|pop fran/i },
  { key: 'kpop', label: 'K-pop & J-pop', match: /k-?pop|j-?pop|korean|japan|j-?rock|anime/i },
  { key: 'latino', label: 'Latino', match: /latin|reggaeton|salsa|bachata|urbano|cumbia|brazil|brasil|samba|bossa|mpb|flamenco/i },
  { key: 'afro', label: 'Afro, Reggae & Monde', match: /afro|reggae|dancehall|zouk|kompa|world|monde|africa|ra[iï]|ma[gh]reb|arab|caribbean|cara[iï]b|amapiano|coup[ée].?d[ée]cal/i },
  { key: 'jazz', label: 'Jazz & Blues', match: /jazz|blues|swing/i },
  { key: 'classique', label: 'Classique', match: /classical|classique|opera|op[ée]ra|orchestr|baroque|piano/i },
  { key: 'country', label: 'Country & Folk', match: /country|folk|americana|bluegrass|singer.?songwriter|auteur/i },
  { key: 'enfants', label: 'Enfants & Fêtes', match: /children|enfant|kids|holiday|christmas|no[eë]l|f[êe]tes?/i },
  { key: 'pop', label: 'Pop', match: /pop|adult contemporary/i },
] as const;

export type MusicStyleKey = (typeof MUSIC_STYLES)[number]['key'] | 'autres';
export const OTHER_STYLE = { key: 'autres' as const, label: 'Autres styles' };

/** Style d'un morceau d'après son genre Apple et ses thèmes (musiques de jeux vidéo, Disney…). */
export function musicStyleOf(genre: string | null | undefined, themes: readonly string[] = []): MusicStyleKey {
  if (themes.includes('jeux-video') || themes.includes('minecraft')) return 'jeux-video';
  if (themes.includes('disney')) return 'films';
  if (!genre) return 'autres';
  return MUSIC_STYLES.find((s) => s.match.test(genre))?.key ?? 'autres';
}

export function musicStyleLabel(key: MusicStyleKey): string {
  return MUSIC_STYLES.find((s) => s.key === key)?.label ?? OTHER_STYLE.label;
}
