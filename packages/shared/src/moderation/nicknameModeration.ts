import { ALLOWED_WORDS, BLOCKED_ANYWHERE, BLOCKED_WORDS } from './nicknameBlocklist.js';

/**
 * Filtre des pseudos (demande de Tim, 02/12/2026) : insultes, haine, nazisme, terrorisme,
 * violences sexuelles… Partagé entre le client (message immédiat) et le serveur (source
 * de vérité, via nicknameSchema). Les termes sont dans nicknameBlocklist.ts.
 */

export const NICKNAME_BLOCKED_MESSAGE = 'Ce pseudo n’est pas autorisé. Choisis-en un autre.';
export const NICKNAME_CHARSET_MESSAGE = 'Ce pseudo contient des caractères non autorisés.';
export const NICKNAME_NEEDS_ALNUM_MESSAGE = 'Le pseudo doit contenir au moins une lettre ou un chiffre.';

/** Au-delà de 2 accents empilés sur une même lettre (texte « zalgo »), on refuse. */
const MAX_MARKS_PER_CHAR = 2;

/** Lettres d'autres alphabets qui ressemblent aux lettres latines. */
const CONFUSABLES: Record<string, string> = {
  // Cyrillique
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't',
  у: 'y', х: 'x', ѕ: 's', і: 'i', ї: 'i', ј: 'j', ԁ: 'd', ԛ: 'q', ԝ: 'w', ү: 'y', һ: 'h',
  // Grec
  α: 'a', β: 'b', γ: 'y', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't',
  υ: 'u', χ: 'x', ω: 'w', ς: 's', σ: 'o', μ: 'u',
  // Ligatures et lettres spéciales
  ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', ł: 'l', ı: 'i', ħ: 'h', þ: 'p',
};

/** Leet speak : chiffres et symboles utilisés à la place des lettres. */
const LEET: Record<string, [string, string]> = {
  '0': ['o', 'o'],
  '1': ['i', 'l'],
  '|': ['i', 'l'],
  '!': ['i', 'i'],
  '3': ['e', 'e'],
  '€': ['e', 'e'],
  '4': ['a', 'a'],
  '@': ['a', 'a'],
  '5': ['s', 's'],
  '$': ['s', 's'],
  '7': ['t', 't'],
  '+': ['t', 't'],
  '8': ['b', 'b'],
};

/** Ramène un caractère à des lettres a-z (sans accent, sans casse), ou à '' sinon. */
function foldChar(ch: string): string {
  const lower = ch.toLowerCase();
  const conf = CONFUSABLES[lower];
  if (conf) return conf;
  const base = lower.normalize('NFD').replace(/\p{M}/gu, '');
  return /^[a-z]+$/.test(base) ? base : '';
}

/** Normalise une entrée de liste : minuscules, sans accent, lettres a-z seulement. */
function foldTerm(term: string): string {
  return [...term.normalize('NFKC')].map(foldChar).join('');
}

/**
 * Regex qui tolère les lettres répétées : « con » trouve aussi « cooon », mais
 * « nigger » (deux g) ne trouve pas « niger ».
 */
function termPattern(term: string): string {
  return (term.match(/(.)\1*/g) ?? []).map((run) => `${run[0]}{${run.length},}`).join('');
}

function compileList(list: readonly string[], anchored: boolean): RegExp[] {
  const folded = [...new Set(list.map(foldTerm).filter(Boolean))];
  return folded.map((t) => new RegExp(anchored ? `^${termPattern(t)}$` : termPattern(t), anchored ? '' : 'g'));
}

const ANYWHERE = compileList(BLOCKED_ANYWHERE, false);
const WORDS = compileList(BLOCKED_WORDS, true);
const ALLOWED = compileList(ALLOWED_WORDS, false);

/** Codes numériques de la haine (14/88). */
const BLOCKED_NUMBERS = ['1488'];

/**
 * Découpe le pseudo en mots de lettres a-z, pour chaque lecture du leet speak.
 * Les chiffres et symboles non leet séparent les mots, comme les espaces.
 */
function readings(nickname: string): string[][] {
  // « TimNazi » → « Tim Nazi » : les majuscules au milieu marquent un nouveau mot.
  const text = nickname.normalize('NFKC').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
  return [0, 1].map((variant) => {
    let mapped = '';
    for (const ch of text) {
      const leet = LEET[ch];
      mapped += leet ? leet[variant] : foldChar(ch) || ' ';
    }
    return mapped.split(' ').filter(Boolean);
  });
}

/** « n a z i » → « nazi » : les lettres isolées qui se suivent forment un mot. */
function joinSingleLetters(tokens: string[]): string[] {
  const out: string[] = [];
  let run = '';
  for (const t of tokens) {
    if (t.length === 1) run += t;
    else {
      if (run.length > 1) out.push(run);
      run = '';
    }
  }
  if (run.length > 1) out.push(run);
  return out;
}

function hasBlockedSubstring(compact: string): boolean {
  const allowedSpans: Array<[number, number]> = [];
  for (const re of ALLOWED) {
    re.lastIndex = 0;
    for (const m of compact.matchAll(re)) allowedSpans.push([m.index, m.index + m[0].length]);
  }
  for (const re of ANYWHERE) {
    re.lastIndex = 0;
    for (const m of compact.matchAll(re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (!allowedSpans.some(([a, b]) => a <= start && end <= b)) return true;
    }
  }
  return false;
}

/** Vrai si le pseudo contient un terme interdit (insulte, haine, etc.). */
export function containsBlockedTerm(nickname: string): boolean {
  const digits = nickname.normalize('NFKC').replace(/\D/g, '');
  if (BLOCKED_NUMBERS.some((n) => digits.includes(n))) return true;

  for (const tokens of readings(nickname)) {
    const compact = tokens.join('');
    if (hasBlockedSubstring(compact)) return true;
    const candidates = new Set([...tokens, ...joinSingleLetters(tokens), compact]);
    for (const word of candidates) {
      if (WORDS.some((re) => re.test(word))) return true;
    }
  }
  return false;
}

/** Symboles décoratifs acceptés en plus des émojis. */
const EXTRA_SYMBOLS = new Set([...'+=<>^`~|★☆♪♫♩♬♡♥✦✧✿❀☀☾°§']);

function isAllowedChar(ch: string): boolean {
  return (
    /[\p{L}\p{M}\p{N}\p{Zs}\p{P}\p{Sc}\p{Extended_Pictographic}\p{Emoji_Modifier}️]/u.test(ch) ||
    EXTRA_SYMBOLS.has(ch)
  );
}

/**
 * Vérifie un pseudo déjà nettoyé (sanitizeNickname). Renvoie le message d'erreur à
 * afficher, ou null si le pseudo est accepté.
 */
export function nicknameProblem(nickname: string): string | null {
  let marks = 0;
  for (const ch of nickname) {
    if (!isAllowedChar(ch)) return NICKNAME_CHARSET_MESSAGE;
    marks = /\p{M}/u.test(ch) ? marks + 1 : 0;
    if (marks > MAX_MARKS_PER_CHAR) return NICKNAME_CHARSET_MESSAGE;
  }
  if (!/[\p{L}\p{N}]/u.test(nickname)) return NICKNAME_NEEDS_ALNUM_MESSAGE;
  if (containsBlockedTerm(nickname)) return NICKNAME_BLOCKED_MESSAGE;
  return null;
}
