// `Planning`, which in the prototype is not a screen at all.
//
// Read `renderAll` in the demo build: when a planner opens Planning it hides the floor shell and
// shows the ordinary RARE OS Scheduler, with one strip bolted on top carrying Approve schedule,
// Propose adjusted schedule, Print lot slips and Re-plan requests. So "Planning" means the
// planning board on a computer, and the strip is the floor's four doors into it.
//
// A floor tablet has no planning board, and drawing a worse one here would be inventing a second
// place to edit a schedule. What this screen is instead is that strip: where the plant stands
// right now, what is waiting for the planner, and the two things they can answer from the floor.
// The two they cannot -- approving a shift and redrawing the schedule -- are named, with where
// they live, rather than being offered as buttons that open nothing.

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button, Card, ErrorBox, H1, H2, Kpis, Muted, Note, Small } from '../ui';
import { colour, WIDE_AT } from '../theme';
import * as floor from '../floor';
import type { FloorMe, LiveFloor, Plant, ReplanRequest, SlipSheet } from '../types';

export function Planning({
  plant,
  me,
  go,
}: {
  plant: Plant;
  me: FloorMe;
  go: (view: floor.View) => void;
}) {
  const [live, setLive] = useState<LiveFloor | null>(null);
  const [requests, setRequests] = useState<ReplanRequest[]>([]);
  const [paper, setPaper] = useState<SlipSheet | null>(null);
  const [problem, setProblem] = useState('');
  const screen = useWindowDimensions();

  const load = useCallback(async () => {
    try {
      // Three reads, none of which writes anything. They are asked together because a planner
      // opening this screen is asking one question -- what needs me -- and three spinners
      // arriving one after another answer it three times.
      const [now, inbox, slips] = await Promise.all([
        floor.liveFloor(plant.id),
        floor.replanRequests(plant.id),
        floor.slips(plant.id),
      ]);
      setLive(now.data);
      setRequests(inbox.data.items);
      setPaper(slips.data);
      setProblem('');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }, [plant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (problem && !live) return <ErrorBox>{problem}</ErrorBox>;
  if (!live) return <Muted>Loading…</Muted>;

  const waiting = requests.filter((r) => r.state === 'open').length;
  const outstanding = paper ? paper.items.filter((i) => !i.done).length : 0;
  const lots = live.lotCounts;
  const lanes = live.counts;

  return (
    <View>
      {problem ? <ErrorBox>{problem}</ErrorBox> : null}

      <View style={st.title}>
        <Small>
          {live.approval
            ? `REVISION ${live.approval.revision} · ${live.approval.shift_name} · ${live.approval.shift_date}`
            : 'NO APPROVED SHIFT'}
        </Small>
        <H1>Planning</H1>
      </View>

      {live.approval ? null : (
        <Card>
          <H2>No shift is approved for this plant</H2>
          <Muted>
            {live.problems[0] ??
              'Until a shift is approved nothing reaches the floor: no lot appears on a section tab and no operator can report against it. Approving one is done in RARE OS on a computer.'}
          </Muted>
        </Card>
      )}

      {lots && lanes ? (
        <Kpis
          width={screen.width}
          items={[
            { value: `${lots.done} / ${lots.lots}`, label: 'Lots finished' },
            { value: `${lots.onPlan} / ${lots.lots}`, label: 'Lots on plan' },
            { value: lanes.down, label: 'Machines down' },
            { value: waiting, label: 'Re-plan requests' },
            { value: outstanding, label: 'Slips out of date' },
          ]}
        />
      ) : null}

      <Card>
        <H2>What is waiting for you</H2>
        <Muted>
          {waiting
            ? `${waiting} confirmed machine ${waiting === 1 ? 'stop has' : 'stops have'} asked for a re-plan. Until one is answered the floor keeps working to a schedule that no longer matches the plant.`
            : 'No confirmed machine stop has asked for a re-plan.'}
        </Muted>
        <Muted>
          {outstanding
            ? `${outstanding} lot ${outstanding === 1 ? 'slip is' : 'slips are'} out of date after the last approved re-plan. The paper in somebody's hand cannot be replaced by a plan on a screen.`
            : 'Every slip on the floor matches the approved revision.'}
        </Muted>
        {/* `.sf-plan-actions button{margin-right:8px}`: a row, not a stack. Stretched to 1176
            points each these read as two empty cards, and neither is the one act of the screen
            -- they are doors, and a door is the width of its own label. */}
        <View style={screen.width >= WIDE_AT ? st.doors : null}>
          <Button
            label={waiting ? `Re-plan requests (${waiting} waiting)` : 'Re-plan requests'}
            kind={waiting ? 'primary' : 'plain'}
            onPress={() => go('inbox')}
          />
          <Button
            label={outstanding ? `Lot slips (${outstanding} to deal with)` : 'Lot slips'}
            onPress={() => go('slips')}
          />
        </View>
      </Card>

      <Card>
        <H2>What this app does not do</H2>
        <Muted>
          Approving a shift and redrawing the schedule happen in RARE OS on a computer, under
          Availability → Shifts and Availability → Execution loop. This app answers the floor&rsquo;s
          questions about a plan that has already been approved; it does not draw one. Two places to
          edit a schedule is two schedules.
        </Muted>
      </Card>

      <Note>
        <Text style={st.noteTitle}>
          {`Signed in as ${me.plant.name}'s planner. The sections and machines you are reading are this plant's only.`}
        </Text>
      </Note>
    </View>
  );
}

const st = StyleSheet.create({
  title: { marginBottom: 14 },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  noteTitle: { fontSize: 13, color: colour.ink },
});
