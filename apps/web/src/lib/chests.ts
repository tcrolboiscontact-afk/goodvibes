import type { ChestOpenResult, ChestsState } from '@musicover/shared';
import { call } from './account.js';

/** Coffres (demande de Tim, 02/12/2026) : le contenu est tiré par le serveur à l'ouverture. */
export const chestsApi = {
  list: () => call<ChestsState>('GET', '/api/account/chests'),
  open: (id: string) => call<ChestOpenResult>('POST', `/api/account/chests/${encodeURIComponent(id)}/open`),
};
