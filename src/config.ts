// Where this app thinks the server is.
//
// A browser page is served by the same nginx that serves the API, so it can use a bare path. An
// app installed on a tablet has no such anchor and has to be told. The default is production, on
// purpose: a build that was never told talks to the real server and fails loudly at sign-in,
// rather than quietly talking to a laptop that is not on the factory's network.
//
// It can be changed on the sign-in screen and is kept on the device, so a plant that runs its own
// server does not need its own build.

import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_SERVER = 'https://rare.greymetre.io';
const KEY = 'factory-connect.server';

let current = DEFAULT_SERVER;

const trim = (url: string) => url.replace(/\/+$/, '');

export async function loadServer(): Promise<string> {
  const kept = await AsyncStorage.getItem(KEY);
  if (kept) current = trim(kept);
  return current;
}

export async function setServer(url: string): Promise<void> {
  current = trim(url.trim());
  await AsyncStorage.setItem(KEY, current);
}

export const server = () => current;
export const api = () => current + '/api/';
export const isDefaultServer = () => current === DEFAULT_SERVER;
export { DEFAULT_SERVER };
