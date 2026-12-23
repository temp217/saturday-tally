// Hashing for PINs and tokens.
export const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export async function stretch(pin, salt) { // slow on purpose, so a leaked database does not give away PINs
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, k, 256));
}
export async function hashPin(pin) { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); return salt + ':' + await stretch(String(pin), salt); }
export async function pinOk(pin, saved) { const [salt, h] = saved.split(':'); return await sha(await stretch(String(pin), salt)) === await sha(h); }
