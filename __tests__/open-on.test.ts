// Which plant the app opens on.
//
// `/api/plants` answers in code order; the first of Nilkamal's four is not the plant the operator
// is standing in. On a floor tablet that is not a small thing: the app would be asking its user a
// question before telling them anything, and the server already knows the answer.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetPlant, openOn, rememberPlant } from '../src/floor';
import type { FloorMe, Plant } from '../src/types';

// `mock` prefix: jest hoists the factory above this file's own variables and allows only names
// spelled this way to cross that line.
const mockRead = jest.fn();
jest.mock('../src/api', () => ({ read: (path: string) => mockRead(path) }));

const PLANTS: Plant[] = [
  { id: 'hosur', code: '1114', name: 'Hosur Mattress Mfg. Unit' },
  { id: 'barjora', code: '1116', name: 'BARJORA Mattress Mfg. Unit.' },
  { id: 'jammu', code: '1118', name: 'Jammu Mattress Mfg. Unit' },
];

const me = (id: string, lanes: number, problem: string | null = null): FloorMe => ({
  plant: { id, code: '—', name: id },
  role: 'operator',
  landing: 'machine',
  readOnly: false,
  section: lanes ? { id: 's1', code: 'QUILT', name: 'Quilting and decorative', position: 3 } : null,
  lanes: Array.from({ length: lanes }, (_, i) => ({
    id: `r${i}#1`,
    name: `Quilting M${i + 1}`,
    resourceId: `r${i}`,
    resourceCode: `R${i}`,
    machine: 1,
    sectionId: 's1',
    sectionCode: 'QUILT',
    sectionName: 'Quilting and decorative',
    sectionPosition: 3,
  })),
  problem,
});

const answers = (by: Record<string, FloorMe | Error>) =>
  mockRead.mockImplementation(async (path: string) => {
    const id = path.split('/')[1];
    const answer = by[id];
    if (answer instanceof Error) throw answer;
    return { data: answer, stale: false, at: Date.now() };
  });

beforeEach(async () => {
  mockRead.mockReset();
  await forgetPlant();
});

it('opens on the plant where this login has lanes, not on the first in the list', async () => {
  answers({
    hosur: me('hosur', 0, 'You are not posted to a section yet.'),
    barjora: me('barjora', 6),
    jammu: me('jammu', 0),
  });
  expect((await openOn(PLANTS))?.plant.id).toBe('barjora');
});

it('opens straight on the plant that was chosen by hand last time', async () => {
  answers({ hosur: me('hosur', 2), barjora: me('barjora', 6), jammu: me('jammu', 4) });
  await rememberPlant('jammu');
  const opened = await openOn(PLANTS);
  expect(opened?.plant.id).toBe('jammu');
  // And it asked that one first, rather than walking the whole list to get there.
  expect(mockRead.mock.calls[0][0]).toBe('plants/jammu/floor/me');
  expect(mockRead).toHaveBeenCalledTimes(1);
});

// A supervisor and a plant head hold no section and no lanes anywhere. They must still land on a
// plant rather than on an empty screen, and it is the first one asked.
it('falls back to the first plant when no plant has lanes', async () => {
  answers({ hosur: me('hosur', 0), barjora: me('barjora', 0), jammu: me('jammu', 0) });
  expect((await openOn(PLANTS))?.plant.id).toBe('hosur');
});

it('passes over a plant it cannot read instead of showing nothing', async () => {
  answers({
    hosur: new Error('You do not have permission for this action.'),
    barjora: me('barjora', 6),
    jammu: me('jammu', 0),
  });
  expect((await openOn(PLANTS))?.plant.id).toBe('barjora');
});

it('answers nothing when there are no plants at all', async () => {
  expect(await openOn([])).toBeNull();
  expect(mockRead).not.toHaveBeenCalled();
});

it('remembers a hand-picked plant across launches', async () => {
  await rememberPlant('barjora');
  expect(await AsyncStorage.getItem('factory-connect.plant')).toBe('barjora');
  await forgetPlant();
  expect(await AsyncStorage.getItem('factory-connect.plant')).toBeNull();
});
