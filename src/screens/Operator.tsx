// `sfOperatorView`: the section tab. One machine strip, the shift's lots on the left, and the one
// action the operator can take right now on the right.
//
// Two rules that the prototype carried and the server now owns, repeated here only as layout:
// START stays greyed until a scan matches, and a lot whose upstream batch is not finished says so
// instead of offering itself. The server checks both again; the screen never decides.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PermissionsAndroid,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SCAN_TEXT, Scanner } from './Scanner';
import { lensShouldBeOpen, lotInCode } from '../scan';
import { Button, Card, ErrorBox, Field, H1, H2, Muted, Note, Pill, Select, Small } from '../ui';
import { colour, text, WIDE_AT } from '../theme';
import * as floor from '../floor';
import type { Board, FloorLane, FloorMe, Lane, Plant, Reason, SectionLane } from '../types';

const keyOf = (job: Lane) => job.lotId + '#' + job.sequence;

// `liveFloor` speaks in six states; the strip prints them the way the floor says them out loud.
// `silent` is the one worth the extra word: the machine is not down and not finished, it has
// simply said nothing since the shift began, and that is what somebody should walk over to.
const STATE: Record<FloorLane['state'], string> = {
  down: 'Down',
  running: 'Running',
  silent: 'Not reported',
  idle: 'Idle',
  no_work: 'No work today',
  done: 'Done',
};

export function Operator({ plant, me }: { plant: Plant; me: FloorMe }) {
  // The lanes come from `floor/me`: one per machine of each resource, already cut down to the
  // section this person is posted to. The app does not do that arithmetic or that filtering.
  const spots: SectionLane[] = me.lanes;
  const [at, setAt] = useState<SectionLane | null>(spots[0] ?? null);
  const [board, setBoard] = useState<Board | null>(null);
  // What every machine on the strip is doing. The prototype puts the state under each machine's
  // name, and that line is the reason the strip exists: an operator walking up to the tab wants
  // to see which of their machines is stopped without tapping each one.
  const [states, setStates] = useState<Record<string, FloorLane['state']>>({});
  const [chosen, setChosen] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  // The scan answer. `message` is shown where the prototype shows `.sf-feedback`; `needsReason`
  // opens the out-of-sequence reason, which is the only way START unlocks out of order.
  const [scanned, setScanned] = useState<{
    lot: string;
    message: string;
  } | null>(null);
  const [scanNote, setScanNote] = useState('');
  const [needsReason, setNeedsReason] = useState(false);
  const [sequenceReason, setSequenceReason] = useState('');

  const [good, setGood] = useState('');
  const [reject, setReject] = useState('0');
  const [rejectReason, setRejectReason] = useState('');

  // The lens. It is opened by a tap, never on its own: a camera that starts itself every time
  // an operator picks a lot is a camera pointing at a shop floor all shift.
  const [lensWanted, setLensWanted] = useState(false);
  const [camera, setCamera] = useState<'unknown' | 'allowed' | 'denied'>('unknown');
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLot, setManualLot] = useState('');

  const [downOpen, setDownOpen] = useState(false);
  const [downReason, setDownReason] = useState('');
  const [downMinutes, setDownMinutes] = useState('120');

  const [reasons, setReasons] = useState<{
    sequence: Reason[];
    reject: Reason[];
    down: Reason[];
  }>({
    sequence: [],
    reject: [],
    down: [],
  });

  const screen = useWindowDimensions();
  const wide = screen.width >= WIDE_AT;
  // `.sf-jobs{max-height:calc(100vh - 455px);min-height:210px;overflow:auto}`. The list scrolls
  // inside its own card so the action card stays where the operator's hand expects it. The
  // bound belongs on a phone as much as on a tablet, and for a harder reason: a Quilting
  // machine's shift had thirteen lots, and unbounded they all fell between the operator and
  // the only thing they came to the screen to do. Eight swipes to reach START.
  const jobsHeight = Math.max(210, screen.height - 455);
  // `.sf-action .sf-button.big{position:sticky;bottom:0}`. RN has no sticky, so the card is cut
  // the same way the list is: everything above START scrolls inside its own box and START is
  // left outside it, at the card's foot. Without this the camera box pushes START off a tablet
  // screen, and the one button the operator is reaching for is the one they cannot see. The
  // 90 is what the lot line, START and the margins around them take, measured on the 10in
  // tablet the handover tests on: enough that the card ends above the screen's edge, gesture
  // bar included, and not so much that the box cuts the last button in half.
  const actionHeight = Math.max(210, jobsHeight - 90);
  // Open, the lens takes whatever the box has left once the feedback line and the one button
  // under it are paid for. A preview taller than that hides its own Close button, which leaves
  // an operator holding a tablet with a camera running and no way out of it that they can see.
  const lensHeight = wide ? Math.max(150, actionHeight - 101) : 200;
  // `adjustResize` shrinks the window when the keyboard opens, so this box shrinks with it;
  // the ref is what brings the manual field back above the keys.
  const actionScroll = useRef<ScrollViewInstance>(null);

  const say = (e: unknown) => setProblem(e instanceof Error ? e.message : String(e));

  const loadBoard = useCallback(async () => {
    if (!at) return;
    try {
      const answer = await floor.board(plant.id, at.resourceId, at.machine);
      setBoard(answer.data);
      setProblem('');
    } catch (e) {
      say(e);
    }
  }, [plant.id, at]);

  const loadStates = useCallback(async () => {
    try {
      const answer = await floor.liveFloor(plant.id);
      const by: Record<string, FloorLane['state']> = {};
      for (const lane of answer.data.lanes) by[lane.resourceId + '#' + lane.machine] = lane.state;
      setStates(by);
    } catch {
      // The strip still works without it: every machine keeps its name and the chosen one still
      // shows its own board. A failed extra read must not empty a screen that already has one.
    }
  }, [plant.id]);

  const loadReasons = useCallback(async () => {
    try {
      const [sequence, rejects, down] = await Promise.all([
        floor.reasons(plant.id, 'sequence'),
        floor.reasons(plant.id, 'reject'),
        floor.reasons(plant.id, 'down'),
      ]);
      setReasons({
        sequence: sequence.data.items,
        reject: rejects.data.items,
        down: down.data.items,
      });
      setDownReason((held) => held || down.data.items[0]?.code || '');
    } catch (e) {
      say(e);
    }
  }, [plant.id]);

  useEffect(() => {
    void loadReasons();
  }, [loadReasons]);

  // A plant change hands down a new lane list; the lane held from the last plant is not in it.
  useEffect(() => {
    setAt((held) => spots.find((s) => s.id === held?.id) ?? spots[0] ?? null);
  }, [spots]);

  useEffect(() => {
    void loadBoard();
    void loadStates();
  }, [loadBoard, loadStates]);

  // Moving to another machine drops everything that belonged to the last one. A scan that
  // unlocked START on Bonding must not unlock it on Quilting.
  useEffect(() => {
    setChosen(null);
    setScanned(null);
    setScanNote('');
    setNeedsReason(false);
    setSequenceReason('');
    setLensWanted(false);
    setManualLot('');
  }, [at]);

  // A fresh `[]` on every render would make every memo below it recompute forever.
  const jobs = useMemo(() => board?.jobs ?? [], [board]);
  const running = board?.running ?? null;
  const next = board?.next ?? null;
  const job = useMemo(
    () =>
      jobs.find((j) => keyOf(j) === chosen) ??
      (running
        ? jobs.find(
            (j) => j.lotId === running.lot_id && Number(j.sequence) === Number(running.sequence),
          )
        : null) ??
      null,
    [jobs, chosen, running],
  );

  // The open quantity the END form starts with, the same number the server will check against.
  useEffect(() => {
    if (job && running && job.lotId === running.lot_id) setGood(String(job.open));
  }, [job, running]);

  async function act(what: () => Promise<unknown>) {
    setBusy(true);
    setProblem('');
    try {
      await what();
      await loadBoard();
      await loadStates();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  }

  async function toggleLens() {
    if (lensWanted) {
      setLensWanted(false);
      return;
    }
    setProblem('');
    if (camera !== 'allowed') {
      let granted = false;
      try {
        granted =
          (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)) ===
          PermissionsAndroid.RESULTS.GRANTED;
      } catch {
        granted = false;
      }
      if (!granted) {
        // A refused permission and a tablet with no camera arrive the same way, and the operator
        // can do nothing about either. Say what still works, and open the typed path for them.
        setCamera('denied');
        setScanNote(SCAN_TEXT.denied);
        setScanned(null);
        setManualOpen(true);
        return;
      }
      setCamera('allowed');
    }
    setScanNote(SCAN_TEXT.aiming);
    setLensWanted(true);
  }

  // Android's reader fires again and again while the code is in frame. The first one closes the
  // lens, which is what keeps a second lot from being confirmed by the same sweep of the hand.
  function readCode(raw: string) {
    if (busy) return;
    const lot = lotInCode(raw);
    if (!lot) {
      setScanNote(SCAN_TEXT.unreadable);
      setScanned(null);
      return;
    }
    setLensWanted(false);
    void doScan(lot);
  }

  async function doScan(lot: string) {
    setBusy(true);
    setProblem('');
    try {
      const answer = await floor.scan(plant.id, {
        resource: at!.resourceId,
        machine: at!.machine,
        lot,
        reason: sequenceReason || undefined,
      });
      const outcome = floor.scanOutcome(lot, answer);
      setScanNote(outcome.note);
      setNeedsReason(outcome.needsReason);
      setScanned(outcome.scanned);
    } catch (e) {
      setScanned(null);
      say(e);
    } finally {
      setBusy(false);
      // The server's sentence is printed at the top of the box. If the operator reached the
      // manual field by scrolling, that is exactly where they are not looking, so the box is
      // brought back to it -- a refusal nobody reads is a refusal that did not happen.
      actionScroll.current?.scrollTo({ y: 0, animated: true });
    }
  }

  const statusOf = (x: Lane) =>
    x.status === 'done'
      ? 'Done'
      : x.status === 'running'
        ? 'Running'
        : next && keyOf(next) === keyOf(x)
          ? 'Next'
          : x.status === 'paused'
            ? 'Part done'
            : 'Waiting';

  const lensOpen = lensShouldBeOpen({
    wanted: lensWanted,
    hasPermission: camera === 'allowed',
    running: !!running,
    stopped: !!board?.stop,
  });

  const title = me.section?.name ?? board?.lane?.section_name ?? 'My section';
  const revision = board?.approval ? String(board.approval.revision) : '—';

  return (
    <View>
      {/* `.sf-title` */}
      <View style={[st.title, wide ? null : st.titleNarrow]}>
        <View style={st.titleText}>
          <Small>{`SECTION TAB · APPROVED REVISION ${revision}`}</Small>
          <H1>{title}</H1>
        </View>
        <Button
          label="Machine down"
          kind="danger"
          disabled={!at || busy}
          onPress={() => setDownOpen((open) => !open)}
        />
      </View>

      {problem ? <ErrorBox>{problem}</ErrorBox> : null}
      {board?.problems.length ? <ErrorBox>{board.problems.join(' ')}</ErrorBox> : null}

      {downOpen && at ? (
        <Card>
          <H2>Report machine down</H2>
          <Select
            label="Reason"
            value={downReason}
            onChange={setDownReason}
            options={reasons.down.map((r) => ({ value: r.code, label: r.name }))}
          />
          <Field
            label="Expected back in minutes"
            value={downMinutes}
            onChangeText={setDownMinutes}
            keyboardType="number-pad"
          />
          <Button
            label="Send for supervisor confirmation"
            kind="danger"
            disabled={busy || !downReason}
            onPress={() =>
              act(async () => {
                await floor.stop(plant.id, {
                  resource: at.resourceId,
                  machine: at.machine,
                  reason: downReason,
                  minutes: Number(downMinutes) || 0,
                });
                setDownOpen(false);
              })
            }
          />
          <Muted>
            A stop is a request until a supervisor confirms it. The schedule does not change on this
            screen.
          </Muted>
        </Card>
      ) : null}

      {/* `.sf-machines`: wrap, each at least 145 wide, name over status. */}
      <View style={st.machines}>
        {spots.map((s) => {
          const here = s.id === at?.id;
          const said = STATE[states[s.resourceId + '#' + s.machine] ?? 'idle'];
          // The chosen machine's own board is newer than the floor read, so it wins where the
          // two can disagree: an operator who has just pressed START must not read "Idle".
          const state = here ? (board?.stop ? 'Down' : running ? 'Running' : said) : said;
          return (
            <Button
              key={s.id}
              label={s.name}
              kind={here ? 'selected' : 'plain'}
              onPress={() => setAt(s)}
              style={st.machine}
              detail={<Text style={st.machineLine}>{state}</Text>}
            />
          );
        })}
        {spots.length === 0 ? (
          <Card>
            <H2>No machines on this tab</H2>
            <Muted>
              {me.problem ??
                'Your section has no machines on it yet. Ask your supervisor to place them.'}
            </Muted>
          </Card>
        ) : null}
      </View>

      <View style={wide ? st.columns : undefined}>
        {/* Left: the shift's lots on this machine, in scheduler sequence. */}
        <Card style={wide ? st.column : undefined}>
          <H2>Today’s machine list</H2>
          <Muted>Scheduler sequence · whole batches move together</Muted>
          <ScrollView
            style={{ maxHeight: jobsHeight }}
            contentContainerStyle={st.jobs}
            nestedScrollEnabled
          >
            {jobs.map((x) => (
              <Button
                key={keyOf(x)}
                accessibilityLabel={`LOT ${x.lotId}, ${statusOf(x)}`}
                kind={keyOf(x) === keyOf(job ?? x) && chosen === keyOf(x) ? 'selected' : 'plain'}
                disabled={x.status === 'done'}
                onPress={() => {
                  setChosen(keyOf(x));
                  setScanned(null);
                  setScanNote('');
                }}
                style={st.job}
                detail={
                  <View>
                    {/* `.sf-jobs button>div{display:flex;justify-content:space-between}` --
                        the lot id and its pill share one row, so the eye finds the state
                        beside the number it belongs to. */}
                    <View style={st.jobTop}>
                      <Text style={st.jobLot}>{`LOT ${x.lotId}`}</Text>
                      <Pill status={statusOf(x)} />
                    </View>
                    <Text
                      style={st.jobLine}
                    >{`Operation ${x.operationCode} · step ${x.sequence}`}</Text>
                    <Text style={st.jobLine}>
                      {`${x.plannedQuantity} planned · ${x.good} good · ${x.reject} rejected`}
                    </Text>
                    <Text style={st.jobLine}>{`Planned start ${when(x.plannedStart)}`}</Text>
                    {/* What actually happened, under what was planned. Absent until the lot has
                        been run at least once, so an untouched card stays as short as the
                        prototype's. */}
                    {floor.runLine(x) ? <Text style={st.jobLine}>{floor.runLine(x)}</Text> : null}
                    {!x.upstreamReady ? (
                      <Text style={st.jobWarn}>Waiting for the whole upstream batch</Text>
                    ) : null}
                  </View>
                }
              />
            ))}
            {jobs.length === 0 && !board?.problems.length ? (
              <Muted>
                No released lots in this shift. Ask the planner to review and approve the schedule.
              </Muted>
            ) : null}
          </ScrollView>
        </Card>

        {/* Right: `.sf-action` -- exactly one thing to do. */}
        <Card style={wide ? st.column : undefined}>
          {!job ? (
            <>
              <H2>Choose a released lot</H2>
              <Muted>Pick a lot from the list to scan its slip.</Muted>
            </>
          ) : running && job.lotId === running.lot_id ? (
            <>
              <Small>{`RUNNING SINCE ${when(running.started_at)}`}</Small>
              <H2>{`LOT ${job.lotId}`}</H2>
              <Muted>{`${job.open} quantity open`}</Muted>
              <View style={st.qty}>
                <View style={st.qtyBox}>
                  <Field
                    label="Good quantity"
                    value={good}
                    onChangeText={setGood}
                    keyboardType="number-pad"
                    style={st.qtyInput}
                  />
                </View>
                <View style={st.qtyBox}>
                  <Field
                    label="Rejected quantity"
                    value={reject}
                    onChangeText={setReject}
                    keyboardType="number-pad"
                    style={st.qtyInput}
                  />
                </View>
              </View>
              <Select
                label="Reject reason"
                value={rejectReason}
                onChange={setRejectReason}
                options={[
                  { value: '', label: 'Choose for rejected pieces' },
                  ...reasons.reject.map((r) => ({
                    value: r.code,
                    label: r.name,
                  })),
                ]}
              />
              <Note>
                <Text style={st.noteText}>
                  The whole good batch moves to its next routing operation when this operation is
                  complete. Open quantity stays here for the next shift. Rejected pieces create a
                  planner remake request.
                </Text>
              </Note>
              <Button
                label="END AND REPORT"
                kind="primary"
                big
                disabled={busy}
                onPress={() =>
                  act(async () => {
                    await floor.end(plant.id, {
                      resource: at!.resourceId,
                      machine: at!.machine,
                      good,
                      reject,
                      reason: rejectReason || undefined,
                    });
                    setReject('0');
                    setRejectReason('');
                  })
                }
              />
            </>
          ) : (
            <>
              <Small>{`LOT ${job.lotId}`}</Small>
              <H2>Confirm the lot: scan its slip</H2>
              {/* `.sf-feedback` is green in the prototype whatever the scan said. A refusal
                  printed in the colour of success is read as success by somebody glancing at a
                  tablet across a machine, so the refusal is printed in the refusing colour. */}
              <ScrollView
                ref={actionScroll}
                style={wide ? { maxHeight: actionHeight } : undefined}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
              >
                <Text style={[st.feedback, scanNote && !scanned ? st.feedbackNo : null]}>
                  {scanNote || SCAN_TEXT.idle}
                </Text>
                {/* Closed, this is the prototype's `.sf-scan` placeholder and stays small, so
                    the two buttons under it sit above the fold where a thumb expects them.
                    Opened, it takes the room a lot slip needs to be aimed at. */}
                <Scanner open={lensOpen} onCode={readCode} height={lensOpen ? lensHeight : 96} />
                <Button
                  label={lensOpen ? 'Close the camera' : 'Open rear camera'}
                  disabled={busy}
                  onPress={() => void toggleLens()}
                />
                {/* `<details class="sf-manual">`: the way in when the slip is creased, the code is
                  torn, or the tablet has no camera. It types the same id the code carries, and
                  the server checks it the same way. */}
                {!lensOpen ? (
                  <Button
                    label={manualOpen ? 'Hide manual lot ID' : 'Manual lot ID'}
                    disabled={busy}
                    onPress={() => {
                      setManualOpen((open) => !open);
                      // Opened, the field is below the box's edge; bring it up with it, or the
                      // tap looks like it did nothing.
                      setTimeout(() => actionScroll.current?.scrollToEnd({ animated: true }), 60);
                    }}
                  />
                ) : null}
                {manualOpen && !lensOpen ? (
                  <>
                    <Field
                      label="Manual lot ID"
                      value={manualLot}
                      onChangeText={setManualLot}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      placeholder="Enter the ID on the lot slip"
                      editable={!busy}
                      onFocus={() => actionScroll.current?.scrollToEnd({ animated: true })}
                    />
                    <Button
                      label="Check lot ID"
                      disabled={busy || !manualLot.trim()}
                      onPress={() => void readCode(manualLot)}
                    />
                  </>
                ) : null}
                {needsReason ? (
                  <Select
                    label="Out-of-sequence reason"
                    value={sequenceReason}
                    onChange={setSequenceReason}
                    options={[
                      { value: '', label: 'Choose only when needed' },
                      ...reasons.sequence.map((r) => ({
                        value: r.code,
                        label: r.name,
                      })),
                    ]}
                  />
                ) : null}
              </ScrollView>
              <Button
                label="START"
                kind="primary"
                big
                disabled={
                  !floor.canStart(scanned, job.lotId, {
                    stopped: !!board?.stop,
                    busy,
                  })
                }
                onPress={() =>
                  act(async () => {
                    await floor.start(plant.id, {
                      resource: at!.resourceId,
                      machine: at!.machine,
                      lot: job.lotId,
                      reason: sequenceReason || undefined,
                    });
                    setScanned(null);
                    setScanNote('');
                    setNeedsReason(false);
                    setSequenceReason('');
                    setLensWanted(false);
                    setManualLot('');
                  })
                }
              />
            </>
          )}
        </Card>
      </View>
    </View>
  );
}

// `sfTime`: day, month, hour, minute, in the plant's own time zone. A floor screen that prints a
// UTC hour is a floor screen nobody reads twice.
function when(stamp: string | null | undefined): string {
  if (!stamp) return '—';
  const at = new Date(stamp);
  if (Number.isNaN(at.getTime())) return '—';
  return at.toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

const st = StyleSheet.create({
  title: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  titleNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  titleText: { flexShrink: 1 },
  machines: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  machine: { minWidth: 145, flexGrow: 1, margin: 0 },
  machineLine: { fontSize: text.minor, color: colour.ink, marginTop: 5 },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  column: { flex: 1 },
  jobs: { gap: 10, marginTop: 4 },
  job: { paddingVertical: 14, paddingHorizontal: 14, margin: 0 },
  jobTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jobLot: { fontSize: 14, fontWeight: '700', color: colour.ink },
  jobLine: { fontSize: text.minor, color: colour.ink, marginTop: 5 },
  jobWarn: {
    fontSize: text.minor,
    color: colour.small,
    marginTop: 5,
    fontStyle: 'italic',
  },
  feedback: { paddingVertical: 8, color: '#267256', fontSize: 13 },
  feedbackNo: { color: colour.errorInk, fontWeight: '600' },
  qty: { flexDirection: 'row', gap: 16 },
  qtyBox: { flex: 1 },
  qtyInput: {
    fontSize: text.qty,
    fontWeight: 'bold',
    minHeight: text.qty + 24,
  },
  noteText: { fontSize: 13, color: colour.ink },
});
