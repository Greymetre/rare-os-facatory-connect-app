// `sfReprintView`, as the server actually has it.
//
// The prototype offers a lot dropdown and a "Preview lot slip" that draws paper in the browser.
// The server's endpoint is a different and better question: which paper the last re-plan made
// wrong. A plan on a screen can be replaced; the slip already walking round the plant cannot,
// and nothing in the plan says what is in somebody's hand.
//
// This app records the reissue and does not draw the slip. That is the 29 Dec decision written
// down in the plan: the handover never tested a printer either, and a slip drawn on a phone and
// never printed is a worse lie than no slip at all. The paper comes off the office printer; what
// the app writes is that the floor was handed it.

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, ErrorBox, H1, H2, Muted, Note, Small } from '../ui';
import { colour } from '../theme';
import * as floor from '../floor';
import type { Plant, SlipSheet } from '../types';

export function Reprint({ plant }: { plant: Plant }) {
  const [sheet, setSheet] = useState<SlipSheet | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    try {
      setSheet((await floor.slips(plant.id)).data);
      setProblem('');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }, [plant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function record(lots: string[]) {
    setBusy(true);
    setProblem('');
    setDone('');
    try {
      // `write` answers the body itself -- there is no cached copy of something that has just
      // been written, so nothing wraps it.
      setSheet(await floor.reissue(plant.id, lots));
      setDone(
        lots.length === 1
          ? `Recorded: ${lots[0]} was reissued.`
          : `Recorded: ${lots.length} slips were reissued.`,
      );
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (problem && !sheet) return <ErrorBox>{problem}</ErrorBox>;
  if (!sheet) return <Muted>Loading…</Muted>;

  const outstanding = sheet.items.filter((i) => !i.done);
  const toPrint = outstanding.filter((i) => i.kind !== 'withdrawn');
  const toCollect = outstanding.filter((i) => i.kind === 'withdrawn');

  return (
    <View>
      {problem ? <ErrorBox>{problem}</ErrorBox> : null}

      <View style={st.title}>
        {sheet.approval ? (
          <Small>
            {`REVISION ${sheet.approval.revision}${
              sheet.previous === null ? '' : ` · REPLACES ${sheet.previous}`
            }`}
          </Small>
        ) : null}
        <H1>Lot slip reprint</H1>
      </View>

      <Muted>
        The paper the last approved re-plan made wrong. Print these from the office and record here
        that the floor has them.
      </Muted>

      {done ? <Note>{<Text style={st.noteTitle}>{done}</Text>}</Note> : null}

      {sheet.problems.map((line) => (
        <Note key={line}>
          <Text style={st.noteLine}>{line}</Text>
        </Note>
      ))}

      {outstanding.length === 0 ? (
        <Card>
          <H2>No paper is out of date</H2>
          <Muted>
            Every slip on the floor matches the approved revision. Nothing to print and nothing to
            collect.
          </Muted>
        </Card>
      ) : (
        <Card>
          <H2>{`${outstanding.length} slips to deal with`}</H2>
          <Muted>
            {`${toPrint.length} to print · ${toCollect.length} to collect from the floor. A withdrawn lot has no slip to print: the one in somebody's hand is the one to take back.`}
          </Muted>
          {outstanding.map((item) => (
            <View key={item.lotId} style={st.item}>
              <Text style={st.itemLot}>{`LOT ${item.lotId}`}</Text>
              <Text style={st.itemLine}>{item.sentence}</Text>
              <Button
                label={item.kind === 'withdrawn' ? 'Record it collected' : 'Record it reissued'}
                disabled={busy}
                onPress={() => void record([item.lotId])}
              />
            </View>
          ))}
          <Button
            label="Record all of them"
            kind="primary"
            big
            disabled={busy || outstanding.length < 2}
            onPress={() => void record(outstanding.map((i) => i.lotId))}
          />
        </Card>
      )}

      {sheet.recorded.length ? (
        <Card>
          <H2>Already recorded for this revision</H2>
          <Muted>{sheet.recorded.map((r) => r.lot_id).join(', ')}</Muted>
        </Card>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  title: { marginBottom: 14 },
  noteTitle: { fontSize: 13, fontWeight: '700', color: colour.ink },
  noteLine: { fontSize: 13, color: colour.ink },
  item: {
    borderTopWidth: 1,
    borderTopColor: colour.line,
    paddingTop: 12,
    marginTop: 12,
  },
  itemLot: { fontSize: 14, fontWeight: '700', color: colour.ink },
  itemLine: { fontSize: 13, color: colour.ink, marginTop: 4, marginBottom: 6 },
});
