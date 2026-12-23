import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, type } from '../theme';

export type MenuItem = {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
};

export function ActionMenu({ visible, title, items, onClose }: {
  visible: boolean; title?: string; items: MenuItem[]; onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close menu">
        <View style={s.sheet}>
          {title ? <Text style={s.title} numberOfLines={1}>{title}</Text> : null}
          {items.map((it) => (
            <Pressable key={it.label} accessibilityRole="button" accessibilityLabel={it.label}
              onPress={() => { onClose(); it.onPress(); }}
              style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.surfaceRaised }]}>
              <Ionicons name={it.icon} size={20} color={colors.text} />
              <Text style={s.itemText}>{it.label}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} style={s.cancel}>
            <Text style={s.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.md, paddingBottom: spacing.xl, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.textMuted, ...type.small, textAlign: 'center', paddingVertical: spacing.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 15, paddingHorizontal: spacing.md, borderRadius: radius.md },
  itemText: { color: colors.text, ...type.body, fontSize: 16 },
  cancel: { marginTop: spacing.sm, height: 50, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.text, fontWeight: '600', fontSize: 15 },
});
