// `.sf-login` on a device. The prototype's sign-in picks a plant and a pretend user, because it
// had no server; this one asks for the real email and password. The frame is deliberately
// unchanged -- green wordmark, the same sentence, one full-width button -- because that screen
// is what the client approved.

import React, { useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorBox, Field, Muted } from '../ui';
import { colour, size, text } from '../theme';
import { NeedsOneTimeCode, forgetServer, signIn } from '../auth';
import { DEFAULT_SERVER, isDefaultServer, server, setServer } from '../config';

export function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  // Shown only once the server has asked for it. An unasked-for code box on a floor tablet is a
  // question most operators cannot answer and will try to fill in anyway.
  const [wantsCode, setWantsCode] = useState(false);
  const [address, setAddress] = useState(server());
  const [showAddress, setShowAddress] = useState(!isDefaultServer());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inset = useSafeAreaInsets();

  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (address.trim() && address.trim() !== server()) {
        await setServer(address);
        forgetServer();
      }
      await signIn(email, password, wantsCode ? code : undefined);
      onDone();
    } catch (e) {
      if (e instanceof NeedsOneTimeCode) {
        setWantsCode(true);
        setError(e.message);
      } else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const ready =
    email.trim().length > 0 && password.length > 0 && (!wantsCode || code.trim().length > 0);

  return (
    <ScrollView
      style={s.sheetBack}
      contentContainerStyle={[
        s.page,
        { paddingTop: 48 + inset.top, paddingBottom: 48 + inset.bottom },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <StatusBar barStyle="dark-content" />
      <View style={s.sheet}>
        <Text style={s.wordmark}>
          RARE OS <Text style={s.version}>Factory Connect</Text>
        </Text>
        <Text style={s.h1}>Your work, in one place.</Text>
        <Text style={s.lede}>Sign in with the account your plant gave you.</Text>

        {error ? <ErrorBox>{error}</ErrorBox> : null}

        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          editable={!busy}
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="password"
          editable={!busy}
        />
        {wantsCode ? (
          <Field
            label="Six-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            editable={!busy}
          />
        ) : null}

        <Button
          label={busy ? 'Signing in…' : 'Continue'}
          kind="primary"
          big
          disabled={!ready || busy}
          onPress={submit}
        />

        {showAddress ? (
          <Field
            label="Server address"
            value={address}
            onChangeText={setAddress}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!busy}
            placeholder={DEFAULT_SERVER}
          />
        ) : (
          <Button
            label="Use a different server"
            onPress={() => setShowAddress(true)}
            style={s.quiet}
          />
        )}

        <View style={s.footer}>
          <Muted>Shared section tabs · paper lot slips · manual reporting.</Muted>
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheetBack: { backgroundColor: colour.page },
  // `.sf-login{padding:65px 20px}` -- the vertical padding is added at render time, with the
  // status bar's height, so the card never sits under the clock.
  page: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  // `.sf-login{width:460px;max-width:95%;margin:auto}`
  sheet: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  wordmark: {
    color: colour.primary,
    fontWeight: '800',
    fontSize: 23,
    marginBottom: 45,
  },
  version: { fontSize: text.small, opacity: 0.7, fontWeight: '600' },
  h1: {
    fontSize: text.h1,
    lineHeight: text.h1 * 1.2,
    color: colour.ink,
    fontWeight: '700',
  },
  lede: {
    fontSize: text.base,
    color: colour.ink,
    marginTop: 8,
    marginBottom: 16,
  },
  quiet: { marginTop: 16, minHeight: size.tap },
  footer: { marginTop: 24 },
});
