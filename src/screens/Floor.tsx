// `sfFloorView`: the one screen that says where to walk.
//
// A plant head reads exactly this and can press nothing on it; a supervisor gets the two acts
// that belong to them -- reporting a machine down, and confirming that a stop somebody else
// reported is real. Confirming is not fixing: it is what asks the planner to look at the
// schedule, and the server raises that request. Nothing here decides anything.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  Button,
  Card,
  ErrorBox,
  Field,
  H1,
  H2,
  Kpis,
  Muted,
  Note,
  Pill,
  Select,
  Small,
} from '../ui';
import { colour, columnsFor, text } from '../theme';
import * as floor from '../floor';
import type { FloorLane, FloorMe, LiveFloor, OpenStop, Plant, Reason, SlipSheet } from '../types';

export function Floor({
  plant,
  me,
  onSlips,
}: {
  plant: Plant;
  me: FloorMe;
  // The amber note names the paper the last re-plan made wrong; the screen that handles it is
  // the supervisor's own, so the note takes them there instead of repeating it here.
  onSlips?: () => void;
}) {
  const supervisor = me.role === 'supervisor';
  const [live, setLive] = useState<LiveFloor | null>(null);
  const [stops, setStops] = useState<OpenStop[]>([]);
  const [paper, setPaper] = useState<SlipSheet | null>(null);
  const [down, setDown] = useState<Reason[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const [downOpen, setDownOpen] = useState(false);
  const [downLane, setDownLane] = useState('');
  const [downReason, setDownReason] = useState('');
  const [downMinutes, setDownMinutes] = useState('120');

  const screen = useWindowDimensions();
  const columns = columnsFor(screen.width, 4, 2);

  const say = (e: unknown) => setProblem(e instanceof Error ? e.message : String(e));

  const load = useCallback(async () => {
    try {
      const answer = await floor.liveFloor(plant.id);
      setLive(answer.data);
      setProblem('');
    } catch (e) {
      say(e);
    }
    // A stop list this login may not read is not a reason to show no floor at all.
    try {
      setStops((await floor.stops(plant.id)).data.items);
    } catch {
      setStops([]);
    }
    try {
      setPaper((await floor.slips(plant.id)).data);
    } catch {
      setPaper(null);
    }
  }, [plant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!supervisor) return;
    (async () => {
      try {
        setDown((await floor.reasons(plant.id, 'down')).data.items);
      } catch {
        setDown([]);
      }
    })();
  }, [plant.id, supervisor]);

  const lanes = useMemo(() => live?.lanes ?? [], [live]);
  const laneKey = (l: FloorLane) => `${l.resourceId}#${l.machine}`;

  useEffect(() => {
    if (!downLane && lanes.length) setDownLane(laneKey(lanes[0]));
  }, [lanes, downLane]);

  useEffect(() => {
    if (!downReason && down.length) setDownReason(down[0].code);
  }, [down, downReason]);

  async function act(what: () => Promise<unknown>) {
    setBusy(true);
    setProblem('');
    try {
      await what();
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  }

  const counts = live?.counts;
  const lots = live?.lotCounts;
  const kpis = [
    { value: counts?.running ?? 0, label: 'Running' },
    { value: counts?.idle ?? 0, label: 'Idle' },
    { value: counts?.down ?? 0, label: 'Down' },
    { value: counts?.silent ?? 0, label: 'Not reported' },
    {
      value: lots ? `${lots.onPlan} / ${lots.lots}` : '0 / 0',
      label: 'Lots on plan so far',
    },
  ];

  const chosen = lanes.find((l) => laneKey(l) === downLane) ?? null;
  const outstanding = (paper?.items ?? []).filter((i) => !i.done);

  return (
    <View>
      {problem ? <ErrorBox>{problem}</ErrorBox> : null}

      {/* `.sf-title`: what these numbers are, then what the screen is. */}
      <View style={[st.title, screen.width >= 700 ? null : st.titleNarrow]}>
        <View style={st.titleText}>
          <Small>{`MANUAL ENTRIES · ${when(new Date().toISOString())}`}</Small>
          <H1>Live floor</H1>
        </View>
        {supervisor ? (
          <Button
            label="Machine down"
            kind="danger"
            disabled={busy}
            onPress={() => setDownOpen((open) => !open)}
          />
        ) : null}
      </View>

      <Kpis items={kpis} width={screen.width} />

      {live?.problems.length ? <Note>{live.problems.map(sentence)}</Note> : null}

      {downOpen && supervisor ? (
        <Card>
          <H2>Report machine down</H2>
          <Select
            label="Machine"
            value={downLane}
            onChange={setDownLane}
            options={lanes.map((l) => ({
              value: laneKey(l),
              label: `${l.resource} M${l.machine}`,
            }))}
          />
          <Select
            label="Reason"
            value={downReason}
            onChange={setDownReason}
            options={down.map((r) => ({ value: r.code, label: r.name }))}
          />
          <Field
            label="Expected back in minutes"
            value={downMinutes}
            onChangeText={setDownMinutes}
            keyboardType="number-pad"
            editable={!busy}
          />
          <Button
            label="Send for supervisor confirmation"
            kind="danger"
            disabled={busy || !chosen || !downReason || !downMinutes.trim()}
            onPress={() =>
              act(async () => {
                await floor.stop(plant.id, {
                  resource: chosen!.resourceId,
                  machine: chosen!.machine,
                  reason: downReason,
                  minutes: Number(downMinutes),
                });
                setDownOpen(false);
              })
            }
          />
          <Muted>
            A stop is recorded against the machine, not the lot. The clock decides how long it was
            out; the minutes above are only what you expect.
          </Muted>
        </Card>
      ) : null}

      {/* Every lane standing still, longest first, as the server sorted them. */}
      {stops.map((s) => (
        <Note key={s.id}>
          <Text style={st.noteTitle}>
            {`${s.resource}${s.machine === null ? '' : ` M${s.machine}`} · ${
              s.reason || 'Reason not recorded'
            }`}
          </Text>
          <Text style={st.noteLine}>
            {`Down ${Math.round(s.downMinutes)} min · expected back ${when(s.expectedReturnAt)}${
              s.overdue ? ' · past its own guess' : ''
            }`}
          </Text>
          <Text style={st.noteLine}>
            {s.confirmedAt
              ? `Confirmed${s.confirmedBy ? ` by ${s.confirmedBy}` : ''}. The planner has been asked to look at the schedule.`
              : 'Not confirmed yet.'}
          </Text>
          {supervisor && !s.confirmedAt ? (
            <Button
              label="Confirm machine down"
              kind="danger"
              disabled={busy}
              onPress={() => act(() => floor.confirmStop(plant.id, s.id))}
            />
          ) : null}
          {supervisor && s.machine !== null ? (
            <Button
              label="Record machine returned"
              disabled={busy}
              onPress={() =>
                act(() =>
                  floor.back(plant.id, { resource: s.resourceId, machine: s.machine as number }),
                )
              }
            />
          ) : null}
        </Note>
      ))}

      {outstanding.length ? (
        <Note tone="amber">
          <Text style={st.noteTitle}>New lot slips required after an approved work split.</Text>
          <Text style={st.noteLine}>
            {outstanding
              .slice(0, 6)
              .map((i) => i.lotId)
              .join(', ')}
            {outstanding.length > 6 ? ` and ${outstanding.length - 6} more` : ''}
          </Text>
          {supervisor && onSlips ? (
            <Button label="Open lot slip reprint" onPress={onSlips} />
          ) : null}
        </Note>
      ) : null}

      {floor.bySection(lanes).map((section) => (
        <View key={section.name}>
          <H2>{section.name}</H2>
          <View style={st.grid}>
            {section.lanes.map((lane) => (
              <View key={laneKey(lane)} style={[st.cell, { width: `${100 / columns}%` }]}>
                <Card style={st.laneCard}>
                  <View style={st.pillRow}>
                    <Pill status={floor.LANE_STATE[lane.state]} />
                  </View>
                  <Text style={st.laneName}>{`${lane.resource} M${lane.machine}`}</Text>
                  <Text style={st.laneLot}>
                    {lane.lotId ? `LOT ${lane.lotId}` : 'No current lot'}
                  </Text>
                  <Text style={st.laneLine}>{floor.laneLine(lane)}</Text>
                  <Text style={st.laneLine}>
                    {`${lane.good} good · ${lane.reject} rejected · ${lane.open} to make`}
                  </Text>
                </Card>
              </View>
            ))}
          </View>
        </View>
      ))}

      {lanes.length === 0 && !problem ? (
        <Card>
          <H2>Nothing on the floor yet</H2>
          <Muted>
            This plant has no machine lanes in the approved shift. Ask the planner to review and
            approve the schedule.
          </Muted>
        </Card>
      ) : null}
    </View>
  );
}

function sentence(line: string) {
  return (
    <Text key={line} style={st.noteLine}>
      {line}
    </Text>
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
  title: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  titleNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  titleText: { flexShrink: 1 },
  noteTitle: { fontSize: 13, fontWeight: '700', color: colour.ink },
  noteLine: { fontSize: 13, color: colour.ink, marginTop: 4 },
  // `.sf-floor-grid{grid-template-columns:repeat(4,1fr);gap:12px}` -- the gap drawn inside each
  // cell, so a wrapped row keeps its columns true.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { paddingHorizontal: 6 },
  laneCard: { padding: 14 },
  pillRow: { flexDirection: 'row', marginBottom: 8 },
  laneName: { fontSize: text.h3, fontWeight: '700', color: colour.ink },
  laneLot: { fontSize: 13, fontWeight: '700', color: colour.ink, marginTop: 6 },
  laneLine: { fontSize: text.minor, color: colour.small, marginTop: 5 },
});
