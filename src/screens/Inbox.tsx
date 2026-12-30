// `sfInboxView`: the planner's re-plan inbox.
//
// A supervisor confirmed a machine stop, so the plan the floor is working to no longer matches
// the plant. Nothing has been changed by that: this screen is the question, and a person answers
// it. The prototype draws the same two cards -- the request, and the proposal underneath it --
// and the same two answers: approve the next revision, or leave the schedule alone and say why.
//
// The proposal is replayed on every read and never stored, so Accept hands back the revision and
// entry count it was drawn against. If either has moved while the planner was reading, the
// server refuses. That refusal is the point of the route and it is shown here as what it is: not
// an error in the app, but the floor having moved on.
//
// One act the prototype has and this screen does not: "Adjust lots in Scheduler", which opens
// the planning board. There is no planning board in this app, and a button that opens nothing is
// worse than the sentence on `Planning` saying where the board is.

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button, Card, ErrorBox, Field, H1, H2, Muted, Note, Small, Table } from '../ui';
import { colour } from '../theme';
import * as floor from '../floor';
import type { FloorMe, Plant, Proposal, ReplanRequest } from '../types';

export function Inbox({ plant, me }: { plant: Plant; me: FloorMe }) {
  const [items, setItems] = useState<ReplanRequest[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [reason, setReason] = useState('');
  const [done, setDone] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const screen = useWindowDimensions();

  // Only the planner who approves shifts may answer. A plant head reads the same inbox and
  // presses nothing, which is the server's rule, not this screen's opinion of it.
  const may = me.role === 'planner';

  const load = useCallback(async () => {
    try {
      const rows = (await floor.replanRequests(plant.id)).data.items;
      setItems(rows);
      setProblem('');
      // Opening on the oldest unanswered question rather than the newest: a planner works
      // through an inbox, and the one that has waited longest is the one the floor is waiting on.
      setChosen((was) => {
        if (rows.some((r) => r.id === was)) return was;
        const open = rows.filter((r) => r.state === 'open');
        return open.length ? open[open.length - 1].id : '';
      });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }, [plant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let live = true;
    if (!chosen) {
      setProposal(null);
      return;
    }
    floor
      .replanProposal(plant.id, chosen)
      .then((got) => live && setProposal(got.data))
      .catch((e) => live && setProblem(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [plant.id, chosen]);

  async function answer(what: 'accept' | 'dismiss') {
    if (!proposal) return;
    setBusy(true);
    setProblem('');
    setDone('');
    try {
      const result =
        what === 'accept'
          ? await floor.acceptReplan(plant.id, proposal.request.id, proposal.against!)
          : await floor.dismissReplan(plant.id, proposal.request.id, reason.trim());
      setDone(result.message);
      setReason('');
      // Both answers change what every other request is drawn against, so the whole inbox is
      // read again rather than the answered row being crossed off in place.
      setChosen('');
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (problem && !items) return <ErrorBox>{problem}</ErrorBox>;
  if (!items) return <Muted>Loading…</Muted>;

  const open = items.filter((r) => r.state === 'open');
  const answered = items.filter((r) => r.state !== 'open');
  const request = proposal?.request ?? null;
  const changes = proposal?.changes ?? [];
  const summary = proposal?.summary ?? null;
  const against = proposal?.against ?? null;

  return (
    <View>
      {problem ? <ErrorBox>{problem}</ErrorBox> : null}

      <View style={st.title}>
        <Small>{`${open.length} WAITING`}</Small>
        <H1>Re-plan requests</H1>
      </View>

      {/* Only when there is one. Printed over an empty inbox this paragraph states that a
          supervisor confirmed a stop, which on a quiet floor is simply untrue, and the card
          below says the useful thing instead. */}
      {open.length ? (
        <Muted>
          A supervisor confirmed a machine stop, so the plan the floor is working to no longer
          matches the plant. Nothing has been changed yet: this is the question. Approving one
          writes the next revision from the proposal below — what is already reported stays
          reported, and only what the stop forces moves.
        </Muted>
      ) : null}

      {done ? (
        <Note>
          <Text style={st.noteTitle}>{done}</Text>
        </Note>
      ) : null}

      {open.length === 0 ? (
        <Card>
          <H2>No question is waiting</H2>
          <Muted>
            No confirmed machine stop has asked for a re-plan. A stop reported on the floor reaches
            this inbox only once a supervisor confirms it is real.
          </Muted>
        </Card>
      ) : (
        open.map((row) => (
          <Card key={row.id}>
            <H2>{`RQ-${row.request_no} · ${floor.laneOf(row)}`}</H2>
            <Text style={st.line}>{`DT-${row.event_no} · ${row.reason}`}</Text>
            <Text style={st.line}>
              {`Stopped ${when(row.started_at)}${
                row.returned_at
                  ? ` · back ${when(row.returned_at)}`
                  : ` · expected back ${when(row.expected_return_at)}`
              }`}
            </Text>
            <Text style={st.line}>
              {`Raised ${when(row.raised_at)}${row.raised_by_name ? ` by ${row.raised_by_name}` : ''} · against revision ${row.baseline_revision}, ${row.baseline_events} entries`}
            </Text>
            <Button
              label={chosen === row.id ? 'Reading this one' : 'Read the proposal'}
              disabled={busy || chosen === row.id}
              onPress={() => setChosen(row.id)}
            />
          </Card>
        ))
      )}

      {proposal && request ? (
        <Card>
          <Small>
            {against
              ? `PROPOSAL AGAINST REVISION ${against.revision} · ${against.events} ENTRIES`
              : 'PROPOSAL'}
          </Small>
          <H2>{`RQ-${request.request_no} · ${floor.laneOf(request)}`}</H2>

          {proposal.problems.map((line) => (
            <ErrorBox key={line}>{line}</ErrorBox>
          ))}

          {summary ? (
            <Muted>
              {`${summary.moved} moved to another machine, ${summary.split} split into a segment, ${summary.delayed} pushed later, ${summary.unchanged} left alone. ${
                request.returned_at
                  ? 'That machine is back, so the proposal plans around the time it lost, not a machine still standing still.'
                  : 'That machine is still down; the proposal plans around when it is expected back.'
              }`}
            </Muted>
          ) : null}

          {changes.length ? (
            <Table
              headers={['Lot', 'Step', 'What changes', 'Machine', 'Was', 'Becomes']}
              widths={[120, 95, 240, 95, 115, 115]}
              rows={changes.map((c) => [
                c.lotId,
                `${c.operationCode} · ${c.sequence}`,
                floor.changeLine(c),
                floor.machineLine(c),
                when(c.was),
                when(c.now),
              ])}
            />
          ) : (
            <Muted>
              This stop changes nothing in the plan. There is nothing to approve — leave the
              schedule as it is.
            </Muted>
          )}

          {may && request.state === 'open' ? (
            <View style={screen.width >= 760 ? st.answerWide : null}>
              <View style={screen.width >= 760 ? st.half : null}>
                <Button
                  label={against ? `Approve revision ${against.revision + 1}` : 'Approve'}
                  kind="primary"
                  big
                  disabled={busy || !against || !changes.length || proposal.problems.length > 0}
                  onPress={() => void answer('accept')}
                />
              </View>
              <View style={screen.width >= 760 ? st.half : null}>
                <Field
                  label="Or leave the schedule as it is, because"
                  value={reason}
                  onChangeText={setReason}
                  placeholder="The shift ends before it matters"
                  editable={!busy}
                />
                <Button
                  label="Leave it as it is"
                  big
                  disabled={busy || !reason.trim()}
                  onPress={() => void answer('dismiss')}
                />
              </View>
            </View>
          ) : (
            <Muted>
              {request.state !== 'open'
                ? `This question has been answered: ${floor.requestAnswer(request)}.`
                : 'Only the planner who approves shifts may answer this. You can read it.'}
            </Muted>
          )}
        </Card>
      ) : null}

      {answered.length ? (
        <Card>
          <H2>Already answered</H2>
          <Table
            headers={['Request', 'Machine', 'Raised', 'Answer']}
            widths={[95, 180, 130, 300]}
            rows={answered.map((r) => [
              `RQ-${r.request_no}`,
              floor.laneOf(r),
              when(r.raised_at),
              floor.requestAnswer(r),
            ])}
          />
        </Card>
      ) : null}
    </View>
  );
}

// The plant's own clock, as every other screen in this app reads it.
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
  line: { fontSize: 13, color: colour.ink, marginBottom: 4 },
  noteTitle: { fontSize: 13, fontWeight: '700', color: colour.ink },
  answerWide: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  half: { flex: 1 },
});
