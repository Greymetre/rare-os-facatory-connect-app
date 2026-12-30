// `sfReportView`: the shift as it stands, built from entered starts, ends, quantities and stops.
//
// Two things the prototype does and this screen does not, because the server has no such act and
// inventing one would be inventing a record: "Close shift · carry open quantity" and "Open next
// shift". Opening the next shift is approving a schedule, which is the planner's, and the carry
// list is shown here as what the next shift has to contain rather than as a button.
//
// The planner's signature is here, and only for a planner: `POST shift-report/confirm` needs
// `shopfloor.confirm`, which a supervisor does not hold. Everybody else reads where the
// signature stands; the planner can give it (FC-5).
//
// The button is offered only when the server would accept it. `confirmBlocker` is
// `confirmProblems` from `packages/engines/shiftreport.mjs` read on this side of the wire -- not
// a second rule, a copy of the refusal, shown as the sentence instead of the button.

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button, Card, ErrorBox, Field, H1, H2, Kpis, Muted, Note, Small, Table } from '../ui';
import { colour } from '../theme';
import * as floor from '../floor';
import type { FloorMe, Plant, ReportRow, ShiftReport } from '../types';

const STATE: Record<ReportRow['state'], string> = {
  completed: 'Completed',
  partly_done: 'Partly done',
  not_started: 'Not started',
};

export function Report({ plant, me }: { plant: Plant; me: FloorMe }) {
  const [report, setReport] = useState<ShiftReport | null>(null);
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [signedOff, setSignedOff] = useState('');
  const [busy, setBusy] = useState(false);
  const screen = useWindowDimensions();

  const load = useCallback(async () => {
    try {
      setReport((await floor.shiftReport(plant.id)).data);
      setProblem('');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }, [plant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sign() {
    setBusy(true);
    setProblem('');
    setSignedOff('');
    try {
      const result = await floor.confirmShiftReport(plant.id, note.trim());
      setSignedOff(result.message);
      setNote('');
      // The confirmation is of the figures as they were a moment ago, and the screen has to say
      // so with the server's own answer rather than the copy it was holding.
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (problem && !report) return <ErrorBox>{problem}</ErrorBox>;
  if (!report) return <Muted>Loading…</Muted>;

  if (!report.approval)
    return (
      <Card>
        <H2>No shift to report on</H2>
        <Muted>{report.problems[0] ?? 'No shift has been approved for this plant yet.'}</Muted>
      </Card>
    );

  const t = report.totals;
  const carry = report.carry;
  const signed = report.confirmationState;
  const blocker = floor.confirmBlocker(report);

  return (
    <View>
      {/* A refused confirmation must not take the figures off the screen: the planner is reading
          them, and the refusal is about the signature, not about the shift. */}
      {problem ? <ErrorBox>{problem}</ErrorBox> : null}

      <View style={st.title}>
        <Small>
          {`${when(report.approval.starts_at)} – ${when(report.approval.ends_at)} · REVISION ${report.approval.revision}`}
        </Small>
        <H1>Shift report</H1>
      </View>

      <Muted>
        Built from entered starts, ends, quantities and stops. An open run has no completed duration
        until an end entry is recorded.
      </Muted>

      <Kpis
        items={[
          { value: t?.planned ?? 0, label: 'Planned operations' },
          { value: t?.completed ?? 0, label: 'Completed' },
          { value: t?.partlyDone ?? 0, label: 'Partly done' },
          { value: t?.notStarted ?? 0, label: 'Not started' },
          { value: t?.open ?? 0, label: 'Quantity still open' },
        ]}
        width={screen.width}
      />

      {/* The arithmetic the reader is entitled to see holding, said as a sentence rather than
          left for them to check. The server computes it; the screen only repeats it. */}
      {report.reconciles === false ? (
        <ErrorBox>
          The figures below do not add up: completed, partly done and not started should equal the
          planned operations. Ask for this shift to be checked before acting on it.
        </ErrorBox>
      ) : null}

      <Card>
        <H2>Entered against planned</H2>
        <Muted>{`${t?.good ?? 0} good · ${t?.reject ?? 0} rejected of ${t?.plannedQuantity ?? 0} planned`}</Muted>
        <Table
          headers={['Lot', 'Op', 'State', 'Planned', 'Good', 'Rejected', 'Open', 'Time taken']}
          widths={[110, 95, 100, 80, 70, 80, 70, 130]}
          rows={report.rows.map((r) => [
            r.lotId,
            `${r.operationCode} · ${r.sequence}`,
            STATE[r.state],
            r.planned,
            r.good,
            r.reject,
            r.open,
            // What the floor's clock says, beside what the plan asked for. Blank where the
            // operation was never run: the shift report is read by somebody deciding where the
            // time went, and a zero there would be an answer nobody measured.
            floor.took(r) || '—',
          ])}
        />
      </Card>

      {report.held.length ? (
        <Card>
          <H2>Held, not released to the floor</H2>
          <Muted>
            These operations were never offered to an operator, so nothing can have been entered
            against them.
          </Muted>
          <Table
            headers={['Lot', 'Why it is held']}
            widths={[120, 320]}
            rows={report.held.map((h) => [h.lotId, h.reason || 'Reason not recorded'])}
          />
        </Card>
      ) : null}

      {carry && carry.rows.length ? (
        <Card>
          <H2>What the next shift has to carry</H2>
          <Muted>
            {`${carry.totals.operations} operations across ${carry.totals.lots} lots · ${carry.totals.quantity} still to make.`}
          </Muted>
          <Table
            headers={['Lot', 'Op', 'State', 'Open']}
            widths={[110, 95, 100, 70]}
            rows={carry.rows.map((r) => [
              r.lotId,
              `${r.operationCode} · ${r.sequence}`,
              STATE[r.state],
              r.open,
            ])}
          />
          <Muted>
            Opening the next shift is approving a schedule, which is the planner&rsquo;s. Nothing on
            this screen writes it.
          </Muted>
        </Card>
      ) : null}

      <Note>
        <Text style={st.noteTitle}>
          {signed?.state === 'confirmed'
            ? 'The planner has confirmed these figures.'
            : signed?.state === 'stale'
              ? 'Confirmed earlier, and the floor has reported since.'
              : 'Not confirmed yet.'}
        </Text>
        <Text style={st.noteLine}>
          {signed?.state === 'stale'
            ? `${signed.since} entries have been recorded since the confirmation, so it describes a shift that no longer exists. The planner has to look again.`
            : me.role === 'planner'
              ? 'A confirmation is one person saying these are the figures. That signature is yours to give.'
              : 'A confirmation is one person saying these are the figures. Only the planner who approves shifts can give it.'}
        </Text>
      </Note>

      {me.role === 'planner' ? (
        <Card>
          <H2>Confirm this shift</H2>
          <Muted>
            Confirming says these figures may go upstream. It writes nothing on the floor and
            closes no run: it is a signature on the shift as it stands at this entry count, and
            anything reported afterwards makes it stale rather than wrong.
          </Muted>
          {signedOff ? (
            <Note>
              <Text style={st.noteTitle}>{signedOff}</Text>
            </Note>
          ) : null}
          {blocker ? (
            <Muted>{blocker}</Muted>
          ) : (
            <>
              <Field
                label="Note (optional)"
                value={note}
                onChangeText={setNote}
                placeholder="Anything the figures do not say"
                maxLength={200}
                editable={!busy}
              />
              <Button
                label={
                  signed?.state === 'stale'
                    ? `Confirm again at ${report.entries ?? 0} entries`
                    : 'Confirm these figures'
                }
                kind="primary"
                big
                disabled={busy}
                onPress={() => void sign()}
              />
            </>
          )}
        </Card>
      ) : null}
    </View>
  );
}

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
  title: { marginBottom: 14 },
  noteTitle: { fontSize: 13, fontWeight: '700', color: colour.ink },
  noteLine: { fontSize: 13, color: colour.ink, marginTop: 4 },
});
