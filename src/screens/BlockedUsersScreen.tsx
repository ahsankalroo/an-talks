import React, { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, Banner, Button, EmptyState, Header, Loading, Screen } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { Profile, RootStackParamList } from '../lib/types';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { unblockUser } from '../lib/actions';

export function BlockedUsersScreen(_: NativeStackScreenProps<RootStackParamList, 'BlockedUsers'>) {
  const { session } = useAuth();
  const me = session!.user.id;
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: blocks, error: e1 } = await supabase.from('blocks').select('blocked_id').eq('blocker_id', me);
    if (e1) { setError('Could not load blocked users.'); setLoading(false); return; }
    const ids = (blocks ?? []).map((b) => b.blocked_id as string);
    if (ids.length === 0) { setUsers([]); setError(null); setLoading(false); return; }
    const { data, error: e2 } = await supabase.from('profiles').select('id,username,display_name,bio,avatar_url').in('id', ids);
    if (e2) setError('Could not load blocked users.'); else { setError(null); setUsers((data ?? []) as Profile[]); }
    setLoading(false);
  }, [me]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const unblock = async (p: Profile) => {
    setBusyId(p.id);
    const res = await unblockUser(me, p.id);
    setBusyId(null);
    if (res.error) Alert.alert('Error', res.error); else setUsers((u) => u.filter((x) => x.id !== p.id));
  };

  return (
    <Screen>
      <Header title="Blocked users" />
      {error ? <Banner text={error} action="Retry" onAction={load} /> : null}
      {loading ? <Loading /> : (
        <FlatList
          data={users} keyExtractor={(u) => u.id}
          contentContainerStyle={users.length === 0 ? { flexGrow: 1 } : undefined}
          ListEmptyComponent={<EmptyState icon="happy-outline" title="No blocked users" message="People you block will appear here." />}
          renderItem={({ item }) => (
            <View style={s.row}>
              <Avatar name={item.display_name} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>{item.display_name}</Text>
                <Text style={s.handle} numberOfLines={1}>@{item.username}</Text>
              </View>
              <Button title="Unblock" variant="secondary" onPress={() => unblock(item)} loading={busyId === item.id} style={{ height: 40, paddingHorizontal: spacing.lg }} />
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 12 },
  name: { color: colors.text, ...type.heading },
  handle: { color: colors.textMuted, ...type.small },
});
