# AN TALKS Testing Report

Environment: Linux sandbox, Node 22, PostgreSQL 16, TypeScript 7. **No network package installs, no Android SDK, no emulator/device, no Supabase credentials.** Results below are what was actually executed; everything else is listed as not tested.

## Executed and passing

| Area | How | Result |
|---|---|---|
| Unit tests: validation, search sanitising, message merge/dedupe, receipts, unread count, time/duration formatting | `npm test` (node test runner via tsx) | **15 / 15 pass** |
| Strict TypeScript on pure-logic modules (`validation`, `format`, `messages`, `types`) | `tsc --strict` | 0 errors |
| Syntax of all 33 `.ts/.tsx` files | TypeScript parser | 0 problems |
| Every relative import and `require()`d asset resolves | script | 0 unresolved |
| Every third-party import is declared in `package.json` | script | none missing |
| **Database schema and RLS** | `supabase/tests/run_db_tests.sh` on a real PostgreSQL 16 server with a stand-in for Supabase's `auth`/`storage` schemas | **67 checks pass** (details below) |

Database checks cover: anonymous users blocked everywhere; profile read/own-write only; username format, uniqueness, bio limit; no direct conversation inserts; one conversation per pair; outsiders cannot read/send/mark-read/delete; cannot spoof `sender_id`; body/voice constraints and duration limits; duplicate `client_id` rejected (no duplicate messages on retry); no direct edit/delete of messages; delivered/read receipts and unread counts; blocking in both directions and unblock; per-user conversation delete with reappearance on new messages while the partner keeps history; write-only reports; private push tokens; private voice bucket (participant-only upload/read, outsiders and anon denied); RPC execute rights.

One failure occurred during development: a wrong expected count in my own test (not a schema defect). It was corrected and the suite re-run clean.

## NOT tested (could not be, in this environment)

- **TypeScript compile of the React Native/Expo files, and ESLint.** Needs `npm install`, which is blocked here. Run `npm run typecheck && npm run lint` first; expect to fix some type or API-version mismatches.
- **App startup, navigation, every screen, small-screen layouts.** No emulator or device.
- **Authentication against real Supabase** (sign-up, login, logout, email confirmation, session persistence in SecureStore).
- **Realtime delivery and reconnection.** Logic is written (subscription, refetch on reconnect/foreground, optimistic send with retry) but not exercised against Supabase Realtime. The test DB is plain Postgres.
- **Voice recording and playback** (`expo-audio`), microphone permission flow, upload to Storage, signed-URL playback. The `expo-audio` calls were written from API knowledge and are unverified against the installed version; this is the most likely place to need adjustment.
- **Push notifications** (needs EAS project ID, physical device, deployed Edge Function).
- **Android build / APK.** No Android SDK or EAS access here, so **no APK was produced**.
- Storage policies were tested with a mocked `storage.objects` table; confirm once on real Supabase by uploading from two accounts.

## Known limitations
- Package versions in `package.json` are unverified; run `npx expo install --fix`.
- Messages that fail to send are marked failed and retried manually (tap); there is no background offline queue.
- "Delivered" is recorded when the recipient's app is running and connected; push-only delivery does not mark it.
- No profile photos (initials avatars), no account deletion (needs a server-side function), no message edit/delete, no end-to-end encryption (messages are protected by TLS + RLS, readable by the database owner).
- Reports are stored for review in the Supabase dashboard; there is no moderation UI.
- The provided logo is used as app icon and splash as-is; the Android adaptive icon may need a padded/cropped variant to avoid clipping, which I did not alter without permission.
- Dark theme only (matches the black-and-white brief).
