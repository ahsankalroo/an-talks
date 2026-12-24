import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { posthog, syncPostHogUser } from '../lib/posthog';
import type { Profile } from '../lib/types';
import { normalizeUsername } from '../lib/validation';

type Result = { error: string | null };

type AuthValue = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean; // initial session + profile restore
  signUp: (email: string, password: string) => Promise<Result>;
  signIn: (email: string, password: string) => Promise<Result>;
  signOut: () => Promise<void>;
  createProfile: (p: { username: string; displayName: string; bio: string; avatarUrl?: string | null }) => Promise<Result>;
  updateProfile: (p: { displayName: string; bio: string; avatarUrl?: string | null }) => Promise<Result>;
  uploadAvatar: (uri: string, mimeType?: string) => Promise<Result & { url?: string }>;
  isUsernameTaken: (username: string) => Promise<boolean>;
};

const Ctx = createContext<AuthValue | null>(null);

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Incorrect email or password.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'An account with this email already exists.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first, then log in.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a moment and try again.';
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Check your internet and try again.';
  return 'Something went wrong. Please try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  useEffect(() => {
    const handleAuthUrl = async (url: string | null) => {
      if (!url || !url.startsWith('antalks://')) return;
      try {
        const parsed = new URL(url);
        const params = new URLSearchParams(parsed.hash.replace(/^#/, '') || parsed.search.replace(/^\\?/, ''));
        const code = params.get('code');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) console.warn('AN TALKS email confirmation callback failed:', error.message);
          return;
        }
        const access_token = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({ access_token, refresh_token });
          if (error) console.warn('AN TALKS email confirmation callback failed:', error.message);
        }
      } catch (error) {
        console.warn('AN TALKS could not process the email confirmation link:', error);
      }
    };
    const linkSub = Linking.addEventListener('url', ({ url }) => { void handleAuthUrl(url); });
    Linking.getInitialURL().then(handleAuthUrl).catch(() => undefined);
    supabase.auth.getSession().then(({ data }) => {
      posthog?.logger.info('auth session restore completed', { signed_in: Boolean(data.session) });
      setSession(data.session);
      setSessionReady(true);
    }).catch(() => setSessionReady(true));
    // Fires for the restored session, login, signup, the email link and logout, so identity is synced only here.
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      syncPostHogUser(s?.user ?? null);
      setSession(s);
    });
    return () => { sub.subscription.unsubscribe(); linkSub.remove(); };
  }, []);

  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!sessionReady) return;
    if (!userId) {
      setProfile(null);
      setProfileReady(true);
      return;
    }
    let cancelled = false;
    setProfileReady(false);
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle().then(({ data }) => {
      if (cancelled) return;
      setProfile((data as Profile) ?? null);
      setProfileReady(true);
    });
    return () => { cancelled = true; };
  }, [userId, sessionReady]);

  useEffect(() => {
    if (profile) posthog?.setPersonProperties({ username: profile.username, name: profile.display_name });
  }, [profile]);

  const signUp: AuthValue['signUp'] = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: 'antalks://auth/callback' },
    });
    if (error) return { error: friendlyAuthError(error.message) };
    if (!data.session) return { error: 'Email verification is still enabled. Turn off Confirm email in Supabase Auth settings, then try again.' };
    posthog?.capture('signed_up');
    return { error: null };
  }, []);

  const signIn: AuthValue['signIn'] = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (!error) posthog?.capture('logged_in');
    return { error: error ? friendlyAuthError(error.message) : null };
  }, []);

  const signOut = useCallback(async () => {
    // Captured first: PostHog resets the identity as soon as the session ends.
    posthog?.capture('logged_out');
    await supabase.removeAllChannels();
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const isUsernameTaken = useCallback(async (username: string) => {
    const { data } = await supabase.from('profiles').select('id').eq('username', normalizeUsername(username)).maybeSingle();
    return Boolean(data);
  }, []);

  const createProfile: AuthValue['createProfile'] = useCallback(async ({ username, displayName, bio, avatarUrl }) => {
    if (!userId) return { error: 'You are signed out.' };
    const { data, error } = await supabase.from('profiles').insert({
      id: userId,
      username: normalizeUsername(username),
      display_name: displayName.trim(),
      bio: bio.trim(),
      avatar_url: avatarUrl ?? null,
    }).select('*').single();
    if (error) {
      if (error.code === '23505') return { error: 'That username is already taken.' };
      posthog?.logger.error('profile creation failed', { error_code: error.code || 'unknown' });
      return { error: 'Could not save your profile. Please try again.' };
    }
    posthog?.capture('profile_created', { has_avatar: Boolean(avatarUrl), has_bio: Boolean(bio.trim()) });
    setProfile(data as Profile);
    return { error: null };
  }, [userId]);

  const updateProfile: AuthValue['updateProfile'] = useCallback(async ({ displayName, bio, avatarUrl }) => {
    if (!userId) return { error: 'You are signed out.' };
    const { data, error } = await supabase.from('profiles')
      .update({ display_name: displayName.trim(), bio: bio.trim(), ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}) })
      .eq('id', userId).select('*').single();
    if (error) return { error: `Profile update failed: ${error.message}` };
    setProfile(data as Profile);
    return { error: null };
  }, [userId]);

  const uploadAvatar: AuthValue['uploadAvatar'] = useCallback(async (uri, selectedMimeType) => {
    if (!userId) return { error: 'You are signed out.' };
    try {
      // React Native's Blob upload can fail on some Android image-picker URIs.
      // Upload an ArrayBuffer instead, which Supabase Storage supports directly.
      const response = await fetch(uri);
      if (!response.ok) return { error: 'Could not read the selected picture. Please choose it again.' };
      const file = await response.arrayBuffer();
      const mime = (selectedMimeType || response.headers.get('content-type') || 'image/jpeg').split(';')[0].toLowerCase();
      const safeMime = ['image/jpeg', 'image/png', 'image/webp'].includes(mime) ? mime : 'image/jpeg';
      const extension = safeMime === 'image/png' ? 'png' : safeMime === 'image/webp' ? 'webp' : 'jpg';
      const path = `${userId}/${Crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from('avatars').upload(path, file, {
        contentType: safeMime, cacheControl: '3600', upsert: true,
      });
      if (error) return { error: `Avatar upload failed: ${error.message}` };
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      return { error: null, url: data.publicUrl };
    } catch {
      return { error: 'Could not upload your profile picture. Check your connection and try again.' };
    }
  }, [userId]);

  const value = useMemo<AuthValue>(() => ({
    session, profile,
    loading: !sessionReady || !profileReady,
    signUp, signIn, signOut, createProfile, updateProfile, uploadAvatar, isUsernameTaken,
  }), [session, profile, sessionReady, profileReady, signUp, signIn, signOut, createProfile, updateProfile, uploadAvatar, isUsernameTaken]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
