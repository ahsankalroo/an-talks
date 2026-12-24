import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { secureStorage } from './secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Prefer Supabase's current publishable-key variable; keep the legacy anon name as a fallback.
const publicKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(
  url && publicKey && !url.includes('YOUR-PROJECT') && !publicKey.includes('YOUR-SUPABASE'),
);

// Only a public publishable/anon key is used on the client. RLS protects user data.
export const supabase = createClient(url ?? 'https://placeholder.supabase.co', publicKey ?? 'placeholder', {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  realtime: { params: { eventsPerSecond: 10 } },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
