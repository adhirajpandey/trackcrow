# TrackCrow on Google Play

Google Play gets the same app as a direct install, with automatic bank SMS and optional location. Both need Google's approval before any Play track, including internal testing, can carry them. Android's protection against harmful apps can block an APK with SMS access that arrives through a browser, a chat or a file manager, so Play is the way to give the app to other people.

## Prepare the bundle

Use the production build checkout with `APP_VARIANT` unset. Increase `android.versionCode` above every distributed code and configure release signing as in [Android development](android.md). From `mobile/`, run `corepack pnpm check` and the [native build plan](android.md#decide-whether-a-native-build-is-needed). Follow its result, stopping on uncertainty. When a build is needed, run `corepack pnpm android:release:bundle` and record the fingerprint after success.

Inspect `android/app/build/outputs/bundle/release/app-release.aab` with `jarsigner -verify -verbose -certs` and compare its certificate with the upload certificate. Run `corepack pnpm android:check:play <file.aab>` or supply a delivered APK. Requires Python 3, JDK, GNU readelf, Android apkanalyzer and recent zipalign on PATH. Set `BUNDLETOOL_JAR` for bundles. The checker inspects target SDK 36+, package, permission allowlist, debuggability, ABI and 64-bit ELF alignment. For a bundle it checks the alignment setting and runs zipalign on a temporary universal APK. Verify Play splits separately.

## Permission declarations

- **SMS**: submit the Permissions Declaration Form. SMS-based money management is an [eligible exception](https://support.google.com/googleplay/android-developer/answer/10208820). It needs a clear in-app explanation before the Android prompt, a core feature that depends on it, and a video of the flow. If Google declines, the app has to ship without `RECEIVE_SMS`, with pasting as the way in.
- **Background location**: a [separate declaration](https://support.google.com/googleplay/android-developer/answer/9799150) and video. The feature must be worth it to the person and explained in the app before the prompt. If Google declines, drop `ACCESS_BACKGROUND_LOCATION`; the rest still works.

## Owner checklist

1. Confirm [account type](https://support.google.com/googleplay/android-developer/answer/10788890) with Play for expense tracking before paying. Verify identity, organization if required, device and contacts.
2. Register the package, decide signing continuity for existing installs and enroll in Play App Signing. Protect signing and upload keys. Register the delivered app-signing SHA-1 with the package in the Google OAuth project.
3. Approve processors, legal scope, retention including logs and backups, support and rights handling. Set `PRIVACY_ENTITY` and `PRIVACY_CONTACT_EMAIL`, finalize the draft and publish the server. Check public HTTPS paths `/privacy` and `/delete-account` worldwide and link both in Console.
4. Supply listing, support email, 512×512 icon, 1024×500 graphic and synthetic phone screenshots. Complete audience, countries, content rating, ads, financial features and Data safety declarations. Describe expense recording and summaries accurately. No money transfer, lending or investment advice.
5. Give reviewers reusable synthetic access and English instructions. Choose **Use an access token instead**, enter a read/write token and connect. Provide a working Google test identity for verification and deletion, with a way to repeat the test after deletion. Never use real financial data.
6. Upload the signed bundle to internal testing. Verify clean install, upgrade, manual entry, offline errors, sign-in, deletion, large screens, Back and 16 KB devices. Review pre-launch results and delivered size. Complete [closed testing and production access](https://support.google.com/googleplay/android-developer/answer/14151465) as applicable. Approve rollout separately.

## Draft Data safety answers

- Collects data, yes. Google account creation and personal token access. Account identity and email are required for account management. Name and picture link depend on Google. Account deletion is available in More and on the web.
- Financial data for app functionality includes purchase history, amount, time, recipient and payment method. Account labels, payment identifiers, remarks, typed places, device coordinates (approximate or precise, optional), aliases and search terms are user supplied. Include financial information, user content, search history and applicable location categories. Stored ledger data is non-ephemeral.
- Messages: with permission, new SMS from supported bank senders that look like payments are sent to the server, read and discarded. The same happens to a message the person pastes or shares. Check whether that qualifies as ephemeral processing before answering.
- Location, approximate or precise and optional, for app functionality. In the background it's saved with a payment that arrives by SMS. For people without SMS access it's read only while they add an expense.
- Diagnostic reports are sent only when the person asks. Local structured events stay on the device. Recheck all active tracks, SDKs, advertising and device identifiers.
- Release server URLs require HTTPS outside loopback. Verify actual traffic, redirects, SDKs, logs and retention before certifying encryption or ephemeral processing. Assess sharing under [Google’s definitions](https://support.google.com/googleplay/android-developer/answer/10787469), including custom servers, Google, Maps, hosting and authorized apps. No independent audit claim.

## Draft listing

**Name** — TrackCrow

**Short description** — Bank SMS become expenses. See where your month stands and where it went.

**Full description**

TrackCrow turns new payment messages from your bank into expenses and shows where your month stands. You can also add expenses yourself. Add a recipient, payment method, account or note. Search past payments, review uncategorized expenses and compare spending by category or date.

Sign in with Google or connect to a TrackCrow server with an access token. A server connection is required to save and sync payments. TrackCrow reads only new messages from supported banks, and only if you allow it. It never reads old messages, skips one-time passwords and can’t move money.

## Still unverified

Final manifest and native libraries, Play-delivered signing and Google login, device behavior, server deployment, backup expiry, reviewer access and Console declarations need release evidence. Passing local tests alone cannot establish approval.
