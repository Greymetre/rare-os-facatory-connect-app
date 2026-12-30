// FC-3 rendered. These screens read eight fields the server computes and print them; a renamed
// field or a null the type said could not happen shows up here as a crash or a missing
// sentence, which is what a floor tablet would have shown instead.
//
// What this cannot prove: that the server still answers these shapes. Only a run against a real
// plant does that, and the screens have to be looked at on a device besides.

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Floor } from '../src/screens/Floor';
import { Report } from '../src/screens/Report';
import { Reprint } from '../src/screens/Reprint';
import type { FloorMe, Plant } from '../src/types';

jest.mock('../src/floor', () => {
  const real = jest.requireActual('../src/floor');
  return {
    ...real,
    liveFloor: jest.fn(),
    stops: jest.fn(),
    slips: jest.fn(),
    reasons: jest.fn(),
    shiftReport: jest.fn(),
    reissue: jest.fn(),
    confirmStop: jest.fn(),
    stop: jest.fn(),
    back: jest.fn(),
  };
});
import * as floor from '../src/floor';

const mocked = floor as unknown as Record<string, jest.Mock>;
const plant: Plant = { id: 'p1', name: 'BARJORA Mattress Mfg. Unit.', code: 'BJR' };
const me = (role: FloorMe['role']): FloorMe => ({
  plant: { id: 'p1', code: 'BJR', name: 'BARJORA Mattress Mfg. Unit.' },
  role,
  landing: 'floor',
  readOnly: role === 'head',
  section: null,
  lanes: [],
  problem: null,
});

const read = <T,>(data: T) => ({ data, stale: false, at: 0 });

const approval = {
  id: 'a1',
  revision: 1,
  shift_name: 'Day',
  shift_sequence: 1,
  starts_at: '2026-08-07T02:30:00.000Z',
  ends_at: '2026-08-07T10:30:00.000Z',
  shift_date: '2026-08-07',
};

function words(tree: ReactTestRenderer.ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object' && 'children' in node)
      walk((node as { children: unknown }).children);
  };
  walk(tree.toJSON() as unknown);
  return out.join(' ');
}

async function draw(element: React.ReactElement) {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  // One async act: the screens load in an effect, so the render and the promises it starts have
  // to settle inside the same act or React reports an update it did not expect.
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(element);
  });
  return words(tree);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Live floor', () => {
  const live = {
    approval,
    lanes: [
      {
        resourceId: 'r1',
        resource: 'Quilting',
        section: 'Quilting and decorative',
        machine: 1,
        state: 'down' as const,
        stop: { eventNo: 9, reason: 'Needle broken' },
        downFor: 41,
        lotId: null,
        runningFor: null,
        silentFor: 50,
        jobs: 2,
        open: 2,
        good: 0,
        reject: 0,
      },
    ],
    counts: { down: 1, silent: 0, running: 0, idle: 0, lanes: 1 },
    lots: [],
    lotCounts: { lots: 4, done: 1, onPlan: 1, behind: 2 },
    problems: [],
  };
  const stop = {
    id: 's1',
    eventNo: 9,
    resourceId: 'r1',
    resource: 'Quilting',
    machine: 1,
    reason: 'Needle broken',
    startedAt: '2026-08-07T03:00:00.000Z',
    expectedReturnAt: '2026-08-07T05:00:00.000Z',
    confirmedAt: null,
    confirmedBy: '',
    reportedBy: 'Test rep',
    downMinutes: 41,
    overdue: false,
  };

  test('a supervisor is offered the two acts that are theirs', async () => {
    mocked.liveFloor.mockResolvedValue(read(live));
    mocked.stops.mockResolvedValue(read({ items: [stop] }));
    mocked.slips.mockResolvedValue(read({ items: [], recorded: [], problems: [], summary: {} }));
    mocked.reasons.mockResolvedValue(read({ items: [] }));

    const text = await draw(<Floor plant={plant} me={me('supervisor')} />);
    expect(text).toContain('Live floor');
    expect(text).toContain('Machine down');
    expect(text).toContain('Confirm machine down');
    expect(text).toContain('Record machine returned');
    // The lane's own sentence, and the figures beside it.
    expect(text).toContain('Needle broken · down 41 min');
    expect(text).toContain('Quilting and decorative');
    expect(text).toContain('1 / 4');
  });

  test('a plant head reads the same floor and is offered nothing on it', async () => {
    mocked.liveFloor.mockResolvedValue(read(live));
    mocked.stops.mockResolvedValue(read({ items: [stop] }));
    mocked.slips.mockResolvedValue(read({ items: [], recorded: [], problems: [], summary: {} }));

    const text = await draw(<Floor plant={plant} me={me('head')} />);
    expect(text).toContain('Needle broken · down 41 min');
    expect(text).not.toContain('Machine down');
    expect(text).not.toContain('Confirm machine down');
    expect(text).not.toContain('Record machine returned');
  });

  test('a stop already confirmed says who confirmed it instead of asking again', async () => {
    mocked.liveFloor.mockResolvedValue(read(live));
    mocked.stops.mockResolvedValue(
      read({ items: [{ ...stop, confirmedAt: '2026-08-07T03:10:00.000Z', confirmedBy: 'Asha' }] }),
    );
    mocked.slips.mockResolvedValue(read({ items: [], recorded: [], problems: [], summary: {} }));
    mocked.reasons.mockResolvedValue(read({ items: [] }));

    const text = await draw(<Floor plant={plant} me={me('supervisor')} />);
    expect(text).toContain('Confirmed by Asha');
    expect(text).not.toContain('Confirm machine down');
  });

  test('a floor this login cannot read its stops for still draws its machines', async () => {
    mocked.liveFloor.mockResolvedValue(read(live));
    mocked.stops.mockRejectedValue(new Error('You may not read that.'));
    mocked.slips.mockRejectedValue(new Error('You may not read that.'));
    mocked.reasons.mockResolvedValue(read({ items: [] }));

    const text = await draw(<Floor plant={plant} me={me('supervisor')} />);
    expect(text).toContain('Quilting M1');
    expect(text).not.toContain('You may not read that.');
  });
});

describe('Shift report', () => {
  test('no approved shift says so instead of printing zeros', async () => {
    mocked.shiftReport.mockResolvedValue(
      read({
        approval: null,
        rows: [],
        held: [],
        totals: null,
        problems: ['No shift has been approved for this plant yet.'],
      }),
    );
    const text = await draw(<Report plant={plant} me={me('supervisor')} />);
    expect(text).toContain('No shift has been approved for this plant yet.');
  });

  test('a stale confirmation is named stale, with how many entries came after it', async () => {
    mocked.shiftReport.mockResolvedValue(
      read({
        approval,
        rows: [
          {
            lotId: '15627620',
            parentLot: '15627620',
            segment: false,
            sequence: 70,
            operationCode: 'QU02',
            state: 'partly_done' as const,
            planned: 10,
            toMake: 10,
            good: 4,
            reject: 1,
            open: 5,
            plannedStart: '2026-08-07T06:14:00.000Z',
            plannedFinish: '2026-08-07T07:14:00.000Z',
          },
        ],
        held: [{ lotId: '15627880', reason: 'Material not released' }],
        totals: {
          planned: 1,
          completed: 0,
          partlyDone: 1,
          notStarted: 0,
          heldOperations: 1,
          plannedQuantity: 10,
          good: 4,
          reject: 1,
          open: 5,
        },
        carry: { rows: [], totals: { operations: 0, lots: 0, quantity: 0 } },
        entries: 9,
        confirmationState: { state: 'stale' as const, since: 3 },
        reconciles: true,
        problems: [],
      }),
    );
    const text = await draw(<Report plant={plant} me={me('supervisor')} />);
    expect(text).toContain('Shift report');
    expect(text).toContain('15627620');
    expect(text).toContain('Partly done');
    expect(text).toContain('Confirmed earlier, and the floor has reported since.');
    expect(text).toContain('3 entries have been recorded since');
    expect(text).toContain('Material not released');
  });

  test('figures that do not add up are called out, not printed quietly', async () => {
    mocked.shiftReport.mockResolvedValue(
      read({
        approval,
        rows: [],
        held: [],
        totals: {
          planned: 5,
          completed: 1,
          partlyDone: 1,
          notStarted: 1,
          heldOperations: 0,
          plannedQuantity: 0,
          good: 0,
          reject: 0,
          open: 0,
        },
        reconciles: false,
        problems: [],
      }),
    );
    const text = await draw(<Report plant={plant} me={me('supervisor')} />);
    expect(text).toContain('do not add up');
  });
});

describe('Lot slip reprint', () => {
  const sheet = {
    approval: { ...approval, revision: 2 },
    previous: 1,
    items: [
      {
        lotId: '15627620',
        parentLot: '15627620',
        segment: false,
        kind: 'quantity' as const,
        wasQuantity: 10,
        nowQuantity: 6,
        route: 'QU02',
        sentence: 'Replace the slip for 15627620: it says 10, the plan now says 6.',
        done: false,
      },
      {
        lotId: '15627880',
        parentLot: '15627880',
        segment: false,
        kind: 'withdrawn' as const,
        wasQuantity: 4,
        nowQuantity: null,
        route: null,
        sentence: 'Collect the slip for 15627880: this revision has no such lot.',
        done: true,
      },
    ],
    outstanding: 1,
    recorded: [{ lot_id: '15627880' }],
    summary: { total: 2, toPrint: 1, toCollect: 1 },
    problems: [],
  };

  test('only the paper still out of date is offered, in the server’s own words', async () => {
    mocked.slips.mockResolvedValue(read(sheet));
    const text = await draw(<Reprint plant={plant} />);
    expect(text).toContain('Lot slip reprint');
    expect(text).toContain('Replace the slip for 15627620');
    expect(text).toContain('Record it reissued');
    // The withdrawn one is already recorded, so it is history, not a job.
    expect(text).toContain('1 slips to deal with');
    expect(text).toContain('Already recorded for this revision');
  });

  test('a first revision has overtaken no paper and says so', async () => {
    mocked.slips.mockResolvedValue(
      read({
        approval: { ...approval, revision: 1 },
        previous: null,
        items: [],
        outstanding: 0,
        recorded: [],
        summary: { total: 0, toPrint: 0, toCollect: 0 },
        problems: ['This is the first revision of the shift, so no paper has been overtaken yet.'],
      }),
    );
    const text = await draw(<Reprint plant={plant} />);
    expect(text).toContain('no paper has been overtaken yet');
    expect(text).toContain('No paper is out of date');
  });
});
