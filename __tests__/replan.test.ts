// FC-5, the sentences. Pure functions, because each one is a planner reading a row of
// timestamps and deciding whether to approve a change to a real plant's schedule.
//
// `confirmBlocker` is the one that matters most: it is `confirmProblems` from
// `packages/engines/shiftreport.mjs` read on this side of the wire, and the only reason it may
// exist is that it must agree with the engine exactly. If it ever refuses something the server
// would accept, a planner cannot sign a shift off and nothing on screen says why.

import {
  changeLine,
  confirmBlocker,
  laneOf,
  machineLine,
  requestAnswer,
} from '../src/floor';
import type { PlanChange, ReplanRequest, ShiftReport } from '../src/types';

const request = (over: Partial<ReplanRequest> = {}): ReplanRequest => ({
  id: 'q1',
  request_no: 3,
  state: 'open',
  event_no: 9,
  reason: 'Needle broken',
  machine: 2,
  resource_name: 'Quilting',
  started_at: '2026-08-06T04:10:00.000Z',
  expected_return_at: '2026-08-06T06:10:00.000Z',
  returned_at: null,
  baseline_revision: 4,
  baseline_events: 17,
  raised_at: '2026-08-06T04:12:00.000Z',
  raised_by_name: 'Asha',
  decided_by_name: null,
  accepted_revision: null,
  dismiss_reason: '',
  ...over,
});

const change = (over: Partial<PlanChange> = {}): PlanChange => ({
  kind: 'moved',
  lotId: '15627620',
  sequence: 70,
  operationCode: 'QU02',
  fromMachine: 2,
  toMachine: 1,
  was: '2026-08-06T04:30:00.000Z',
  now: '2026-08-06T05:00:00.000Z',
  ...over,
});

const report = (over: Partial<ShiftReport> = {}): ShiftReport => ({
  approval: null,
  rows: [],
  held: [],
  totals: {
    planned: 6,
    completed: 2,
    partlyDone: 1,
    notStarted: 3,
    heldOperations: 0,
    plannedQuantity: 10,
    good: 4,
    reject: 0,
    open: 6,
  },
  reconciles: true,
  problems: [],
  ...over,
});

describe('a lane names the machine, or says it is the whole group', () => {
  test('a numbered machine', () => {
    expect(laneOf(request())).toBe('Quilting · 2');
  });

  // A stop on a resource rather than one of its machines takes every lane of it out, and
  // "Quilting · null" would be read as machine one by somebody in a hurry.
  test('no machine number is the whole group, not machine nothing', () => {
    expect(laneOf(request({ machine: null }))).toBe('Quilting · whole group');
  });
});

describe('how a request was answered', () => {
  test('an open one is waiting', () => {
    expect(requestAnswer(request())).toBe('Waiting');
  });

  test('an accepted one names the revision it wrote and who wrote it', () => {
    expect(
      requestAnswer(request({ state: 'accepted', accepted_revision: 5, decided_by_name: 'Vikram' })),
    ).toBe('Revision 5 · Vikram');
  });

  // A refusal without its reason is how a floor learns that reporting a stop achieves nothing,
  // so the reason is part of the answer and not a tooltip on it.
  test('a dismissed one carries the reason it was dismissed for', () => {
    expect(
      requestAnswer(
        request({ state: 'dismissed', dismiss_reason: 'The shift ends before it matters' }),
      ),
    ).toBe('Left as it is · The shift ends before it matters');
  });
});

describe('what one change in the proposal says', () => {
  test('a move names the machine it moves to', () => {
    expect(changeLine(change())).toBe('Moved to machine 1');
    expect(machineLine(change())).toBe('2 → 1');
  });

  test('a split says what was made here and what leaves as a segment', () => {
    expect(
      changeLine(change({ kind: 'split', done: 2, remaining: 4, segment: '15627620-B' })),
    ).toBe('2 made here, 4 moved as 15627620-B');
  });

  test('a delay counts minutes and says one minute in the singular', () => {
    expect(changeLine(change({ kind: 'delayed', minutes: 45 }))).toBe('Starts 45 minutes later');
    expect(changeLine(change({ kind: 'delayed', minutes: 1 }))).toBe('Starts 1 minute later');
  });

  // A delay does not move the lot: printing "2 → 2" would read as a change that is not there.
  test('a lane that does not change prints one number', () => {
    expect(machineLine(change({ kind: 'delayed', toMachine: 2, minutes: 10 }))).toBe('2');
  });
});

describe('when the planner may not sign the shift off', () => {
  test('a shift with figures that add up and no signature may be confirmed', () => {
    expect(confirmBlocker(report())).toBe('');
    expect(confirmBlocker(report({ confirmationState: { state: 'none', since: 0 } }))).toBe('');
  });

  // Each of these three is `confirmProblems` refusing, word for word. The button must not be
  // offered where the server would answer with one of them.
  test('nothing released to a machine is nothing to confirm', () => {
    expect(confirmBlocker(report({ totals: null }))).toBe(
      'There is nothing to confirm: no lot in this revision reaches a machine.',
    );
    expect(
      confirmBlocker(report({ totals: { ...report().totals!, planned: 0 } })),
    ).toBe('There is nothing to confirm: no lot in this revision reaches a machine.');
  });

  test('figures that do not add up block the signature', () => {
    expect(confirmBlocker(report({ reconciles: false }))).toBe(
      'These figures do not add up. Nothing may be confirmed until they do.',
    );
  });

  test('a shift already confirmed with nothing reported since is refused', () => {
    expect(confirmBlocker(report({ confirmationState: { state: 'confirmed', since: 0 } }))).toBe(
      'This shift is already confirmed, and nothing has been reported since.',
    );
  });

  // Stale is not blocked: the whole point of staleness is that the shift may be signed again at
  // the figures it now has.
  test('a stale confirmation may be given again', () => {
    expect(confirmBlocker(report({ confirmationState: { state: 'stale', since: 3 } }))).toBe('');
  });
});
