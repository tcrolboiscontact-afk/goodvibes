import { COSMETICS, MAX_COMPOSITION_ITEMS, cosmeticGlyph, type CompositionItem, type Cosmetic } from '@musicover/shared';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { haptic } from '../lib/motion.js';
import { Avatar } from './Avatar.js';
import { Button } from './ui.js';

interface Props {
  nickname: string;
  photoUrl: string | null;
  initial: CompositionItem[];
  onSave: (items: CompositionItem[]) => Promise<void>;
}

const CATEGORIES: Array<{ key: Cosmetic['category']; label: string }> = [
  { key: 'chapeaux', label: 'Chapeaux' },
  { key: 'lunettes', label: 'Lunettes' },
  { key: 'visage', label: 'Visage' },
  { key: 'déco', label: 'Déco' },
  { key: 'fête', label: 'Fête' },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Gesture {
  index: number;
  start: CompositionItem;
  pointers: Map<number, { x: number; y: number }>;
  /** Positions au début du geste (pour calculer déplacement, écart et angle). */
  origin: Map<number, { x: number; y: number }>;
}

/**
 * Accessoires au doigt : glisser pour déplacer, pincer pour agrandir, tourner à deux doigts.
 * Pointer Events + touch-action: none : la page ne défile ni ne zoome pendant les gestes.
 */
export function AccessoryEditor({ nickname, photoUrl, initial, onSave }: Props) {
  const [items, setItems] = useState<CompositionItem[]>(initial);
  const [history, setHistory] = useState<CompositionItem[][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<Cosmetic['category']>('chapeaux');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [view, setView] = useState(300);
  const areaRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);

  // Aperçu à la largeur réelle de son conteneur (carte, page de ROOM…), 340 px au plus :
  // jamais plus large que l'écran du téléphone.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setView(Math.min(340, Math.floor(w)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function commit(next: CompositionItem[]) {
    setHistory((h) => [...h.slice(-20), items]);
    setItems(next);
    setSaved(false);
  }

  function add(key: string) {
    if (items.length >= MAX_COMPOSITION_ITEMS) return;
    haptic(8);
    commit([...items, { key, x: 0.5, y: 0.3, scale: 1, rotation: 0 }]);
    setSelected(items.length);
  }

  function remove(i: number) {
    commit(items.filter((_, j) => j !== i));
    setSelected(null);
  }

  function bringToFront(i: number) {
    const it = items[i];
    if (!it) return;
    commit([...items.filter((_, j) => j !== i), it]);
    setSelected(items.length - 1);
  }

  function undo() {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setItems(prev);
    setSelected(null);
    setSaved(false);
  }

  /** Capture du pointeur sur la zone (ignore les pointeurs que le navigateur refuse de capturer). */
  function capture(pointerId: number) {
    try {
      areaRef.current?.setPointerCapture(pointerId);
    } catch {
      /* pointeur déjà relâché */
    }
  }

  function onItemPointerDown(e: PointerEvent<HTMLElement>, index: number) {
    e.stopPropagation();
    capture(e.pointerId);
    const g = gesture.current;
    if (g && g.index === index) {
      // Deuxième doigt sur le même accessoire : on repart de l'état courant.
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      g.origin = new Map(g.pointers);
      g.start = items[index]!;
      return;
    }
    setHistory((h) => [...h.slice(-20), items]);
    setSelected(index);
    gesture.current = {
      index,
      start: items[index]!,
      pointers: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
      origin: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
    };
  }

  function onAreaPointerDown(e: PointerEvent<HTMLDivElement>) {
    // Deuxième doigt posé à côté de l'accessoire en cours : pincement / rotation.
    const g = gesture.current;
    if (g && g.pointers.size === 1) {
      capture(e.pointerId);
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      g.origin = new Map(g.pointers);
      g.start = items[g.index]!;
    } else if (!g) {
      setSelected(null);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || !g.pointers.has(e.pointerId)) return;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ids = [...g.pointers.keys()];
    const next = { ...g.start };
    if (ids.length === 1) {
      const p = g.pointers.get(ids[0]!)!;
      const o = g.origin.get(ids[0]!)!;
      next.x = clamp(g.start.x + (p.x - o.x) / view, 0, 1);
      next.y = clamp(g.start.y + (p.y - o.y) / view, 0, 1);
    } else {
      const [a, b] = ids.slice(0, 2).map((id) => g.pointers.get(id)!);
      const [oa, ob] = ids.slice(0, 2).map((id) => g.origin.get(id)!);
      const dist = Math.hypot(b!.x - a!.x, b!.y - a!.y);
      const odist = Math.hypot(ob!.x - oa!.x, ob!.y - oa!.y) || 1;
      const angle = Math.atan2(b!.y - a!.y, b!.x - a!.x);
      const oangle = Math.atan2(ob!.y - oa!.y, ob!.x - oa!.x);
      next.scale = clamp(g.start.scale * (dist / odist), 0.3, 3);
      let rot = g.start.rotation + ((angle - oangle) * 180) / Math.PI;
      rot = ((rot + 540) % 360) - 180;
      next.rotation = clamp(rot, -180, 180);
      // Le centre suit le milieu des deux doigts.
      const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
      const omid = { x: (oa!.x + ob!.x) / 2, y: (oa!.y + ob!.y) / 2 };
      next.x = clamp(g.start.x + (mid.x - omid.x) / view, 0, 1);
      next.y = clamp(g.start.y + (mid.y - omid.y) / view, 0, 1);
    }
    setItems((list) => list.map((it, j) => (j === g.index ? next : it)));
    setSaved(false);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size === 0) gesture.current = null;
    else {
      g.origin = new Map(g.pointers);
      g.start = items[g.index]!;
    }
  }

  async function save() {
    setBusy(true);
    try {
      await onSave(items);
      setSaved(true);
      haptic([10, 30, 10]);
    } finally {
      setBusy(false);
    }
  }

  const current = selected !== null ? items[selected] : undefined;

  return (
    <div ref={rootRef} className="flex min-w-0 flex-col gap-4">
      <div
        ref={areaRef}
        className="relative mx-auto touch-none select-none"
        style={{ width: view, height: view }}
        onPointerDown={onAreaPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <Avatar nickname={nickname} photoUrl={photoUrl} size={view} />
        {items.map((it, i) => {
          const size = view * 0.32 * it.scale;
          return (
            <button
              key={i}
              type="button"
              aria-label={`Accessoire ${i + 1} : toucher pour sélectionner, glisser pour déplacer`}
              onPointerDown={(e) => onItemPointerDown(e, i)}
              className={`absolute flex items-center justify-center leading-none ${
                selected === i ? 'rounded-lg outline-2 outline-offset-4 outline-dashed outline-accent' : ''
              }`}
              style={{
                left: `${it.x * 100}%`,
                top: `${it.y * 100}%`,
                width: size,
                height: size,
                fontSize: size,
                transform: `translate(-50%, -50%) rotate(${it.rotation}deg)`,
              }}
            >
              {cosmeticGlyph(it.key)}
            </button>
          );
        })}
      </div>

      <p className="text-center text-xs text-muted">
        Un doigt : déplacer · Deux doigts : agrandir et tourner
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="min-h-11 rounded-lg border border-line px-3 text-sm disabled:opacity-40" disabled={!history.length} onClick={undo}>
          ↶ Annuler
        </button>
        <button
          type="button"
          className="min-h-11 rounded-lg border border-line px-3 text-sm disabled:opacity-40"
          disabled={selected === null}
          onClick={() => selected !== null && bringToFront(selected)}
        >
          Mettre devant
        </button>
        <button
          type="button"
          className="min-h-11 rounded-lg border border-danger/50 px-3 text-sm text-danger disabled:opacity-40"
          disabled={selected === null}
          onClick={() => selected !== null && remove(selected)}
        >
          Supprimer
        </button>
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
              onChange={(e) => setItems((l) => l.map((x, j) => (j === selected ? { ...x, scale: Number(e.target.value) } : x)))}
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
              onChange={(e) => setItems((l) => l.map((x, j) => (j === selected ? { ...x, rotation: Number(e.target.value) } : x)))}
              className="flex-1"
            />
          </label>
        </div>
      )}

      <div>
        <div className="mb-2 flex flex-wrap gap-1" role="tablist" aria-label="Catégories d’accessoires">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={tab === c.key}
              onClick={() => setTab(c.key)}
              className={`min-h-10 shrink-0 rounded-full px-3 text-sm ${tab === c.key ? 'bg-fg text-bg' : 'border border-line'}`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2" role="tabpanel">
          {COSMETICS.filter((c) => c.category === tab).map((c) => (
            <button
              key={c.key}
              type="button"
              title={c.label}
              aria-label={`Ajouter : ${c.label}`}
              disabled={items.length >= MAX_COMPOSITION_ITEMS}
              onClick={() => add(c.key)}
              className="flex aspect-square items-center justify-center rounded-xl border border-line text-3xl active:scale-95 disabled:opacity-40"
            >
              {cosmeticGlyph(c.key)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {items.length}/{MAX_COMPOSITION_ITEMS} accessoires
        </p>
      </div>

      <Button onClick={save} busy={busy} variant="secondary">
        {saved ? 'Accessoires enregistrés' : 'Enregistrer les accessoires'}
      </Button>
    </div>
  );
}
