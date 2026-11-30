/** Pochette, ou dégradé déterministe quand le catalogue n'en fournit pas (catalogue simulé). */
export function Artwork({ url, seed, size = 48, alt }: { url: string | null; seed: string; size?: number; alt: string }) {
  if (url) {
    return <img src={url} alt={alt} width={size} height={size} className="shrink-0 rounded-lg object-cover" style={{ width: size, height: size }} />;
  }
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return (
    <div
      role="img"
      aria-label={alt}
      className="shrink-0 rounded-lg"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, hsl(${h} 70% 55%), hsl(${(h + 60) % 360} 70% 35%))`,
      }}
    />
  );
}
