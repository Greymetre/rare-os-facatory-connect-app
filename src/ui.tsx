// The prototype's own parts, in React Native. Each one keeps the name and the measurements of
// the CSS class it comes from, so a change there can be found here: `.sf-button` is Button,
// `.sf-card` is Card, `.sf-pill` is Pill. Nothing here decides anything -- these draw.

import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewProps,
} from 'react-native';
import { ScrollView } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { colour, columnsFor, pill, size, text } from './theme';

export function H1({ children }: { children: React.ReactNode }) {
  return <Text style={s.h1}>{children}</Text>;
}
export function H2({ children }: { children: React.ReactNode }) {
  return <Text style={s.h2}>{children}</Text>;
}
// `#sf-shell small`: 11px, letter-spaced, upper case wherever the prototype uses it.
export function Small({ children }: { children: React.ReactNode }) {
  return <Text style={s.small}>{children}</Text>;
}
export function Muted({ children }: { children: React.ReactNode }) {
  return <Text style={s.muted}>{children}</Text>;
}
export function Body({ children }: { children: React.ReactNode }) {
  return <Text style={s.body}>{children}</Text>;
}

export type ButtonKind = 'plain' | 'primary' | 'danger' | 'active' | 'selected';

export function Button({
  label,
  detail,
  onPress,
  kind = 'plain',
  disabled = false,
  big = false,
  style,
  accessibilityLabel,
}: {
  // A button whose whole face is laid out by its caller -- `.sf-jobs button` puts the lot id and
  // its pill on one row -- passes `detail` alone and names itself with `accessibilityLabel`.
  label?: string;
  detail?: React.ReactNode;
  onPress?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  big?: boolean;
  style?: ViewProps['style'];
  accessibilityLabel?: string;
}) {
  const back =
    kind === 'primary'
      ? colour.primary
      : kind === 'danger'
        ? colour.danger
        : kind === 'active'
          ? colour.active
          : kind === 'selected'
            ? colour.selected
            : colour.button;
  const ink = kind === 'plain' || kind === 'selected' ? colour.buttonInk : '#ffffff';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        { backgroundColor: back },
        kind === 'selected' ? s.selected : null,
        big ? s.big : null,
        // `.sf-button:disabled{opacity:.42}` -- the prototype greys it rather than hiding it, so
        // an operator can see that the step exists and is not theirs yet.
        disabled ? { opacity: 0.42 } : null,
        style,
      ]}
    >
      <Text style={[s.buttonLabel, { color: ink }, big ? { fontSize: text.big } : null]}>
        {label}
      </Text>
      {detail}
    </Pressable>
  );
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewProps['style'];
}) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Pill({ status }: { status: string }) {
  const tone =
    status === 'Running'
      ? pill.green
      : status === 'Down'
        ? pill.red
        : status === 'Not reported'
          ? pill.amber
          : pill.neutral;
  return (
    <View style={[s.pill, { backgroundColor: tone.back }]}>
      <Text style={[s.pillText, { color: tone.ink }]}>{status}</Text>
    </View>
  );
}

export function Field({ label, ...rest }: { label: string } & TextInputProps) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colour.muted}
        {...rest}
        style={[s.input, rest.style]}
      />
    </View>
  );
}

// `#sf-shell select`: same box as an input, so a form reads as one column of fields. Android
// draws the list itself, which is what the prototype's `<select>` did in the tablet's browser.
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  enabled = true,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  enabled?: boolean;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.input, s.selectBox]}>
        <Picker
          accessibilityLabel={label}
          selectedValue={value}
          enabled={enabled}
          onValueChange={(next) => onChange(next as T)}
          dropdownIconColor={colour.fieldInk}
          style={s.picker}
        >
          {options.map((o) => (
            <Picker.Item key={o.value} label={o.label} value={o.value} color={colour.fieldInk} />
          ))}
        </Picker>
      </View>
    </View>
  );
}

// `.sf-error`: a red block with a thick left edge. It is a block and not a toast on purpose --
// a message that fades is a message an operator misses while their hands are busy.
export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <View accessibilityRole="alert" style={s.error}>
      <Text style={s.errorText}>{children}</Text>
    </View>
  );
}

// `.sf-note` and `.sf-note.amber`. Amber is not decoration: the prototype uses it for the one
// note that is about paper somebody is already carrying round the plant.
export function Note({
  children,
  tone = 'plain',
}: {
  children: React.ReactNode;
  tone?: 'plain' | 'amber';
}) {
  return <View style={[s.note, tone === 'amber' ? s.noteAmber : null]}>{children}</View>;
}

// `.sf-kpis{display:grid;grid-template-columns:repeat(5,1fr)}`. Five boxes on the tablet the
// prototype was drawn for; two on a phone, because five 29px numbers in a 411dp row is five
// numbers nobody reads.
export function Kpis({
  items,
  width,
}: {
  items: { value: string | number; label: string }[];
  width: number;
}) {
  const columns = columnsFor(width, 5, 2);
  return (
    <View style={s.kpis}>
      {items.map((k) => (
        <View key={k.label} style={[s.kpi, { width: `${100 / columns}%` }]}>
          <View style={s.kpiBox}>
            <Text style={s.kpiValue}>{String(k.value)}</Text>
            <Text style={s.kpiLabel}>{k.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// `.sf-table{overflow:auto;max-height:450px}`. A phone cannot hold a five-column table, and
// shrinking the type until it does is how a floor screen stops being readable, so the table
// scrolls sideways at its own width instead.
export function Table({
  headers,
  rows,
  widths,
}: {
  headers: string[];
  rows: (string | number)[][];
  // One per column, in dp. Given, because a column of lot ids and a column of counts do not
  // want the same room and nothing here can measure text.
  widths: number[];
}) {
  // Deliberately not stretched to the screen. On a 10-inch tablet the operations table asks for
  // 735 of 1280 points and the rest stays empty, which looks unfinished -- but growing the columns
  // to fill the room was tried on 30 Dec 2026 and made the two-column "Held" table far worse: a
  // 120-point lot column became 330, with a canyon between it and its reason. A rule that has to
  // be right for every table here is not "fill the screen"; the fault worth fixing was a column
  // too narrow for its own text, and that is fixed where the width is declared.
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View>
        <View style={[s.row, s.head]}>
          {headers.map((h, i) => (
            <Text key={h} style={[s.cell, s.headCell, { width: widths[i] ?? 100 }]}>
              {h}
            </Text>
          ))}
        </View>
        {rows.map((r, n) => (
          <View key={n} style={s.row}>
            {r.map((v, i) => (
              <Text key={i} style={[s.cell, { width: widths[i] ?? 100 }]}>
                {String(v)}
              </Text>
            ))}
          </View>
        ))}
        {rows.length === 0 ? <Text style={s.cell}>Nothing to show yet.</Text> : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: {
    fontSize: text.h1,
    lineHeight: text.h1 * 1.2,
    color: colour.ink,
    fontWeight: '700',
  },
  h2: {
    fontSize: text.h2,
    color: colour.ink,
    fontWeight: '700',
    marginBottom: 12,
  },
  small: { fontSize: text.small, letterSpacing: 1, color: colour.small },
  muted: { fontSize: text.minor, color: colour.muted },
  body: {
    fontSize: text.base,
    lineHeight: text.base * text.lineHeight,
    color: colour.ink,
  },
  button: {
    borderWidth: 1,
    borderColor: colour.buttonLine,
    borderRadius: size.radius,
    minHeight: size.tap,
    paddingVertical: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    // `.sf-button{margin:4px 5px 4px 0}`. Stacked buttons touching each other read as one
    // long control; this is the air the prototype puts between them. Rows that space their
    // own children with `gap` clear it again.
    marginVertical: 4,
    marginRight: 5,
  },
  selected: {
    backgroundColor: colour.selected,
    borderWidth: 2,
    borderColor: colour.selectedLine,
  },
  // `.sf-button.big{width:100%;min-height:58px;margin-top:12px}`. No margin under it: it is
  // the last control in its card, and the card's own padding is the air below it.
  big: { minHeight: size.tapBig, marginTop: 12, marginBottom: 0 },
  buttonLabel: { fontSize: 14, fontWeight: '600', lineHeight: 14 * 1.35 },
  card: {
    borderWidth: 1,
    borderColor: colour.line,
    borderRadius: size.radiusCard,
    padding: size.cardPad,
    backgroundColor: '#ffffff',
    marginBottom: 16,
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: size.radiusPill,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  pillText: { fontSize: text.small, fontWeight: '600' },
  field: { marginTop: 10 },
  label: { fontSize: text.minor, fontWeight: '600', color: colour.ink },
  input: {
    minHeight: size.tap,
    borderWidth: 1,
    borderColor: colour.field,
    borderRadius: size.radiusField,
    paddingHorizontal: 10,
    fontSize: text.base,
    backgroundColor: '#ffffff',
    color: colour.fieldInk,
    marginTop: 5,
  },
  selectBox: { paddingHorizontal: 0, justifyContent: 'center' },
  picker: { color: colour.fieldInk },
  error: {
    padding: 15,
    backgroundColor: colour.errorBack,
    borderLeftWidth: 5,
    borderLeftColor: colour.danger,
    marginBottom: 15,
  },
  errorText: { color: colour.errorInk, fontSize: text.base },
  note: {
    padding: 14,
    backgroundColor: colour.note,
    borderRadius: 8,
    marginVertical: 12,
  },
  noteAmber: { backgroundColor: colour.banner, borderWidth: 1, borderColor: colour.bannerLine },
  // `.sf-kpis{gap:12px;margin:18px 0}` -- the gap is drawn inside each box so a wrapped row
  // keeps its columns true.
  kpis: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 18 - 6 },
  kpi: { padding: 6 },
  kpiBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colour.line,
    borderRadius: 10,
    padding: 15,
  },
  kpiValue: { fontSize: text.kpi, lineHeight: text.kpi * 1.15, color: colour.ink },
  kpiLabel: { fontSize: text.minor, color: colour.small },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colour.line },
  head: { backgroundColor: colour.tableHead },
  cell: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: text.minor,
    color: colour.ink,
  },
  headCell: { fontWeight: '700' },
});
