import { useEffect, useState } from 'react';
import { currentPrefs, disablePush, enablePush, pushSupport, type PushPrefs, type PushSupport } from '../lib/push.js';
import { BellIcon } from './game/icons.js';
import { Button, Card, Notice } from './ui.js';

const DEFAULT_PREFS: PushPrefs = { onlineReady: true, friendInvites: true };

/**
 * Activer / désactiver les notifications sur cet appareil (demande de Tim, 02/12/2026) : dans
 * Mon compte, et depuis la cloche de l'en-tête (ordinateur comme téléphone).
 */
export function NotificationsCard({ inPopover = false, onChange }: { inPopover?: boolean; onChange?: (on: boolean) => void } = {}) {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void pushSupport().then(async ({ support: s, publicKey }) => {
      setSupport(s);
      setKey(publicKey);
      if (s === 'ok') setPrefs(await currentPrefs().catch(() => null));
    });
  }, []);

  async function run(action: () => Promise<PushPrefs | null>) {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setPrefs(next);
      onChange?.(!!next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’activer les notifications.');
    } finally {
      setBusy(false);
    }
  }

  if (support === null) return inPopover ? <p className="text-sm text-muted">Chargement…</p> : null;
  if (support === 'disabled' && !inPopover) return null;
  const Wrapper = inPopover ? 'div' : Card;
  return (
    <Wrapper className="flex flex-col gap-3 text-sm">
      {!inPopover && (
        <h2 className="flex items-center gap-2 font-medium">
          <BellIcon className="size-5" /> Notifications
        </h2>
      )}
      {support === 'disabled' ? (
        <p className="text-muted">Les notifications ne sont pas encore activées sur le serveur du jeu.</p>
      ) : support === 'ios-install' ? (
        <p className="text-muted">Sur iPhone, ajoute d’abord Goodvibes à l’écran d’accueil, puis ouvre l’appli pour activer les notifications.</p>
      ) : support === 'unsupported' ? (
        <p className="text-muted">Ce navigateur ne gère pas les notifications.</p>
      ) : typeof Notification !== 'undefined' && Notification.permission === 'denied' && !prefs ? (
        <p className="text-muted">
          Les notifications sont bloquées pour ce site. Clique sur le cadenas à gauche de l’adresse, autorise les notifications, puis
          recharge la page.
        </p>
      ) : !prefs ? (
        <>
          <p className="text-muted">Sois prévenu quand ta partie en ligne est de nouveau disponible et quand un ami t’invite à jouer.</p>
          <Button type="button" busy={busy} onClick={() => run(() => enablePush(key!, DEFAULT_PREFS))} className="sm:w-auto sm:self-start sm:px-6">
            Activer sur cet appareil
          </Button>
        </>
      ) : (
        <>
          <Toggle
            label="Partie en ligne disponible"
            checked={prefs.onlineReady}
            disabled={busy}
            onChange={(v) => run(() => enablePush(key!, { ...prefs, onlineReady: v }))}
          />
          <Toggle
            label="Invitations de mes amis"
            checked={prefs.friendInvites}
            disabled={busy}
            onChange={(v) => run(() => enablePush(key!, { ...prefs, friendInvites: v }))}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => (await disablePush(), null))}
            className="self-start text-muted underline"
          >
            Désactiver sur cet appareil
          </button>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Wrapper>
  );
}

function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--color-accent)]" />
    </label>
  );
}
