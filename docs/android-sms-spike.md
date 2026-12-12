# Verify background SMS capture before implementing imports

This throwaway release uses package `app.trackcrow.mobile.smsspike` and the existing release signing configuration. It installs beside TrackCrow. Its entry point is `mobile/sms-spike-entry.js`; the normal app routes are not opened. No server import behavior changes in this spike.

The receiver accepts Kotak/HDFC sender headers, reassembles the SMS, and starts `SmsHeadlessTaskService`. Headless JS reads a diagnostic SecureStore value and optionally posts metadata to a test collector. The SMS body exists only in memory. Records contain a random event ID, bank label (or `test`), timestamp, part count, character count, credential availability, and HTTP status. The last 50 records remain in private preferences, so cold-start results are visible after opening the app. The spike has no upload queue.

One explicitly configured sender number is allowed for controlled single-part and multipart tests. This exception belongs only to the spike. Clear it after testing. `READ_SMS` stays blocked, and backup stays disabled.

## Build and prepare

Use a scratch worktree on the development computer. Follow [the Android setup](android.md) for the toolchain and release key. Install both packages with their frozen lockfiles. Run the full server suite, lint, and typecheck there; run `corepack pnpm check` in `mobile/`. Regenerate Android with Expo prebuild, then build `assembleRelease` for the phone CPU types as documented. Increase `android.versionCode` for another release build. Do not install from the build command.

To verify actual network execution, run the metadata collector on an address reachable from the phone:

```sh
node mobile/scripts/sms-spike-collector.mjs <reachable-address> 8093
```

The endpoint is `http://<reachable-address>:8093/events`. It has no authentication and rejects extra fields; use it only on a private test network. Cleartext traffic is allowed only in this throwaway build. Stop the collector when testing ends. A collector reachable directly from the phone avoids relying on an adb reverse mapping that disappears after reboot.

## Phone test gate

Get the owner's approval before copying, installing, granting permissions, sending test messages, killing the app, or rebooting the phone. Do not capture message contents, credentials, or unrelated screens. The results below remain unverified until the physical tests run.

1. Transfer the signed APK and open it through the phone's file manager or browser. Install through that installer, rather than `adb install`. Record the installer and Android version.
2. Open **TrackCrow SMS spike** and tap **Request SMS permission**. Record the prompt and result. If Android requires **Allow restricted settings**, record where it appears and repeat the request. Do not use `adb install -g` or `pm grant` to make this case pass. Inspect only permission flags, including any `RESTRICTION_INSTALLER_EXEMPT` flag for `RECEIVE_SMS`.
3. Enter the collector URL and the exact number of the test sender, including country code. Tap **Save test configuration**. This creates a diagnostic credential only; do not paste a real token.
4. Send a harmless single-part English test SMS from that sender. Expect `receiver`, `headless-started`, `credential-read`, and `upload-ok` for one event ID. The collector must independently record the HTTP request, and `credentialReadable` must be true.
5. Swipe the app away, wait until it is idle, and send another test SMS. Repeat after terminating the background process without force-stopping the package. Confirm the collector receives each event while the app remains closed.
6. With approval, reboot. Unlock once, reconnect the private network, and send a test SMS without opening the spike. Expect the same receiver, credential, and upload results. Capture before the first unlock is outside this design; credentials are encrypted.
7. From the configured test sender, send the public multipart fixture below as one SMS. Confirm `parts > 1`, `multipartMatches: true` in JS, and one HTTP request for the same event ID. This verifies the complete text and segment order without recording the received body. Send an SMS from another number and confirm no receiver record or upload appears for it.
8. If desired, test Android **Force stop** separately. Record it separately from swiping away or process termination; Android's stopped-package behavior is not fixed by replacing Headless JS with WorkManager. Reopen afterward to re-enable broadcasts.

Use app metadata or filtered `TrackCrowSmsSpike` logcat records. Do not dump all logs or inspect the SMS inbox. Inspect Android permission flags with package-specific commands only.

Generate the public test text on the development computer, then paste the output into the sending phone. Preserve the two line breaks and remove any trailing newline:

```sh
node -e "console.log([1,2,3].map(n => 'TrackCrow SMS spike part '+n+': '+String.fromCharCode(64+n).repeat(120)).join(String.fromCharCode(10)))"
```

## Record the decision

| Case | Result |
| --- | --- |
| Manual release sideload and runtime permission | Pending phone approval |
| Foreground receiver, JS, SecureStore, and HTTP | Pending phone approval |
| Swiped away and idle | Pending phone approval |
| Background process terminated | Pending phone approval |
| Reboot, unlocked once, app unopened | Pending phone approval |
| Multipart reassembly and one headless run | Pending phone approval |
| Non-allowlisted sender rejected | Pending phone approval |
| Separate force-stop behavior, if tested | Pending phone approval |

Proceed with the planned JS queue only after the required cases pass. If the receiver fires but JS cannot reliably start or read credentials, implement and repeat the spike with WorkManager and native credential access. A permission failure needs an installation or permission design change before further implementation. After testing, uninstall only the spike package and remove its scratch build files; retain the results and decision.
