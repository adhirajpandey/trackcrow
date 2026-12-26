# Develop the Android app

The `mobile/` package is the TrackCrow Android app. It shares the web app's colors and Bricolage Grotesque and follows its own rules in [DESIGN.md](../DESIGN.md). Its four tabs are **Overview**, **Transactions**, **Insights**, and **More**. It signs in with Google, or with a personal access token as a fallback. With permission, it imports new bank SMS from Kotak, HDFC, and PNB through the server.

## Play and account controls

Google Play gets the same production app as a direct install. See the [Play release guide](play-store.md). Release builds reject HTTP outside loopback.

Automatic pickup is the main way in: with SMS access, new bank messages become payments, and **Payment location** can save where each one happened. **Paste a bank message** is always in **More** and **Add expense**, because SMS access covers only the supported banks. Only someone who declines SMS access, or chooses to add payments themselves in setup, sees **Save where I paid**. It is off until they turn it on, reads the location only while the Add screen is open, and only for a payment made about now. A message shared to TrackCrow opens the same screen.

Overview's figures and the newest 50 payments are kept on the phone, without notes, places, accounts or references, so both tabs open without internet. Sign-out clears them.

More links to the selected server’s privacy policy. **Delete account** asks for confirmation and Google verification, then clears credentials, the query cache and pending messages after server deletion. People without the app can sign in at `/delete-account`.

## Choose the loop

Run Gradle only when the native runtime changed. Most work is JavaScript or TypeScript, and it needs only Metro and the installed development client.

| Work | Command | Native build |
| --- | --- | --- |
| Screens, hooks, API calls, styles | Metro with Fast Refresh in **TrackCrow Dev** | Never |
| Native dependency, Kotlin, config plugin, or app config | Rebuild **TrackCrow Dev** after the native build plan says so | Only when the plan is not `current` |
| Feature acceptance on the phone | Mobile checks, then focused device checks | No |
| Standalone test APK or release | Release build of **TrackCrow** | Yes |

`APP_VARIANT=development` selects **TrackCrow Dev** (`app.trackcrow.mobile.dev`, scheme `trackcrow-dev`). Without it, the config is the production app, **TrackCrow** (`app.trackcrow.mobile`). The two apps install side by side, so a development build never replaces the release app or its sign-in. Never change the package name temporarily to get a separate install.

Build each variant in its own long-lived checkout. Each keeps its generated `android/` folder, native C++ output (`.cxx`), and `node_modules`. Do not switch one checkout between variants: the package name is part of the generated project. Task worktrees are for editing and running Metro, not for native builds. A cold native build takes over ten minutes; a warm one takes under a minute.

Treat `gradlew clean`, deleting `android/`, `.cxx` or `node_modules`, and `expo start --clear` as recovery steps, not routine.

### Decide whether a native build is needed

From `mobile/` in the build checkout, with the same `APP_VARIANT` that prebuild and Gradle will use:

```sh
node scripts/native-build-plan.js plan ../.trackcrow-native-fingerprint
```

It compares the Expo native fingerprint (`fingerprint.config.js`) with the one recorded after that checkout's last successful build, and prints one status:

| Status | Meaning |
| --- | --- |
| `current` | The installed binary matches. Use Metro. |
| `build` | Only autolinked native sources changed, such as a Kotlin module or a native dependency. Build with Gradle without prebuild. |
| `prebuild` | The generated project is out of date: no project exists, no build is recorded, or the Expo config, a config plugin, or React Native changed. The plan names the reason. Run prebuild, then build. |
| `uncertain` | A change the script cannot classify, or a checkout last built as the other variant. It exits with status 3. Decide explicitly instead of running prebuild by default. |

After a successful build, record it:

```sh
node scripts/native-build-plan.js record ../.trackcrow-native-fingerprint
```

Recording fingerprints the checkout again after the build, because prebuild creates `android/` and Gradle can rewrite files inside native packages. The development variant ignores `version` and `versionCode`, so a release version bump does not rebuild the development client.

Prebuild is the expensive path. It deletes and recreates `android/`, so the next build reconfigures and recompiles the C++ of every native library. A Kotlin-only change rebuilt in seconds; the same checkout after prebuild took about four minutes.

## App shell

Four tabs, Overview, Transactions, Insights, and More, sit in `(tabs)`. Everything else opens in the root Stack: a payment, Add expense, Review, Recipients, Rules, Categories, Accounts, Connection, Diagnostics, and setup. Android Back returns to the previous screen. `/payments` is the Transactions list as a pushed page, for links from Insights, a category, a recipient, or the search button on Overview; it keeps Back pointing there. The Add button sits in the middle of the tab bar. [DESIGN.md](../DESIGN.md) holds the look and the interaction rules.

Overview answers where the month stands: the total, the difference from the same days last month, a cumulative line against last month, payments waiting for a category, top categories, and the latest payments. When bank SMS stops coming in, because the server rejected the session or Android removed access, a notice at the top says so and opens the fix. `LiveLedger` refetches stale data when the app returns to the foreground and everything on screen as soon as an SMS is imported.

Insights offers this month, last month, the last 3, 6, or 12 months, this year, and a custom IST range as chips. It shows the total, the difference from the previous period in rupees, a daily, weekly, or monthly bar chart with a selected bar, category shares, and the largest payments. Categories, bars, and **See all** open Transactions with the same period and filter. Payments without a category open Review for that period.

More holds the account, Recipients, Rules, Categories, Accounts, bank SMS status, payment location, pasting a bank message, setup, Diagnostics, the advanced connection, and Sign out.

The `expo-font` plugin in `app.json` builds the Bricolage Grotesque weights into the app, so text is right on the first frame. A font's file name is its `fontFamily`. A new weight needs a line in `app.json` and a native build of both apps; the development client shows the phone's own font until it is rebuilt. The app keeps its launch icon up until React has drawn the first screen, on a background that `plugins/with-launch-background.js` sets for light and dark. `plugins/with-private-recents.js` hides the app's screen in the recent-apps view on Android 13 and later.

Shared components live in `src/components/`. `TabScreen` and `StackScreen` own headers, insets, and pinned footers. `Sheet`, `SelectSheet`, `TextEditSheet`, and `CategorySheet` cover every bottom sheet. `CategoryChooser` shows each category with its subcategories as chips, so filing takes one tap. Two Android limits shaped them: a mounted view that gains or loses a shadow is drawn wrongly, and `SafeAreaView` measures after the first frame, so screens use `useSafeAreaInsets()`.

The exact native dependency pins are gesture-handler 2.32.0, bottom-sheet 5.2.14, FlashList 2.3.2, datetimepicker 9.1.0, and expo-haptics 57.0.3. `react-native-screens` is 4.28, one step ahead of the Expo SDK 57 pin, because 4.26 can crash on a cold start ([react-native-screens#4413](https://github.com/software-mansion/react-native-screens/pull/4413)). `expo.install.exclude` in `package.json` keeps Expo from moving it back.

`src/lib/api/` separates the HTTP client, auth, dashboard, transactions, recipients, rules, categories, and accounts. Its typed functions target the existing routes documented in [the API reference](api.md). Errors preserve `message`, `code`, `issues`, and conflict `details`.

## Onboarding and Diagnostics

First run opens setup, one question per page with a progress bar. Welcome shows a sample bank message turning into a payment before it asks for sign-in. **Automatically track payments** is the main choice: the page says what is read, sent and kept, then Android asks for SMS access. If Android says no, the next page shows the taps that fix it, one step after the other, for a plain denial, a permanent one, or an install that Android restricts because it came from a file. While settings is open, a small floating window repeats the steps. It is a picture-in-picture activity (`GuideActivity`), so it needs no permission, shows a tick once access is on, then brings TrackCrow back and closes. That works only because App info opens in the app's own task (`openAppInfo`): Android blocks a small window from opening its app over anything else. Setup checks again when the person comes back and moves on by itself once access is on. Location works the same way: the app explains it, Android asks, and a sketch shows the all-the-time choice before the settings page opens.

**I’ll add them myself**, or staying with a denial, leads to manual mode, which never requests SMS access and offers pasting on empty screens. It can be changed from the last setup page, after a pasted payment, or in More. **My bank isn’t here** can send the bank name as a request. Account naming appears when an account has no name. Closing setup keeps the current step.

Setup completion and manual or SMS mode are saved per server URL. Existing signed-in users with an SMS permission decision or granted permission skip setup on upgrade. **More → Run setup again** resets completion. The server URL and token fallback stay in **More → Diagnostics → Advanced connection**.

If a sideloaded APK is denied immediately without a system dialog, Android may have blocked restricted settings. Open **App info → ⋮ → Allow restricted settings**, return to setup, and retry. If permission was permanently denied, enable SMS under **App info → Permissions**. A rapid denial is a hint, not proof of a restriction.

**More → Diagnostics** lists the app version, device, SMS permission, config, queue, last import, and sign-in state. **Preview report** freezes the exact JSON; only **Send report** uploads it. The debug log persists the last 500 structured events. Attribute keys and string values come from fixed lists; SMS text, tokens, emails, recipient names, UPI IDs, references, and amounts are dropped when written. Reports are capped at 256 KiB, with a shared limit of 10 reports or bank requests per user per 24-hour window.

## Transactions and Review

Transactions loads 50 entries at a time with a debounced server search. The period, category filter, and sort sit in one row of chips. The filter sheet also covers subcategory and how a payment was filed. **To file** narrows the list to payments without a category. The count above the list comes from the transactions endpoint and covers every match. The total comes from the summary endpoint when only a period is set. With any other filter or a search, the list shows the count alone until every match is loaded, then adds the total. Day headers appear for date sorting. Tapping a row's category mark opens the category sheet; the choice saves at once and offers **Undo** and **Always do this**, which creates a rule.

A payment opens with its amount, category, and fields. Each field saves on its own with Undo. Amount and date share one sheet with an explicit **Save changes**. The ⋮ menu holds **Change amount or date**, the rule (**See rule** or **Always file here**), **Suggest another category**, **Ignore future SMS**, and **Delete payment**. Actions that don't apply are left out.

Add expense starts with the amount. Recent payees are chips, and choosing one fills in the category you usually pick for them. The account and payment method start from your last manual expense. **Save** stays above the keyboard. Someone new is created together with the expense, so discarding the form leaves no empty recipient behind. After saving, **Undo** deletes the expense again. A payee added with it stays, because the API can't delete recipients. Leaving with unsaved changes asks first.

Review shows one waiting payment at a time, grouped by payee, in batches of about 20. The main button is the suggestion: what was just chosen for the same payee, or else the server's suggestion. **File all N here** files the rest of a payee's payments once history or the last choice supports it, and **Always file here** adds a rule. An amount far above the others is left out and comes up as its own card, which files only that payment. Skipping one payment offers to skip the rest from the same payee. Each choice saves in the background. Changes to the same payment always save in the order they were made (`src/lib/write-queue.ts`), and **Undo** stays on screen for the whole batch. After leaving, a toast still offers to undo the last one. A failed save puts the payment back in the pile, and a rule is created only after its payment is filed. No bulk endpoint is used.

Ignoring a recipient affects future SMS imports only; existing payments stay.

### Verify the transaction flows on a development client

Run `corepack pnpm check` in `mobile/`. Use the existing development client with the local backend and a sign-in that has `transactions:write`.

1. Search, filter, sort, and change the period. The total must match the filter, and clearing must restore the list.
2. File a payment from the list, use Undo, then file it again and choose **Always do this**. Check the rule.
3. In Review, file a suggestion, file all from one payee, skip, and undo each. Compare the server's uncategorized count.
4. Add an expense for a recent payee and for a new one, edit every field, then delete it. Compare Overview's total after each change.
5. Send a synthetic bank SMS with the app open. The total and the count to file must change without a refresh.
6. Check Android Back, keyboard and sheet dismissal, and large system fonts.

## Recipients and rules

Recipients searches by name, alias, or note, and sorts and filters by payment count or amount. A recipient shows its total, usual amount, note, rule, aliases, and payments. **File all N** files a recipient's uncategorized payments under their usual category with one request each, checks each entry again, and keeps what failed for a retry.

Rules lists each rule as the recipient and what happens to it, with a switch, and filters by on, paused, and needs repair. `/rules/[id]` edits a rule; `/rules/new` creates one, and `recipientUuid` preselects a recipient. Rules apply to future imports.

## Use the installed toolchain

Use Node.js 22.13 or newer, JDK 17 or 21, the existing Android SDK, and Corepack with pnpm 10.28.2. Keep `mobile/.npmrc` set to `node-linker=hoisted`. Dependencies and the lockfile remain at the versions verified during device setup.

On an already configured machine, reuse its environment and startup helpers. Do not reinstall tools, relocate caches, regenerate the lockfile, or reset a database to start the app.

For a fresh checkout, set `JAVA_HOME` and `ANDROID_HOME`, add the SDK's `platform-tools` to PATH, then run:

```sh
cd mobile
corepack pnpm install --frozen-lockfile
corepack pnpm check
```

## Connect over wireless debugging

Enable Wireless debugging on the phone. Use only the SDK's adb binary throughout the session.

```sh
# Pair only when this computer is not already authorized. Enter the code locally.
adb pair <address>:<pairing-port>
adb connect <address>:<connection-port>
adb devices -l
```

The connection port differs from the pairing port and can change. Use `adb -s <device>` for subsequent commands. If two transports identify the same phone, disconnect the unused transport before building.

## Build the development client

Build **TrackCrow Dev** in its own long-lived checkout, and only when the native build plan is not `current`. From `mobile/`, with `APP_VARIANT=development` set for every command:

```sh
export APP_VARIANT=development
node scripts/native-build-plan.js plan ../.trackcrow-native-fingerprint
# Only when the plan says prebuild:
corepack pnpm exec expo prebuild --platform android --no-install
cd android
./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
adb -s <device> install -r app/build/outputs/apk/debug/app-debug.apk
cd ..
node scripts/native-build-plan.js record ../.trackcrow-native-fingerprint
```

In PowerShell, set `$env:APP_VARIANT = 'development'` instead. `arm64-v8a` covers current phones; add other ABIs only for a device that needs them. The first build downloads native tools and compiles all native code. Keep generated `android/` files out of Git.

## Start Metro and open the app

From `mobile/`, in PowerShell:

```powershell
Remove-Item Env:CI -ErrorAction SilentlyContinue
$env:NODE_OPTIONS = '--dns-result-order=ipv4first'
$env:APP_VARIANT = 'development'
corepack pnpm exec expo start --dev-client --localhost --port 8082
```

On Linux or macOS:

```sh
unset CI
export NODE_OPTIONS=--dns-result-order=ipv4first APP_VARIANT=development
corepack pnpm exec expo start --dev-client --localhost --port 8082
```

Metro can serve any checkout, including a task worktree, while the installed development client stays the same. In a second shell:

```sh
adb -s <device> reverse tcp:8082 tcp:8082
adb -s <device> shell am start -a android.intent.action.VIEW -d "exp+trackcrow-mobile://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8082" app.trackcrow.mobile.dev
```

Expect setup on a fresh installation, or Overview when setup is complete. Reapply the reverse mapping after each reconnect.

## Connect to a backend

Overview reads `GET /api/dashboard/summary`, `GET /api/dashboard/spending-by-period`, `GET /api/dashboard/spending-by-category`, and `GET /api/transactions` with a TrackCrow token kept in SecureStore.

The Connection page has an editable server URL, prefilled with `https://trackcrow.in`. **Sign in with Google** fetches the server's web client ID from `GET /api/mobile/auth/google`, opens the Credential Manager account picker, and exchanges the Google ID token at `POST /api/mobile/auth/google`. The server returns a token labelled `Android app` with `transactions:read`, `transactions:write`, and `sms:import`, and it appears in web Settings. The Google ID token is never stored. **Sign out** revokes that token on the server, clears the Google credential state, and removes local credentials. If the server cannot be reached, the app still signs out locally and says the token could not be revoked; revoke it from web Settings.

Android's key store can fail after an update or a restore. The app then tries the read three times, keeps the saved sign-in, and opens the Sign in page with an explanation. The next start tries again.

**Use an access token instead** is a fallback. Use a personal access token with `transactions:read`, `transactions:write`, and `sms:import` to edit the ledger and import SMS. A token without `transactions:write` can read the ledger but cannot classify, add, edit, delete, or create rules. Saving validates dashboard access with a one-row transactions request before storing anything. A token without SMS access makes import show **Sign in again** after the first 403 response.

### Automatic SMS import

The server supports the SMS import contract and issues Google app sessions with `sms:import`. Older sessions without that scope must sign in again.

Setup requests `RECEIVE_SMS` only after the SMS explainer and an explicit choice. A denial is remembered. More shows the import status, the **Payment location** switch and its state (**Off**, **On**, **On, needs “Allow all the time”**, or **Blocked in Android settings**), and links to Diagnostics; run setup again to enable SMS import. Manual mode blocks foreground and headless imports even if permission is already granted. `READ_SMS` remains blocked, so only new arrivals are captured.

PNB support covers outgoing UPI debit alerts from the PNBSMS sender. Incoming UPI credits do not create expenses.

The server performs the final parse. `src/common/sms-templates.ts` defines the banks, sender headers, and named parsing templates. To add or change a bank, edit that file and bump `SMS_CONFIG_VERSION`; deploy the server change. The app fetches `GET /api/mobile/config` on launch and after sign-in. Foreground fetches are throttled to once every four hours, including failed attempts, and use `If-None-Match` when a valid cached config has an ETag. Bank names in the cached config drive onboarding and coverage text.

`src/lib/sms-config.ts` validates schema version 1, bank metadata, and 1-9 character ASCII alphanumeric headers before calling `TrackCrowSms.setSenderConfig(json)`. Kotlin validates again and saves accepted JSON in private SharedPreferences. The receiver reads those preferences without JavaScript; a malformed fetch or native rejection preserves the working config. On restart the app restores its validated per-server cache before fetching. With no valid cache, the native matcher uses bundled `KOTAKB` and `HDFCBK` headers. It accepts optional two-letter operator prefixes and one-letter suffixes, such as `AD-HDFCBK-S`. It builds its own escaped matcher; the server sends no regex. This native change requires a new APK.

The phone bundles the server debit templates through Metro. It checks both new arrivals and pending retries. Unknown formats, standalone credits, promotions, balance notices and known verification phrases are discarded locally before upload or location capture. The filter records only a fixed discard event. New formats need an app update as well as server support. The setup disclosure names the configured server, full message transfer, background operation, queue and optional location. Filtering cannot guarantee that a matched alert contains no sensitive information.

The native receiver accepts the configured bank sender headers and joins multipart SMS. It assigns a UUID before starting Headless JS. The task reads the saved token and posts this payload with Bearer authentication:

```json
{
  "data": {
    "message": "<incoming SMS text>",
    "sender": "AD-HDFCBK",
    "idempotencyKey": "00000000-0000-4000-8000-000000000001",
    "timestamp": "2026-09-30T12:00:00.000Z"
  },
  "metadata": { "storeMessageBody": false, "location": "12.971599,77.594566" }
}
```

`metadata.location` is `null` unless **More → Payment location** is on. That setting is an in-app preference and is off by default. When a new SMS is queued with it on, the task asks `TrackCrowSms.lastLocation` for the newest last-known fix under ten minutes old. If there isn't one, it requests a single fix through Android's `LocationManager`, with a three-second limit. The task saves the result as `lat,long` on the queued item, so retries send the location from when the SMS arrived. A missing fix, a timeout or revoked permission sends `null`, and the import continues. Turning the setting off removes locations from queued items, and each upload checks the setting again. The app requests `ACCESS_FINE_LOCATION`, but approximate access is enough. Capturing while the app is closed needs `ACCESS_BACKGROUND_LOCATION` ("Allow all the time"); Android 11+ grants it only from the system settings screen. Coordinates are never logged; diagnostics record only `location.changed` with the state, and `location.capture` with `ok` or `none`.

The updated server parses the SMS and stores no body for this payload. The app persists pending text in its private AsyncStorage queue before sending; backups are disabled. The queue keeps at most 200 messages for seven days and drains on headless runs and app foregrounding. Retries retain the arrival UUID. HTTP 200/201 acknowledgements and invalid-payload responses (400/422) remove the text; 401/403 clears the rejected session's queue and shows **Sign in again**. Every other HTTP response retains the item and stops the drain for a later retry, including unexpected success codes and endpoint errors. Sign-out clears queue and import status. SMS bodies and credentials are never logged.

> [!WARNING]
> **TrackCrow Dev captures SMS too.** If TrackCrow and TrackCrow Dev both have `RECEIVE_SMS` and are signed in to the same account and server, Android delivers each bank SMS to both receivers. Each app assigns its own idempotency key, so the server imports the transaction twice. Unless you are testing SMS import, deny SMS permission in TrackCrow Dev or point it at a local backend.

Keep MacroDroid disabled when testing real imports through the app. Its requests have no shared idempotency key, so running both creates duplicates. Receiver delivery after swiping away, after a reboot and unlock, and on a manual APK install still need physical-device verification. Android **Force stop** is a separate stopped-package condition.

For a local backend, run it on port 3000 on the development computer, then:

```sh
adb -s <device> reverse tcp:3000 tcp:3000
```

In **More → Diagnostics → Advanced connection**, change the server URL to `http://127.0.0.1:3000` before signing in.

For JavaScript changes, keep Metro running and edit the checkout it serves. Verify Fast Refresh by changing a visible label, then reverting it, without reloading or restarting Metro. A JavaScript or TypeScript change never needs Gradle.

### Configure Google sign-in

Google issues the ID token for the server's **web** OAuth client, which is the `GOOGLE_CLIENT_ID` the server already uses for web sign-in. Android also needs its own OAuth client in the **same** Google Cloud project, or Credential Manager fails with a developer error:

1. Print the signing certificate of the build you install. From `mobile/android` after prebuild, run `./gradlew signingReport` and copy the SHA-1 for the `debug` variant.
2. In Google Cloud Console → **APIs & Services** → **Credentials**, create an OAuth client of type **Android** with the build's package name and that SHA-1: `app.trackcrow.mobile.dev` for TrackCrow Dev, `app.trackcrow.mobile` for TrackCrow.
3. Rebuild is not needed. The client takes effect after Google propagates it, which can take a few minutes.

The native module comes from `react-native-nitro-google-signin` through autolinking. Its Expo config plugin is not used, because it only configures iOS and Firebase files. The app passes the web client ID at runtime.

Debug builds are signed with the public Android debug keystore. Register its SHA-1 only in a local or development Google Cloud project, never in the production project. For release builds, register the release key's SHA-1 in the production project. Print it with `keytool -list -v -keystore <release.keystore> -alias <alias>`.

## Capture screenshots

`corepack pnpm screenshots:android` (from `mobile/`, Windows) drives the installed **TrackCrow Dev** through the main screens with [Maestro](https://docs.maestro.dev) and writes `01-overview.png` to `18-onboarding-sms.png` into `mobile/artifacts/screenshots/android/`. It runs the current checkout's JavaScript through Metro. It never runs prebuild, Gradle, or an install.

It needs the Maestro CLI 2.11 or newer installed natively on Windows (not WSL) with its `bin` folder on PATH, `JAVA_HOME` pointing to JDK 17 or newer, the SDK's adb, Docker, and both packages' dependencies installed. Prepare the phone: unlock it, use portrait orientation and default font and display size, and hide sensitive notifications. Pass `-Device <serial>` when more than one device is connected; the same serial goes to adb and Maestro, over USB or wireless debugging.

The command:

1. Checks the tools, the device, and that TrackCrow Dev is installed, and revokes its SMS permission.
2. Reuses the backend on port 3000 or starts this checkout's, starting the database container if needed.
3. Runs `pnpm db:screenshot-reset`. This replaces only the synthetic screenshot account from `prisma/screenshot-fixture.sql` and leaves other local data alone. Its access token is saved in the gitignored `.screenshot-token`.
4. Reuses Metro on port 8082 if it serves this checkout, or starts it with `APP_VARIANT=development`, then builds the bundle once so the app doesn't time out on a cold build.
5. Maps ports 3000 and 8082 with `adb reverse`, then restarts TrackCrow Dev on the explicit Metro URL.
6. Runs `mobile/.maestro/screenshots/capture.yaml`. It connects the app to `http://127.0.0.1:3000` with the screenshot token, captures each screen without saving changes, and finally runs setup again in manual mode.

Afterwards TrackCrow Dev stays signed in to the local screenshot account with setup complete. Its previous session is replaced without being revoked; sign out in More, then sign in again to use your own account. Metro and the backend keep running for the next capture, with logs in `mobile/artifacts/logs/`.

Flows select elements by visible text. Tabs and the server URL and token fields have a `testID`, because their labels repeat elsewhere on screen. Each capture first waits for its screen's data, then for animations to end.

| Symptom | Recovery |
| --- | --- |
| `TrackCrow Dev ... is not installed` | Build and install it with the development client workflow above. The screenshot command never builds. |
| `Metro on port 8082 serves ...` | Metro is running for another checkout. Stop it, or run the command from that checkout. |
| `rejected the screenshot token` | The backend on port 3000 uses a different database. Point its `DATABASE_URL` at the local container. |
| Maestro fails on a step | The failing step's screenshot and view hierarchy are in `mobile/artifacts/maestro-run/`. Delete that folder afterwards; its logs can contain the local token. |
| A first-launch developer menu covers the app | Dismiss it once on the phone; the dev client remembers it. |

## Build a release APK

A release APK carries its own JavaScript, so it runs without Metro. It is signed with the TrackCrow release key. Android installs an update only when it is signed with the same key as the installed app, so every release must use that key.

Before each release:

1. Increase `android.versionCode` in `app.json` by one. Change `version` when the release is noticeably different. More shows both at the bottom of the screen.
2. Give Gradle the release key settings. Either pass them as environment variables, as described below, or check that the build machine's Gradle properties file (`$GRADLE_USER_HOME/gradle.properties`, by default `~/.gradle/gradle.properties`) has them:

   ```properties
   TRACKCROW_RELEASE_STORE_FILE=/absolute/path/to/release.keystore
   TRACKCROW_RELEASE_STORE_PASSWORD=...
   TRACKCROW_RELEASE_KEY_ALIAS=...
   TRACKCROW_RELEASE_KEY_PASSWORD=...
   ```

   The `with-release-signing` config plugin reads these. If any are missing, the release build stops with an error instead of signing with the debug key. Keep these values out of the repository.

   Instead of a properties file, you can pass the same four settings for one build as environment variables with the `ORG_GRADLE_PROJECT_` prefix, such as `ORG_GRADLE_PROJECT_TRACKCROW_RELEASE_STORE_FILE`. This keeps no second copy of the passwords on the build machine. Add `--no-daemon --no-configuration-cache` to that Gradle command.

Build from `mobile/`:

```sh
corepack pnpm check
corepack pnpm exec expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

`reactNativeArchitectures` limits native code to the two CPU types Android phones use. The default also includes `x86` and `x86_64`, which only emulators need. Leaving them in grew the APK from 60 MB to 106 MB when this was measured.

The APK is written to `android/app/build/outputs/apk/release/app-release.apk`. Copy it to a file named after the version.

### Share a release by link

`/install` on the website explains how to install the app from a file, for people the operator knows. It isn't linked from other pages and asks search engines not to list it. Its button opens `/install/trackcrow.apk`, which starts the download of `trackcrow.apk` from the newest GitHub release without showing GitHub, so publish each release that people should get:

```bash
cp <release.apk> trackcrow.apk
gh release create android-v<version> trackcrow.apk --target main --latest --title "TrackCrow <version> for Android"
```

Always use the name `trackcrow.apk`, and upload only an APK signed with the release key. A release without that file breaks the button. In India, Play Protect blocks an app with SMS access that comes from a browser, a chat or a file manager, so the page asks people to pause it for the install and turn it back on.

### Code shrinking and crash symbols

R8 shrinks, optimises and obfuscates every release build, and unused resources are dropped (`plugins/with-release-shrinking.js`). Development builds are not shrunk, so test a change to native code, a native dependency or a keep rule on a release build. Libraries bring their own keep rules. Add one to the plugin only when a release build fails without it, as narrow as it can be and with its reason. Resources looked up by name in Kotlin or Java need a line in its `KEEP` file: the shrinker can't see that use, and sharing a message into the app broke that way once.

Each release build also writes what is needed to read its crashes. Keep both files with the APK, outside Git, because they match only that build:

- `android/app/build/outputs/mapping/release/mapping.txt` turns Java and Kotlin names back. Run `retrace mapping.txt crash.txt` from the SDK command-line tools.
- `android/app/build/outputs/native-debug-symbols/release/native-debug-symbols.zip` has the symbols of the native libraries, for `ndk-stack`.

An app bundle carries both files to Google Play by itself.

Build releases in the production build checkout, never in the development one. TrackCrow Dev has its own package name, so it stays installed beside the release app. A debug build of the production config would share `app.trackcrow.mobile` with a different signing key and require uninstalling the release app, which removes its saved sign-in. Do not build one.

### Release 0.2.0 (4), 2026-10-02

Version 0.2.0 (versionCode 4) is the first Android release prepared for sharing with friends. It includes the app screens, onboarding, and Diagnostics through [PR #92](https://github.com/adhirajpandey/trackcrow/pull/92). The version bump is [PR #93](https://github.com/adhirajpandey/trackcrow/pull/93); the APK was built from commit `c0e19e2f16dd9219d3003cdd3273b3aa554e8560`.

The release build took 15 minutes 43 seconds end to end. APK verification confirmed package `app.trackcrow.mobile`, version `0.2.0 (4)`, and signing certificate SHA-1 `1B:30:9F:FB:F3:E4:02:D8:5B:2A:57:7B:48:F8:06:37:71:53:A1:14`. `RECEIVE_SMS` is present; `READ_SMS` and `RECORD_AUDIO` are absent. Native libraries include only `arm64-v8a` and `armeabi-v7a`. The APK is 64,262,229 bytes (61.29 MiB).

Supported banks are Kotak and HDFC. The owner confirmed that the release works on the phone after the installation and production-verification checklist was provided.

## Troubleshoot the existing setup

For a Pixel test APK, run mobile checks first and finish the code. In the production build checkout, run the native build plan without `APP_VARIANT`, prebuild only when it says `prebuild`, and run `corepack pnpm android:release:device` from `mobile/` on Windows, or `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a` from `mobile/android/` on Linux or macOS. It builds a signed `arm64-v8a` APK without installing it. Record the plan after the build succeeds. Preserve the generated Android folder and native output between iterations. Use the two-ABI build above when sharing a release with other devices.

| Symptom | Recovery |
| --- | --- |
| No device or `offline` | Check the phone's network and Wireless debugging, reconnect with its current connection port, then restore the reverse mapping. |
| Device repeatedly disconnects | Use only the SDK adb. Older adb binaries can restart its server. |
| Several development servers appear | Open the explicit port-8082 URL above. |
| `unexpected end of stream` at `127.0.0.1:8082` | Confirm Metro listens on IPv4 `127.0.0.1`. Restart with `NODE_OPTIONS=--dns-result-order=ipv4first`. |
| Source edits do not appear | Confirm Metro serves this checkout and `CI` is unset. Check a visible label. Use `--clear` only if the cache is stale. |
| Google sign-in fails with a developer error | Check that an Android OAuth client with this build's package name and SHA-1 exists in the same project as the server's web client. |
| Release build fails with `Filename longer than 260 characters` | On Windows, enable long paths (`LongPathsEnabled` in the registry) and build with an SDK CMake whose ninja is 1.12 or newer, for example CMake 3.31, by setting `cmake.dir` in `android/local.properties`. The SDK's default CMake 3.22 ships an older ninja. |
| Only a release build crashes with `addViewAt: failed to insert view` when a screen closes | A plain `View` changed its opacity, transform, clipping or display in the same update that closed the screen ([react-native-screens #5202](https://github.com/software-mansion/react-native-screens/issues/5202)). Give that view `collapsable={false}`, and leave the state of a closing screen alone. Development builds do not show it, so test sign-in on a release build. |
| Native build fails | Inspect the first compiler error in the build log. Keep the existing short checkout path and hoisted dependencies. |

Run `corepack pnpm dlx expo-doctor` when diagnosing dependency compatibility. Do not use an automatic dependency upgrade as a startup fix. Expo Doctor can flag newer patch releases while the pinned setup still builds; review that result separately from build failures.

## Preserve the verified SMS installation path

SMS reading was verified during the completed POC on a Pixel 10a with an adb-installed build. That installation had `RESTRICTION_INSTALLER_EXEMPT` for `READ_SMS`; `adb install -g` alone did not establish inbox access. The import app uses `RECEIVE_SMS` only. Verify runtime consent and actual incoming SMS delivery separately on a manually installed release. Check permission flags without printing message contents.

## Diagnostics upload contract

`POST /api/mobile/diagnostics` accepts a valid bearer token with any scope and stores a `report` or `bank_request` owned by that user. Reports carry app version, version code, device/queue JSON, an optional note, and up to 500 structured event objects. Bodies are capped at 256 KiB; both kinds share ten validated submissions per user per 24-hour window. See [the API reference](api.md#mobile-diagnostics) for the exact contract and errors.

The app redacts events when it writes them and uploads a report only after **Send report**. The endpoint stores the submitted JSON and does not log report contents.
