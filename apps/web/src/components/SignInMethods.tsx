import { PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH, addPasswordBodySchema, passwordSchema, usernameSchema } from '@musicover/shared';
import { useState, type FormEvent } from 'react';
import { accountApi, type Account } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { Button, Card, Notice, TextField } from './ui.js';

/**
 * Mon compte > Compte : moyens de connexion (demande de Tim, 02/12/2026).
 * Lier Google à un compte sans Google, ajouter un mot de passe à un compte Google, changer le
 * mot de passe, délier Google (seulement si un mot de passe existe).
 */
export function SignInMethods({
  account,
  googleEnabled,
  onChanged,
}: {
  account: Account;
  googleEnabled: boolean;
  onChanged: () => Promise<void> | void;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function unlink() {
    if (!window.confirm('Délier ton compte Google ? Tu te connecteras ensuite avec ton identifiant et ton mot de passe.')) return;
    setError(null);
    try {
      await accountApi.unlinkGoogle();
      setNotice('Compte Google délié.');
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card className="flex flex-col gap-4 text-sm">
      <h2 className="font-medium">Connexion</h2>
      {notice && <Notice>{notice}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-col gap-2">
        <p className="font-medium">Identifiant et mot de passe</p>
        {account.hasPassword ? (
          <p className="text-muted">
            Identifiant : <span className="font-mono text-fg">{account.username}</span>
          </p>
        ) : (
          <p className="text-muted">Pas encore de mot de passe. Ajoute-en un pour te connecter aussi sans Google.</p>
        )}
        {account.hasPassword ? (
          <ChangePassword onDone={() => setNotice('Mot de passe changé. Tes autres appareils ont été déconnectés.')} />
        ) : (
          <AddPassword
            onDone={async () => {
              setNotice('Mot de passe ajouté.');
              await onChanged();
            }}
          />
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <p className="font-medium">Google</p>
        {account.googleLinked ? (
          <>
            <p className="text-muted">Lié{account.email ? ` (${account.email})` : ''}.</p>
            {account.hasPassword && (
              <Button variant="secondary" onClick={() => void unlink()}>
                Délier Google
              </Button>
            )}
          </>
        ) : googleEnabled ? (
          <>
            <p className="text-muted">Lie ton compte Google pour te connecter en un geste, et ne jamais perdre l’accès.</p>
            <a
              href="/api/auth/google?lier=1"
              className="flex min-h-12 items-center justify-center rounded-xl border border-line px-4 text-center font-medium hover:bg-bg"
            >
              Lier mon compte Google
            </a>
          </>
        ) : (
          <p className="text-muted">La connexion Google n’est pas encore activée sur ce serveur.</p>
        )}
      </div>
    </Card>
  );
}

function AddPassword({ onDone }: { onDone: () => Promise<void> }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    const u = usernameSchema.safeParse(username);
    if (!u.success) next.username = u.error.issues[0]?.message;
    const p = passwordSchema.safeParse(password);
    if (!p.success) next.password = p.error.issues[0]?.message;
    else if (u.success && !addPasswordBodySchema.safeParse({ username: u.data, password }).success) {
      next.password = 'Le mot de passe ne doit pas être ton identifiant.';
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await accountApi.addPassword(username.trim(), password);
      await onDone();
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <TextField
        label="Choisis un identifiant"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        maxLength={USERNAME_MAX_LENGTH}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        error={errors.username}
      />
      <TextField
        label="Mot de passe"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
        error={errors.password}
      />
      <Button type="submit" variant="secondary" busy={busy}>
        Ajouter un mot de passe
      </Button>
    </form>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Changer de mot de passe
      </Button>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!current) errs.current = 'Mot de passe actuel requis';
    const p = passwordSchema.safeParse(next);
    if (!p.success) errs.next = p.error.issues[0]?.message;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await accountApi.changePassword(current, next);
      setOpen(false);
      setCurrent('');
      setNext('');
      onDone();
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <TextField
        label="Mot de passe actuel"
        type="password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="current-password"
        error={errors.current}
      />
      <TextField
        label="Nouveau mot de passe"
        type="password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
        error={errors.next}
      />
      <Button type="submit" variant="secondary" busy={busy}>
        Enregistrer le nouveau mot de passe
      </Button>
    </form>
  );
}
