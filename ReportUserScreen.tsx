import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Header, Screen, TextField } from '../components/ui';
import { colors, radius, spacing, type } from '../theme';
import type { ReportReason, RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { reportUser } from '../lib/actions';

const REASONS: { key: ReportReason; label: string }[] = [
  { key: 'spam', label: 'Spam' },
  { key: 'harassment', label: 'Harassment or bullying' },
  { key: 'inappropriate', label: 'Inappropriate content' },
  { key: 'impersonation', label: 'Pretending to be someone else' },
  { key: 'other', label: 'Something else' },
];

export function ReportUserScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'ReportUser'>) {
  const { profile } = route.params;
  const { session } = useAuth();
  const me = session!.user.id;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!reason || busy) return;
    setBusy(true);
    const res = await reportUser(me, profile.id, reason, details);
    setBusy(false);
    if (res.error) { Alert.alert('Error', res.error); return; }
    setDone(true);
  };

  if (done) {
    return (
      <Screen>
        <Header title="Report user" showBack={false} />
        <View style={s.done}>
          <View style={s.doneIcon}><Ionicons name="checkmark" size={36} color={colors.text} /></View>
          <Text style={s.doneTitle}>Report sent</Text>
          <Text style={s.doneMsg}>Thanks for helping keep AN TALKS safe. You can also block {profile.display_name} so they can't message you.</Text>
          <Button title="Done" onPress={() => navigation.goBack()} style={{ alignSelf: 'stretch', marginTop: spacing.xl }} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Report user" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Text style={s.intro}>Why are you reporting @{profile.username}?</Text>
        {REASONS.map((r) => {
          const on = reason === r.key;
          return (
            <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={r.label}
              onPress={() => setReason(r.key)} style={[s.option, on && { borderColor: colors.white }]}>
              <Text style={s.optionText}>{r.label}</Text>
              <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.white : colors.textMuted} />
            </Pressable>
          );
        })}
        <View style={{ height: spacing.lg }} />
        <TextField label="Details (optional)" value={details} onChangeText={setDetails} multiline maxLength={500} placeholder="Tell us what happened" />
        <Button title="Submit report" onPress={submit} loading={busy} disabled={!reason} />
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  intro: { color: colors.text, ...type.heading, marginBottom: spacing.lg },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: spacing.sm },
  optionText: { color: colors.text, ...type.body, fontSize: 16 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  doneIcon: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  doneTitle: { color: colors.text, ...type.title },
  doneMsg: { color: colors.textMuted, ...type.body, textAlign: 'center', marginTop: spacing.md },
});
