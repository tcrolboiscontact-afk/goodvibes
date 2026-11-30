import { PHOTO_SIZE_PX } from '@musicover/shared';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from './ui.js';

const VIEW = 280;

interface Props {
  onCropped: (blob: Blob) => Promise<void>;
}

/**
 * Prise / import de photo puis recadrage carré.
 * Utilise <input type="file" capture> : fonctionne en HTTP sur iOS et Android (contrairement à getUserMedia).
 */
export function PhotoCropper({ onCropped }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  const scale = natural ? Math.max(VIEW / natural.w, VIEW / natural.h) * zoom : 1;

  function clamp(x: number, y: number) {
    if (!natural) return { x: 0, y: 0 };
    const maxX = Math.max(0, (natural.w * scale - VIEW) / 2);
    const maxY = Math.max(0, (natural.h * scale - VIEW) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  }

  function onFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Ce fichier n’est pas une image.');
    setNatural(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setSrc(URL.createObjectURL(file));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    setOffset(clamp(drag.current.ox + e.clientX - drag.current.x, drag.current.oy + e.clientY - drag.current.y));
  }

  async function onValidate() {
    const img = imgRef.current;
    if (!img || !natural) return;
    setBusy(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = PHOTO_SIZE_PX;
      canvas.height = PHOTO_SIZE_PX;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      const side = VIEW / scale;
      const sx = natural.w / 2 - offset.x / scale - side / 2;
      const sy = natural.h / 2 - offset.y / scale - side / 2;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, PHOTO_SIZE_PX, PHOTO_SIZE_PX);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
      if (!blob) throw new Error('blob');
      await onCropped(blob);
      setSrc(null);
    } catch (err) {
      setError(err instanceof Error && err.message !== 'canvas' && err.message !== 'blob' ? err.message : 'Impossible de préparer la photo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl bg-fg px-3 text-center text-bg">
          Prendre une photo
          <input type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line px-3 text-center">
          Importer
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      </div>

      {src && (
        <div className="flex flex-col items-center gap-3">
          <div
            className="relative touch-none overflow-hidden rounded-2xl bg-line"
            style={{ width: VIEW, height: VIEW }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <img
              ref={imgRef}
              src={src}
              alt="Aperçu à recadrer"
              draggable={false}
              onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              className="absolute top-1/2 left-1/2 max-w-none select-none"
              style={
                natural
                  ? {
                      width: natural.w * scale,
                      height: natural.h * scale,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    }
                  : { opacity: 0 }
              }
            />
            <div className="pointer-events-none absolute inset-0 rounded-full ring-[999px] ring-black/40" />
          </div>
          <label className="flex w-full items-center gap-3 text-sm">
            Zoom
            <input
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              onChange={(e) => {
                setZoom(Number(e.target.value));
                setOffset((o) => clamp(o.x, o.y));
              }}
              className="flex-1"
            />
          </label>
          <p className="text-xs text-muted">Fais glisser la photo pour la cadrer.</p>
          <Button onClick={onValidate} busy={busy} disabled={!natural}>
            Utiliser cette photo
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
