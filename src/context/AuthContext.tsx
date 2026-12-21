import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';
import { normalizeUsername } from '../lib/validation';

type Result = { error: string | null };

type AuthValue = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean; // initial session + profile restore
  signUp: (email: string, password: string) => Promise<Result & { needsConfirmation?: boolean }>;
  signIn: (email: string, password: string) => Promise<Result>;
  signOut: () => Promise<void>;
  createProfile: (p: { username: string; displayName: string; bio: string }) => Promise<Result>;
  updateProfile: (p: { displayName: string; bio: string }) => Promise<Result>;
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
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    }).catch(() => setSessionReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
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

  const signUp: AuthValue['signUp'] = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) return { error: friendlyAuthError(error.message) };
    return { error: null, needsConfirmation: !data.session };
  }, []);

  const signIn: AuthValue['signIn'] = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return { error: error ? friendlyAuthError(error.message) : null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.removeAllChannels();
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const isUsernameTaken = useCallback(async (username: string) => {
    const { data } = await supabase.from('profiles').select('id').eq('username', normalizeUsername(username)).maybeSingle();
    return Boolean(data);
  }, []);

  const createProfile: AuthValue['createProfile'] = useCallback(async ({ username, displayName, bio }) => {
    if (!userId) return { error: 'You are signed out.' };
    const { data, error } = await supabase.from('profiles').insert({
      id: userId,
      username: normalizeUsername(username),
      display_name: displayName.trim(),
      bio: bio.trim(),
    }).select('*').single();
    if (error) {
      if (error.code === '23505') return { error: 'That username is already taken.' };
      return { error: 'Could not save your profile. Please try again.' };
    }
    setProfile(data as Profile);
    return { error: null };
  }, [userId]);

  const updateProfile: AuthValue['updateProfile'] = useCallback(async ({ displayName, bio }) => {
    if (!userId) return { error: 'You are signed out.' };
    const { data, error } = await supabase.from('profiles')
      .update({ display_name: displayName.trim(), bio: bio.trim() })
      .eq('id', userId).select('*').single();
    if (error) return { error: 'Could not update your profile. Please try again.' };
    setProfile(data as Profile);
    return { error: null };
  }, [userId]);

  const value = useMemo<AuthValue>(() => ({
    session, profile,
    loading: !sessionReady || !profileReady,
    signUp, signIn, signOut, createProfile, updateProfile, isUsernameTaken,
  }), [session, profile, sessionReady, profileReady, signUp, signIn, signOut, createProfile, updateProfile, isUsernameTaken]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
