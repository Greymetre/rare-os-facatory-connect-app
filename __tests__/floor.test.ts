// The two things this app decides for itself: which links a role gets, and which screen it opens
// on. Everything else -- who the person is, what section they are posted to, which lanes they may
// report on -- comes from `GET /api/plants/:id/floor/me`, and these tests feed that answer in.

import { ROLE_NAME, firstView, navFor } from '../src/floor';
import type { FloorMe, FloorRole } from '../src/types';

const answer = (role: FloorRole | null, landing: FloorMe['landing']): FloorMe => ({
  plant: { id: 'p1', code: '1116', name: 'Barjora' },
  role,
  landing,
  readOnly: role === 'head',
  section: null,
  lanes: [],
  problem: null,
});

describe('the links a role gets', () => {
  // These are `sfHeader` in RARE_OS_Nilkamal_v16_14_17Nov2026.html, link for link and in order.
  it('gives an operator its one tab', () => {
    expect(navFor('operator')).toEqual([['operator', 'My section']]);
  });

  it('gives a supervisor the floor, the report and the slips', () => {
    expect(navFor('supervisor').map(([, name]) => name)).toEqual([
      'Live floor',
      'Shift report',
      'Lot slip reprint',
    ]);
  });

  it('gives a plant head the two it can only read', () => {
    expect(navFor('head').map(([, name]) => name)).toEqual(['Live floor', 'Shift report']);
  });

  it('gives a planner four, planning first', () => {
    expect(navFor('planner').map(([v]) => v)).toEqual(['planner', 'inbox', 'floor', 'report']);
  });

  // A login with no floor right at all is not an operator with an empty screen: it is a login
  // this app has nothing for, and it must not be handed a tab that implies otherwise.
  it('gives a login with no floor role nothing', () => {
    expect(navFor(null)).toEqual([]);
  });

  it('names every role for the banner', () => {
    expect(Object.keys(ROLE_NAME).sort()).toEqual(['head', 'operator', 'planner', 'supervisor']);
  });
});

describe('the screen a role opens on', () => {
  it('opens an operator on its machine without a tap', () => {
    expect(firstView(answer('operator', 'machine'))).toBe('operator');
  });

  it('opens a supervisor and a plant head on the live floor', () => {
    expect(firstView(answer('supervisor', 'floor'))).toBe('floor');
    expect(firstView(answer('head', 'floor'))).toBe('floor');
  });

  // The server says `dashboard`, which is a screen the web shell has and this app does not. The
  // planner must still land somewhere real, and that is the first link its own nav gives.
  it('opens a planner on planning, not on a dashboard it has no copy of', () => {
    expect(firstView(answer('planner', 'dashboard'))).toBe('planner');
  });

  it('falls back to the floor when the server names no landing', () => {
    expect(firstView(answer(null, null))).toBe('floor');
  });
});
