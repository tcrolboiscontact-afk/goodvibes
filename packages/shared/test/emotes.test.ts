import { describe, expect, it } from 'vitest';
import {
  EMOTE_KEYS,
  EMOTE_PLAYER_LIMIT,
  EMOTES,
  emoteGlyph,
  emoteSendSchema,
  emotesAllowedIn,
  emoteToggleSchema,
  fullBucket,
  takeToken,
  type TokenBucket,
  type TokenBucketConfig,
} from '../src/index.js';

const cfg: TokenBucketConfig = { capacity: 3, refillMs: 1000 };

function drain(bucket: TokenBucket, n: number, now: number): TokenBucket {
  let b = bucket;
  for (let i = 0; i < n; i++) {
    const r = takeToken(b, cfg, now);
    expect(r.ok).toBe(true);
    b = r.bucket;
  }
  return b;
}

describe('anti-flood des emotes (seau à jetons)', () => {
  it('autorise une rafale égale à la capacité, puis refuse avec un délai', () => {
    const b = drain(fullBucket(cfg, 0), 3, 0);
    const r = takeToken(b, cfg, 0);
    expect(r).toMatchObject({ ok: false, retryAfterMs: 1000 });
  });

  it('se recharge progressivement et indique le délai restant', () => {
    const b = drain(fullBucket(cfg, 0), 3, 0);
    expect(takeToken(b, cfg, 400)).toMatchObject({ ok: false, retryAfterMs: 600 });
    expect(takeToken(b, cfg, 1000).ok).toBe(true);
  });

  it('ne dépasse jamais la capacité, même après une longue pause', () => {
    const b = drain(fullBucket(cfg, 0), 3, 0);
    const later = drain(b, 3, 3_600_000);
    expect(takeToken(later, cfg, 3_600_000).ok).toBe(false);
  });

  it('ignore une horloge qui recule (pas de jetons gratuits)', () => {
    const b = drain(fullBucket(cfg, 10_000), 3, 10_000);
    expect(takeToken(b, cfg, 5_000).ok).toBe(false);
  });

  it('limite par joueur : au plus ~50 emotes par minute', () => {
    let b = fullBucket(EMOTE_PLAYER_LIMIT, 0);
    let sent = 0;
    for (let t = 0; t < 60_000; t += 50) {
      const r = takeToken(b, EMOTE_PLAYER_LIMIT, t);
      b = r.bucket;
      if (r.ok) sent++;
    }
    expect(sent).toBeLessThanOrEqual(EMOTE_PLAYER_LIMIT.capacity + 60_000 / EMOTE_PLAYER_LIMIT.refillMs);
  });
});

describe('jeu d’emotes', () => {
  it('a des clés uniques et un glyphe pour chacune', () => {
    expect(new Set(EMOTE_KEYS).size).toBe(EMOTES.length);
    for (const k of EMOTE_KEYS) expect(emoteGlyph(k)).not.toBe('');
  });

  it('valide strictement les messages', () => {
    expect(emoteSendSchema.safeParse({ emote: 'fire' }).success).toBe(true);
    expect(emoteSendSchema.safeParse({ emote: 'nope' }).success).toBe(false);
    expect(emoteSendSchema.safeParse({ emote: 'fire', playerId: 'x' }).success).toBe(false);
    expect(emoteToggleSchema.safeParse({ enabled: 'oui' }).success).toBe(false);
  });

  it('n’est disponible que pendant la partie', () => {
    expect(emotesAllowedIn('LOBBY')).toBe(false);
    expect(emotesAllowedIn('SELECTION')).toBe(false);
    expect(emotesAllowedIn('VOTING')).toBe(true);
    expect(emotesAllowedIn('PAUSED')).toBe(true);
    expect(emotesAllowedIn('FINISHED')).toBe(true);
    expect(emotesAllowedIn('CLOSED')).toBe(false);
  });
});
