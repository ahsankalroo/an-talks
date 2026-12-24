import Constants from 'expo-constants';
import PostHog from 'posthog-react-native';

// Set in app.config.js extras from POSTHOG_PROJECT_TOKEN and POSTHOG_HOST.
const token = (Constants.expoConfig?.extra?.posthogProjectToken as string | undefined)?.trim() || undefined;
const host = (Constants.expoConfig?.extra?.posthogHost as string | undefined)?.trim() || undefined;

function reportMissing(name: string) {
  console.error(
    `${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`,
  );
}

if (__DEV__) {
  if (!token) reportMissing('POSTHOG_PROJECT_TOKEN');
  if (!host) reportMissing('POSTHOG_HOST');
}

/**
 * Keeps the PostHog identity in step with the Supabase auth state. While a user is known, events and errors
 * carry their Supabase user id. Once the session is gone, the identity is reset.
 */
export function syncPostHogUser(user: { id: string; email?: string } | null) {
  const client = posthog;
  if (!client) return;
  // The stored ids can only be read once the client has loaded them from disk.
  client.ready().then(() => {
    const distinctId = client.getDistinctId();
    const identified = distinctId !== client.getAnonymousId();
    // Never reset an anonymous visitor: that would split their pre-login events from their account.
    if (identified && distinctId !== user?.id) client.reset();
    if (user) client.identify(user.id, user.email ? { email: user.email } : undefined);
  }).catch(() => undefined);
}

/** Shared PostHog client. Null when POSTHOG_PROJECT_TOKEN is unset, so call it as `posthog?.capture(...)`. */
export const posthog: PostHog | null = token
  ? new PostHog(token, {
      host,
      captureAppLifecycleEvents: true,
      // PostHog Logs. Only explicit `posthog?.logger` calls are sent; console output is not collected.
      logs: { serviceName: 'an-talks', environment: __DEV__ ? 'development' : 'production' },
      // Uncaught errors (including fatal render errors) and unhandled promise rejections.
      // Console capture is left off: logged values can hold personal data.
      errorTracking: { autocapture: { uncaughtExceptions: true, unhandledRejections: true } },
    })
  : null;
