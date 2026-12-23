import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Banner, Button, Header, Screen, TextField } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { validateEmail, validatePassword } from '../lib/validation';
import { isConfigured } from '../lib/supabase';

function AuthShell({ title, subtitle, children, showBack }: { title: string; subtitle: string; children: React.ReactNode; showBack: boolean }) {
  return (
    <Screen>
      <Header showBack={showBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" accessibilityLabel="AN TALKS" />
          <Text style={s.title}>{title}</Text>
          <Text style={s.sub}>{subtitle}</Text>
          {!isConfigured ? <View style={{ marginBottom: spacing.lg }}><Banner text="Supabase is not configured. Add your keys to .env (see .env.example)." /></View> : null}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export function RegisterScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Register'>) {
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);

  const submit = async () => {
    if (busy) return;
    const e = { email: validateEmail(email) ?? undefined, password: validatePassword(password) ?? undefined,
      confirm: password !== confirm ? 'Passwords do not match.' : undefined };
    setErrors(e);
    if (e.email || e.password || e.confirm) return;
    setBusy(true);
    const res = await signUp(email, password);
    setBusy(false);
    if (res.error) { setErrors({ form: res.error }); return; }
    if (res.needsConfirmation) setConfirmSent(true);
    // else: session exists → navigator moves on to Profile setup automatically
  };

  if (confirmSent) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a confirmation link to ${email.trim()}. Open it, then log in.`} showBack={false}>
        <Button title="Go to log in" onPress={() => navigation.replace('Login')} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create account" subtitle="Join AN TALKS in a minute." showBack={navigation.canGoBack()}>
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none"
        autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} error={errors.password} secure
        autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" placeholder="8+ characters, letters and numbers" />
      <TextField label="Confirm password" value={confirm} onChangeText={setConfirm} error={errors.confirm} secure
        autoCapitalize="none" autoComplete="new-password" onSubmitEditing={submit} returnKeyType="done" />
      {errors.form ? <Text style={s.formErr}>{errors.form}</Text> : null}
      <Button title="Create account" onPress={submit} loading={busy} />
      <Button title="I already have an account" variant="ghost" onPress={() => navigation.replace('Login')} style={{ marginTop: spacing.sm }} />
    </AuthShell>
  );
}

export function LoginScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Login'>) {
  const { signIn, resendConfirmation } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const resend = async () => {
    const emailError = validateEmail(email);
    if (emailError) { setErrors({ email: emailError }); return; }
    setBusy(true);
    const res = await resendConfirmation(email);
    setBusy(false);
    setNotice(res.error ?? 'A new confirmation email has been sent. Check your inbox and spam folder.');
  };

  const submit = async () => {
    if (busy) return;
    const e = { email: validateEmail(email) ?? undefined, password: password ? undefined : 'Enter your password.' };
    setErrors(e);
    if (e.email || e.password) return;
    setBusy(true);
    const res = await signIn(email, password);
    setBusy(false);
    if (res.error) setErrors({ form: res.error });
  };

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue your conversations." showBack={navigation.canGoBack()}>
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none"
        autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Password" value={password} onChangeText={setPassword} error={errors.password} secure
        autoCapitalize="none" autoComplete="current-password" textContentType="password" onSubmitEditing={submit} returnKeyType="done" />
      {errors.form ? <Text style={s.formErr}>{errors.form}</Text> : null}
      {notice ? <Text style={s.formErr}>{notice}</Text> : null}
      <Button title="Log in" onPress={submit} loading={busy} />
      <Button title="Resend confirmation email" variant="ghost" onPress={resend} style={{ marginTop: spacing.sm }} />
      <Button title="Create an account" variant="ghost" onPress={() => navigation.replace('Register')} style={{ marginTop: spacing.sm }} />
    </AuthShell>
  );
}

const s = StyleSheet.create({
  scroll: { padding: spacing.xl, paddingTop: spacing.md },
  logo: { width: 96, height: 96, borderRadius: 22, alignSelf: 'center', marginBottom: spacing.xl },
  title: { color: colors.text, ...type.title, textAlign: 'center' },
  sub: { color: colors.textMuted, ...type.body, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.xl },
  formErr: { color: colors.textSecondary, ...type.small, marginBottom: spacing.md, textAlign: 'center' },
});
