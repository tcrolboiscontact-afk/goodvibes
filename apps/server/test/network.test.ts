import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { isPrivateLanIPv4, pickLanAddress, resolveJoinBaseUrl } from '../src/network.js';

const v4 = (address: string, internal = false): NetworkInterfaceInfo => ({
  address,
  family: 'IPv4',
  internal,
  netmask: '255.255.255.0',
  mac: '00:00:00:00:00:00',
  cidr: `${address}/24`,
});

/** Configuration réelle observée sur le PC de Tim (Windows, NordVPN). */
const TIM_PC = {
  'Connexion au réseau local* 2': [v4('169.254.185.118')],
  'Connexion au réseau local 2': [v4('169.254.169.6')],
  'OpenVPN Data Channel Offload for NordVPN': [v4('169.254.106.112')],
  'Connexion réseau Bluetooth': [v4('169.254.215.239')],
  'Wi-Fi': [v4('192.168.1.16')],
  NordLynx: [v4('10.5.0.2')],
  Ethernet: [v4('169.254.174.109')],
  'Loopback Pseudo-Interface 1': [v4('127.0.0.1', true)],
};

describe('adresse du réseau local', () => {
  it('reconnaît les plages privées, pas le lien local ni le public', () => {
    expect(isPrivateLanIPv4('192.168.1.16')).toBe(true);
    expect(isPrivateLanIPv4('10.0.0.5')).toBe(true);
    expect(isPrivateLanIPv4('172.20.1.1')).toBe(true);
    expect(isPrivateLanIPv4('172.32.1.1')).toBe(false);
    expect(isPrivateLanIPv4('169.254.1.1')).toBe(false);
    expect(isPrivateLanIPv4('127.0.0.1')).toBe(false);
    expect(isPrivateLanIPv4('8.8.8.8')).toBe(false);
  });

  it('choisit la carte Wi-Fi et ignore NordLynx, Bluetooth et 169.254.x', () => {
    expect(pickLanAddress(TIM_PC)).toBe('192.168.1.16');
  });

  it('ignore WSL, Hyper-V, VirtualBox et Docker', () => {
    expect(
      pickLanAddress({
        'vEthernet (WSL)': [v4('172.24.160.1')],
        'VirtualBox Host-Only Network': [v4('192.168.56.1')],
        docker0: [v4('172.17.0.1')],
        Ethernet: [v4('10.0.0.12')],
      }),
    ).toBe('10.0.0.12');
  });

  it('renvoie null sans carte locale exploitable', () => {
    expect(pickLanAddress({ NordLynx: [v4('10.5.0.2')], lo: [v4('127.0.0.1', true)] })).toBeNull();
  });

  it('PUBLIC_BASE_URL est prioritaire, sinon IP locale + port du front', () => {
    expect(resolveJoinBaseUrl({ publicBaseUrl: 'https://musicover.example/', devWebPort: 5173, ifaces: TIM_PC })).toBe(
      'https://musicover.example',
    );
    expect(resolveJoinBaseUrl({ devWebPort: 5173, ifaces: TIM_PC })).toBe('http://192.168.1.16:5173');
    expect(resolveJoinBaseUrl({ devWebPort: 5173, ifaces: {} })).toBeNull();
  });
});
