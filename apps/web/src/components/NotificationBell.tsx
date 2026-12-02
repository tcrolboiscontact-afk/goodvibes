import { useEffect, useRef, useState } from 'react';
import { currentPrefs, pushSupport } from '../lib/push.js';
import { NotificationsCard } from './NotificationsCard.js';
import { BellIcon } from './game/icons.js';

/**
 * Cloche de l'en-tête (demande de Tim, 02/12/2026) : activer ou couper les notifications de cet
 * appareil sans passer par Mon compte, pratique sur ordinateur. Pastille verte : activées ici.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void pushSupport()
      .then(async ({ support }) => setOn(support === 'ok' && !!(await currentPrefs().catch(() => null))))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={on ? 'Notifications activées' : 'Notifications désactivées'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-9 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-fg"
      >
        <BellIcon className="size-5" />
        <span aria-hidden className={`absolute top-1.5 right-1.5 size-2 rounded-full ${on ? 'bg-success' : 'bg-line'}`} />
      </button>
      {open && (
        <div className="fixed inset-x-4 top-16 z-50 rounded-2xl border border-line bg-bg p-4 text-left shadow-2xl sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-80">
          <p className="mb-2 font-semibold">Notifications sur cet appareil</p>
          <NotificationsCard inPopover onChange={setOn} />
        </div>
      )}
    </div>
  );
}
