import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, ImageBackground, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActionMenu } from '../components/ActionMenu';
import { MessageBubble } from '../components/MessageBubble';
import { VoiceRecorderBar } from '../components/VoiceRecorderBar';
import { Avatar, Banner, EmptyState, Loading, Screen } from '../components/ui';
import { colors, radius, spacing, type } from '../theme';
import type { Message, RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../hooks/useChat';
import { blockUser, deleteConversation, isBlockedByMe, unblockUser } from '../lib/actions';
import { dayLabel } from '../lib/format';
import { getLocalNames, setLocalName } from '../lib/localNames';

export function ChatScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Chat'>) {
  const { conversationId, partner } = route.params;
  const { session } = useAuth();
  const me = session!.user.id;
  const chat = useChat(conversationId, me);
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [menu, setMenu] = useState(false);
  const [iBlocked, setIBlocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [wallpaper, setWallpaper] = useState<string | null>(null);
  const [localName, setLocalNameState] = useState(partner.display_name);
  const [nameEditor, setNameEditor] = useState(false);
  const [nameDraft, setNameDraft] = useState(partner.display_name);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [messageMenu, setMessageMenu] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const messageListRef = useRef<FlatList<Message> | null>(null);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [emojiCategory, setEmojiCategory] = useState('Smileys');
  const [replyMessage, setReplyMessage] = useState<Message | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(`antalks.wallpaper.${conversationId}`).then(setWallpaper).catch(() => setWallpaper(null));
    getLocalNames().then((names) => { const saved = names[partner.id]; if (saved) setLocalNameState(saved); });
  }, [conversationId, partner.id]);

  const saveLocalName = async () => {
    const clean = nameDraft.trim();
    await setLocalName(partner.id, clean);
    setLocalNameState(clean || partner.display_name);
    setNameEditor(false);
  };

  const chooseWallpaper = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission needed', 'Allow photo access to choose a chat wallpaper.'); return; }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, quality: 0.85 });
    const uri = picked.canceled ? null : picked.assets[0]?.uri;
    if (!uri) return;
    await AsyncStorage.setItem(`antalks.wallpaper.${conversationId}`, uri);
    setWallpaper(uri);
  };

  const clearWallpaper = async () => {
    await AsyncStorage.removeItem(`antalks.wallpaper.${conversationId}`);
    setWallpaper(null);
  };

  useEffect(() => { isBlockedByMe(me, partner.id).then(setIBlocked); }, [me, partner.id]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setEmojiOpen(false);
      // FlatList is inverted, so offset 0 keeps the newest bubble visible above the keyboard.
      requestAnimationFrame(() => messageListRef.current?.scrollToOffset({ offset: 0, animated: false }));
    });
    return () => show.remove();
  }, []);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 4000);
  }, []);

  const send = async () => {
    const body = text;
    if (!body.trim()) return;
    setText('');
    const err = await chat.sendText(body, undefined, replyMessage?.id);
    if (err) flash(err); else setReplyMessage(null);
  };

  const onVoiceSend = async (draft: { uri: string; durationMs: number }) => {
    setRecording(false);
    const err = await chat.sendVoice(draft, undefined, replyMessage?.id);
    if (err) flash(err); else setReplyMessage(null);
  };

  const onRetry = async (m: Message) => { const err = await chat.retry(m); if (err) flash(err); };
  const onDiscard = (m: Message) => Alert.alert('Delete unsent message?', undefined, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => chat.discardFailed(m) },
  ]);

  const onMessageLongPress = (m: Message) => {
    if (m.failed) { onDiscard(m); return; }
    setSelectedMessage(m);
    setMessageMenu(true);
  };

  const copySelectedMessage = async () => {
    if (selectedMessage?.body) await Clipboard.setStringAsync(selectedMessage.body);
    setMessageMenu(false);
  };

  const saveEditedMessage = async () => {
    if (!selectedMessage || !editDraft.trim()) return;
    const error = await chat.editMessage(selectedMessage.id, editDraft);
    if (error) flash(error);
    else setEditModal(false);
  };

  const confirmDeleteMessage = (everyone: boolean) => {
    if (!selectedMessage) return;
    const messageId = selectedMessage.id;
    Alert.alert(everyone ? 'Delete for everyone?' : 'Delete for me?', everyone
      ? 'This message will be removed for both people.'
      : 'This message will only be hidden from your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const error = everyone
          ? await chat.deleteForEveryone(messageId)
          : await chat.deleteForMe(messageId);
        if (error) flash(error);
      } },
    ]);
  };

  const EMOJI_GROUPS: Record<string, string[]> = {
    Smileys: '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 🥹 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🫣 🤭 🫢 🫡 🤫 🤥 😶 🫠 😐 😑 😬 🙄 😮‍💨 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕'.split(' '),
    People: '👋 🤚 🖐️ ✋ 🖖 🫱 🫲 🫳 🫴 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🙏 💪 🦾 🫶 🫂 👶 🧒 👦 👧 🧑 👨 👩 🧓 👴 👵'.split(' '),
    Animals: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐻‍❄️ 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪱 🦋 🐌 🐞 🐜 🪰 🪲 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦀 🐠 🐟 🐬 🐳 🦈 🐊'.split(' '),
    Food: '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🧀 🥚 🍳 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🌮 🌯 🥗 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍘 🍥 🥮 🍦 🍧 🍨 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 ☕ 🧋 🥤'.split(' '),
    Travel: '🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🛻 🚚 🚛 🚜 🛵 🏍️ 🚲 🛴 🚏 🚉 🚆 🚄 🚅 🚇 🚊 ✈️ 🛫 🛬 🚀 🛸 🚁 ⛵ 🚤 🚢 ⚓ 🏖️ 🏝️ 🏕️ 🏜️ 🏔️ 🗻 🏠 🏡 🏢 🏰 🗼 🗽 🌋 🌅 🌄 🌇 🌃 🌉'.split(' '),
    Objects: '❤️ 🩷 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💌 💋 💯 💢 💥 💫 💦 💨 🔥 ⭐ 🌟 ✨ ⚡ ☀️ 🌈 ☁️ ❄️ ☔ 🎉 🎊 🎁 🏆 🥇 ⚽ 🏀 🏈 ⚾ 🎾 🏐 🎮 🎯 🎵 🎶 🎤 📱 💻 ⌚ 📷 💡 🔒 🔑 📌 📎 ✂️ 📝 📚 📅 ⏰'.split(' ')
  };
  const emojiList = emojiSearch.trim()
    ? Object.values(EMOJI_GROUPS).flat().filter((e) => e.includes(emojiSearch.trim()))
    : (EMOJI_GROUPS[emojiCategory] ?? EMOJI_GROUPS.Smileys);

  const toggleBlock = () => {
    if (iBlocked) {
      unblockUser(me, partner.id).then((r) => { if (r.error) Alert.alert('Error', r.error); else setIBlocked(false); });
      return;
    }
    Alert.alert(`Block ${partner.display_name}?`, 'They will no longer be able to message you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        const r = await blockUser(me, partner.id);
        if (r.error) Alert.alert('Error', r.error); else setIBlocked(true);
      } },
    ]);
  };

  const removeConversation = () => Alert.alert('Delete conversation?', 'This clears the chat from your account. They keep their copy.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      const r = await deleteConversation(conversationId);
      if (r.error) Alert.alert('Error', r.error); else navigation.popToTop();
    } },
  ]);

  const data = chat.messages;
  const hasText = text.trim().length > 0;

  return (
    <Screen>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={s.headerButton}>
          <Ionicons name="chevron-back" size={18} color={colors.text} />
        </Pressable>
        <Pressable style={s.who} accessibilityRole="button" accessibilityLabel={`View ${partner.display_name}'s profile`}
          onPress={() => navigation.navigate('UserProfile', { profile: partner, conversationId })}>
          <Avatar name={partner.display_name} size={30} uri={partner.avatar_url} />
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{localName}</Text>
            <Text style={s.handle} numberOfLines={1}>@{partner.username}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMenu(true)} style={s.headerButton}>
          <Ionicons name="ellipsis-vertical" size={17} color={colors.text} />
        </Pressable>
      </View>

      {!chat.online ? <Banner text="You're offline. Reconnecting…" /> : null}
      {chat.error ? <Banner text={chat.error} action="Retry" onAction={chat.reload} /> : null}
      {notice ? <Banner text={notice} /> : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ImageBackground source={wallpaper ? { uri: wallpaper } : require('../../assets/logo.png')} resizeMode="cover" style={{ flex: 1 }} imageStyle={{ opacity: wallpaper ? 0.72 : 0 }}>
        {chat.loading ? <Loading /> : (
          <FlatList
            ref={messageListRef}
            inverted
            data={data}
            keyExtractor={(m) => m.client_id + m.sender_id}
            contentContainerStyle={data.length === 0 ? { flexGrow: 1, paddingBottom: 16 } : { paddingVertical: spacing.sm, paddingBottom: 16 }}
            onEndReached={chat.loadMore}
            onEndReachedThreshold={0.4}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={chat.loadingMore ? <ActivityIndicator color={colors.white} style={{ margin: spacing.lg }} /> : null}
            ListEmptyComponent={
              <View style={{ flex: 1, transform: [{ scaleY: -1 }] }}>
                <EmptyState icon="hand-left-outline" title={`Say hi to ${partner.display_name}`} message="Send a message or record a voice note to start the conversation." />
              </View>
            }
            renderItem={({ item, index }) => {
              const older = data[index + 1];
              const showDay = !older || new Date(older.created_at).toDateString() !== new Date(item.created_at).toDateString();
              return (
                <View>
                  {showDay ? <Text style={s.day}>{dayLabel(item.created_at)}</Text> : null}
                  <MessageBubble message={item} mine={item.sender_id === me} onRetry={onRetry} onLongPress={onMessageLongPress}
                    onReply={setReplyMessage} replyMessage={item.reply_to ? data.find((m) => m.id === item.reply_to) ?? null : null} />
                </View>
              );
            }}
          />
        )}
        </ImageBackground>

        {iBlocked ? (
          <View style={s.blocked}>
            <Text style={s.blockedText}>You blocked this user.</Text>
            <Pressable accessibilityRole="button" onPress={toggleBlock}><Text style={s.unblock}>Unblock</Text></Pressable>
          </View>
        ) : recording ? (
          <View style={s.floatingWrap}><VoiceRecorderBar onCancel={() => setRecording(false)} onSend={onVoiceSend} onError={flash} /></View>
        ) : (
          <>
          <View style={s.floatingWrap}>
          {replyMessage ? <View style={s.replyComposer}>
            <View style={{ flex: 1 }}><Text style={s.replyTitle}>Replying to {replyMessage.sender_id === me ? 'yourself' : localName}</Text>
              <Text numberOfLines={1} style={s.replyBody}>{replyMessage.kind === 'voice' ? '🎙 Voice message' : replyMessage.body}</Text></View>
            <Pressable onPress={() => setReplyMessage(null)}><Ionicons name="close-circle" size={22} color={colors.textSecondary} /></Pressable>
          </View> : null}
          <View style={s.composer}>
            <Pressable accessibilityRole="button" accessibilityLabel="Open emoji picker" onPress={() => { Keyboard.dismiss(); setEmojiOpen((v) => !v); }} style={s.composerIcon}>
              <Ionicons name="happy-outline" size={21} color={colors.textSecondary} />
            </Pressable>
            <TextInput
              value={text} onChangeText={setText} multiline maxLength={4000}
              placeholder="Message" placeholderTextColor={colors.textMuted}
              accessibilityLabel="Message input" style={s.input} onFocus={() => setEmojiOpen(false)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Attachments (not available yet)" onPress={() => Alert.alert('Attachments', 'Image and file sharing is not available yet.')} style={s.composerIcon}>
              <Ionicons name="attach" size={21} color={colors.textSecondary} />
            </Pressable>
            {hasText ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Send message" onPress={send} style={s.sendBtn}>
                <Ionicons name="arrow-up" size={19} color={colors.onWhite} />
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Record voice message" onPress={() => setRecording(true)} style={s.sendBtn}>
                <Ionicons name="mic" size={19} color={colors.onWhite} />
              </Pressable>
            )}
          </View>
          {emojiOpen ? (
            <View style={s.emojiPanel}>
              <TextInput value={emojiSearch} onChangeText={setEmojiSearch} placeholder="Search emoji" placeholderTextColor={colors.textMuted} style={s.emojiSearch} />
              {!emojiSearch ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.emojiCategories}>
                {Object.keys(EMOJI_GROUPS).map((category) => <Pressable key={category} onPress={() => setEmojiCategory(category)} style={[s.emojiCategory, emojiCategory === category && s.emojiCategoryActive]}><Text style={s.emojiCategoryText}>{category}</Text></Pressable>)}
              </ScrollView> : null}
              <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={s.emojiGrid}>
                {emojiList.map((emoji, index) => <Text key={emoji + index} onPress={() => { setText((v) => v + emoji); setEmojiSearch(''); }} style={s.emoji}>{emoji}</Text>)}
              </ScrollView>
            </View>
          ) : null}
          </View>
          </>
        )}
      </KeyboardAvoidingView>

      <Modal visible={nameEditor} transparent animationType="fade" onRequestClose={() => setNameEditor(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: 18, padding: 20, gap: 14 }}>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>My contact name</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>Only you will see this name.</Text>
            <TextInput value={nameDraft} onChangeText={setNameDraft} placeholder={partner.display_name} placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, padding: 12 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 18 }}>
              <Text onPress={() => setNameEditor(false)} style={{ color: colors.textSecondary, padding: 8 }}>Cancel</Text>
              <Text onPress={saveLocalName} style={{ color: colors.text, fontWeight: '700', padding: 8 }}>Save</Text>
            </View>
          </View>
        </View>
      </Modal>
      <ActionMenu
        visible={messageMenu}
        title="Message options"
        onClose={() => setMessageMenu(false)}
        items={[
          ...(selectedMessage?.body ? [{ label: 'Copy message', icon: 'copy-outline' as const, onPress: copySelectedMessage }] : []),
          ...(selectedMessage && selectedMessage.sender_id === me && selectedMessage.kind === 'text' ? [{ label: 'Edit message', icon: 'create-outline' as const, onPress: () => { setEditDraft(selectedMessage.body ?? ''); setEditModal(true); } }] : []),
          { label: 'Delete for me', icon: 'trash-outline', onPress: () => confirmDeleteMessage(false) },
          ...(selectedMessage?.sender_id === me ? [{ label: 'Delete for everyone', icon: 'trash-bin-outline' as const, onPress: () => confirmDeleteMessage(true) }] : []),
        ]}
      />
      <Modal visible={editModal} transparent animationType="fade" onRequestClose={() => setEditModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', justifyContent: 'center', padding: 22 }}>
          <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: 18, padding: 18, gap: 14 }}>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>Edit message</Text>
            <TextInput multiline value={editDraft} onChangeText={setEditDraft} maxLength={4000} style={{ color: colors.text, minHeight: 90, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, padding: 12, textAlignVertical: 'top' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 18 }}>
              <Text onPress={() => setEditModal(false)} style={{ color: colors.textSecondary, padding: 8 }}>Cancel</Text>
              <Text onPress={saveEditedMessage} style={{ color: colors.text, fontWeight: '700', padding: 8 }}>Save</Text>
            </View>
          </View>
        </View>
      </Modal>
      <ActionMenu
        visible={menu} title={localName} onClose={() => setMenu(false)}
        items={[
          { label: 'View profile', icon: 'person-outline', onPress: () => navigation.navigate('UserProfile', { profile: partner, conversationId }) },
          { label: 'Set my contact name', icon: 'create-outline', onPress: () => { setNameDraft(localName === partner.display_name ? '' : localName); setNameEditor(true); } },
          { label: 'Change chat wallpaper', icon: 'image-outline', onPress: chooseWallpaper },
          ...(wallpaper ? [{ label: 'Remove wallpaper', icon: 'close-circle-outline' as const, onPress: clearWallpaper }] : []),
          { label: iBlocked ? 'Unblock user' : 'Block user', icon: 'ban-outline', onPress: toggleBlock },
          { label: 'Report user', icon: 'flag-outline', onPress: () => navigation.navigate('ReportUser', { profile: partner, conversationId }) },
          { label: 'Delete conversation', icon: 'trash-outline', onPress: removeConversation },
        ]}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 12, marginTop: 7, marginBottom: 5, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  headerButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 38, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  name: { color: colors.text, ...type.heading },
  handle: { color: colors.textMuted, ...type.tiny },
  day: { alignSelf: 'center', color: colors.textMuted, ...type.tiny, marginVertical: spacing.md, paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.surface, overflow: 'hidden' },
  floatingWrap: { marginHorizontal: 12, marginBottom: 8, borderRadius: 28, backgroundColor: 'transparent', borderWidth: 0, overflow: 'visible' },
  emojiPanel: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.md, backgroundColor: '#101010', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.14)' },
  emojiSearch: { color: colors.text, backgroundColor: '#242424', borderRadius: 18, paddingHorizontal: 14, height: 38, marginBottom: 8 },
  emojiCategories: { gap: 6, paddingBottom: 8 },
  emojiCategory: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: '#242424' },
  emojiCategoryActive: { backgroundColor: '#555555' },
  emojiCategoryText: { color: '#FFFFFF', fontSize: 12 },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 },
  emoji: { fontSize: 25, padding: 3 },
  replyComposer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 7, marginBottom: 6, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  replyTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  replyBody: { color: '#B5B5B5', fontSize: 12, marginTop: 2 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, paddingHorizontal: 8, paddingVertical: 6, minHeight: 44, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.20)' },
  composerIcon: { width: 30, height: 34, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, color: colors.text, fontSize: 14, paddingHorizontal: 4, paddingVertical: 6, minHeight: 32, maxHeight: 96, textAlignVertical: 'center' },
  sendBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  blocked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  blockedText: { color: colors.textMuted, ...type.body },
  unblock: { color: colors.text, fontWeight: '700', fontSize: 15 },
});
