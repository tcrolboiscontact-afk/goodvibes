import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/** QR code généré localement (aucun service tiers). */
export function QrCode({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000', light: '#fff' } })
      .then((s) => {
        if (!cancelled) setSvg(s);
      })
      .catch(() => {
        if (!cancelled) setSvg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!svg) return <div className="aspect-square w-full max-w-56 animate-pulse rounded-xl bg-line" aria-hidden />;
  return (
    <div
      role="img"
      aria-label={label}
      className="aspect-square w-full max-w-56 overflow-hidden rounded-xl bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
      // SVG produit par la bibliothèque qrcode à partir d'une URL que nous construisons.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
