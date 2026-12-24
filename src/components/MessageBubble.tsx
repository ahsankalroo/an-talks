import React, { useRef } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, type } from '../theme';
import { formatClock } from '../lib/format';
import { receiptState } from '../lib/messages';
import type { Message } from '../lib/types';
import { VoicePlayer } from './VoicePlayer';

function Receipt({ message }: { message: Message }) {
  const st = receiptState(message);
  const c = colors.text;
  const label = { sending: 'Sending', failed: 'Failed', sent: 'Sent', delivered: 'Delivered', read: 'Read' }[st];
  const icon = st === 'sending' ? 'time-outline' : st === 'failed' ? 'alert-circle-outline' : st === 'sent' ? 'checkmark' : 'checkmark-done';
  return <View style={s.receipt} accessible accessibilityLabel={label}>
    <Ionicons name={icon} size={14} color={c} style={{ opacity: st === 'read' ? 1 : 0.55 }} />
    {st === 'read' ? <Text style={[s.metaText, { color: c }]}>Read</Text> : null}
  </View>;
}

export function MessageBubble({ message, mine, onRetry, onLongPress, onReply, replyMessage }: {
  message: Message; mine: boolean; onRetry: (m: Message) => void; onLongPress?: (m: Message) => void; onReply?: (m: Message) => void; replyMessage?: Message | null;
}) {
  const failed = Boolean(message.failed);
  const replyRef = useRef(onReply);
  const messageRef = useRef(message);
  replyRef.current = onReply;
  messageRef.current = message;
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.3,
    onPanResponderRelease: (_event, gesture) => { if (gesture.dx > 55) replyRef.current?.(messageRef.current); },
  })).current;
  return <View style={[s.wrap, mine ? s.wrapMine : s.wrapTheirs]}>
    <Pressable onPress={failed ? () => onRetry(message) : undefined}
      onLongPress={onLongPress ? () => onLongPress(message) : undefined}
      {...(onReply ? swipe.panHandlers : {})}
      accessibilityRole={failed ? 'button' : undefined}
      accessibilityLabel={failed ? 'Message failed. Tap to retry' : undefined}
      style={[s.bubble, mine ? s.mine : s.theirs, failed && { borderWidth: 1, borderColor: colors.textMuted }]}>
      {replyMessage ? <View style={s.replyQuote}><Text numberOfLines={1} style={s.replyQuoteText}>{replyMessage.kind === 'voice' ? '🎙 Voice message' : replyMessage.body}</Text></View> : null}
      {message.kind === 'voice' ? <VoicePlayer message={message} mine={mine} />
        : <Text style={[s.text, { color: mine ? colors.text : colors.text }]}>{message.body}</Text>}
      <View style={s.meta}>
        <Text style={[s.metaText, { color: mine ? colors.text : colors.textMuted, opacity: mine ? 0.55 : 1 }]}>
          {formatClock(message.created_at)}{message.edited_at ? ' · edited' : ''}
        </Text>
        {mine ? <Receipt message={message} /> : null}
      </View>
    </Pressable>
    {failed ? <Text style={s.failed}>Not sent · tap to retry · hold to delete</Text> : null}
  </View>;
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md, marginVertical: 1 },
  wrapMine: { alignItems: 'flex-end' },
  wrapTheirs: { alignItems: 'flex-start' },
  bubble: { maxWidth: '78%', paddingHorizontal: 9, paddingTop: 5, paddingBottom: 4, borderRadius: 16 },
  mine: { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.28)', borderWidth: 1, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: 'rgba(255,255,255,0.07)', borderColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderBottomLeftRadius: 6 },
  text: { ...type.body, fontSize: 14, lineHeight: 18 },
  replyQuote: { borderLeftWidth: 3, borderLeftColor: colors.textMuted, backgroundColor: 'rgba(0,0,0,0.08)', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 5, marginBottom: 6 },
  replyQuoteText: { color: colors.textSecondary, fontSize: 12 },
  meta: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 4, marginTop: 1 },
  metaText: { ...type.tiny },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  failed: { color: colors.textMuted, ...type.tiny, marginTop: 4 },
});
