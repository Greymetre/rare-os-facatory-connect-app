// Sign-in happens inside the app: email, password, and a one-time code when the account has one.
// There is no redirect and no browser, so Keycloak has nowhere to send anybody back to.
//
// The password is used in this file and nowhere else, and is never written down. Only the refresh
// token is kept, in the device keychain; the access token lives in memory and dies with the app.

import * as Keychain from 'react-native-keychain';
import { api } from './config';
import { nameInToken } from './jwt';

export type ServerConfig = { authUrl: string; clientId: string; realm: string };
type Tokens = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  id_token?: string;
};

const SERVICE = 'io.greymetre.factoryconnect.refresh';

let config: ServerConfig | null = null;
let tokenEndpoint = '';
let access: { token: string; expiresAt: number } | null = null;

// A sign-in that needs a one-time code is not a failure: the screen asks for the code and comes
// back with it. Telling the two apart by class keeps the screen from reading error text.
export class NeedsOneTimeCode extends Error {
  constructor() {
    super('Enter the six-digit code from your authenticator app.');
  }
}

export function forgetServer(): void {
  config = null;
  tokenEndpoint = '';
}

async function serverConfig(): Promise<ServerConfig> {
  if (config) return config;
  const res = await fetch(api() + 'mobile/config');
  if (!res.ok) throw Error('That server did not say where to sign in. Check the address.');
  config = (await res.json()) as ServerConfig;
  return config;
}

// Read from the realm's own discovery document rather than built by hand, so an identity server
// that moves or renames a path does not need a new build of this app.
async function tokenUrl(): Promise<string> {
  if (tokenEndpoint) return tokenEndpoint;
  const cfg = await serverConfig();
  const base = `${cfg.authUrl.replace(/\/+$/, '')}/realms/${cfg.realm}`;
  const res = await fetch(`${base}/.well-known/openid-configuration`);
  if (!res.ok) throw Error('The identity server did not answer.');
  const doc = (await res.json()) as { token_endpoint?: string };
  tokenEndpoint = doc.token_endpoint ?? `${base}/protocol/openid-connect/token`;
  return tokenEndpoint;
}

async function ask(form: Record<string, string>): Promise<Tokens> {
  const res = await fetch(await tokenUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok) throw { status: res.status, ...body };
  return body as Tokens;
}

// Keycloak says why in a machine-readable field and a human one. Both are read, because the
// reason that matters most here -- "this account wants its one-time code" -- is only in the text.
function readable(error: any): Error {
  const code = String(error?.error ?? '');
  const said = String(error?.error_description ?? '');
  if (/totp|otp/i.test(said)) return new NeedsOneTimeCode();
  if (code === 'invalid_grant' && /not fully set up/i.test(said))
    return Error('This account has not finished its setup. Open it on the desk app first.');
  if (code === 'invalid_grant' && /disabled/i.test(said))
    return Error('This account is disabled. Ask your administrator.');
  if (code === 'invalid_grant')
    return Error('That email or password is not right. Check both and try again.');
  if (code === 'unauthorized_client' || code === 'invalid_client')
    return Error('This app is not allowed to sign in to that server. Tell your administrator.');
  return Error(said || 'Sign-in failed. Try again when you have a network.');
}

async function keep(tokens: Tokens): Promise<void> {
  if (tokens.refresh_token)
    await Keychain.setGenericPassword('refresh', tokens.refresh_token, {
      service: SERVICE,
    });
  if (tokens.access_token)
    access = {
      token: tokens.access_token,
      // A minute of headroom, so a token does not expire between the check and the request.
      expiresAt: Date.now() + ((tokens.expires_in ?? 300) - 60) * 1000,
    };
}

export async function signIn(email: string, password: string, oneTimeCode?: string): Promise<void> {
  const cfg = await serverConfig();
  try {
    await keep(
      await ask({
        grant_type: 'password',
        client_id: cfg.clientId,
        username: email.trim(),
        password,
        // `offline_access` is what makes the refresh token outlive the shift. Without it Keycloak's
        // ordinary idle timeout signs an operator out somewhere in the middle of their own shift.
        scope: 'openid offline_access',
        ...(oneTimeCode ? { totp: oneTimeCode.trim() } : {}),
      }),
    );
  } catch (error) {
    throw readable(error);
  }
}

// The access token for this moment, refreshed if it is spent. Null means nobody is signed in --
// never an empty string, which a header would happily send as "Bearer ".
export async function token(): Promise<string | null> {
  if (access && access.expiresAt > Date.now()) return access.token;
  const kept = await Keychain.getGenericPassword({ service: SERVICE });
  if (!kept) return null;
  const cfg = await serverConfig();
  try {
    await keep(
      await ask({
        grant_type: 'refresh_token',
        client_id: cfg.clientId,
        refresh_token: kept.password,
      }),
    );
    return access?.token ?? null;
  } catch {
    // A refresh token the server will not take is not worth keeping: it only makes every later
    // request fail slowly. Clear it and let the screen ask for a password again.
    await signOut();
    return null;
  }
}

// The name to print in the header, from the token this app is already carrying. The reading
// itself is in `jwt.ts`, where a test can reach it.
export async function whoAmI(): Promise<{
  name: string;
  email: string;
} | null> {
  return nameInToken(await token());
}

export async function signedIn(): Promise<boolean> {
  return (await token()) !== null;
}

export async function signOut(): Promise<void> {
  access = null;
  await Keychain.resetGenericPassword({ service: SERVICE });
}
