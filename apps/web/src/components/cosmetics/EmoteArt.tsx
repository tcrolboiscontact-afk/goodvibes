import { emoteGlyph, findShopEmote, rarityRank } from '@musicover/shared';
import type { CSSProperties } from 'react';
import { assetUrl } from '../../lib/shop.js';

/**
 * Glyphe d'une emote. Les emotes de boutique ont une animation propre (une fois à l'envoi,
 * en boucle dans la boutique avec `loop`). Image facultative, emoji en repli.
 */
export function EmoteArt({ emoteKey, size, loop = false }: { emoteKey: string; size: number; loop?: boolean }) {
  const shop = findShopEmote(emoteKey);
  const glyph = emoteGlyph(emoteKey);
  if (!shop) return <span style={{ fontSize: size, lineHeight: 1 }}>{glyph}</span>;
  return (
    <span
      className={`mc-emo mc-emo-${shop.preset} ${loop ? 'mc-emo-loop' : ''}`}
      style={{ fontSize: size, width: size * 1.2, height: size * 1.2 } as CSSProperties}
    >
      {rarityRank(shop.rarity) >= 2 && <span className="mc-emo-halo" />}
      {(shop.preset === 'disco' || rarityRank(shop.rarity) >= 3) && <span className="mc-emo-rays" />}
      {shop.preset === 'burst' &&
        Array.from({ length: 6 }, (_, i) => <span key={i} className="mc-emo-shard" style={{ '--a': `${i * 60}deg` } as CSSProperties} />)}
      <span className="mc-emo-glyph">
        {shop.asset ? (
          <img src={assetUrl(shop.asset)} alt="" width={size} height={size} loading="lazy" decoding="async" />
        ) : (
          glyph
        )}
      </span>
    </span>
  );
}
