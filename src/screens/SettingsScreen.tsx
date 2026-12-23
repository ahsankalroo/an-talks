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
      if (v === '1') { token.current = await registerForPush(me); setPush(Boolean(token.current)); }
    });
  }, [me]);

  const togglePush = async (on: boolean) => {
    if (on) {
      const t = await registerForPush(me);
      if (!t) {
        Alert.alert('Notifications unavailable', 'Push notifications need permission, a physical device and a development or production build (not Expo Go).');
        return;
      }
      token.current = t; setPush(true);
      await AsyncStorage.setItem(PUSH_KEY, '1');
    } else {
      await unregisterPush(me, token.current);
      token.current = null; setPush(false);
      await AsyncStorage.setItem(PUSH_KEY, '0');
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

  return (
    <Screen>
      <Header title="Settings" />
      <ScrollView>
        {profile ? (
          <Pressable accessibilityRole="button" accessibilityLabel="View my profile" style={s.me}
            onPress={() => navigation.navigate('UserProfile', { profile })}>
            <Avatar name={profile.display_name} size={64} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{profile.display_name}</Text>
              <Text style={s.handle}>@{profile.username}</Text>
            </View>
          </Pressable>
        ) : null}
        <Text style={s.section}>Account</Text>
        <Row icon="person-outline" label="Edit profile" onPress={() => navigation.navigate('EditProfile')} />
        <Row icon="ban-outline" label="Blocked users" onPress={() => navigation.navigate('BlockedUsers')} />
        <Text style={s.section}>Notifications</Text>
        <Row icon="notifications-outline" label="Push notifications"
          right={<Switch value={push} onValueChange={togglePush} trackColor={{ false: colors.borderStrong, true: colors.textSecondary }} thumbColor={colors.white} />} />
        <Text style={s.section}>Appearance</Text>
        <Row icon="text-outline" label="App font" value={APP_FONTS.find((item) => item.value === font)?.label ?? 'System'} onPress={chooseFont} />
        <Text style={s.section}>About</Text>
        <Row icon="information-circle-outline" label="Version" value={Constants.expoConfig?.version ?? '1.0.0'} />
        <Row icon="log-out-outline" label="Log out" onPress={confirmLogout} />
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg },
  name: { color: colors.text, ...type.title },
  handle: { color: colors.textMuted, ...type.body, marginTop: 2 },
  section: { color: colors.textMuted, ...type.label, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.sm },
});
