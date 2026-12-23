import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActionMenu } from '../components/ActionMenu';
import { Avatar, Banner, Button, EmptyState, IconButton, Loading, Screen } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { ConversationRow, RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { useConversations } from '../hooks/useConversations';
import { blockUser, deleteConversation } from '../lib/actions';
import { formatDuration, formatListTime } from '../lib/format';
import { getLocalNames } from '../lib/localNames';

export function ChatsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Chats'>) {
  const { session } = useAuth();
  const me = session!.user.id;
  const { rows, loading, error, reload } = useConversations();
  const [refreshing, setRefreshing] = useState(false);
  const [menuFor, setMenuFor] = useState<ConversationRow | null>(null);
  const [localNames, setLocalNames] = useState<Record<string, string>>({});

  useFocusEffect(useCallback(() => { reload(); getLocalNames().then(setLocalNames); }, [reload]));

  const refresh = async () => { setRefreshing(true); await reload(); setRefreshing(false); };

  const open = (r: ConversationRow) => navigation.navigate('Chat', {
    conversationId: r.conversation_id,
    partner: { id: r.partner_id, username: r.partner_username, display_name: r.partner_display_name, bio: '', avatar_url: r.partner_avatar_url },
  });

  const confirmDelete = (r: ConversationRow) => Alert.alert(
    'Delete conversation?', `This removes your chat with ${r.partner_display_name} from your device and account. They keep their copy.`,
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => {
      const res = await deleteConversation(r.conversation_id);
      if (res.error) Alert.alert('Error', res.error); else reload();
    } }]);

  const confirmBlock = (r: ConversationRow) => Alert.alert(
    `Block ${r.partner_display_name}?`, 'They will no longer be able to message you. You can unblock them in Settings.',
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: async () => {
      const res = await blockUser(me, r.partner_id);
      if (res.error) Alert.alert('Error', res.error); else reload();
    } }]);

  const preview = (r: ConversationRow) => {
    const prefix = r.last_sender_id === me ? 'You: ' : '';
    if (r.last_kind === 'voice') {
      return (
        <View style={s.previewRow}>
          <Ionicons name="mic" size={14} color={colors.textMuted} />
          <Text style={s.preview} numberOfLines={1}>{prefix}Voice message · {formatDuration(r.last_voice_duration_ms ?? 0)}</Text>
        </View>
      );
    }
    return <Text style={s.preview} numberOfLines={1}>{prefix}{r.last_body}</Text>;
  };

  return (
    <Screen>
      <View style={s.top}>
        <Text style={s.brand}>AN TALKS</Text>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <IconButton name="mail-outline" label="Message requests" onPress={() => navigation.navigate('MessageRequests')} />
          <IconButton name="search" label="Search users" onPress={() => navigation.navigate('Search')} />
          <IconButton name="settings-outline" label="Settings" onPress={() => navigation.navigate('Settings')} />
        </View>
      </View>
      {error ? <Banner text={error} action="Retry" onAction={reload} /> : null}
      {loading ? <Loading /> : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.conversation_id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.white} />}
          contentContainerStyle={rows.length === 0 ? { flexGrow: 1 } : undefined}
          ListEmptyComponent={
            <EmptyState icon="chatbubbles-outline" title="No conversations yet"
              message="Find someone by their username and say hello."
              action={<Button title="Find people" icon="search" onPress={() => navigation.navigate('Search')} />} />
          }
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Chat with ${item.partner_display_name}${item.unread_count ? `, ${item.unread_count} unread` : ''}`}
              onPress={() => open(item)} onLongPress={() => setMenuFor(item)}
              style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surface }]}>
              <Avatar name={item.partner_display_name} size={52} uri={item.partner_avatar_url} />
              <View style={{ flex: 1 }}>
                <View style={s.line}>
                  <Text style={[s.name, item.unread_count > 0 && { fontWeight: '700' }]} numberOfLines={1}>{localNames[item.partner_id] || item.partner_display_name}</Text>
                  <Text style={[s.time, item.unread_count > 0 && { color: colors.text }]}>{formatListTime(item.last_created_at)}</Text>
                </View>
                <View style={s.line}>
                  <View style={{ flex: 1 }}>{preview(item)}</View>
                  {item.unread_count > 0 ? (
                    <View style={s.badge} accessibilityLabel={`${item.unread_count} unread`}>
                      <Text style={s.badgeText}>{item.unread_count > 99 ? '99+' : item.unread_count}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={() => navigation.navigate('Search')} style={s.fab}>
        <Ionicons name="create-outline" size={24} color={colors.onWhite} />
      </Pressable>
      <ActionMenu
        visible={!!menuFor} title={menuFor?.partner_display_name} onClose={() => setMenuFor(null)}
        items={menuFor ? [
          { label: 'Delete conversation', icon: 'trash-outline', onPress: () => confirmDelete(menuFor) },
          { label: 'Block user', icon: 'ban-outline', onPress: () => confirmBlock(menuFor) },
        ] : []}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, height: 60 },
  brand: { color: colors.text, ...type.display, letterSpacing: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 17, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.10)' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, color: colors.text, ...type.heading },
  time: { color: colors.textMuted, ...type.tiny },
  preview: { color: colors.textMuted, ...type.small, marginTop: 3 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onWhite, fontSize: 12, fontWeight: '700' },
  fab: { position: 'absolute', right: spacing.xl, bottom: 30, width: 62, height: 62, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: '#19E64B', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
});
