import { COSMETICS, MAX_COMPOSITION_ITEMS, cosmeticGlyph, type CompositionItem } from '@musicover/shared';
import { useRef, useState, type PointerEvent } from 'react';
import { Avatar } from './Avatar.js';
import { Button } from './ui.js';

const VIEW = 260;

interface Props {
  nickname: string;
  photoUrl: string | null;
  initial: CompositionItem[];
  onSave: (items: CompositionItem[]) => Promise<void>;
}

/** Ajout, déplacement, taille et rotation des accessoires sur la photo. */
export function AccessoryEditor({ nickname, photoUrl, initial, onSave }: Props) {
  const [items, setItems] = useState<CompositionItem[]>(initial);
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);

  const update = (i: number, patch: Partial<CompositionItem>) => {
    setSaved(false);
    setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  };

  function add(key: string) {
    if (items.length >= MAX_COMPOSITION_ITEMS) return;
    setSaved(false);
    setItems((list) => [...list, { key, x: 0.5, y: 0.35, scale: 1, rotation: 0 }]);
    setSelected(items.length);
  }

  function remove(i: number) {
    setSaved(false);
    setItems((list) => list.filter((_, j) => j !== i));
    setSelected(null);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const i = dragging.current;
    const rect = areaRef.current?.getBoundingClientRect();
    if (i === null || !rect) return;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    update(i, { x: clamp((e.clientX - rect.left) / rect.width), y: clamp((e.clientY - rect.top) / rect.height) });
  }

  async function save() {
    setBusy(true);
    try {
      await onSave(items);
      setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  const current = selected !== null ? items[selected] : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={areaRef}
        className="relative mx-auto touch-none"
        style={{ width: VIEW, height: VIEW }}
        onPointerMove={onPointerMove}
        onPointerUp={() => (dragging.current = null)}
        onPointerCancel={() => (dragging.current = null)}
      >
        <Avatar nickname={nickname} photoUrl={photoUrl} size={VIEW} />
        {items.map((it, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Accessoire ${i + 1}, sélectionner pour modifier`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragging.current = i;
              setSelected(i);
            }}
            className={`absolute leading-none select-none ${selected === i ? 'outline-2 outline-dashed outline-accent' : ''}`}
            style={{
              left: `${it.x * 100}%`,
              top: `${it.y * 100}%`,
              fontSize: VIEW * 0.32 * it.scale,
              transform: `translate(-50%, -50%) rotate(${it.rotation}deg)`,
            }}
          >
            {cosmeticGlyph(it.key)}
          </button>
        ))}
      </div>

      {current && selected !== null && (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
          <label className="flex items-center gap-3 text-sm">
            Taille
            <input
              type="range"
              min={0.3}
              max={3}
              step={0.05}
              value={current.scale}
              onChange={(e) => update(selected, { scale: Number(e.target.value) })}
              className="flex-1"
            />
          </label>
          <label className="flex items-center gap-3 text-sm">
            Rotation
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={current.rotation}
              onChange={(e) => update(selected, { rotation: Number(e.target.value) })}
              className="flex-1"
            />
          </label>
          <button type="button" onClick={() => remove(selected)} className="min-h-11 text-sm text-danger underline">
            Retirer cet accessoire
          </button>
        </div>
      )}

      <div>
        <p className="mb-2 text-sm text-muted">
          Touche un accessoire pour l’ajouter ({items.length}/{MAX_COMPOSITION_ITEMS}), puis fais-le glisser.
        </p>
        <div className="grid grid-cols-6 gap-1">
          {COSMETICS.map((c) => (
            <button
              key={c.key}
              type="button"
              title={c.label}
              aria-label={`Ajouter : ${c.label}`}
              disabled={items.length >= MAX_COMPOSITION_ITEMS}
              onClick={() => add(c.key)}
              className="flex aspect-square items-center justify-center rounded-lg text-2xl hover:bg-surface disabled:opacity-40"
            >
              {cosmeticGlyph(c.key)}
            </button>
          ))}
        </div>
      </div>

      <Button onClick={save} busy={busy} variant="secondary">
        {saved ? 'Accessoires enregistrés' : 'Enregistrer les accessoires'}
      </Button>
    </div>
  );
}
