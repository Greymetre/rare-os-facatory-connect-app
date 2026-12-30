// `.sf-scan`: the box the operator points at the lot slip.
//
// The prototype's box is 65 px tall with a ▦ glyph in it, and its own release notes say the
// rear-camera path was never tried on hardware. 65 px is a placeholder, not an aiming window --
// nobody can line a slip up in it -- so the box keeps its place, its corners and its colour and
// is given enough height to aim. That is the one measurement in this app that is deliberately
// not the prototype's.

import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Camera, CameraType } from 'react-native-camera-kit';
import { colour, size, text } from '../theme';
import { Muted } from '../ui';

export function Scanner({
  open,
  onCode,
  height = 220,
}: {
  open: boolean;
  onCode: (value: string) => void;
  height?: number;
}) {
  if (!open)
    return (
      <View style={[s.box, { height }]}>
        <Text style={s.glyph}>▦</Text>
        <Muted>Rear camera · lot ID only</Muted>
      </View>
    );

  return (
    <View style={[s.box, { height }]}>
      <ActivityIndicator style={s.waiting} color={colour.primary} />
      <Camera
        style={s.lens}
        cameraType={CameraType.Back}
        scanBarcode
        // The slip's code is a QR (AV-13.2). Leaving the other formats on would let a carton's
        // barcode answer a question about a lot slip.
        scanThrottleDelay={300}
        // The library draws its own frame and sweep. Its sweep is a private constant in its
        // Kotlin -- no prop reaches it -- and it crosses the box in well under a second, which
        // reads as a machine hunting rather than a window to hold a slip still in. The frame
        // below is this app's own, so its pace and its colours are ours.
        showFrame={false}
        onReadCode={(event) => onCode(event.nativeEvent.codeStringValue)}
      />
      <Aim height={height} />
    </View>
  );
}

// The corners and the slow sweep: a window to hold the slip in, not a progress bar. One pass
// each way takes SWEEP ms, slow enough that an operator's eye follows it.
const SWEEP = 2600;

function Aim({ height }: { height: number }) {
  const travel = Math.max(0, height - 2 * INSET - LINE);
  const at = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const run = Animated.loop(
      Animated.sequence([
        Animated.timing(at, {
          toValue: 1,
          duration: SWEEP,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(at, {
          toValue: 0,
          duration: SWEEP,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    run.start();
    return () => run.stop();
  }, [at]);

  return (
    <View pointerEvents="none" style={[s.aim, { top: INSET, bottom: INSET }]}>
      <View style={[s.corner, s.topLeft]} />
      <View style={[s.corner, s.topRight]} />
      <View style={[s.corner, s.bottomLeft]} />
      <View style={[s.corner, s.bottomRight]} />
      <Animated.View
        style={[
          s.line,
          {
            transform: [
              { translateY: at.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) },
            ],
          },
        ]}
      />
    </View>
  );
}

// `.sf-scan` keeps the selected lot's amber; the sweep is the primary green, the colour this
// app uses for "this is the thing to do now".
const INSET = 18;
const LINE = 2;
const CORNER = 26;
const THICK = 3;

const s = StyleSheet.create({
  // `.sf-scan{border-radius:9px;background:#e9eff1;display:flex;align-items:center;
  // justify-content:center;text-align:center;font-size:22px}`
  box: {
    borderRadius: size.radius,
    backgroundColor: '#e9eff1',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginTop: 4,
  },
  glyph: { fontSize: 22, color: colour.ink },
  // `.sf-scan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}`
  lens: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  // Behind the lens, so the box is never a blank grey rectangle while the camera warms up.
  waiting: { position: 'absolute' },
  aim: { position: 'absolute', left: INSET, right: INSET },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colour.selectedLine },
  topLeft: { top: 0, left: 0, borderTopWidth: THICK, borderLeftWidth: THICK },
  topRight: { top: 0, right: 0, borderTopWidth: THICK, borderRightWidth: THICK },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: THICK, borderLeftWidth: THICK },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: THICK, borderRightWidth: THICK },
  line: { position: 'absolute', left: 0, right: 0, height: LINE, backgroundColor: colour.primary },
});

export const SCAN_TEXT = {
  idle: 'Start unlocks after a matching scan.',
  aiming: 'Point the camera at the QR code on the lot slip.',
  denied:
    'The camera is not allowed for this app. Type the id printed on the slip, or ask your ' +
    'administrator to allow the camera in Android settings.',
  missing: 'This device has no camera the app can use. Type the id printed on the slip.',
  unreadable: 'That code is not a lot id. Type the id printed on the slip.',
} as const;

export const scanTextStyle = { fontSize: text.minor };
