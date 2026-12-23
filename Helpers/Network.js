// When the admin opens the app on the laptop itself, "localhost" must never get into the QR code:
// on another phone it means that phone. Use the laptop's Wi-Fi address, or PUBLIC_URL if set.
import os from 'node:os';

export function wifi() {
  const rank = n => (/virtual|vethernet|vmware|vbox|docker|wsl|tailscale|vpn|tun|br-/i.test(n) ? 2 : /wi-?fi|wlan|wlp|wireless|^en0$/i.test(n) ? 0 : 1);
  return Object.entries(os.networkInterfaces()).flatMap(([n, l]) => l.filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => ({ r: rank(n), ip: a.address }))).sort((a, b) => a.r - b.r)[0]?.ip;
}

export function originFor(req, port) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, '');
  const host = req.headers.host || '', ip = wifi();
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host) && ip) return `http://${ip}:${port}`;
  return `${String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim() === 'https' ? 'https' : 'http'}://${host}`;
}
