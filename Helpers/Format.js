// How money, dates and club codes are written.
export const naira = n => (n < 0 ? '-' : '') + '₦' + Math.abs(n).toLocaleString('en-NG', { maximumFractionDigits: 2 });
export const longDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
export const slug = n => n.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 18) || 'club';
