import React, { useState } from 'react';
import {
  ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle, StyleProp,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, radius, spacing, type } from '../theme';
import { initials } from '../lib/format';

export function Screen({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <SafeAreaView style={[s.screen, style]} edges={['top', 'bottom', 'left', 'right']}>{children}</SafeAreaView>;
}

export function Header({ title, right, onBack, showBack = true }: {
  title?: string; right?: React.ReactNode; onBack?: () => void; showBack?: boolean;
}) {
  const nav = useNavigation();
  const canBack = showBack && (onBack || nav.canGoBack());
  return (
    <View style={s.header}>
      <View style={s.headerSide}>
        {canBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12}
            onPress={onBack ?? (() => nav.goBack())} style={s.iconBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
      <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
      <View style={[s.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function IconButton({ name, onPress, label, size = 22, disabled }: {
  name: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; label: string; size?: number; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={10} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.6 }, disabled && { opacity: 0.35 }]}>
      <Ionicons name={name} size={size} color={colors.text} />
    </Pressable>
  );
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, style, icon }: {
  title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'ghost'; loading?: boolean;
  disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const inactive = disabled || loading;
  const fg = variant === 'primary' ? colors.onWhite : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive} onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        variant === 'primary' && { backgroundColor: colors.white },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: 'transparent' },
        variant === 'ghost' && { backgroundColor: 'transparent' },
        inactive && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          <Text style={[s.btnText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function TextField({ label, error, secure, ...props }: TextInputProps & { label: string; error?: string | null; secure?: boolean }) {
  const [hidden, setHidden] = useState(!!secure);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.inputWrap, focused && { borderColor: colors.white }, !!error && { borderColor: colors.textSecondary }]}>
        <TextInput
          {...props}
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={hidden}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }]}
        />
        {secure ? (
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={s.errRow}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.textSecondary} />
          <Text style={s.errText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function Avatar({ name, size = 48, uri }: { name: string; size?: number; uri?: string | null }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : <Text style={{ color: colors.text, fontWeight: '600', fontSize: size * 0.36 }}>{initials(name)}</Text>}
    </View>
  );
}

export function EmptyState({ icon, title, message, action }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; title: string; message?: string; action?: React.ReactNode;
}) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Ionicons name={icon} size={30} color={colors.textSecondary} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {message ? <Text style={s.emptyMsg}>{message}</Text> : null}
      {action ? <View style={{ marginTop: spacing.xl }}>{action}</View> : null}
    </View>
  );
}

export function Loading() {
  return <View style={s.empty}><ActivityIndicator color={colors.white} /></View>;
}

export function Banner({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.banner}>
      <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
      <Text style={s.bannerText}>{text}</Text>
      {action ? <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8}><Text style={s.bannerAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

export function Row({ icon, label, value, onPress, right }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value?: string; onPress?: () => void; right?: React.ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surface }]}>
      <Ionicons name={icon} size={20} color={colors.white} />
      <View style={s.rowTextWrap}>
        <Text style={s.rowLabel}>{label}</Text>
        {value ? <Text style={s.rowValue}>{value}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null)}
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md },
  headerSide: { width: 72, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', color: colors.text, ...type.heading },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  btn: { height: 54, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  btnText: { fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  label: { color: colors.textSecondary, ...type.label, marginBottom: spacing.sm },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 15 },
  errRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  errText: { color: colors.textSecondary, ...type.small },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  emptyTitle: { color: colors.text, ...type.heading, textAlign: 'center' },
  emptyMsg: { color: colors.textMuted, ...type.body, textAlign: 'center', marginTop: spacing.sm },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceRaised, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  bannerText: { flex: 1, color: colors.textSecondary, ...type.small },
  bannerAction: { color: colors.text, fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowTextWrap: { flex: 1, gap: 3 },
  rowLabel: { color: colors.text, ...type.body },
  rowValue: { color: colors.textMuted, ...type.small },
});
