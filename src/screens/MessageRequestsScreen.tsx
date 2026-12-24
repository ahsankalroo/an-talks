import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, Button, EmptyState, Header, Loading, Screen } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { IncomingMessageRequest, Profile, RootStackParamList } from '../lib/types';
import { supabase } from '../lib/supabase';
import { respondMessageRequest } from '../lib/actions';
import { posthog } from '../lib/posthog';

export function MessageRequestsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'MessageRequests'>) {
  const [items, setItems] = useState<IncomingMessageRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setItems([]); setLoading(false); return; }
    const { data, error } = await supabase.from('message_requests')
      .select('id,sender_id,created_at')
      .eq('recipient_id', user.id)
      .eq('status','pending')
      .order('created_at',{ascending:false});
    if (error || !data?.length) { setItems([]); setLoading(false); return; }
    const ids = data.map((r) => r.sender_id);
    const { data: profiles } = await supabase.from('profiles')
      .select('id,username,display_name,bio,avatar_url').in('id',ids);
    const byId = new Map((profiles ?? []).map((p) => [p.id,p as Profile]));
    setItems(data.flatMap((r) => {
      const profile = byId.get(r.sender_id);
      return profile ? [{ ...r, profile }] : [];
    }));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('message-requests-inbox')
      .on('postgres_changes',{event:'*',schema:'public',table:'message_requests'},load).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  const respond = async (item: IncomingMessageRequest, accept: boolean) => {
    if (busy) return;
    setBusy(item.id);
    const result = await respondMessageRequest(item.id,accept);
    setBusy(null);
    if (result.error) { Alert.alert('Error',result.error); return; }
    posthog?.capture(accept ? 'message_request_accepted' : 'message_request_declined');
    setItems((current) => current.filter((r) => r.id !== item.id));
    if (accept && result.conversationId) {
      navigation.navigate('Chat',{conversationId:result.conversationId,partner:item.profile});
    }
  };

  return (
    <Screen>
      <Header title="Message requests" />
      {loading ? <Loading /> : (
        <FlatList data={items} keyExtractor={(item) => item.id}
          contentContainerStyle={items.length===0 ? {flexGrow:1} : undefined}
          ListEmptyComponent={<EmptyState icon="mail-open-outline" title="No requests" message="New message requests will appear here." />}
          renderItem={({item}) => (
            <View style={s.row}>
              <Pressable style={s.person} onPress={() => navigation.navigate('UserProfile',{profile:item.profile})}>
                <Avatar name={item.profile.display_name} size={48} uri={item.profile.avatar_url} />
                <View style={{flex:1}}>
                  <Text style={s.name}>{item.profile.display_name}</Text>
                  <Text style={s.handle}>@{item.profile.username}</Text>
                  <Text style={s.note}>Wants to start a conversation</Text>
                </View>
              </Pressable>
              <View style={s.actions}>
                <Button title="Accept" onPress={() => respond(item,true)} loading={busy===item.id} />
                <Button title="Delete" variant="secondary" onPress={() => respond(item,false)} disabled={busy===item.id} />
              </View>
            </View>
          )} />
      )}
    </Screen>
  );
}

const s=StyleSheet.create({
  row:{padding:spacing.lg,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.border,gap:spacing.md},
  person:{flexDirection:'row',alignItems:'center',gap:spacing.md},
  name:{color:colors.text,...type.heading},
  handle:{color:colors.textMuted,...type.small,marginTop:2},
  note:{color:colors.textSecondary,...type.small,marginTop:4},
  actions:{flexDirection:'row',gap:spacing.sm},
});
