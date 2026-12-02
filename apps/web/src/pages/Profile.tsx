import { nicknameSchema } from '@musicover/shared';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { AccessoryEditor } from '../components/AccessoryEditor.js';
import { Avatar } from '../components/Avatar.js';
import { PhotoCropper } from '../components/PhotoCropper.js';
import { Button, Card, Notice, TextField, Title } from '../components/ui.js';
import { accountApi, useAccount } from '../lib/account.js';
import { api, errorMessage } from '../lib/api.js';
import { useRoom } from './RoomLayout.js';

/** Profil temporaire du joueur dans la ROOM : pseudo, photo facultative (avatar sinon, 02/12/2026), accessoires. */
export function ProfilePage() {
  const { code, session, me, state } = useRoom();
  const [nickname, setNickname] = useState<string | null>(null);
  const [nickError, setNickError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { account } = useAccount();
  const [saveAsDefault, setSaveAsDefault] = useState(false);

  if (!state || !me) return <Notice>Chargement…</Notice>;
  const locked = state.status !== 'LOBBY' && state.status !== 'SELECTION';

  async function onNickname(e: FormEvent) {
    e.preventDefault();
    const parsed = nicknameSchema.safeParse(nickname ?? me!.nickname);
    if (!parsed.success) return setNickError(parsed.error.issues[0]?.message ?? 'Pseudo invalide');
    try {
      await api.updateNickname(code, session, parsed.data);
      setNickname(null);
      setNickError(null);
    } catch (err) {
      setNickError(errorMessage(err));
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <Title subtitle="Ton identité n’existe que dans cette ROOM.">Mon profil</Title>
      {locked && <Notice>La partie est lancée : le profil ne peut plus être modifié.</Notice>}

      <div className="flex justify-center">
        <Avatar nickname={me.nickname} photoUrl={me.photoUrl} composition={me.composition} size={120} />
      </div>

      {!locked && (
        <>
          <Card>
            <form onSubmit={onNickname} className="flex flex-col gap-3">
              <TextField
                label="Pseudo"
                value={nickname ?? me.nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={20}
                error={nickError}
              />
              {nickname !== null && nickname !== me.nickname && (
                <Button type="submit" variant="secondary">
                  Enregistrer le pseudo
                </Button>
              )}
            </form>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-sm font-medium">Photo (facultative)</h2>
            <p className="text-xs text-muted">
              Sans photo, ton avatar s’affiche. Ta photo est visible des autres joueurs de la ROOM uniquement, et supprimée à la fermeture de la ROOM.
            </p>
            <PhotoCropper
              onCropped={async (blob) => {
                setError(null);
                try {
                  await api.uploadPhoto(code, session, blob);
                  if (account && saveAsDefault) await accountApi.setPhoto(blob);
                } catch (err) {
                  setError(errorMessage(err));
                  throw err;
                }
              }}
            />
            {account && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className="size-5" checked={saveAsDefault} onChange={(e) => setSaveAsDefault(e.target.checked)} />
                Enregistrer aussi comme photo par défaut de mon compte
              </label>
            )}
            {error && <Notice tone="error">{error}</Notice>}
          </Card>

          {me.photoUrl && (
            <Card>
              <h2 className="mb-3 text-sm font-medium">Accessoires</h2>
              <AccessoryEditor
                key={me.photoUrl}
                nickname={me.nickname}
                photoUrl={me.photoUrl}
                initial={me.composition}
                onSave={(items) => api.setComposition(code, session, items).then(() => undefined)}
              />
            </Card>
          )}
        </>
      )}

      <Link
        to=".."
        relative="path"
        className="flex min-h-12 items-center justify-center rounded-xl bg-fg text-bg"
      >
        Retour à la ROOM
      </Link>
    </div>
  );
}
