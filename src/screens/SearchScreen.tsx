import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, EmptyState, Header, Screen } from '../components/ui';
import { colors, radius, spacing, type } from '../theme';
import type { Profile, RootStackParamList } from '../lib/types';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { openConversation, sendMessageRequest } from '../lib/actions';
import { sanitizeQuery } from '../lib/validation';
import { posthog } from '../lib/posthog';

export function SearchScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Search'>) {
  const { session } = useAuth();
  const me = session!.user.id;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const q = sanitizeQuery(query);
    if (q.length < 2) { setResults([]); setError(null); setSearching(false); return; }
    const mySeq = ++seq.current;
    setSearching(true);
    const t = setTimeout(async () => {
      const { data, error: err } = await supabase.from('profiles').select('id,username,display_name,bio,avatar_url')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`).neq('id', me).limit(25);
      if (mySeq !== seq.current) return; // stale response
      setSearching(false);
      if (err) { setError('Search failed. Check your connection and try again.'); return; }
      setError(null);
      setResults((data ?? []) as Profile[]);
    }, 300);
    return () => clearTimeout(t);
  }, [query, me]);

  const start = async (p: Profile) => {
    if (opening) return;
    setOpening(p.id);
    const res = await sendMessageRequest(p.id);
    setOpening(null);
    if (res.error || !res.id) { Alert.alert('Cannot send request', res.error ?? 'Please try again.'); return; }
    const { data: request } = await supabase.from('message_requests').select('status').eq('id', res.id).maybeSingle();
    if (request?.status === 'accepted') {
      const chat = await openConversation(p.id);
      if (chat.id) navigation.replace('Chat', { conversationId: chat.id, partner: p });
      else Alert.alert('Cannot open chat', chat.error ?? 'Please try again.');
      return;
    }
    posthog?.capture('message_request_sent', { source: 'search' });
    Alert.alert('Request sent', `Your message request was sent to @${p.username}. They can accept or delete it.`);
  };

  const q = sanitizeQuery(query);

  return (
    <Screen>
      <Header title="Find people" />
      <View style={s.searchWrap}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query} onChangeText={setQuery} autoFocus autoCapitalize="none" autoCorrect={false}
          placeholder="Search by username or name" placeholderTextColor={colors.textMuted}
          accessibilityLabel="Search users" style={s.input} returnKeyType="search" />
        {searching ? <ActivityIndicator size="small" color={colors.white} /> : query ? (
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <FlatList
        data={results}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(p) => p.id}
        contentContainerStyle={results.length === 0 ? { flexGrow: 1 } : undefined}
        ListEmptyComponent={
          error ? <EmptyState icon="cloud-offline-outline" title="Search failed" message={error} />
            : q.length < 2 ? <EmptyState icon="people-outline" title="Search for someone" message="Type at least 2 characters of their username or name." />
              : searching ? null : <EmptyState icon="person-outline" title="No users found" message={`Nobody matches “${q}”.`} />
        }
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Send message request to ${item.display_name}, @${item.username}`}
            onPress={() => start(item)} style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surface }]}>
            <Avatar name={item.display_name} size={48} uri={item.avatar_url} />
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>{item.display_name}</Text>
              <Text style={s.handle} numberOfLines={1}>@{item.username}</Text>
            </View>
            {opening === item.id ? <ActivityIndicator color={colors.white} /> : <Ionicons name="chatbubble-outline" size={20} color={colors.textSecondary} />}
          </Pressable>
        )}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: spacing.lg, marginBottom: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 12 },
  name: { color: colors.text, ...type.heading },
  handle: { color: colors.textMuted, ...type.small, marginTop: 2 },
});
