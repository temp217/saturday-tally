// The pages (everything not under /api): the admin, owner and player screens, the icon and the app manifest.
import { json, view, file, notFound } from '../Helpers/Results.js';

export function home(path, parts) {
  if (path === '/icon.svg') return file('icon.svg', 'image/svg+xml');
  if (path === '/sw.js') return file('js/sw.js', 'text/javascript');
  if (path === '/manifest.json') return json({ name: 'Match-day tally', short_name: 'Tally', start_url: '/', display: 'standalone', background_color: '#0a5c38', theme_color: '#0a5c38', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] });
  if (!parts.length) return view('Home/Index', { Title: 'Tally admin' });
  if (path === '/owner') return view('Home/Owner', { Title: 'Tally owner' });
  if (parts[0] === 'p' && /^[a-z0-9]{7}$/.test(parts[1] || '')) return view('Home/Player', { Title: 'Buy your tally', Code: parts[1] });
  return notFound();
}
