import React, { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, Button, Header, Screen, TextField } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { normalizeUsername, validateBio, validateDisplayName, validateUsername } from '../lib/validation';

/** Profile setup (first run) and Edit profile share one form. The username can only be chosen once. */
function ProfileForm({ mode, onDone }: { mode: 'setup' | 'edit'; onDone?: () => void }) {
  const { profile, createProfile, updateProfile, uploadAvatar, isUsernameTaken, signOut } = useAuth();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);
  const [errors, setErrors] = useState<{ username?: string; name?: string; bio?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const checkSeq = useRef(0);

  // Live username availability check (debounced).
  useEffect(() => {
    if (mode !== 'setup' || !username) return;
    const bad = validateUsername(username);
    if (bad) { setErrors((e) => ({ ...e, username: bad })); return; }
    const seq = ++checkSeq.current;
    const t = setTimeout(async () => {
      const taken = await isUsernameTaken(username);
      if (seq === checkSeq.current) setErrors((e) => ({ ...e, username: taken ? 'That username is already taken.' : undefined }));
    }, 400);
    return () => clearTimeout(t);
  }, [username, mode, isUsernameTaken]);

  const pickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission needed', 'Allow photo access to choose a profile picture.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets[0]?.uri) return;
    setBusy(true);
    const uploaded = await uploadAvatar(result.assets[0].uri);
    setBusy(false);
    if (uploaded.error || !uploaded.url) { Alert.alert('Upload failed', uploaded.error ?? 'Please try again.'); return; }
    setAvatarUrl(uploaded.url);
  };

  const submit = async () => {
    if (busy) return;
    const e = {
      username: mode === 'setup' ? validateUsername(username) ?? errors.username : undefined,
      name: validateDisplayName(displayName) ?? undefined,
      bio: validateBio(bio) ?? undefined,
    };
    setErrors(e);
    if (e.username || e.name || e.bio) return;
    setBusy(true);
    const res = mode === 'setup'
      ? await createProfile({ username, displayName, bio, avatarUrl })
      : await updateProfile({ displayName, bio, avatarUrl });
    setBusy(false);
    if (res.error) { setErrors({ form: res.error }); return; }
    onDone?.();
  };

  return (
    <Screen>
      <Header title={mode === 'setup' ? 'Set up your profile' : 'Edit profile'} showBack={mode === 'edit'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: spacing.xl }}>
            <Avatar name={displayName || username || '?'} size={88} uri={avatarUrl} />
            <Button title={avatarUrl ? 'Change profile picture' : 'Add profile picture'} variant="secondary" icon="image-outline" onPress={pickAvatar} loading={busy} style={{ marginTop: spacing.md }} />
          </View>
          {mode === 'setup' ? (
            <TextField label="Username" value={username} onChangeText={(t) => setUsername(normalizeUsername(t))}
              error={errors.username} autoCapitalize="none" autoCorrect={false} maxLength={20}
              placeholder="letters, numbers, underscores" />
          ) : (
            <View style={{ marginBottom: spacing.lg }}>
              <Text style={s.label}>Username</Text>
              <Text style={s.fixed}>@{profile?.username}</Text>
            </View>
          )}
          <TextField label="Name" value={displayName} onChangeText={setDisplayName} error={errors.name} maxLength={40} placeholder="Your name" />
          <TextField label="Bio (optional)" value={bio} onChangeText={setBio} error={errors.bio} maxLength={160} multiline placeholder="A few words about you" />
          {errors.form ? <Text style={s.formErr}>{errors.form}</Text> : null}
          <Button title={mode === 'setup' ? 'Continue' : 'Save changes'} onPress={submit} loading={busy} />
          {mode === 'setup' ? <Button title="Log out" variant="ghost" onPress={signOut} style={{ marginTop: spacing.sm }} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export function ProfileSetupScreen(_: NativeStackScreenProps<RootStackParamList, 'ProfileSetup'>) {
  return <ProfileForm mode="setup" />;
}

export function EditProfileScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'EditProfile'>) {
  return <ProfileForm mode="edit" onDone={() => navigation.goBack()} />;
}

const s = StyleSheet.create({
  scroll: { padding: spacing.xl, paddingTop: spacing.md },
  label: { color: colors.textSecondary, ...type.label, marginBottom: spacing.sm },
  fixed: { color: colors.text, ...type.body, fontSize: 16 },
  formErr: { color: colors.textSecondary, ...type.small, marginBottom: spacing.md, textAlign: 'center' },
});
