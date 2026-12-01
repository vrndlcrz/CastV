import os from 'node:os';
import type { NetworkInterfaceOption } from './types.js';

const VIRTUAL_NAME_RE = /(vethernet|wsl|hyper-v|docker|vbox|vmware|loopback|tailscale|zerotier|utun|tun|tap)/i;

export function getLanInterfaces(): NetworkInterfaceOption[] {
  const nets = os.networkInterfaces();
  const preferred: NetworkInterfaceOption[] = [];
  const fallback: NetworkInterfaceOption[] = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local

      const entry: NetworkInterfaceOption = { name, ip: addr.address };
      if (!VIRTUAL_NAME_RE.test(name) && isPrivateLanIp(addr.address)) {
        preferred.push(entry);
      } else {
        fallback.push(entry);
      }
    }
  }

  const combined = [...preferred, ...fallback];
  if (combined.length === 0) {
    return [{ name: 'localhost', ip: '127.0.0.1' }];
  }
  return combined;
}

function isPrivateLanIp(ip: string): boolean {
  if (ip.startsWith('192.168.') || ip.startsWith('10.')) return true;
  if (ip.startsWith('172.')) {
    const second = Number(ip.split('.')[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}
