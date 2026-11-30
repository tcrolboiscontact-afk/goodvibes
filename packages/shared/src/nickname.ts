/** Plages de caractères de contrôle et invisibles / de direction (anti-usurpation visuelle). */
const INVISIBLE_RANGES: Array<[number, number]> = [
  [0x0000, 0x001f],
  [0x007f, 0x009f],
  [0x200b, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x206f],
  [0xfeff, 0xfeff],
];

function isInvisible(codePoint: number): boolean {
  return INVISIBLE_RANGES.some(([lo, hi]) => codePoint >= lo && codePoint <= hi);
}

/** Nettoie un pseudo : supprime les caractères de contrôle et réduit les espaces. */
export function sanitizeNickname(input: string): string {
  let out = '';
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    // Les tabulations / retours deviennent des espaces, le reste des invisibles est supprimé.
    if (cp === 0x09 || cp === 0x0a || cp === 0x0d) out += ' ';
    else if (!isInvisible(cp)) out += ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Clé de comparaison pour l'unicité des pseudos dans une ROOM. */
export function nicknameKey(nickname: string): string {
  return sanitizeNickname(nickname).normalize('NFKC').toLocaleLowerCase('fr');
}
