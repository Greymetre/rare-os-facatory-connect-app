// FC-5 rendered: the two screens only a planner sees, and the one act only a planner may do.
//
// The three faults these are here to catch are each a screen believing something the server does
// not promise: that a proposal always has changes to show (it does not -- a plant with no
// approved shift answers a problem and nothing else), that whoever opened the inbox may answer
// it (a plant head may read it), and that Accept may be sent without the pair the proposal was
// drawn against (the server refuses, and rightly).
//
// What this cannot prove: that the server still answers these shapes, or that any of it is
// legible on a 10-inch tablet. Only a run against a real plant and a look at the device do that.

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Inbox } from '../src/screens/Inbox';
import { Planning } from '../src/screens/Planning';
import { Report } from '../src/screens/Report';
import type { FloorMe, Plant, Proposal, ReplanRequest } from '../src/types';

jest.mock('../src/floor', () => {
  const real = jest.requireActual('../src/floor');
  return {
    ...real,
    liveFloor: jest.fn(),
    slips: jest.fn(),
    shiftReport: jest.fn(),
    replanRequests: jest.fn(),
    replanProposal: jest.fn(),
    acceptReplan: jest.fn(),
    dismissReplan: jest.fn(),
    confirmShiftReport: jest.fn(),
  };
});
import * as floor from '../src/floor';

const mocked = floor as unknown as Record<string, jest.Mock>;
const plant: Plant = { id: 'p1', name: 'BARJORA Mattress Mfg. Unit.', code: 'BJR' };
const me = (role: FloorMe['role']): FloorMe => ({
  plant: { id: 'p1', code: 'BJR', name: 'BARJORA Mattress Mfg. Unit.' },
  role,
  landing: role === 'planner' ? 'dashboard' : 'floor',
  readOnly: role === 'head',
  section: null,
  lanes: [],
  problem: null,
});
const read = <T,>(data: T) => ({ data, stale: false, at: 0 });

const approval = {
  id: 'a1',
  revision: 4,
  shift_name: 'Day',
  shift_sequence: 1,
  starts_at: '2026-08-06T02:30:00.000Z',
  ends_at: '2026-08-06T10:30:00.000Z',
  shift_date: '2026-08-06',
};

const request: ReplanRequest = {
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
};

const proposal: Proposal = {
  request,
  problems: [],
  against: { revision: 4, events: 17 },
  changes: [
    {
      kind: 'moved',
      lotId: '15627620',
      sequence: 70,
      operationCode: 'QU02',
      fromMachine: 2,
      toMachine: 1,
      was: '2026-08-06T04:30:00.000Z',
      now: '2026-08-06T05:00:00.000Z',
    },
  ],
  summary: { jobs: 12, split: 0, moved: 1, delayed: 2, unchanged: 9, lastFinish: '' },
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

async function render(element: React.ReactElement) {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(element);
  });
  return tree;
}

const draw = async (element: React.ReactElement) => words(await render(element));

// A button as the floor actually meets it: by the words on it, and only if it is not greyed.
// Finding it by index would keep passing after somebody disabled it.
function button(tree: ReactTestRenderer.ReactTestRenderer, label: string) {
  // `Pressable` renders a chain of nodes that all carry the label; the one that can be pressed
  // is the one holding the handler, and taking any other is how a test reports a disabled
  // button as missing.
  const found = tree.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
    { deep: true },
  );
  return found.length ? found[0] : null;
}

async function press(tree: ReactTestRenderer.ReactTestRenderer, label: string) {
  const found = button(tree, label);
  if (!found) throw new Error(`No button says "${label}"`);
  if (found.props.accessibilityState?.disabled) throw new Error(`"${label}" is disabled`);
  await ReactTestRenderer.act(async () => {
    found.props.onPress();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Re-plan requests', () => {
  test('an open request is drawn with the stop that raised it and what it was raised against', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.replanProposal.mockResolvedValue(read(proposal));

    const text = await draw(<Inbox plant={plant} me={me('planner')} />);
    expect(text).toContain('RQ-3 · Quilting · 2');
    expect(text).toContain('DT-9 · Needle broken');
    expect(text).toContain('against revision 4, 17 entries');
    // The proposal underneath, and the sentence that says it is a guess about a machine that is
    // still standing still rather than an account of time already lost.
    expect(text).toContain('PROPOSAL AGAINST REVISION 4 · 17 ENTRIES');
    expect(text).toContain('Moved to machine 1');
    expect(text).toContain('That machine is still down');
    expect(text).toContain('Approve revision 5');
  });

  test('accepting hands back the revision and entry count the proposal was drawn against', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.replanProposal.mockResolvedValue(read(proposal));
    mocked.acceptReplan.mockResolvedValue({
      revision: 5,
      requestNo: 3,
      message: 'Revision 5 approved from this proposal.',
    });

    const tree = await render(<Inbox plant={plant} me={me('planner')} />);
    await press(tree, 'Approve revision 5');

    expect(mocked.acceptReplan).toHaveBeenCalledWith('p1', 'q1', { revision: 4, events: 17 });
    expect(words(tree)).toContain('Revision 5 approved from this proposal.');
    // The answer changes what every other request is drawn against, so the inbox is read again.
    expect(mocked.replanRequests).toHaveBeenCalledTimes(2);
  });

  test('a refusal from the server is shown without taking the proposal off the screen', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.replanProposal.mockResolvedValue(read(proposal));
    mocked.acceptReplan.mockRejectedValue(
      new Error('That proposal is out of date: the floor has moved on since it was drawn.'),
    );

    const tree = await render(<Inbox plant={plant} me={me('planner')} />);
    await press(tree, 'Approve revision 5');
    const text = words(tree);
    expect(text).toContain('That proposal is out of date');
    expect(text).toContain('RQ-3 · Quilting · 2');
  });

  // Leaving the schedule alone is an answer, and an answer without a reason is not one.
  test('leaving it alone needs a reason before the button works', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.replanProposal.mockResolvedValue(read(proposal));

    const tree = await render(<Inbox plant={plant} me={me('planner')} />);
    expect(button(tree, 'Leave it as it is')?.props.accessibilityState.disabled).toBe(true);
  });

  test('a plant head reads the same inbox and is told who may answer it', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.replanProposal.mockResolvedValue(read(proposal));

    const tree = await render(<Inbox plant={plant} me={me('head')} />);
    const text = words(tree);
    expect(text).toContain('Moved to machine 1');
    expect(text).toContain('Only the planner who approves shifts may answer this.');
    expect(button(tree, 'Approve revision 5')).toBeNull();
  });

  // The one shape that has no proposal at all. A screen that assumes `changes` renders an empty
  // table where the explanation belongs.
  test('a plant with no approved shift prints the problem, not an empty table', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.replanProposal.mockResolvedValue(
      read({ request, problems: ['No shift is approved for this plant.'] }),
    );

    const tree = await render(<Inbox plant={plant} me={me('planner')} />);
    expect(words(tree)).toContain('No shift is approved for this plant.');
    expect(button(tree, 'Approve revision 5')).toBeNull();
  });

  test('an empty inbox says why nothing is waiting', async () => {
    mocked.replanRequests.mockResolvedValue(read({ items: [] }));

    const text = await draw(<Inbox plant={plant} me={me('planner')} />);
    expect(text).toContain('No question is waiting');
    expect(text).toContain('only once a supervisor confirms it is real');
    expect(mocked.replanProposal).not.toHaveBeenCalled();
    // Over an empty inbox the opening paragraph would state that a supervisor confirmed a stop,
    // which on a quiet floor is simply untrue.
    expect(text).not.toContain('A supervisor confirmed a machine stop');
  });

  test('an answered request is listed with its answer and is not offered again', async () => {
    const answered: ReplanRequest = {
      ...request,
      state: 'dismissed',
      dismiss_reason: 'The shift ends before it matters',
      decided_by_name: 'Vikram',
    };
    mocked.replanRequests.mockResolvedValue(read({ items: [answered] }));

    const text = await draw(<Inbox plant={plant} me={me('planner')} />);
    expect(text).toContain('Already answered');
    expect(text).toContain('Left as it is · The shift ends before it matters');
    expect(text).toContain('No question is waiting');
  });
});

describe('Planning', () => {
  const live = {
    approval,
    lanes: [],
    counts: { down: 1, silent: 0, running: 2, idle: 3, lanes: 6 },
    lots: [],
    lotCounts: { lots: 12, done: 4, onPlan: 9, behind: 3 },
    problems: [],
  };
  const sheet = {
    approval: { ...approval, revision: 4 },
    previous: 3,
    items: [{ lotId: '15627620', done: false }, { lotId: '15627624', done: true }],
    recorded: [],
    summary: { total: 2, toPrint: 1, toCollect: 0 },
    problems: [],
  };

  test('the planner opens on where the plant stands and what is waiting for them', async () => {
    mocked.liveFloor.mockResolvedValue(read(live));
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.slips.mockResolvedValue(read(sheet));

    const text = await draw(<Planning plant={plant} me={me('planner')} go={() => {}} />);
    expect(text).toContain('REVISION 4 · Day · 2026-08-06');
    expect(text).toContain('Re-plan requests (1 waiting)');
    expect(text).toContain('Lot slips (1 to deal with)');
    expect(text).toContain('4 / 12');
    // The two acts this app deliberately does not offer, named with where they are instead.
    expect(text).toContain('What this app does not do');
    expect(text).toContain('Availability → Shifts');
  });

  test('its buttons open the screens they name', async () => {
    mocked.liveFloor.mockResolvedValue(read(live));
    mocked.replanRequests.mockResolvedValue(read({ items: [request] }));
    mocked.slips.mockResolvedValue(read(sheet));
    const went: string[] = [];

    const tree = await render(
      <Planning plant={plant} me={me('planner')} go={(v) => went.push(v)} />,
    );
    await press(tree, 'Re-plan requests (1 waiting)');
    await press(tree, 'Lot slips (1 to deal with)');
    expect(went).toEqual(['inbox', 'slips']);
  });

  test('a plant with no approved shift says what that costs the floor', async () => {
    mocked.liveFloor.mockResolvedValue(
      read({ ...live, approval: null, counts: null, lotCounts: null, problems: [] }),
    );
    mocked.replanRequests.mockResolvedValue(read({ items: [] }));
    mocked.slips.mockResolvedValue(read({ ...sheet, approval: null, items: [] }));

    const text = await draw(<Planning plant={plant} me={me('planner')} go={() => {}} />);
    expect(text).toContain('NO APPROVED SHIFT');
    expect(text).toContain('no lot appears on a section tab');
  });
});

describe('The planner signs the shift off', () => {
  const report = (over: Record<string, unknown> = {}) => ({
    approval,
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
    entries: 17,
    reconciles: true,
    problems: [],
    ...over,
  });

  test('a planner is offered the signature a supervisor is only told about', async () => {
    mocked.shiftReport.mockResolvedValue(read(report()));

    const asPlanner = await render(<Report plant={plant} me={me('planner')} />);
    expect(words(asPlanner)).toContain('Confirm this shift');
    expect(button(asPlanner, 'Confirm these figures')).not.toBeNull();

    mocked.shiftReport.mockResolvedValue(read(report()));
    const asSupervisor = await render(<Report plant={plant} me={me('supervisor')} />);
    expect(button(asSupervisor, 'Confirm these figures')).toBeNull();
    expect(words(asSupervisor)).toContain('Only the planner who approves shifts can give it.');
    // The planner must not be told, directly above their own button, that only a planner may
    // press it.
    expect(words(asPlanner)).toContain('That signature is yours to give.');
    expect(words(asPlanner)).not.toContain('Only the planner who approves shifts can give it.');
  });

  test('confirming sends the note and reads the shift again', async () => {
    mocked.shiftReport.mockResolvedValue(read(report()));
    mocked.confirmShiftReport.mockResolvedValue({
      confirmationNo: 2,
      entries: 17,
      message: 'Shift confirmed at 17 entries: 2 completed, 1 partly done, 3 not started.',
    });

    const tree = await render(<Report plant={plant} me={me('planner')} />);
    await press(tree, 'Confirm these figures');
    expect(mocked.confirmShiftReport).toHaveBeenCalledWith('p1', '');
    expect(words(tree)).toContain('Shift confirmed at 17 entries');
    expect(mocked.shiftReport).toHaveBeenCalledTimes(2);
  });

  // The server would refuse each of these, so the screen shows the refusal rather than a button.
  test('a shift already confirmed is a sentence, not a button', async () => {
    mocked.shiftReport.mockResolvedValue(
      read(report({ confirmationState: { state: 'confirmed', since: 0 } })),
    );
    const tree = await render(<Report plant={plant} me={me('planner')} />);
    expect(words(tree)).toContain('already confirmed, and nothing has been reported since');
    expect(button(tree, 'Confirm these figures')).toBeNull();
  });

  test('a stale confirmation may be signed again, at the entry count it now has', async () => {
    mocked.shiftReport.mockResolvedValue(
      read(report({ confirmationState: { state: 'stale', since: 3 } })),
    );
    const tree = await render(<Report plant={plant} me={me('planner')} />);
    expect(button(tree, 'Confirm again at 17 entries')).not.toBeNull();
  });

  test('a refusal leaves the figures on the screen', async () => {
    mocked.shiftReport.mockResolvedValue(read(report()));
    mocked.confirmShiftReport.mockRejectedValue(
      new Error('Somebody confirmed this shift at these very figures. Refresh and read theirs.'),
    );
    const tree = await render(<Report plant={plant} me={me('planner')} />);
    await press(tree, 'Confirm these figures');
    const text = words(tree);
    expect(text).toContain('Somebody confirmed this shift at these very figures.');
    expect(text).toContain('Shift report');
  });
});
