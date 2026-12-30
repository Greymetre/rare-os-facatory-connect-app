// Factory Connect: the v16.14 shop-floor screens as an Android app, for the tablets on the floor
// and the phones the supervisors carry.
//
// Boot does three things and nothing else: read where the server is, ask the keychain whether
// somebody is already signed in, and show either the sign-in card or the shell.

import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SignIn } from './src/screens/SignIn';
import { Shell } from './src/screens/Shell';
import { forgetReads } from './src/api';
import { signOut, whoAmI } from './src/auth';
import { loadServer } from './src/config';
import { colour } from './src/theme';
import type { Who } from './src/types';

export default function App() {
  const [ready, setReady] = useState(false);
  const [who, setWho] = useState<Who | null>(null);

  const look = useCallback(async () => {
    // A refresh token the server has already rejected is cleared by `whoAmI`'s own call to
    // `token()`, so this answers honestly rather than optimistically.
    setWho(await whoAmI());
    setReady(true);
  }, []);

  useEffect(() => {
    (async () => {
      await loadServer();
      await look();
    })();
  }, [look]);

  const out = useCallback(async () => {
    await signOut();
    // The cached reads go with the sign-in. Yesterday's lot list is this plant's business, and
    // the next person to pick up the tablet is not necessarily on this section.
    await forgetReads();
    setWho(null);
  }, []);

  return (
    // RN's own SafeAreaView does nothing on Android, and this app runs edge-to-edge: without a
    // real inset the status bar's clock sits on top of the page. One provider here, and each
    // screen asks for the inset it needs.
    <SafeAreaProvider>
      {!ready ? (
        <View style={s.wait}>
          <ActivityIndicator size="large" color={colour.primary} />
        </View>
      ) : who ? (
        <Shell who={who} onSignOut={out} />
      ) : (
        <SignIn onDone={look} />
      )}
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  wait: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colour.page,
  },
});
