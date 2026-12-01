import type { CosmeticKind, PurchaseResult, ShopState } from '@musicover/shared';
import { useCallback, useEffect, useState } from 'react';
import { call } from './account.js';
import { errorMessage } from './api.js';

export const shopApi = {
  state: () => call<ShopState>('GET', '/api/account/shop'),
  /** Le client n'envoie que la catégorie et la clé : le prix est fixé par le serveur. */
  purchase: (kind: CosmeticKind, key: string) =>
    call<PurchaseResult>('POST', '/api/account/shop/purchase', JSON.stringify({ kind, key }), 'application/json'),
};

/** URL publique d'une image de cosmétique (dossier apps/web/public/cosmetics/). */
export const assetUrl = (asset: string) => `/cosmetics/${asset}`;

/** État de la boutique du compte connecté (null tant que non chargé). */
export function useShop(enabled = true) {
  const [state, setState] = useState<ShopState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setState(await shopApi.state());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);
  return { state, setState, error, setError, loading, reload };
}
