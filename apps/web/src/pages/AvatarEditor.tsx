import {
  AVATAR_LAYERS,
  AVATAR_LAYER_LABEL,
  CLOTH_COLORS,
  HAIR_COLORS,
  TINT_LAYERS,
  cleanTints,
  findAvatarItem,
  OPTIONAL_LAYERS,
  RARITY_LABEL,
  avatarItemsOf,
  avatarKeys,
  formatAmount,
  priceOf,
  type AvatarConfig,
  type AvatarCosmetic,
  type AvatarLayer,
  type TintLayer,
  type AvatarState,
  type PictureMode,
} from '@musicover/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AvatarPieceThumb, AvatarView } from '../components/avatar/AvatarView.js';
import { Amount } from '../components/cosmetics/Currency.js';
import { SiteHeader } from '../components/SiteHeader.js';
import { Notice, Screen } from '../components/ui.js';
import { call, useAccount } from '../lib/account.js';
import { errorMessage } from '../lib/api.js';
import { haptic } from '../lib/motion.js';
import { shopApi, useShop } from '../lib/shop.js';

const avatarApi = {
  get: () => call<AvatarState>('GET', '/api/account/avatar'),
  save: (body: { avatar?: AvatarConfig; picture?: PictureMode }) => call<AvatarState>('PUT', '/api/account/avatar', JSON.stringify(body), 'application/json'),
};

const RARITY_RING = {
  common: 'border-line',
  rare: 'border-cyan-500/60',
  epic: 'border-violet-500/70',
  legendary: 'border-amber-400/80',
  mythic: 'border-fuchsia-400',
} as const;

/**
 * Éditeur d'avatar (demande de Tim, 02/12/2026 ; pièces illustrées le 03/12/2026) : un personnage
 * en couches (peau, coiffure, haut, bas, chaussures, chapeau, oreilles, cou, visage). Aperçu
 * immédiat (couches empilées dans la page), enregistré d'un geste. Le joueur choisit aussi ce que les autres voient : sa photo ou son avatar.
 */
export function AvatarEditorPage() {
  const { account, googleEnabled, loading, refresh } = useAccount();
  const shop = useShop(!!account);
  const [state, setState] = useState<AvatarState | null>(null);
  const [draft, setDraft] = useState<AvatarConfig | null>(null);
  const [layer, setLayer] = useState<AvatarLayer>('hair');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!account) return;
    avatarApi.get().then(
      (s) => {
        setState(s);
        setDraft(s.avatar);
      },
      (err: unknown) => setMessage({ tone: 'error', text: errorMessage(err) }),
    );
  }, [account]);

  if (!loading && !account) {
    return (
      <Screen width="wide">
        <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
        <Notice>
          Connecte-toi pour créer ton avatar.{' '}
          <Link to="/connexion" className="underline">
            Se connecter
          </Link>
        </Notice>
      </Screen>
    );
  }

  const owned = new Set(shop.state?.owned ?? []);
  const dirty = !!state && !!draft && JSON.stringify(state.avatar) !== JSON.stringify(draft);

  async function save(body: { avatar?: AvatarConfig; picture?: PictureMode }) {
    setBusy(true);
    setMessage(null);
    try {
      const s = await avatarApi.save(body);
      setState(s);
      setDraft(s.avatar);
      haptic(10);
      setMessage({ tone: 'info', text: body.picture ? (body.picture === 'avatar' ? 'Les autres voient maintenant ton avatar.' : 'Les autres voient ta photo.') : 'Avatar enregistré.' });
      await refresh();
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function buy(it: AvatarCosmetic) {
    if (!shop.state || !draft) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await shopApi.purchase('avatar', it.key);
      shop.setState({ ...shop.state, wallet: res.wallet, owned: res.owned });
      haptic([12, 40, 12]);
      setDraft({ ...draft, [it.layer]: it.key });
      setMessage({ tone: 'info', text: `${it.label} est à toi. Pense à enregistrer.` });
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen width="wide">
      <SiteHeader account={account} googleEnabled={googleEnabled} loading={loading} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <Link to="/compte" className="underline">
          Mon compte
        </Link>
        <Link to="/salle" className="underline">
          Ma salle
        </Link>
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Mon avatar</h1>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {(!state || !draft) && !message && <Notice>Chargement…</Notice>}
      {state && draft && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div className="flex flex-col items-center gap-4 lg:sticky lg:top-4">
            <div className="relative flex w-full justify-center rounded-3xl bg-surface p-4">
              <AvatarView config={draft} crop="full" animated label="Ton avatar en pied" className="h-64 lg:h-96" />
              <AvatarView config={draft} crop="head" label="Ton avatar en pastille" className="absolute right-3 bottom-3 size-14 rounded-full bg-[#2b2440] lg:size-16" />
            </div>
            <button
              type="button"
              disabled={!dirty || busy}
              onClick={() => void save({ avatar: draft })}
              className="min-h-12 w-full rounded-xl bg-fg px-4 font-semibold text-bg disabled:opacity-40"
            >
              {dirty ? 'Enregistrer mon avatar' : 'Avatar enregistré'}
            </button>
            <fieldset className="flex w-full flex-col gap-2 rounded-2xl border border-line p-3 text-sm">
              <legend className="px-1 font-medium">Ce que les autres voient</legend>
              {(['photo', 'avatar'] as const).map((mode) => (
                <label key={mode} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="picture"
                    checked={state.picture === mode}
                    disabled={busy}
                    onChange={() => void save({ picture: mode })}
                  />
                  {mode === 'photo' ? 'Ma photo' : 'Mon avatar'}
                  {mode === 'photo' && !state.hasPhoto && <span className="text-xs text-muted">(pas de photo : ton avatar la remplace)</span>}
                </label>
              ))}
              <p className="text-xs text-muted">En partie en ligne, entre amis, dans la salle d’attente et sur le podium.</p>
            </fieldset>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1" role="tablist" aria-label="Couches de l’avatar">
              {AVATAR_LAYERS.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={layer === l}
                  onClick={() => setLayer(l)}
                  className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium ${layer === l ? 'bg-fg text-bg' : 'border border-line text-muted hover:text-fg'}`}
                >
                  {AVATAR_LAYER_LABEL[l]}
                </button>
              ))}
            </div>

            {layer === 'hair' && (
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Couleur des cheveux">
                {HAIR_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={draft.hairColor === i}
                    aria-label={`Couleur ${i + 1}`}
                    onClick={() => setDraft({ ...draft, hairColor: i })}
                    className={`size-9 rounded-full border-2 ${draft.hairColor === i ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            )}

            {(TINT_LAYERS as readonly string[]).includes(layer) && findAvatarItem(draft[layer])?.zone && (
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Couleur de la pièce">
                <button
                  type="button"
                  role="radio"
                  aria-checked={draft.tints?.[layer as TintLayer] === undefined}
                  aria-label="Couleur d’origine"
                  title="Couleur d’origine"
                  onClick={() => setDraft(cleanTints({ ...draft, tints: { ...draft.tints, [layer]: undefined } }))}
                  className={`size-9 rounded-full border-2 text-[10px] font-semibold ${draft.tints?.[layer as TintLayer] === undefined ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
                  style={{ background: findAvatarItem(draft[layer])?.zone }}
                >
                  <span className="sr-only">Origine</span>
                </button>
                {CLOTH_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={draft.tints?.[layer as TintLayer] === i}
                    aria-label={`Couleur ${i + 1}`}
                    onClick={() => setDraft({ ...draft, tints: { ...draft.tints, [layer]: i } })}
                    className={`size-9 rounded-full border-2 ${draft.tints?.[layer as TintLayer] === i ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            )}

            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-5">
              {OPTIONAL_LAYERS.includes(layer) && (
                <li>
                  <button
                    type="button"
                    onClick={() => setDraft(cleanTints({ ...draft, [layer]: null }))}
                    aria-pressed={draft[layer] === null}
                    className={`flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 text-sm text-muted ${draft[layer] === null ? 'border-accent' : 'border-line'}`}
                  >
                    Aucun
                  </button>
                </li>
              )}
              {avatarItemsOf(layer)
                .filter((it) => !it.hidden || owned.has(`avatar:${it.key}`))
                .map((it) => {
                  const mine = owned.has(`avatar:${it.key}`);
                  const price = priceOf(it);
                  const selected = draft[layer] === it.key;
                  const missing = price && shop.state ? Math.max(0, price.amount - shop.state.wallet[price.currency]) : 0;
                  return (
                    <li key={it.key}>
                      <div className={`flex h-full flex-col items-center gap-1 rounded-xl border-2 p-2 ${selected ? 'border-accent ring-2 ring-accent' : RARITY_RING[it.rarity]}`}>
                        <button
                          type="button"
                          onClick={() => setDraft(cleanTints({ ...draft, [layer]: it.key }))}
                          className="flex w-full flex-col items-center gap-1"
                          aria-pressed={selected}
                          aria-label={`${it.label}${mine ? '' : ', essayer'}`}
                        >
                          {it.layer === 'body' ? (
                            <span className="size-16 rounded-full border border-line" style={{ background: it.swatch }} />
                          ) : (
                            <AvatarPieceThumb
                              file={it.layer === 'hair' ? `${it.file}-front` : it.file}
                              bbox={it.bbox}
                              hairColor={it.layer === 'hair' ? draft.hairColor : undefined}
                              className="size-16 rounded-lg bg-surface"
                            />
                          )}
                          <span className="w-full truncate text-center text-xs font-medium">{it.label}</span>
                          <span className="text-[11px] text-muted">{RARITY_LABEL[it.rarity]}</span>
                        </button>
                        {!mine &&
                          (price ? (
                            <button
                              type="button"
                              disabled={busy || missing > 0}
                              onClick={() => void buy(it)}
                              title={missing > 0 ? `Il te manque ${formatAmount(missing)}` : undefined}
                              className="flex min-h-8 items-center gap-1 rounded-full bg-fg px-2.5 text-xs font-semibold text-bg disabled:opacity-40"
                            >
                              <Amount price={price} size={12} />
                            </button>
                          ) : (
                            <span className="text-[11px] text-muted">{it.vip ? 'VIP' : 'Coffres'}</span>
                          ))}
                      </div>
                    </li>
                  );
                })}
            </ul>
            {dirty && avatarKeys(draft).some((k) => !owned.has(`avatar:${k}`)) && (
              <Notice>Tu essaies une pièce que tu n’as pas encore : achète-la pour pouvoir enregistrer.</Notice>
            )}
          </div>
        </div>
      )}
    </Screen>
  );
}
