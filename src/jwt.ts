// Reading the name out of an access token.
//
// `/api/me` is the browser's answer to "who am I": it reads the session cookie, so a device token
// gets back a null user. The token itself carries the name the identity server issued, so that is
// what the header prints. Nothing here is trusted for a decision -- a claim is a label, and every
// permission question is still asked of the server.

export type Claims = {
  name?: string;
  preferred_username?: string;
  email?: string;
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Base64url to text, written out rather than taken from a global. `atob` exists on this runtime
// but is not in the type definitions the app compiles against, and a name in a header is not
// worth a `: any`.
export function base64url(input: string): string {
  const bytes: number[] = [];
  let bits = 0;
  let held = 0;
  for (const letter of input) {
    const value = ALPHABET.indexOf(letter);
    if (value < 0) continue; // padding, newline, anything else the token carried
    held = (held << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((held >> bits) & 0xff);
    }
  }
  // The claims are JSON, so UTF-8: a name with a Devanagari or accented letter must survive.
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b < 0x80) out += String.fromCharCode(b);
    else if (b < 0xe0) out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[++i] & 0x3f));
    else if (b < 0xf0)
      out += String.fromCharCode(
        ((b & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f),
      );
    else
      out += String.fromCodePoint(
        ((b & 0x07) << 18) |
          ((bytes[++i] & 0x3f) << 12) |
          ((bytes[++i] & 0x3f) << 6) |
          (bytes[++i] & 0x3f),
      );
  }
  return out;
}

// A token that cannot be read is not a crash: the header falls back to the address the person
// typed, which is always something they recognise.
export function nameInToken(token: string | null): { name: string; email: string } | null {
  const part = token?.split('.')[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(base64url(part)) as Claims;
    const email = claims.email ?? claims.preferred_username ?? '';
    const name = claims.name || email;
    return name ? { name, email } : null;
  } catch {
    return null;
  }
}
