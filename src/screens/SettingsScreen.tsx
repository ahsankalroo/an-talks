import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, Header, Row, Screen } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { registerForPush, unregisterPush } from '../lib/push';
import { APP_FONT_KEY, APP_FONTS, applyAppFont } from '../lib/font';
import { posthog } from '../lib/posthog';

const PUSH_KEY = 'antalks.push.enabled';
export function SettingsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Settings'>) {
  const { profile, session, signOut } = useAuth();
  const [push, setPush] = useState(false);
  const [font, setFont] = useState('System');
  const token = useRef<string | null>(null);
  const me = session!.user.id;
  useEffect(() => {
    AsyncStorage.getItem(APP_FONT_KEY).then((v) => { const next = v || 'System'; setFont(next); applyAppFont(next); }).catch(() => undefined);
    AsyncStorage.getItem(PUSH_KEY).then(async (v) => {
      if (v === '1') { const result = await registerForPush(me); token.current = result.token; setPush(Boolean(result.token)); }
    });
  }, [me]);
  const togglePush = async (on: boolean) => {
    if (on) {
      const result = await registerForPush(me);
      if (!result.token) { Alert.alert('Notifications unavailable', result.error ?? 'Could not enable notifications.'); return; }
      token.current = result.token; setPush(true); posthog?.capture('push_notifications_enabled'); await AsyncStorage.setItem(PUSH_KEY, '1');
    } else {
      await unregisterPush(me, token.current); token.current = null; setPush(false); posthog?.capture('push_notifications_disabled'); await AsyncStorage.setItem(PUSH_KEY, '0');
    }
  };
  const chooseFont = () => Alert.alert('App font', 'Choose a font style for the whole app.', [
    ...APP_FONTS.map((item) => ({ text: `${item.label}${font === item.value ? ' ✓' : ''}`, onPress: async () => { setFont(item.value); applyAppFont(item.value); await AsyncStorage.setItem(APP_FONT_KEY, item.value); } })),
    { text: 'Cancel', style: 'cancel' },
  ]);
  const confirmLogout = () => Alert.alert('Log out?', 'You will need to log in again to read your messages.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: async () => { await unregisterPush(me, token.current); await signOut(); } },
  ]);
  return <Screen>
    <Header title="Settings" />
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {profile ? <Pressable accessibilityRole="button" accessibilityLabel="View my profile" style={s.profile} onPress={() => navigation.navigate('UserProfile', { profile })}>
        <View style={s.avatarRing}><Avatar name={profile.display_name} size={82} uri={profile.avatar_url} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{profile.display_name} <Text style={s.verified}>✦</Text></Text>
          <Text style={s.handle}>@{profile.username}</Text>
          <Text style={s.bio}>{profile.bio || 'Chasing dreams. 💚'}</Text>
        </View>
        <Text style={s.chevron}>›</Text>
      </Pressable> : null}
      <View style={s.group}>
        <Row icon="qr-code-outline" label="Your QR Code" value="Share your profile link" onPress={() => navigation.navigate('UserProfile', { profile: profile! })} />
      </View>
      <View style={s.group}>
        <Row icon="person-outline" label="Account" value="Edit profile and account details" onPress={() => navigation.navigate('EditProfile')} />
        <Row icon="chatbubble-ellipses" label="Chats" value="Chat appearance and preferences" onPress={chooseFont} />
        <Row icon="notifications" label="Notifications" value="Message notifications" right={<Switch value={push} onValueChange={togglePush} trackColor={{ false: colors.borderStrong, true: colors.white }} thumbColor="#FFFFFF" />} />
        <Row icon="download" label="Storage and Data" value="App storage and data" onPress={() => Alert.alert('Storage and Data', 'Media storage controls will be available in a future update.')} />
        <Row icon="help-circle-outline" label="Help" value="Support and app information" onPress={() => Alert.alert('AN TALKS', 'Thank you for using AN TALKS.')} />
        <Row icon="person-add" label="Invite a Friend" value="Share AN TALKS" onPress={() => Alert.alert('Invite a Friend', 'Invite sharing will be added in a future update.')} />
      </View>
      <View style={s.group}>
        <Row icon="color-palette" label="Appearance" value="Dark mode · green theme" onPress={chooseFont} />
        <Row icon="language" label="Language" value="English (System Default)" onPress={() => Alert.alert('Language', 'More language options will be added in a future update.')} />
        <Row icon="ban-outline" label="Blocked Contacts" value="Manage blocked users" onPress={() => navigation.navigate('BlockedUsers')} />
      </View>
      <View style={s.group}>
        <Row icon="text-outline" label="App font" value={APP_FONTS.find((item) => item.value === font)?.label ?? 'System'} onPress={chooseFont} />
        <Row icon="information-circle-outline" label="Version" value={Constants.expoConfig?.version ?? '1.0.0'} />
        <Row icon="log-out-outline" label="Log out" onPress={confirmLogout} />
      </View>
    </ScrollView>
  </Screen>;
}
const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 28, gap: 14 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18, paddingHorizontal: 8 },
  avatarRing: { padding: 4, borderRadius: 50, borderWidth: 2, borderColor: colors.white },
  name: { color: colors.text, fontSize: 22, fontWeight: '700' },
  verified: { color: colors.white, fontSize: 17 },
  handle: { color: colors.textSecondary, fontSize: 14, marginTop: 4 },
  bio: { color: colors.textMuted, fontSize: 14, marginTop: 7 },
  chevron: { color: colors.text, fontSize: 34, paddingHorizontal: 8 },
  group: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(18,227,68,0.12)' },
});
