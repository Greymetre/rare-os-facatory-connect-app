// The client's decision of 29 December 2026, as a test: a read may come from the last answer this
// device saw, a write may not. Everything below is one of the four cases that rule has to get
// right, and the fourth -- a refusal must never read as an answer -- is the one that matters most.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Offline, Refused, forgetReads, howOld, read, write } from '../src/api';

jest.mock('../src/auth', () => ({
  token: jest.fn(async () => 'a.token.here'),
}));
jest.mock('../src/config', () => ({ api: () => 'https://rare.test/api/' }));

const fetchMock = jest.fn();
(globalThis as unknown as { fetch: unknown }).fetch = fetchMock;

const answered = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
});

beforeEach(async () => {
  fetchMock.mockReset();
  await forgetReads();
});

describe('reading', () => {
  it('keeps the answer and says it is fresh', async () => {
    fetchMock.mockResolvedValueOnce(answered({ items: [{ id: 'p1' }] }));
    const got = await read<{ items: { id: string }[] }>('plants?kind=plant');
    expect(got.data.items[0].id).toBe('p1');
    expect(got.stale).toBe(false);
    expect(await AsyncStorage.getItem('factory-connect.read.plants?kind=plant')).toContain('p1');
  });

  // The whole point of the middle road: the operator's lot list does not empty while they are
  // standing in front of it, and the screen says out loud that the figures are old.
  it('falls back to the last copy when the network is gone, and marks it old', async () => {
    fetchMock.mockResolvedValueOnce(answered({ items: [{ id: 'p1' }] }));
    await read('plants?kind=plant');
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const got = await read<{ items: { id: string }[] }>('plants?kind=plant');
    expect(got.data.items[0].id).toBe('p1');
    expect(got.stale).toBe(true);
    expect(got.at).toBeLessThanOrEqual(Date.now());
  });

  it('says so plainly when there is no network and nothing was ever seen', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(read('plants?kind=plant')).rejects.toBeInstanceOf(Offline);
  });

  // A 403 is an answer. Showing a cached list to somebody the server has just stopped trusting
  // would show one person another section's work -- which is exactly what the section rule in
  // `report-db.mjs` exists to prevent.
  it('never falls back on a refusal, even with a copy in hand', async () => {
    fetchMock.mockResolvedValueOnce(answered({ items: [{ id: 'p1' }] }));
    await read('plants/p1/machine-board?resource=r1&machine=1');
    fetchMock.mockResolvedValueOnce(
      answered(
        {
          error: {
            code: 'OTHER_SECTION',
            message: 'That machine is not in your section.',
          },
        },
        403,
      ),
    );
    await expect(read('plants/p1/machine-board?resource=r1&machine=1')).rejects.toMatchObject({
      status: 403,
      message: 'That machine is not in your section.',
    });
  });

  it('repeats the server’s own sentence rather than inventing one', async () => {
    fetchMock.mockResolvedValueOnce(
      answered({ error: { message: 'Scan the lot slip before starting.' } }, 409),
    );
    await expect(read('plants/p1/floor/me')).rejects.toBeInstanceOf(Refused);
  });
});

describe('writing', () => {
  it('sends the body as JSON with the bearer token', async () => {
    fetchMock.mockResolvedValueOnce(answered({ message: 'Run started.' }));
    await write('plants/p1/machine-board/start', {
      resource: 'r1',
      machine: 1,
      lot: 'L1',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://rare.test/api/plants/p1/machine-board/start');
    expect(init.method).toBe('POST');
    expect(init.headers.authorization).toBe('Bearer a.token.here');
    expect(JSON.parse(init.body)).toEqual({
      resource: 'r1',
      machine: 1,
      lot: 'L1',
    });
  });

  // No queue, by decision. An END the supervisor cannot see is two people working from two
  // different truths, and the operator must be told to try again instead of being told "done".
  it('refuses to pretend when the network is gone', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(write('plants/p1/machine-board/end', { good: 10 })).rejects.toBeInstanceOf(
      Offline,
    );
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });

  it('passes the server’s refusal through untouched', async () => {
    fetchMock.mockResolvedValueOnce(
      answered(
        {
          error: {
            code: 'NOT_POSTED',
            message: 'You are not posted to a section yet.',
          },
        },
        403,
      ),
    );
    await expect(write('plants/p1/machine-board/start', {})).rejects.toMatchObject({
      status: 403,
      message: 'You are not posted to a section yet.',
    });
  });
});

describe('how old the copy is', () => {
  it('reads as a person would say it', () => {
    expect(howOld(Date.now())).toBe('moments ago');
    expect(howOld(Date.now() - 60_000)).toBe('1 minute ago');
    expect(howOld(Date.now() - 25 * 60_000)).toBe('25 minutes ago');
    expect(howOld(Date.now() - 60 * 60_000)).toBe('1 hour ago');
    expect(howOld(Date.now() - 3 * 60 * 60_000)).toBe('3 hours ago');
  });
});

describe('signing out', () => {
  it('leaves none of the last person’s reads on the tablet', async () => {
    fetchMock.mockResolvedValue(answered({ items: [] }));
    await read('plants?kind=plant');
    await read('plants/p1/floor/me');
    expect((await AsyncStorage.getAllKeys()).length).toBe(2);
    await forgetReads();
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});
