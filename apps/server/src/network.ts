import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

/** Cartes virtuelles / VPN à ignorer pour l'adresse du réseau local. */
const VIRTUAL_NAME = /(vpn|nordlynx|wireguard|tailscale|zerotier|wsl|hyper-v|vethernet|virtualbox|vmware|vbox|docker|bluetooth|loopback|teredo|isatap|tap|tun|utun|bridge|br-|veth)/i;
const PREFERRED_NAME = /(wi-?fi|wlan|wireless|ethernet|^en\d|^eth\d|^wl)/i;

/** IPv4 privée (RFC 1918), hors lien local 169.254.x. */
export function isPrivateLanIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts as [number, number, number, number];
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/**
 * Choisit l'adresse IPv4 du PC sur le réseau local (Wi-Fi ou Ethernet), en ignorant
 * les cartes virtuelles et VPN. Préfère les noms Wi-Fi / Ethernet, puis 192.168.x.
 */
export function pickLanAddress(ifaces: Record<string, NetworkInterfaceInfo[] | undefined>): string | null {
  const candidates: Array<{ name: string; ip: string; score: number }> = [];
  for (const [name, infos] of Object.entries(ifaces)) {
    if (!infos || VIRTUAL_NAME.test(name)) continue;
    for (const info of infos) {
      if (info.family !== 'IPv4' || info.internal || !isPrivateLanIPv4(info.address)) continue;
      let score = 0;
      if (PREFERRED_NAME.test(name)) score += 10;
      if (info.address.startsWith('192.168.')) score += 2;
      candidates.push({ name, ip: info.address, score });
    }
  }
  candidates.sort((x, y) => y.score - x.score);
  return candidates[0]?.ip ?? null;
}

export interface JoinBaseOptions {
  /** URL publique explicite (production, tunnel). Prioritaire. */
  publicBaseUrl?: string;
  /** Port du front en développement (Vite). */
  devWebPort: number;
  ifaces?: Record<string, NetworkInterfaceInfo[] | undefined>;
}

/**
 * Base des liens d'invitation et du QR code. Ne renvoie jamais localhost :
 * PUBLIC_BASE_URL si défini, sinon http://<IP locale>:<port du front>, sinon null.
 */
export function resolveJoinBaseUrl(opts: JoinBaseOptions): string | null {
  if (opts.publicBaseUrl) return opts.publicBaseUrl.replace(/\/$/, '');
  const ip = pickLanAddress(opts.ifaces ?? networkInterfaces());
  return ip ? `http://${ip}:${opts.devWebPort}` : null;
}
