# Factory Connect

The shop-floor app for RARE OS **Availability**. Operators scan a lot slip at a machine, start
the run and report what came off it; supervisors read the live floor, confirm machine stops and
sign the shift report off. It reproduces the `RARE_OS_Nilkamal_v16_14` prototype screen for
screen, on phones and on tablets.

React Native CLI (not Expo), so iOS can be added later without rewriting the app.

The plan behind it — what was decided on the client call of 29 December 2026, screen by screen,
and what was deliberately left out — is in
[docs/FACTORY_CONNECT_PLAN_HINGLISH.md](docs/FACTORY_CONNECT_PLAN_HINGLISH.md). It is written in
Hinglish, for the team that asked for it. Read it before changing a screen.

## What it talks to

Every rule lives on the server. This app holds no business logic of its own: it calls the RARE OS
API and renders the answer. **It defines no endpoints** — it reuses the ones the web app uses.

The server defaults to `https://rare.greymetre.io` and can be changed on the sign-in screen; the
choice is kept on the device, so a plant running its own server does not need its own build. The
default is production on purpose: a build nobody configured talks to the real server and fails
loudly at sign-in, rather than quietly talking to a laptop that is not on the factory's network.

> **The API contract is not guarded by anything.** The endpoint paths in `src/floor.ts` are
> written out by hand, and nothing in either repository fails when the server renames one. If you
> change a shop-floor route in RARE OS, grep this app for it.

## Signing in

Keycloak **direct grant**, against the mobile device client. Two consequences worth knowing
before debugging a failed login:

- `/api/me` reads a browser session, so it answers `{ user: null }` to a device token. The user's
  name is read from the access token's own claims instead.
- **An account with MFA turned on is refused on a device** (`MFA_NOT_SUPPORTED_ON_DEVICE`). Floor
  logins must have MFA off.

The password is typed by the person and never stored. Only the refresh token is kept, in the
device keychain.

## Offline

Reads may come from cache, writes may not.

A failed network read returns the last copy with `stale: true`, and the screen says the figures
are old. A **refusal is never cached over** — a 403 is an answer, and showing yesterday's list to
somebody the server just turned away would invert the rule. Writes have no queue: with no
network, the app says nothing was sent, because an END that the supervisor cannot see is two
different versions of one shift. Signing out erases every cached read.

## Running it

Needs Node 20+, JDK 17 and the Android SDK.

```sh
npm install
npm start                 # Metro
npm run android           # build and install on a running emulator or device
```

A release APK, for sideloading onto a real device:

```sh
cd android && ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

> That APK is signed with the React Native template's **debug key**. It installs and runs, but it
> is not a build to hand to a client or put in a store. A real keystore is still to be decided.

## Checks

```sh
npm run check             # types, eslint, jest -- all three
```

The lint cap is deliberately tight (`--max-warnings 2`): warnings had once crept to 42 under a cap
of 40, which is the same as having no cap. `no-void` and `no-bitwise` are turned off with reasons
in `.eslintrc.js`.

Tests cover the rules this app genuinely owns — what each role may see, what a scan outcome means,
what a lane's own sentence says, how long a lot took in words — and deliberately not the rules the
server owns. **No test can tell you whether a screen is usable.** Look at every screen you touch
on both a phone and a tablet (>= 700dp); the two layouts differ.

## Layout

The prototype's stylesheet is the specification, and `src/theme.ts` carries its colours and sizes
verbatim. Three of its rules were learned the hard way, by looking at a running emulator:

- `.sf-button{margin:4px 5px 4px 0}` is real. Without it, buttons touch each other.
- The job list is bounded at **every** width, not only on a tablet. Left unbounded on a phone, 13
  lots pushed the START button eight swipes down.
- START is `position: sticky; bottom: 0`, so in React Native it sits **outside** the scrolling
  area, never inside it.
