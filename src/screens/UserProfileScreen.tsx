import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar, Button, Header, Screen } from '../components/ui';
import { colors, spacing, type } from '../theme';
import type { Profile, RootStackParamList } from '../lib/types';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { blockUser, isBlockedByMe, openConversation, sendMessageRequest, unblockUser } from '../lib/actions';
import { posthog } from '../lib/posthog';

export function UserProfileScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'UserProfile'>) {
  const { session } = useAuth();
  const me = session!.user.id;
  const [profile, setProfile] = useState<Profile>(route.params.profile);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const isMe = profile.id === me;

  useEffect(() => {
    supabase.from('profiles').select('id,username,display_name,bio,avatar_url,created_at').eq('id', route.params.profile.id).maybeSingle()
      .then(({ data }) => { if (data) setProfile(data as Profile); });
    if (route.params.profile.id !== me) isBlockedByMe(me, route.params.profile.id).then(setBlocked);
  }, [route.params.profile.id, me]);

  const message = async () => {
    if (route.params.conversationId) { navigation.goBack(); return; }
    setBusy(true);
    const request = await sendMessageRequest(profile.id);
    setBusy(false);
    if (request.error || !request.id) { Alert.alert('Cannot send request', request.error ?? 'Please try again.'); return; }
    const { data } = await supabase.from('message_requests').select('status').eq('id', request.id).maybeSingle();
    if (data?.status === 'accepted') {
      const chat = await openConversation(profile.id);
      if (chat.id) navigation.replace('Chat', { conversationId: chat.id, partner: profile });
      else Alert.alert('Cannot open chat', chat.error ?? 'Please try again.');
      return;
    }
    posthog?.capture('message_request_sent', { source: 'profile' });
    Alert.alert('Request sent', `Your message request was sent to @${profile.username}. They can accept or delete it.`);
  };

  const toggleBlock = async () => {
    const res = blocked ? await unblockUser(me, profile.id) : await blockUser(me, profile.id);
    if (res.error) Alert.alert('Error', res.error); else setBlocked(!blocked);
  };

  const joined = profile.created_at ? new Date(profile.created_at).toLocaleDateString([], { month: 'long', year: 'numeric' }) : null;

  return (
    <Screen>
      <Header title="Profile" />
      <ScrollView contentContainerStyle={s.scroll}>
        <Avatar name={profile.display_name} size={110} uri={profile.avatar_url} />
        <Text style={s.name}>{profile.display_name}</Text>
        <Text style={s.handle}>@{profile.username}</Text>
        {profile.bio ? <Text style={s.bio}>{profile.bio}</Text> : null}
        {joined ? <Text style={s.joined}>Joined {joined}</Text> : null}
        <View style={s.actions}>
          {isMe ? (
            <Button title="Edit profile" variant="secondary" icon="create-outline" onPress={() => navigation.navigate('EditProfile')} />
          ) : (
            <>
              <Button title={route.params.conversationId ? 'Back to chat' : 'Send message'} icon="chatbubble-outline" onPress={message} loading={busy} disabled={blocked} />
              <Button title={blocked ? 'Unblock user' : 'Block user'} variant="secondary" icon="ban-outline" onPress={toggleBlock} />
              <Button title="Report user" variant="ghost" icon="flag-outline" onPress={() => navigation.navigate('ReportUser', { profile, conversationId: route.params.conversationId })} />
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  scroll: { alignItems: 'center', padding: spacing.xl },
  name: { color: colors.text, ...type.title, marginTop: spacing.lg },
  handle: { color: colors.textMuted, ...type.body, marginTop: 4 },
  bio: { color: colors.textSecondary, ...type.body, textAlign: 'center', marginTop: spacing.lg },
  joined: { color: colors.textMuted, ...type.small, marginTop: spacing.lg },
  actions: { alignSelf: 'stretch', gap: spacing.md, marginTop: spacing.xxl },
});
