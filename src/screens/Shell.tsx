// `.sf-header` + `.sf-banner` + `.sf-main` on a device: the frame every signed-in screen sits in.
//
// The plant comes first, because role and section are answered per plant: a supervisor at Barjora
// is not a supervisor everywhere. Nothing here asks the person who they are.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, ErrorBox, H2, Muted, Small } from '../ui';
import { colour, size, text, WIDE_AT } from '../theme';
import {
  ROLE_NAME,
  firstView,
  floorMe,
  navFor,
  openOn,
  plants,
  rememberPlant,
  type View as Screen,
} from '../floor';
import type { FloorMe, Plant, Who } from '../types';
import { howOld } from '../api';
import { Operator } from './Operator';
import { Floor } from './Floor';
import { Report } from './Report';
import { Reprint } from './Reprint';
import { Inbox } from './Inbox';
import { Planning } from './Planning';

export function Shell({ who, onSignOut }: { who: Who; onSignOut: () => void }) {
  const [list, setList] = useState<Plant[]>([]);
  const [plant, setPlant] = useState<Plant | null>(null);
  const [me, setMe] = useState<FloorMe | null>(null);
  const [view, setView] = useState<Screen | null>(null);
  const [stale, setStale] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [picking, setPicking] = useState(false);
  const wide = useWindowDimensions().width >= WIDE_AT;
  const inset = useSafeAreaInsets();

  const say = (e: unknown) => setProblem(e instanceof Error ? e.message : String(e));

  useEffect(() => {
    (async () => {
      try {
        const answer = await plants();
        setList(answer.data.items);
        const opened = await openOn(answer.data.items);
        if (!opened) {
          setStale(answer.stale ? answer.at : null);
          return;
        }
        setPlant(opened.plant);
        setMe(opened.me);
        setStale(opened.stale ? opened.at : null);
        setView(firstView(opened.me));
      } catch (e) {
        say(e);
      }
    })();
  }, []);

  // Role, landing screen, section and lanes, for the plant now chosen. Changing plant asks again
  // rather than carrying the last answer across, because the answer can differ.
  const load = useCallback(async () => {
    if (!plant || me?.plant.id === plant.id) return;
    setProblem('');
    try {
      const answer = await floorMe(plant.id);
      setMe(answer.data);
      setStale(answer.stale ? answer.at : null);
      setView((held) =>
        held && navFor(answer.data.role).some(([v]) => v === held) ? held : firstView(answer.data),
      );
    } catch (e) {
      setMe(null);
      say(e);
    }
  }, [plant, me?.plant.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const nav = navFor(me?.role ?? null);

  const content = () => {
    if (!plant)
      return problem ? (
        <ErrorBox>{problem}</ErrorBox>
      ) : (
        <Card>
          <H2>No plant to work in</H2>
          <Muted>
            This login is not attached to a plant with machines. Ask your administrator to give it
            one.
          </Muted>
        </Card>
      );
    if (!me) return problem ? <ErrorBox>{problem}</ErrorBox> : <Muted>Loading…</Muted>;
    if (me.problem)
      return (
        <Card>
          <H2>Nothing to work on yet</H2>
          <Muted>{me.problem}</Muted>
        </Card>
      );
    if (view === 'operator') return <Operator plant={plant} me={me} />;
    // Live floor and Shift report are read by a supervisor, a plant head and a planner alike;
    // what each may press is decided by the role, not by the screen they opened.
    if (view === 'floor') return <Floor plant={plant} me={me} onSlips={() => setView('slips')} />;
    if (view === 'report') return <Report plant={plant} me={me} />;
    if (view === 'slips') return <Reprint plant={plant} />;
    // FC-5. A plant head reaches the inbox too and may read it; answering needs the planner's
    // right, and the screen is the one that says so because the server is the one that enforces
    // it. `Planning` is the planner's alone -- nothing else gives it a link.
    if (view === 'inbox') return <Inbox plant={plant} me={me} />;
    if (view === 'planner') return <Planning plant={plant} me={me} go={setView} />;
    return (
      <Card>
        <H2>{nav.find(([v]) => v === view)?.[1] ?? 'Coming next'}</H2>
        <Muted>This screen is not built yet in Factory Connect.</Muted>
      </Card>
    );
  };

  return (
    <View style={st.root}>
      <StatusBar barStyle="light-content" />
      <View style={[st.header, wide ? null : st.headerNarrow, { paddingTop: 12 + inset.top }]}>
        <Text style={st.wordmark}>
          RARE OS <Text style={st.version}>Factory Connect</Text>
        </Text>
        <View style={st.nav}>
          {nav.map(([v, name]) => (
            <Button
              key={v}
              label={name}
              kind={view === v ? 'active' : 'plain'}
              onPress={() => setView(v)}
              style={st.navButton}
            />
          ))}
        </View>
        <View style={st.right}>
          <Button
            label={(plant?.name ?? 'Plant') + ' ▾'}
            onPress={() => setPicking(true)}
            disabled={list.length < 2}
            style={st.navButton}
          />
          <Button label={who.name + ' ▾'} onPress={onSignOut} style={st.navButton} />
        </View>
      </View>

      {/* `.sf-banner`: the strip that says what the numbers on this screen are, and how old. */}
      <View style={st.banner}>
        <Text style={st.bannerTitle}>
          {stale === null ? 'Reporting from this plant’s own entries' : 'Showing the last copy'}
        </Text>
        <Text style={st.bannerLine}>
          {stale === null
            ? [me?.role ? ROLE_NAME[me.role] : 'Signed in', plant?.name, me?.section?.name]
                .filter(Boolean)
                .join(' · ')
            : `No network. ${howOld(stale)} · nothing can be sent until the network is back.`}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          st.main,
          wide ? st.mainWide : null,
          { paddingBottom: 40 + inset.bottom },
        ]}
      >
        {problem && me ? <ErrorBox>{problem}</ErrorBox> : null}
        {content()}
      </ScrollView>

      <Modal
        visible={picking}
        animationType="slide"
        transparent
        onRequestClose={() => setPicking(false)}
      >
        <Pressable style={st.scrim} onPress={() => setPicking(false)}>
          <View style={st.sheet}>
            <Small>CHOOSE A PLANT</Small>
            <ScrollView>
              {list.map((p) => (
                <Button
                  key={p.id}
                  label={p.name}
                  kind={p.id === plant?.id ? 'selected' : 'plain'}
                  onPress={() => {
                    setPlant(p);
                    setPicking(false);
                    // A plant chosen by hand is the one to open on next time.
                    void rememberPlant(p.id);
                  }}
                  style={st.sheetRow}
                />
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colour.page },
  // `.sf-header{display:flex;gap:12px;align-items:center;background:#172c40;padding:12px 22px;
  // min-height:76px}` and, under 1000px, `flex-wrap:wrap`.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colour.header,
    paddingVertical: 12,
    paddingHorizontal: 22,
    minHeight: 76,
  },
  headerNarrow: { flexWrap: 'wrap', paddingHorizontal: 14 },
  wordmark: { color: '#ffffff', fontWeight: '800', fontSize: 23 },
  version: { fontSize: text.small, opacity: 0.7, fontWeight: '600' },
  nav: { flexDirection: 'row', gap: 5, flex: 1, flexWrap: 'wrap' },
  right: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  // `.sf-header .sf-button{font-size:12px;padding:8px 10px}`
  // The header rows space themselves with `gap`, so the button's own margin is cleared.
  navButton: { paddingVertical: 8, paddingHorizontal: 10, minHeight: size.tap, margin: 0 },
  banner: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: colour.banner,
    borderBottomWidth: 1,
    borderBottomColor: colour.bannerLine,
  },
  bannerTitle: { fontWeight: '700', color: colour.ink, fontSize: text.base },
  bannerLine: { fontSize: text.minor, color: colour.ink, marginTop: 3 },
  // `.sf-main{padding:20px 28px;max-width:1540px;margin:auto}`
  main: { paddingVertical: 20, paddingHorizontal: 16, paddingBottom: 40 },
  mainWide: {
    paddingHorizontal: 28,
    maxWidth: 1540,
    width: '100%',
    alignSelf: 'center',
  },
  scrim: { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#ffffff',
    padding: 20,
    borderTopLeftRadius: size.radiusCard,
    borderTopRightRadius: size.radiusCard,
    maxHeight: '70%',
  },
  sheetRow: { marginTop: 10 },
});
