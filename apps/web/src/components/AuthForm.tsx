import { PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH, passwordSchema, registerBodySchema, usernameSchema } from '@musicover/shared';
import { useState, type FormEvent } from 'react';
import { accountApi } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { GoogleSignIn } from './GoogleSignIn.js';
import { Button, Notice, Tabs, TextField } from './ui.js';

export type AuthMode = 'connexion' | 'inscription';

const MODES = [
  { id: 'connexion', label: 'Se connecter' },
  { id: 'inscription', label: 'Créer un compte' },
] as const;

/**
 * Connexion ou création de compte sans Google (identifiant + mot de passe, demande de Tim,
 * 02/12/2026), avec le bouton Google en plus quand il est activé. Le serveur revérifie tout.
 */
export function AuthForm({
  googleEnabled,
  room,
  initialMode = 'connexion',
  onSuccess,
}: {
  googleEnabled: boolean;
  /** Invitation /r/CODE : Google ramène dans la ROOM. */
  room?: string;
  initialMode?: AuthMode;
  onSuccess: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string; confirm?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const signup = mode === 'inscription';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (signup) {
      const u = usernameSchema.safeParse(username);
      if (!u.success) next.username = u.error.issues[0]?.message;
      const p = passwordSchema.safeParse(password);
      if (!p.success) next.password = p.error.issues[0]?.message;
      else if (u.success && !registerBodySchema.safeParse({ username: u.data, password }).success) {
        next.password = 'Le mot de passe ne doit pas être ton identifiant.';
      }
      if (!next.password && confirm !== password) next.confirm = 'Les deux mots de passe ne sont pas identiques.';
    } else {
      if (!username.trim()) next.username = 'Identifiant requis';
      if (!password) next.password = 'Mot de passe requis';
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await (signup ? accountApi.register(username.trim(), password) : accountApi.login(username.trim(), password));
      onSuccess();
    } catch (err) {
      setErrors({ form: errorMessage(err) });
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        tabs={MODES}
        active={mode}
        onChange={(m) => {
          setMode(m);
          setErrors({});
        }}
        label="Connexion ou création de compte"
      />
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {errors.form && <Notice tone="error">{errors.form}</Notice>}
        <TextField
          label="Identifiant"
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
          autoComplete={signup ? 'new-password' : 'current-password'}
          error={errors.password}
        />
        {signup && (
          <TextField
            label="Confirme le mot de passe"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            maxLength={PASSWORD_MAX_LENGTH}
            autoComplete="new-password"
            error={errors.confirm}
          />
        )}
        {signup && (
          <p className="text-xs text-muted">
            8 caractères minimum. Garde-le bien : sans e-mail, il ne peut pas être récupéré. Lie un compte Google ensuite
            pour avoir une seconde porte d’entrée.
          </p>
        )}
        <Button type="submit" busy={busy}>
          {signup ? 'Créer mon compte' : 'Se connecter'}
        </Button>
      </form>
      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" />
            ou
            <span className="h-px flex-1 bg-line" />
          </div>
          <GoogleSignIn room={room} />
        </>
      )}
    </div>
  );
}
