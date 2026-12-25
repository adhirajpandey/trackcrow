# TrackCrow on Google Play

Release the manual ledger only. The Play build shares `app.trackcrow.mobile` with the standalone APK. It skips the SMS receiver, service, headless registration, permission setup, automatic location and Diagnostics. On upgrade it discards unsent alerts and the location preference. Synced history stays. Warn existing users before rollout.

## Prepare the bundle

Use a dedicated Play checkout. Increase `android.versionCode` above every distributed code and configure release signing as in [Android development](android.md). From `mobile/`, export `APP_VARIANT=play` for the entire build. Run `corepack pnpm check` and the [native build plan](android.md#decide-whether-a-native-build-is-needed). Follow its result, stopping on uncertainty. When a build is needed, run `corepack pnpm android:release:bundle` and record the fingerprint after success.

Inspect `android/app/build/outputs/bundle/release/app-release.aab` with `jarsigner -verify -verbose -certs` and compare its certificate with the upload certificate. Run `corepack pnpm android:check:play <file.aab>` or supply a delivered APK. Requires Python 3, JDK, GNU readelf, Android apkanalyzer and recent zipalign on PATH. Set `BUNDLETOOL_JAR` for bundles. The checker inspects target SDK 36+, package, permission allowlist, debuggability, SMS components, ABI and 64-bit ELF alignment. For a bundle it checks the alignment setting and runs zipalign on a temporary universal APK. Verify Play splits separately.

## Owner checklist

1. Confirm [account type](https://support.google.com/googleplay/android-developer/answer/10788890) with Play for expense tracking before paying. Verify identity, organization if required, device and contacts.
2. Register the package, decide signing continuity for existing installs and enroll in Play App Signing. Protect signing and upload keys. Register the delivered app-signing SHA-1 with the package in the Google OAuth project.
3. Approve processors, legal scope, retention including logs and backups, support and rights handling. Set `PRIVACY_ENTITY` and `PRIVACY_CONTACT_EMAIL`, finalize the draft and publish the server. Check public HTTPS paths `/privacy` and `/delete-account` worldwide and link both in Console.
4. Supply listing, support email, 512×512 icon, 1024×500 graphic and synthetic phone screenshots. Complete audience, countries, content rating, ads, financial features and Data safety declarations. Describe expense recording and summaries accurately. No money transfer, lending or investment advice.
5. Give reviewers reusable synthetic access and English instructions. Choose **Use an access token instead**, enter a read/write token and connect. Provide a working Google test identity for verification and deletion, with a way to repeat the test after deletion. Never use real financial data.
6. Upload the signed bundle to internal testing. Verify clean install, upgrade, manual entry, offline errors, sign-in, deletion, large screens, Back and 16 KB devices. Review pre-launch results and delivered size. Complete [closed testing and production access](https://support.google.com/googleplay/android-developer/answer/14151465) as applicable. Approve rollout separately.

## Draft Data safety answers

- Collects data, yes. Google account creation and personal token access. Account identity and email are required for account management. Name and picture link depend on Google. Account deletion is available in More and on the web.
- Financial data for app functionality includes purchase history, amount, time, recipient and payment method. Account labels, payment identifiers, remarks, typed places or coordinates, aliases and search terms are user supplied. Include financial information, user content, search history and applicable location categories. Stored ledger data is non-ephemeral.
- No phone SMS collection, device location capture, bank requests or diagnostic uploads in Play. Local structured events stay on the device. Recheck all active tracks, SDKs, advertising and device identifiers.
- Release server URLs require HTTPS outside loopback. Verify actual traffic, redirects, SDKs, logs and retention before certifying encryption or ephemeral processing. Assess sharing under [Google’s definitions](https://support.google.com/googleplay/android-developer/answer/10787469), including custom servers, Google, Maps, hosting and authorized apps. No independent audit claim.

## Draft listing

**Name** — TrackCrow

**Short description** — Record expenses, organize spending and review monthly totals.

**Full description**

Enter expenses in rupees and see your month’s spending. Add a recipient, payment method, account or note. Search past payments, review uncategorized expenses and compare spending by category or date.

Sign in with Google or connect to a TrackCrow server with an access token. A server connection is required to save and sync payments. This edition uses manual entry. It does not read bank messages or move money.

## Still unverified

Final manifest and native libraries, Play-delivered signing and Google login, device behavior, server deployment, backup expiry, reviewer access and Console declarations need release evidence. Passing local tests alone cannot establish approval.
