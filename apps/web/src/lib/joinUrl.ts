import { useEffect, useState } from 'react';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isLocalHostname(hostname: string): boolean {
  return LOCAL_HOSTS.has(hostname) || hostname.endsWith('.localhost');
}

/**
 * Base des liens d'invitation et du QR code : jamais localhost.
 * Page ouverte via une adresse réseau → cette adresse ; via localhost → base fournie par le serveur
 * (PUBLIC_BASE_URL ou IP locale du PC) ; à défaut null.
 */
export function chooseJoinBase(origin: string, hostname: string, serverBase: string | null): string | null {
  if (!isLocalHostname(hostname)) return origin;
  return serverBase;
}

export function useJoinUrl(code: string): { url: string | null; loading: boolean } {
  const local = isLocalHostname(window.location.hostname);
  const [serverBase, setServerBase] = useState<string | null>(null);
  const [loading, setLoading] = useState(local);

  useEffect(() => {
    if (!local) return;
    let cancelled = false;
    fetch('/api/config')
      .then((r) => (r.ok ? (r.json() as Promise<{ joinBaseUrl: string | null }>) : { joinBaseUrl: null }))
      .then((c) => !cancelled && setServerBase(c.joinBaseUrl))
      .catch(() => undefined)
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [local]);

  const base = chooseJoinBase(window.location.origin, window.location.hostname, serverBase);
  return { url: base ? `${base}/r/${code}` : null, loading };
}
