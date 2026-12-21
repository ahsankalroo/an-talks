# AN TALKS

Android-first private messaging: one-to-one text and recorded voice messages. React Native (Expo) + TypeScript + Supabase (Auth, Postgres, Realtime, private Storage). Black, white and grey design; official logo in `assets/logo.png`.

> **Status:** source, database schema and security policies are complete. The database layer and the pure-logic code were tested here. The mobile app itself has **not yet been compiled or run on a device**; see `TESTING_REPORT.md` for exactly what was and was not verified.

## Setup (about 15 minutes, all free tier)

### 1. Supabase project
1. Create a free project at supabase.com.
2. SQL Editor → paste and run `supabase/schema.sql` (tables, RLS, RPCs, private `voice-messages` bucket, realtime).
3. Authentication → Providers → Email. For quick testing turn **Confirm email** off; leave it on in production (the app handles both).
4. Settings → API: copy the **Project URL** and the **anon public** key. Never use the `service_role` key in the app.

### 2. App
```bash
cp .env.example .env          # fill in the two values
npm install
npx expo install --fix        # aligns Expo package versions with the installed SDK (see note below)
npm run typecheck && npm run lint && npm test
```
> The versions in `package.json` were written without network access and were not install-verified. `npx expo install --fix` corrects them to the exact versions your Expo SDK expects. If `expo-audio` or navigation APIs changed, the compiler will point to the affected lines.

### 3. Run / build for Android
```bash
npx expo run:android          # dev build on a connected device/emulator (needs Android Studio SDK)
# or, no local SDK needed (free EAS tier has a monthly build quota):
npm i -g eas-cli && eas login && eas build:configure
npm run build:apk             # produces an installable .apk
```
Microphone recording and push notifications need a development/production build; Expo Go is not suitable.

### 4. Push notifications (optional)
1. `eas init` to get a project ID and put it in `app.json` → `expo.extra.eas.projectId`.
2. Deploy `supabase/functions/notify` (`supabase functions deploy notify`) and add a Database Webhook on `messages` INSERT pointing at it. Expo's push service is free. The function uses the service-role key as a server-side secret only.

## Project layout
```
App.tsx, index.ts            entry, splash gate
src/theme.ts                 design tokens (black / white / grey)
src/components/              Button, TextField, Header, VoiceRecorderBar, VoicePlayer, MessageBubble ...
src/screens/                 all screens
src/hooks/                   useChat (realtime, optimistic send, retry), useConversations
src/lib/                     supabase client, secure session storage, validation, message helpers, tests
supabase/schema.sql          schema + RLS + storage policies
supabase/tests/              database security test suite (run_db_tests.sh)
supabase/functions/notify    push sender (Edge Function)
```

## Security model
- Client uses only the public anon key; all access is gated by Row Level Security.
- Conversations/messages are readable only by their two participants; clients cannot insert conversations, edit or delete messages. Receipts, conversation creation and deletion go through `SECURITY DEFINER` functions that check the caller.
- Voice files live in a **private** bucket, in `<conversation_id>/…`; only participants can upload/read; playback uses 1-hour signed URLs.
- Blocking prevents sending in both directions. Reports are write-only for users.
- Sessions are stored in Android Keystore / iOS Keychain via `expo-secure-store`. Passwords are handled by Supabase Auth (hashed server-side).

## Possible costs at scale (nothing is charged by default)
Supabase free tier has limits on database size, storage (voice files accumulate), bandwidth, realtime connections, and pauses inactive projects. EAS free builds are quota-limited. Google Play publishing has a one-time developer fee; Apple's program is paid. None are required to develop and test.

## Future iOS
The code is cross-platform already (no Android-only APIs). To ship iOS: an Apple Developer account, `eas build -p ios`, test microphone permission text (already in `app.json`), and push via APNs credentials managed by EAS. Verify the keyboard-avoiding behaviour and safe areas on a real iPhone.
