import React, { useRef, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, View, useWindowDimensions, ViewToken } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Screen } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { RootStackParamList } from '../lib/types';
import { posthog } from '../lib/posthog';

export const ONBOARDED_KEY = 'antalks.onboarded.v1';

const SLIDES = [
  { icon: 'chatbubble-ellipses-outline', title: 'Private conversations', body: 'One-to-one messages, delivered in real time. No noise, no clutter.' },
  { icon: 'mic-outline', title: 'Say it with your voice', body: 'Record a voice message and send it in a tap. Play it back anywhere.' },
  { icon: 'shield-checkmark-outline', title: 'You stay in control', body: 'Block or report anyone, delete conversations, and keep your account secure.' },
] as const;

export function OnboardingScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Onboarding'>) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList>(null);
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems[0]?.index != null) setIndex(viewableItems[0].index);
  }).current;

  const finish = async (to: 'Register' | 'Login') => {
    try { await AsyncStorage.setItem(ONBOARDED_KEY, '1'); } catch { /* non-fatal */ }
    posthog?.capture('onboarding_completed', { destination: to === 'Register' ? 'register' : 'login' });
    navigation.replace(to);
  };

  const last = index === SLIDES.length - 1;

  return (
    <Screen>
      <View style={s.top}>
        <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" accessibilityLabel="AN TALKS" />
      </View>
      <FlatList
        ref={list}
        data={SLIDES}
        keyExtractor={(i) => i.title}
        horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item }) => (
          <View style={[s.slide, { width }]}>
            <View style={s.iconWrap}><Ionicons name={item.icon} size={36} color={colors.text} /></View>
            <Text style={s.title}>{item.title}</Text>
            <Text style={s.body}>{item.body}</Text>
          </View>
        )}
      />
      <View style={s.dots}>
        {SLIDES.map((sl, i) => <View key={sl.title} style={[s.dot, i === index && s.dotActive]} />)}
      </View>
      <View style={s.footer}>
        {last ? (
          <>
            <Button title="Create account" onPress={() => finish('Register')} />
            <Button title="I already have an account" variant="ghost" onPress={() => finish('Login')} style={{ marginTop: spacing.sm }} />
          </>
        ) : (
          <>
            <Button title="Next" onPress={() => list.current?.scrollToIndex({ index: index + 1, animated: true })} />
            <Button title="Skip" variant="ghost" onPress={() => list.current?.scrollToIndex({ index: SLIDES.length - 1, animated: true })} style={{ marginTop: spacing.sm }} />
          </>
        )}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { alignItems: 'center', paddingTop: spacing.xl },
  logo: { width: 120, height: 120, borderRadius: 28 },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl },
  iconWrap: { width: 84, height: 84, borderRadius: 42, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xl },
  title: { color: colors.text, ...type.title, textAlign: 'center' },
  body: { color: colors.textMuted, ...type.body, fontSize: 16, textAlign: 'center', marginTop: spacing.md, lineHeight: 23 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: spacing.lg },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.borderStrong },
  dotActive: { width: 22, backgroundColor: colors.white },
  footer: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl },
});
