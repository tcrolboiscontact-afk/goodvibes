import { EMOTES, SHOP_EMOTES, emoteGlyph } from '@musicover/shared';
import { useEffect, useRef, useState } from 'react';
import type { EmotesApi } from '../../lib/emotes.js';
import { haptic } from '../../lib/motion.js';
import { shopApi } from '../../lib/shop.js';
import { EmoteArt } from '../cosmetics/EmoteArt.js';

interface Props {
  emotes: EmotesApi;
  /** Le MDJ voit en plus l'interrupteur « couper pour tous ». */
  isHost: boolean;
  /** Peut envoyer (joueur actif) ; sinon seuls les réglages sont proposés. */
  canSend: boolean;
}

/** Bouton « Réagir » (pouce droit, bas d'écran) et son plateau d'emotes. Mobile d'abord. */
export function EmotePicker({ emotes, isHost, canSend }: Props) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** Emotes de boutique du compte connecté, lues à la première ouverture (aucune pour un invité). */
  const [extra, setExtra] = useState<string[] | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { enabled, hidden, setHidden, send, toggle, cooldownUntil } = emotes;
  const coolingDown = cooldownUntil > now;

  // Rafraîchit l'état « en attente » pendant le délai.
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    setNow(Date.now());
    const t = setTimeout(() => setNow(Date.now()), cooldownUntil - Date.now());
    return () => clearTimeout(t);
  }, [cooldownUntil]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open || extra !== null) return;
    setExtra([]);
    shopApi.state().then(
      (st) => setExtra(SHOP_EMOTES.filter((m) => st.owned.includes(`emote:${m.key}`)).map((m) => m.key)),
      () => setExtra([]),
    );
  }, [open, extra]);

  async function pick(key: string) {
    haptic(8);
    const res = await send(key);
    setMessage(res.ok ? null : res.message);
  }

  async function switchAll(on: boolean) {
    const res = await toggle(on);
    setMessage(res.ok ? null : res.message);
  }

  if (!enabled && !isHost) {
    return (
      <p className="fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 rounded-full bg-black/50 px-3 py-2 text-xs text-white/80 backdrop-blur">
        Emotes coupées par le MDJ
      </p>
    );
  }

  return (
    <div className="fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex flex-col items-end gap-2">
      {open && (
        <div
          id="emote-tray"
          role="group"
          aria-label="Emotes"
          className="mc-pop w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-bg/95 p-3 shadow-2xl backdrop-blur"
        >
          {enabled && canSend && (
            <div className="grid grid-cols-4 gap-2">
              {EMOTES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => void pick(m.key)}
                  disabled={coolingDown}
                  aria-label={m.label}
                  title={m.label}
                  className="flex aspect-square min-h-12 items-center justify-center rounded-xl bg-surface text-2xl transition active:scale-90 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {emoteGlyph(m.key)}
                </button>
              ))}
              {extra?.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => void pick(key)}
                  disabled={coolingDown}
                  aria-label={SHOP_EMOTES.find((m) => m.key === key)?.label ?? key}
                  title={SHOP_EMOTES.find((m) => m.key === key)?.label}
                  className="flex aspect-square min-h-12 items-center justify-center rounded-xl bg-accent/15 transition active:scale-90 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <EmoteArt emoteKey={key} size={24} />
                </button>
              ))}
            </div>
          )}
          {!enabled && <p className="text-sm text-muted">Les emotes sont coupées pour tout le monde.</p>}
          <p role="status" aria-live="polite" className="mt-2 min-h-4 text-xs text-muted">
            {coolingDown ? 'Doucement ! Recharge en cours…' : message}
          </p>
          <div className="mt-1 flex flex-col gap-1 border-t border-line pt-2 text-sm">
            <label className="flex min-h-11 items-center justify-between gap-3">
              Masquer sur cet appareil
              <input type="checkbox" className="size-5 accent-accent" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            </label>
            {isHost && (
              <label className="flex min-h-11 items-center justify-between gap-3">
                Emotes activées pour tous
                <input type="checkbox" className="size-5 accent-accent" checked={enabled} onChange={(e) => void switchAll(e.target.checked)} />
              </label>
            )}
          </div>
        </div>
      )}
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="emote-tray"
        aria-label={open ? 'Fermer les emotes' : 'Réagir avec une emote'}
        className={`flex size-14 items-center justify-center rounded-full border border-line bg-surface text-2xl shadow-xl transition active:scale-95 ${
          enabled ? '' : 'opacity-60'
        }`}
      >
        {open ? <span aria-hidden className="text-lg">✕</span> : <span aria-hidden>{emoteGlyph('laugh')}</span>}
      </button>
    </div>
  );
}
