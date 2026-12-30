// FC-3. The two rules the live floor owns: what a lane says under its name, and how the floor
// is grouped. Both are pure, because "Nothing reported for 41 min" and "Running for 41 min"
// decide whether somebody walks over, and that decision should not live inside a JSX line.

import { LANE_STATE, bySection, laneLine, runLine, took } from '../src/floor';
import type { FloorLane } from '../src/types';

const lane = (over: Partial<FloorLane> = {}): FloorLane => ({
  resourceId: 'r1',
  resource: 'Quilting',
  section: 'Quilting and decorative',
  machine: 1,
  state: 'idle',
  stop: null,
  downFor: null,
  lotId: null,
  runningFor: null,
  silentFor: null,
  jobs: 0,
  open: 0,
  good: 0,
  reject: 0,
  ...over,
});

describe('what a lane says', () => {
  test('a stop speaks in the supervisor’s own words, with the clock', () => {
    expect(
      laneLine(
        lane({
          state: 'down',
          stop: { eventNo: 7, reason: 'Needle broken' },
          downFor: 41.4,
        }),
      ),
    ).toBe('Needle broken · down 41 min');
  });

  test('a stop with no reason still says it is down', () => {
    expect(laneLine(lane({ state: 'down', stop: { eventNo: 7, reason: '' }, downFor: 5 }))).toBe(
      'Reported down · down 5 min',
    );
  });

  test('silence is named as silence, not as idle', () => {
    expect(laneLine(lane({ state: 'silent', silentFor: 41 }))).toBe('Nothing reported for 41 min');
  });

  // The fault this test file had: every clock in it was small enough to read as minutes, so the
  // suite was green while a Barjora lane said "Nothing reported for 209132 min" on LIVE. Past an
  // hour the sentence has to roll, and it has to roll the way the web rolls it -- the same
  // supervisor reads both screens, and one fact must not be said two ways.
  test('a gap past an hour is said in hours, as the web says it', () => {
    expect(laneLine(lane({ state: 'silent', silentFor: 60 }))).toBe(
      'Nothing reported for 1 h 00 min',
    );
    expect(laneLine(lane({ state: 'silent', silentFor: 59 }))).toBe('Nothing reported for 59 min');
    expect(laneLine(lane({ state: 'silent', silentFor: 209132 }))).toBe(
      'Nothing reported for 3485 h 32 min',
    );
    // The minutes are padded, so 2 h 05 never reads as 2 h 5.
    expect(laneLine(lane({ state: 'silent', silentFor: 125 }))).toBe(
      'Nothing reported for 2 h 05 min',
    );
    // Every clock on this screen rolls, not only the silent one.
    expect(laneLine(lane({ state: 'running', runningFor: 95, lotId: '15627620' }))).toBe(
      'Running for 1 h 35 min',
    );
    expect(
      laneLine(lane({ state: 'down', stop: { eventNo: 7, reason: 'Belt' }, downFor: 180 })),
    ).toBe('Belt · down 3 h 00 min');
  });

  test('a lane that has said nothing at all has no clock to show', () => {
    expect(laneLine(lane({ state: 'silent', silentFor: null }))).toBe(
      'Nothing reported this shift',
    );
  });

  test('running reads as running, with how long', () => {
    expect(laneLine(lane({ state: 'running', runningFor: 12.6, lotId: '15627620' }))).toBe(
      'Running for 13 min',
    );
  });

  test('no work and done are different sentences', () => {
    expect(laneLine(lane({ state: 'no_work' }))).toBe('No lots released to this machine today');
    expect(laneLine(lane({ state: 'done', jobs: 3 }))).toBe('All 3 lots finished');
  });

  test('idle says what is left when there is something left', () => {
    expect(laneLine(lane({ state: 'idle', open: 4 }))).toBe('Idle · 4 to make');
    expect(laneLine(lane({ state: 'idle', open: 0 }))).toBe('Idle');
  });

  test('every state the engine can answer has a pill word', () => {
    const states: FloorLane['state'][] = ['down', 'silent', 'running', 'idle', 'no_work', 'done'];
    for (const s of states) expect(LANE_STATE[s]).toBeTruthy();
  });
});

describe('grouping the floor', () => {
  test('sections keep the order the server sent them in', () => {
    const got = bySection([
      lane({ section: 'Bonding', machine: 1 }),
      lane({ section: 'Quilting and decorative', machine: 1 }),
      lane({ section: 'Bonding', machine: 2 }),
    ]);
    expect(got.map((g) => g.name)).toEqual(['Bonding', 'Quilting and decorative']);
    expect(got[0].lanes).toHaveLength(2);
  });

  test('a lane whose section nobody has set still appears', () => {
    const got = bySection([lane({ section: '' })]);
    expect(got).toHaveLength(1);
    expect(got[0].name).toBe('No section');
    expect(got[0].lanes).toHaveLength(1);
  });

  test('no lanes is no sections, not one empty one', () => {
    expect(bySection([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// How long a lot took, said in words. The server does the arithmetic (`runTimes` in
// `packages/engines/report.mjs`); these rules decide only what an operator reads, and the whole
// point of them is the three cases where a number would mislead.

const timed = (over: Partial<Parameters<typeof took>[0]> = {}) => ({
  startedAt: '2026-12-29T12:57:00.000Z',
  endedAt: '2026-12-29T13:00:00.000Z',
  minutes: 3,
  runs: 1,
  running: false,
  ...over,
});

describe('how long it took', () => {
  it('says the minutes of a finished run', () => {
    expect(took(timed())).toBe('3 min');
  });

  it('spells out hours past sixty minutes', () => {
    expect(took(timed({ minutes: 95 }))).toBe('1 h 35 min');
  });

  it('says "running" instead of a total nobody can have yet', () => {
    expect(took(timed({ running: true, endedAt: null, minutes: 0 }))).toBe('running');
  });

  it('does not report "0 min" for a run that was over in seconds', () => {
    expect(took(timed({ minutes: 0.4 }))).toBe('under a minute');
  });

  it('says nothing at all about an operation nobody has run', () => {
    expect(took(timed({ minutes: null, runs: 0 }))).toBe('');
  });
});

describe('the run line on a job card', () => {
  it('names the start, the end and the time taken', () => {
    expect(runLine(timed())).toContain('Started');
    expect(runLine(timed())).toContain('3 min');
  });

  it('leaves the end out while the lot is still running', () => {
    const line = runLine(timed({ running: true, endedAt: null, minutes: 0 }));
    expect(line).toContain('running');
    expect(line).not.toContain('ended');
  });

  it('says how many runs a total covers, so it is not read as one', () => {
    expect(runLine(timed({ runs: 2, minutes: 33 }))).toContain('over 2 runs');
  });

  it('is empty for a lot that has never been started, so the card stays short', () => {
    expect(runLine(timed({ runs: 0, minutes: null, startedAt: null, endedAt: null }))).toBe('');
  });
});
