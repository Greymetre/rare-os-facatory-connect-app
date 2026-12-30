// What the server actually answers, named as the server names it. Nothing here is invented: each
// field is one the API returns today, so a screen that reads a field no endpoint sends fails the
// type check instead of rendering an empty box.

// Who is signed in, as the identity token says. `/api/me` is the browser's answer and returns a
// null user to a device token, so the app never asks it.
export type Who = { name: string; email: string };

export type Plant = { id: string; name: string; code: string; kind?: string };

export type FloorRole = 'planner' | 'supervisor' | 'operator' | 'head';

export type Section = {
  id: string;
  code: string;
  name: string;
  position: number;
};

// One place an operator can stand: a resource with three machines is three lanes. The engine
// splits them and, for an operator, keeps only the lanes of the section they are posted to.
export type SectionLane = {
  id: string;
  name: string;
  resourceId: string;
  resourceCode: string;
  machine: number;
  sectionId: string | null;
  sectionCode: string | null;
  sectionName: string | null;
  sectionPosition: number | null;
};

// `GET /api/plants/:plantId/floor/me` -- role, landing screen, section and lanes in one read, so
// no screen works any of that out for itself. `problem` is the sentence to show when the answer
// is "nothing, and here is why": not posted to a section, no sections in this plant, and so on.
export type FloorMe = {
  plant: { id: string; code: string; name: string };
  role: FloorRole | null;
  landing: 'dashboard' | 'machine' | 'floor' | null;
  readOnly: boolean;
  section: Section | null;
  lanes: SectionLane[];
  problem: string | null;
};

export type Lane = {
  lotId: string;
  parentLot: string;
  sequence: number;
  operationCode: string;
  plannedQuantity: number;
  inputQuantity: number;
  open: number;
  good: number;
  reject: number;
  plannedStart: string;
  status: 'waiting' | 'running' | 'paused' | 'done';
  upstreamReady: boolean;
  // What this operation's own runs say about its clock. `minutes` counts only runs that have
  // closed, so an operation somebody is still working on has no total yet -- see `runTimes` in
  // `packages/engines/report.mjs`, which is the one place that decides this.
  startedAt: string | null;
  endedAt: string | null;
  minutes: number | null;
  runs: number;
  running: boolean;
};

export type Approval = {
  id: string;
  revision: number | string;
  shift_name: string;
  shift_sequence: number | string;
  starts_at: string;
  ends_at: string;
  shift_date: string;
};

// `laneOf` plus the lane number the board was asked for.
export type LaneHead = {
  id: string;
  code: string;
  name: string;
  machine_count: number | string;
  section_id: string | null;
  section_name: string | null;
  machine: number;
};

// A row of `report_sessions` that has not ended.
export type RunningSession = {
  id: string;
  lot_id: string;
  sequence: number | string;
  resource_id: string;
  machine: number | string;
  started_at: string;
  ended_at: string | null;
  sequence_reason_name: string | null;
  started_by_name: string | null;
};

export type Stop = {
  id: string;
  event_no: number | string;
  resource_id: string;
  machine: number | string | null;
  reason: string | null;
  started_at: string;
  expected_back_at: string | null;
  returned_at: string | null;
  confirmed_at: string | null;
};

export type Board = {
  approval: Approval | null;
  lane: LaneHead | null;
  jobs: Lane[];
  next: Lane | null;
  running: RunningSession | null;
  stop: Stop | null;
  problems: string[];
};

export type Reason = { id: string; code: string; name: string; kind: string };

// `checkScan` answers a question, and it answers it with **`ok`**. The 200 only says "I heard
// you": a lot whose upstream batch is unfinished, a machine reported down, and a lot released
// to somebody else all come back 200 with `ok: false` and the sentence to show. A screen that
// reads the message and not the flag unlocks START on a refusal, which is the one thing the
// scan step exists to prevent.
export type ScanAnswer = {
  ok: boolean;
  message: string;
  needsReason?: boolean;
  lotId?: string;
  sequence?: number;
  sequenceReasonId?: string | null;
};

// One machine-lane on the live floor, as `liveFloor` builds it.
export type FloorLane = {
  resourceId: string;
  resource: string;
  section: string;
  machine: number;
  state: 'down' | 'silent' | 'running' | 'idle' | 'no_work' | 'done';
  stop: { eventNo: number; reason: string } | null;
  downFor: number | null;
  lotId: string | null;
  runningFor: number | null;
  silentFor: number | null;
  jobs: number;
  open: number;
  good: number;
  reject: number;
};

export type LiveFloor = {
  approval: Approval | null;
  lanes: FloorLane[];
  counts: {
    down: number;
    silent: number;
    running: number;
    idle: number;
    lanes: number;
  } | null;
  lots: {
    parentLot: string;
    operations: number;
    completed: number;
    late: number;
    good: number;
    reject: number;
    planned: number;
    done: boolean;
    onPlan: boolean;
  }[];
  lotCounts: {
    lots: number;
    done: number;
    onPlan: number;
    behind: number;
  } | null;
  problems: string[];
};

// ---------- FC-3, the supervisor ----------

// `openStops` in `packages/engines/stop.mjs`: every lane standing still, longest first.
// `overdue` says the stop has outlived its own guess -- it does not reopen the lane, it is
// there so somebody walks over and asks.
export type OpenStop = {
  id: string;
  eventNo: number;
  resourceId: string;
  resource: string;
  machine: number | null;
  reason: string;
  startedAt: string;
  expectedReturnAt: string | null;
  confirmedAt: string | null;
  confirmedBy: string;
  reportedBy: string;
  downMinutes: number;
  overdue: boolean;
};

// One released operation in the shift, as `shiftReport` builds it.
export type ReportRow = {
  lotId: string;
  parentLot: string;
  segment: boolean;
  sequence: number;
  operationCode: string;
  state: 'completed' | 'partly_done' | 'not_started';
  planned: number;
  toMake: number;
  good: number;
  reject: number;
  open: number;
  plannedStart: string;
  plannedFinish: string;
  // What this operation's own runs say about its clock. `minutes` counts only runs that have
  // closed, so an operation somebody is still working on has no total yet -- see `runTimes` in
  // `packages/engines/report.mjs`, which is the one place that decides this.
  startedAt: string | null;
  endedAt: string | null;
  minutes: number | null;
  runs: number;
  running: boolean;
};

export type ShiftReport = {
  approval: Approval | null;
  rows: ReportRow[];
  held: { lotId: string; reason: string }[];
  totals: {
    planned: number;
    completed: number;
    partlyDone: number;
    notStarted: number;
    heldOperations: number;
    plannedQuantity: number;
    good: number;
    reject: number;
    open: number;
  } | null;
  carry?: {
    rows: ReportRow[];
    totals: { operations: number; lots: number; quantity: number };
  };
  entries?: number;
  // A signature is true of the floor as it was when it was given. Anything reported after it
  // makes it a statement about a shift that no longer exists, so it goes stale rather than
  // being quietly recomputed.
  confirmationState?: { state: 'none' | 'confirmed' | 'stale'; since: number };
  reconciles?: boolean;
  problems: string[];
};

// `paperChanges`: which paper the last re-plan made wrong. The plan on a screen can be
// replaced; the slip already walking round the plant cannot.
export type SlipChange = {
  lotId: string;
  parentLot: string;
  segment: boolean;
  kind: 'new' | 'quantity' | 'route' | 'withdrawn';
  wasQuantity: number | null;
  nowQuantity: number | null;
  route: string | null;
  sentence: string;
  done: boolean;
};

export type SlipSheet = {
  approval: (Approval & { revision: number | string }) | null;
  previous: number | null;
  items: SlipChange[];
  outstanding?: number;
  recorded: { lot_id: string; recorded_at?: string }[];
  summary: { total: number; toPrint: number; toCollect: number };
  problems: string[];
};

// ---------- FC-5, the planner ----------

// `GET /api/plants/:plantId/replan-requests`. A supervisor confirming a machine stop does not
// re-plan the plant; it asks a question, and this row is the question. Nothing here is the
// answer and nothing here is a plan: the proposal is replayed on every read and never stored,
// which is why the baseline pair below is the only thing worth keeping about when it was asked.
export type ReplanRequest = {
  id: string;
  request_no: number;
  state: 'open' | 'accepted' | 'dismissed';
  // The stop that raised it.
  event_no: number;
  reason: string;
  machine: number | null;
  resource_name: string;
  started_at: string;
  expected_return_at: string;
  returned_at: string | null;
  // What the floor was working to at that moment.
  baseline_revision: number;
  baseline_events: number;
  raised_at: string;
  raised_by_name: string | null;
  // How it was answered, if it has been.
  decided_by_name: string | null;
  accepted_revision: number | null;
  dismiss_reason: string;
};

// One operation the proposal would move. `replan` in `packages/engines/replan.mjs` decides these;
// this app only prints them.
export type PlanChange = {
  kind: 'split' | 'moved' | 'delayed';
  lotId: string;
  segment?: string;
  sequence: number;
  operationCode: string;
  done?: number;
  remaining?: number;
  fromMachine: number;
  toMachine: number;
  was: string;
  now: string;
  minutes?: number;
};

// `GET /api/plants/:plantId/replan-requests/:requestId`.
//
// `against` is the pair Accept has to be handed back -- the revision the proposal was drawn from
// and how many entries the shift had then. If either has moved while the planner was reading,
// the server refuses, because what is on their screen is a plan for a floor that has changed.
//
// When no shift is approved at all there is nothing to replay, so the server answers the request
// and a problem and nothing else. Hence the three optional fields: a screen that assumes them
// renders an empty table instead of the sentence that explains it.
export type Proposal = {
  request: ReplanRequest;
  problems: string[];
  against?: { revision: number; events: number };
  changes?: PlanChange[];
  summary?: {
    jobs: number;
    split: number;
    moved: number;
    delayed: number;
    unchanged: number;
    lastFinish: string;
  };
};
