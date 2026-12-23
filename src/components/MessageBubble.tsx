import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, type } from '../theme';
import { formatClock } from '../lib/format';
import { receiptState } from '../lib/messages';
import type { Message } from '../lib/types';
import { VoicePlayer } from './VoicePlayer';

function Receipt({ message }: { message: Message }) {
  const st = receiptState(message);
  const c = colors.onWhite;
  const label = { sending: 'Sending', failed: 'Failed', sent: 'Sent', delivered: 'Delivered', read: 'Read' }[st];
  const icon = st === 'sending' ? 'time-outline' : st === 'failed' ? 'alert-circle-outline'
    : st === 'sent' ? 'checkmark' : 'checkmark-done';
  return (
    <View style={s.receipt} accessible accessibilityLabel={label}>
      <Ionicons name={icon} size={14} color={c} style={{ opacity: st === 'read' ? 1 : 0.55 }} />
      {st === 'read' ? <Text style={[s.metaText, { color: c }]}>Read</Text> : null}
    </View>
  );
}

export function MessageBubble({ message, mine, onRetry, onLongPress }: {
  message: Message; mine: boolean; onRetry: (m: Message) => void; onLongPress?: (m: Message) => void;
}) {
  const failed = Boolean(message.failed);
  return (
    <View style={[s.wrap, mine ? s.wrapMine : s.wrapTheirs]}>
      <Pressable
        onPress={failed ? () => onRetry(message) : undefined}
        onLongPress={failed ? () => onLongPress?.(message) : undefined}
        accessibilityRole={failed ? 'button' : undefined}
        accessibilityLabel={failed ? 'Message failed. Tap to retry' : undefined}
        style={[s.bubble, mine ? s.mine : s.theirs, failed && { borderWidth: 1, borderColor: colors.textMuted }]}>
        {message.kind === 'voice'
          ? <VoicePlayer message={message} mine={mine} />
          : <Text style={[s.text, { color: mine ? colors.onWhite : colors.text }]}>{message.body}</Text>}
        <View style={s.meta}>
          <Text style={[s.metaText, { color: mine ? colors.onWhite : colors.textMuted, opacity: mine ? 0.55 : 1 }]}>
            {formatClock(message.created_at)}
          </Text>
          {mine ? <Receipt message={message} /> : null}
        </View>
      </Pressable>
      {failed ? <Text style={s.failed}>Not sent · tap to retry · hold to delete</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md, marginVertical: 2 },
  wrapMine: { alignItems: 'flex-end' },
  wrapTheirs: { alignItems: 'flex-start' },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingTop: 9, paddingBottom: 6, borderRadius: radius.lg },
  mine: { backgroundColor: colors.white, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surfaceRaised, borderBottomLeftRadius: 6 },
  text: { ...type.body, fontSize: 16 },
  meta: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 4, marginTop: 2 },
  metaText: { ...type.tiny },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  failed: { color: colors.textMuted, ...type.tiny, marginTop: 4 },
});
