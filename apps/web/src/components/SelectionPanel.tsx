import type { CatalogSong, PrivatePlayerState } from '@musicover/shared';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api.js';
import type { StoredSession } from '../lib/session.js';
import { Artwork } from './Artwork.js';
import { Card, Notice } from './ui.js';

interface Props {
  code: string;
  session: StoredSession;
  privateState: PrivatePlayerState;
  onChange: (s: PrivatePlayerState) => void;
}

/** Sélection musicale privée : recherche, ajout, retrait, progression. */
export function SelectionPanel({ code, session, privateState, onChange }: Props) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<CatalogSong[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const { selections, requiredSongCount, maliciousBonus } = privateState;
  const chosen = new Set(selections.map((s) => s.catalogId));
  const full = selections.length >= requiredSongCount;

  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      setSearching(true);
      api
        .search(code, session, q)
        .then((r) => !cancelled && setResults(r.results))
        .catch((err: unknown) => !cancelled && setError(errorMessage(err)))
        .finally(() => !cancelled && setSearching(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [term, code, session]);

  async function run(id: string, action: () => Promise<PrivatePlayerState>) {
    setPending(id);
    setError(null);
    try {
      onChange(await action());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {maliciousBonus && (
        <Notice>
          Tu as été tiré au sort : choisis <strong>une musique de plus</strong>. Garde le secret !
        </Notice>
      )}

      <Card>
        <h2 className="mb-3 flex items-baseline justify-between text-sm font-medium">
          <span>Ma sélection (secrète)</span>
          <span className={full ? 'text-success' : 'text-muted'} aria-live="polite">
            {selections.length}/{requiredSongCount}
          </span>
        </h2>
        {selections.length === 0 ? (
          <p className="text-sm text-muted">Aucun morceau pour l’instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {selections.map((s) => (
              <li key={s.id} className="flex items-center gap-3">
                <Artwork url={s.artworkUrl} seed={s.catalogId} alt={`Pochette de ${s.title}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{s.title}</span>
                  <span className="block truncate text-xs text-muted">{s.artistName}</span>
                </span>
                <button
                  type="button"
                  className="min-h-11 px-2 text-sm text-danger underline disabled:opacity-50"
                  disabled={pending !== null}
                  onClick={() => run(s.id, () => api.removeSong(code, session, s.id))}
                  aria-label={`Retirer ${s.title}`}
                >
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-col gap-2">
        <label htmlFor="search" className="text-sm font-medium">
          Rechercher un titre, un artiste ou un album
        </label>
        <input
          id="search"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="ex. Néon"
          autoComplete="off"
          className="min-h-12 rounded-xl border border-line bg-surface px-4 text-base outline-none focus:border-accent"
        />
        {full && <p className="text-xs text-muted">Sélection complète : retire un morceau pour le remplacer.</p>}
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {searching && <p className="text-sm text-muted">Recherche…</p>}
      {results && results.length === 0 && !searching && <p className="text-sm text-muted">Aucun résultat.</p>}
      {results && results.length > 0 && (
        <ul className="flex flex-col gap-2">
          {results.map((r) => {
            const already = chosen.has(r.catalogId);
            return (
              <li key={r.catalogId} className="flex items-center gap-3">
                <Artwork url={r.artworkUrl} seed={r.catalogId} alt={`Pochette de ${r.title}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {r.artistName} · {r.albumName}
                  </span>
                </span>
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-line px-3 text-sm disabled:opacity-50"
                  disabled={already || full || pending !== null}
                  onClick={() => run(r.catalogId, () => api.addSong(code, session, r.catalogId))}
                  aria-label={already ? `${r.title} déjà choisi` : `Ajouter ${r.title}`}
                >
                  {already ? 'Choisi ✓' : pending === r.catalogId ? '…' : 'Ajouter'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
