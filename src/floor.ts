// Every call this app makes, in one place, named after the screen that needs it.
//
// The role is not worked out here. `GET /api/plants/:id/floor/me` answers role, landing screen,
// section and lanes in one read, computed by the same engine the server enforces with. A screen
// that decides for itself who an operator is will one day disagree with the server, and on this
// product that has already happened.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { read, write, type Read } from './api';
import type {
  Board,
  FloorLane,
  FloorMe,
  FloorRole,
  LiveFloor,
  OpenStop,
  Plant,
  PlanChange,
  Proposal,
  Reason,
  ReplanRequest,
  ScanAnswer,
  ShiftReport,
  SlipSheet,
} from './types';

export type View = 'operator' | 'floor' | 'report' | 'slips' | 'inbox' | 'planner';

// `sfHeader` in the prototype, exactly: the links each role gets, in that order.
const NAV: Record<FloorRole, [View, string][]> = {
  operator: [['operator', 'My section']],
  head: [
    ['floor', 'Live floor'],
    ['report', 'Shift report'],
  ],
  supervisor: [
    ['floor', 'Live floor'],
    ['report', 'Shift report'],
    ['slips', 'Lot slip reprint'],
  ],
  planner: [
    ['planner', 'Planning'],
    ['inbox', 'Re-plan requests'],
    ['floor', 'Live floor'],
    ['report', 'Shift report'],
  ],
};

export function navFor(role: FloorRole | null): [View, string][] {
  return role ? NAV[role] : [];
}

// Where a role opens, from the server's own answer. It speaks in screens -- dashboard, machine,
// floor -- and this app has no dashboard, so a planner opens on the first link its nav gives.
export function firstView(me: FloorMe): View {
  if (me.landing === 'machine') return 'operator';
  if (me.landing === 'floor') return 'floor';
  return navFor(me.role)[0]?.[0] ?? 'floor';
}

export const ROLE_NAME: Record<FloorRole, string> = {
  planner: 'Planner',
  supervisor: 'Supervisor',
  operator: 'Operator',
  head: 'Plant head',
};

// Only the sites that have machines. A depot has no floor, and offering one in the plant picker
// is offering a screen that can never fill.
export const plants = () => read<{ items: Plant[] }>('plants?kind=plant');

export const floorMe = (plant: string) => read<FloorMe>(`plants/${plant}/floor/me`);

// Which plant to open on.
//
// `/api/plants` answers in code order, and the first of four is not the one the operator stands
// in. A floor tablet that opens on somebody else's plant asks its user a question before it
// tells them anything, and the server already knows the answer: the plant where this login has
// a section and lanes. So the last working choice is remembered, and when there is none the
// plants are asked in turn until one answers with work.
const CHOSEN = 'factory-connect.plant';

export async function rememberPlant(id: string): Promise<void> {
  await AsyncStorage.setItem(CHOSEN, id);
}

export async function forgetPlant(): Promise<void> {
  await AsyncStorage.removeItem(CHOSEN);
}

export type Opened = { plant: Plant; me: FloorMe; stale: boolean; at: number };

export async function openOn(list: Plant[]): Promise<Opened | null> {
  if (!list.length) return null;
  const kept = await AsyncStorage.getItem(CHOSEN);
  const order = [...list].sort((a, b) => Number(b.id === kept) - Number(a.id === kept));
  let first: Opened | null = null;
  for (const plant of order) {
    let answer;
    try {
      answer = await floorMe(plant.id);
    } catch {
      continue; // One plant this login cannot read is no reason to show no plant at all.
    }
    const found: Opened = {
      plant,
      me: answer.data,
      stale: answer.stale,
      at: answer.at,
    };
    // A plant with lanes is where this person works. Anything else is only a fallback, and the
    // first one asked is the one to fall back to.
    if (answer.data.lanes.length) return found;
    first = first ?? found;
  }
  return first;
}

export const board = (plant: string, resource: string, machine: number) =>
  read<Board>(`plants/${plant}/machine-board?resource=${resource}&machine=${machine}`);

export const reasons = (plant: string, kind: 'sequence' | 'reject' | 'down') =>
  read<{ items: Reason[] }>(`plants/${plant}/shopfloor-reasons?kind=${kind}`);

export const liveFloor = (plant: string) => read<LiveFloor>(`plants/${plant}/live-floor`);

export type Lot = {
  resource: string;
  machine: number;
  lot: string;
  reason?: string;
};

export const scan = (plant: string, at: Lot) =>
  write<ScanAnswer>(`plants/${plant}/machine-board/scan`, at);

export const start = (plant: string, at: Lot) =>
  write<unknown>(`plants/${plant}/machine-board/start`, at);

export const end = (
  plant: string,
  at: {
    resource: string;
    machine: number;
    good: string;
    reject: string;
    reason?: string;
  },
) => write<unknown>(`plants/${plant}/machine-board/end`, at);

export const stop = (
  plant: string,
  at: { resource: string; machine: number; reason: string; minutes: number },
) => write<unknown>(`plants/${plant}/machine-board/stop`, at);

export const back = (plant: string, at: { resource: string; machine: number }) =>
  write<unknown>(`plants/${plant}/machine-board/return`, at);

// ---------- FC-3, the supervisor ----------
//
// Three reads and two writes, and not one of them decides anything. A supervisor confirms that
// a stop is real; the re-plan that follows is the planner's to answer. Recording a reissue says
// the floor was handed the corrected paper; it does not change the plan that made it wrong.

export const stops = (plant: string) =>
  read<{ items: OpenStop[] }>(`plants/${plant}/machine-stops`);

// Confirming is not fixing the machine. It is the supervisor saying this stop is real and the
// schedule should be looked at, and the server raises the re-plan request from that.
export const confirmStop = (plant: string, event: string) =>
  write<unknown>(`plants/${plant}/machine-stops/${event}/confirm`, {});

export const shiftReport = (plant: string) => read<ShiftReport>(`plants/${plant}/shift-report`);

export const slips = (plant: string) => read<SlipSheet>(`plants/${plant}/slip-reprints`);

export const reissue = (plant: string, lots: string[]) =>
  write<SlipSheet>(`plants/${plant}/slip-reprints`, { lots });

// ---------- FC-5, the planner ----------
//
// Four calls, and only two of them decide anything. Reading the inbox and reading one proposal
// write nothing at all -- the proposal is replayed from the approved revision and what has been
// reported, every single time, so two planners reading the same request a minute apart are each
// shown the floor as it is rather than as it was when the stop was confirmed.
//
// Accept is handed back the pair it was drawn against. That is not belt and braces, it is the
// whole safety of the route: the planner is agreeing to a plan they were shown, and if the floor
// has reported since or somebody has approved a revision, the right answer is no.

export const replanRequests = (plant: string) =>
  read<{ items: ReplanRequest[] }>(`plants/${plant}/replan-requests`);

export const replanProposal = (plant: string, request: string) =>
  read<Proposal>(`plants/${plant}/replan-requests/${request}`);

export const acceptReplan = (
  plant: string,
  request: string,
  against: { revision: number; events: number },
) =>
  write<{ revision: number; requestNo: number; message: string }>(
    `plants/${plant}/replan-requests/${request}/accept`,
    against,
  );

export const dismissReplan = (plant: string, request: string, reason: string) =>
  write<{ requestNo: number; message: string }>(
    `plants/${plant}/replan-requests/${request}/dismiss`,
    { reason },
  );

// The planner's signature on the shift. A supervisor closes runs; they do not sign the shift
// off, and the server enforces that with `shopfloor.confirm` -- so this is the one act FC-3 had
// to leave on the screen as a sentence.
export const confirmShiftReport = (plant: string, note: string) =>
  write<{ confirmationNo: number; entries: number; message: string }>(
    `plants/${plant}/shift-report/confirm`,
    { note },
  );

// ---------- The sentences the planner's screens print ----------
//
// Pure, and tested, for the same reason `laneLine` is: "Moved to machine 2" and "2 made here, 4
// moved as 15627620-B" are the difference between a planner understanding what they are about to
// approve and pressing a button over a table of timestamps.

export const laneOf = (row: { resource_name: string; machine: number | null }) =>
  `${row.resource_name}${row.machine === null ? ' · whole group' : ` · ${row.machine}`}`;

export function requestAnswer(row: ReplanRequest): string {
  if (row.state === 'open') return 'Waiting';
  if (row.state === 'accepted')
    return `Revision ${row.accepted_revision}${row.decided_by_name ? ` · ${row.decided_by_name}` : ''}`;
  return `Left as it is · ${row.dismiss_reason}`;
}

export function changeLine(c: PlanChange): string {
  if (c.kind === 'split')
    return `${c.done} made here, ${c.remaining} moved as ${c.segment ?? 'a new segment'}`;
  if (c.kind === 'moved') return `Moved to machine ${c.toMachine}`;
  // One minute later is not "1 minute(s)". The engine counts whole minutes, so this is only
  // about reading it aloud.
  return `Starts ${c.minutes} ${c.minutes === 1 ? 'minute' : 'minutes'} later`;
}

export const machineLine = (c: PlanChange): string =>
  c.fromMachine === c.toMachine ? String(c.fromMachine) : `${c.fromMachine} → ${c.toMachine}`;

// `confirmProblems` in `packages/engines/shiftreport.mjs`, read on this side of the wire. The
// server checks all three again -- it has to -- but a button the server is certain to refuse is
// a button that should not be offered, and the refusal it would give is the sentence to show
// instead.
export function confirmBlocker(report: ShiftReport): string {
  if (!report.totals || !report.totals.planned)
    return 'There is nothing to confirm: no lot in this revision reaches a machine.';
  if (report.reconciles === false)
    return 'These figures do not add up. Nothing may be confirmed until they do.';
  if (report.confirmationState?.state === 'confirmed')
    return 'This shift is already confirmed, and nothing has been reported since.';
  return '';
}

// ---------- What a lane says on the live floor ----------
//
// The engine answers a state and the clocks behind it; the sentence under the machine's name is
// the screen's. It is a pure function and tested, because "Nothing reported for 41 min" and
// "Running for 41 min" are the difference between walking over and not, and a screen that gets
// that from a chain of `&&` in a JSX line gets it wrong eventually.

export const LANE_STATE: Record<FloorLane['state'], string> = {
  down: 'Down',
  running: 'Running',
  silent: 'Not reported',
  idle: 'Idle',
  no_work: 'No work today',
  done: 'Done',
};

// Past an hour a bare minute count stops being a quantity anybody can read. On LIVE, 30 Dec 2026,
// a Barjora lane said "Nothing reported for 209132 min" -- true, and useless. The web says
// "3485 h 32 min" for the same fact (`apps/web/src/floor.tsx`), and the two screens are read by
// the same supervisor, so this is deliberately the same arithmetic and the same words.
//
// Under an hour nothing changes: "41 min" was already the right sentence, which is exactly why
// the test on 41 stayed green while the screen was unreadable.
const minutes = (n: number | null) => {
  if (n === null) return '';
  const v = Math.round(n);
  if (v < 60) return `${v} min`;
  return `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, '0')} min`;
};

export function laneLine(lane: FloorLane): string {
  switch (lane.state) {
    case 'down':
      // The reason is the supervisor's own words from the stop; without one the lane still
      // says it is down rather than saying nothing.
      return [
        lane.stop?.reason || 'Reported down',
        minutes(lane.downFor) && `down ${minutes(lane.downFor)}`,
      ]
        .filter(Boolean)
        .join(' · ');
    case 'running':
      return lane.runningFor === null ? 'Running' : `Running for ${minutes(lane.runningFor)}`;
    case 'silent':
      return lane.silentFor === null
        ? 'Nothing reported this shift'
        : `Nothing reported for ${minutes(lane.silentFor)}`;
    case 'done':
      return `All ${lane.jobs} lots finished`;
    case 'no_work':
      return 'No lots released to this machine today';
    default:
      return lane.open > 0 ? `Idle · ${lane.open} to make` : 'Idle';
  }
}

// `SF_SECTIONS.map(...)` in the prototype: the floor is read section by section, in the order
// the lanes come back, and a lane whose section nobody has set still has to appear somewhere.
export function bySection(lanes: FloorLane[]): { name: string; lanes: FloorLane[] }[] {
  const order: string[] = [];
  const found = new Map<string, FloorLane[]>();
  for (const lane of lanes) {
    const name = lane.section || 'No section';
    if (!found.has(name)) {
      found.set(name, []);
      order.push(name);
    }
    found.get(name)!.push(lane);
  }
  return order.map((name) => ({ name, lanes: found.get(name)! }));
}

export type { Read };

// ---------- Scanning a lot slip ----------
//
// The scan is the gate in front of START, and the gate is `ok`, not the 200. The server checks
// the same thing again when START is pressed -- it has to, because between the scan and the tap
// another operator may have finished the upstream batch or the planner may have approved a new
// revision -- but the screen must not offer a button the server is going to refuse.

export type Scanned = { lot: string; message: string } | null;

export function scanOutcome(
  lot: string,
  answer: ScanAnswer,
): { scanned: Scanned; note: string; needsReason: boolean } {
  return {
    scanned: answer.ok ? { lot, message: answer.message } : null,
    note: answer.message,
    needsReason: !!answer.needsReason,
  };
}

// START is offered only for the lot that was actually matched, on a machine that is not down.
// Choosing another lot after a good scan drops the match: that scan was about the other slip.
export function canStart(
  scanned: Scanned,
  lotId: string,
  input: { stopped: boolean; busy: boolean },
): boolean {
  if (input.stopped || input.busy) return false;
  return !!scanned && scanned.lot === lotId;
}

// ---------------------------------------------------------------------------------------------
// What the floor's own clock says about one operation.
//
// The numbers come from the server, which gets them from `runTimes` in
// `packages/engines/report.mjs`. Nothing here recomputes a duration: this app has been wrong
// once already by copying an engine's arithmetic and dropping a term, and a screen that does its
// own sums is a second record of the same fact.

type Timed = {
  startedAt: string | null;
  endedAt: string | null;
  minutes: number | null;
  runs: number;
  running: boolean;
};

// The tablet's own wall clock. An operator reads "started 18:27" against the clock on the wall
// behind them, so the planner's UTC convention would be off by the plant's offset here.
export const clockOf = (value: string | null) =>
  value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

// An operation still being worked on has no total yet, and one that was over in seconds did not
// take "0 min". Both are said in words rather than printed as a misleading number.
export function took(row: Timed): string {
  if (row.running) return 'running';
  if (row.minutes === null || !row.runs) return '';
  const m = Math.round(row.minutes);
  if (m < 1) return 'under a minute';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

// One line for a job card: when it started, when it ended, how long it took. An operation that
// has never been run returns nothing at all, so the card does not grow a row of dashes.
export function runLine(row: Timed): string {
  if (!row.runs) return '';
  const parts = [`Started ${clockOf(row.startedAt)}`];
  if (row.endedAt) parts.push(`ended ${clockOf(row.endedAt)}`);
  const taken = took(row);
  if (taken) parts.push(taken);
  // Two runs on one operation is ordinary -- part of a batch reported, the rest later -- and a
  // single total that quietly covers both would be read as one run.
  if (row.runs > 1) parts.push(`over ${row.runs} runs`);
  return parts.join(' · ');
}
