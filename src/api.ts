// Talking to the server, and the one rule the client agreed on 29 December 2026:
//
//   Reading may come from the last answer this device saw. Writing may not.
//
// A floor tablet loses its network for a minute at a time. If a read failed outright, the screen
// would empty while the operator is standing in front of it, and an empty machine list reads as
// "there is nothing to make" -- which is a different and much worse sentence than "I cannot
// reach the server". So a read falls back to what was last seen, and says plainly that it is old.
//
// Writing is the opposite. A start, an end, a stop or a scan that was not accepted by the server
// did not happen. There is no queue here on purpose: a queue would have to tell the operator
// "done" for something the supervisor cannot see, and two people would then be working from two
// different truths. When the network is gone, the screen says so and the entry waits.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './config';
import { token } from './auth';

const CACHE = 'factory-connect.read.';

export class NotSignedIn extends Error {
  constructor() {
    super('Your session has ended. Sign in again.');
  }
}

export class Offline extends Error {
  constructor() {
    super('No network. Nothing was sent — try again when the signal is back.');
  }
}

export class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// The server's own sentence, when it sent one. Its wording is deliberate -- "That machine is not
// in your section" is more use on a tablet than anything this file could invent.
async function problem(res: Response): Promise<Refused> {
  const body = (await res.json().catch(() => null)) as any;
  const said = body?.error?.message;
  if (typeof said === 'string' && said) return new Refused(res.status, said);
  if (res.status === 403) return new Refused(403, 'You do not have permission for this action.');
  if (res.status === 404)
    return new Refused(404, 'That is not here any more. Go back and look again.');
  return new Refused(res.status, 'The server could not do that. Try again.');
}

async function bearer(): Promise<string> {
  const held = await token();
  if (!held) throw new NotSignedIn();
  return held;
}

export type Read<T> = { data: T; stale: boolean; at: number };

export async function read<T>(path: string): Promise<Read<T>> {
  const key = CACHE + path;
  try {
    const res = await fetch(api() + path, {
      headers: { authorization: 'Bearer ' + (await bearer()) },
    });
    if (!res.ok) throw await problem(res);
    const data = (await res.json()) as T;
    await AsyncStorage.setItem(key, JSON.stringify({ data, at: Date.now() }));
    return { data, stale: false, at: Date.now() };
  } catch (error) {
    // Only a lost network falls back. A refusal is an answer -- showing yesterday's list to
    // somebody the server has just stopped trusting would be the worst of both.
    if (error instanceof Refused || error instanceof NotSignedIn) throw error;
    const kept = await AsyncStorage.getItem(key);
    if (!kept) throw new Offline();
    const { data, at } = JSON.parse(kept) as { data: T; at: number };
    return { data, stale: true, at };
  }
}

export async function write<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(api() + path, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + (await bearer()),
        'content-type': 'application/json',
      },
      body: JSON.stringify(body ?? {}),
    });
  } catch (error) {
    if (error instanceof NotSignedIn) throw error;
    throw new Offline();
  }
  if (!res.ok) throw await problem(res);
  return (await res.json().catch(() => ({}))) as T;
}

// Signing out must leave nothing of the last person on the tablet: the next operator is a
// different person, and a cached machine list is still somebody's work.
export async function forgetReads(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CACHE));
  await Promise.all(keys.map((k) => AsyncStorage.removeItem(k)));
}

export function howOld(at: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (minutes < 1) return 'moments ago';
  if (minutes === 1) return '1 minute ago';
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
}
