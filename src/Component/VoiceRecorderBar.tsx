import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState,
} from 'expo-audio';
import { colors, radius, spacing, type } from '../theme';
import { formatDuration } from '../lib/format';

const MIN_MS = 600;
const MAX_MS = 5 * 60 * 1000;

type Props = {
  onCancel: () => void;
  onSend: (draft: { uri: string; durationMs: number }) => void;
  onError: (message: string) => void;
};

/** Voice recording interface. The microphone permission is requested here, only when the user starts recording. */
export function VoiceRecorderBar({ onCancel, onSend, onError }: Props) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const [phase, setPhase] = useState<'starting' | 'recording' | 'finishing'>('starting');
  const started = useRef(false);
  const cancelled = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.25, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) { onError('Microphone access is needed to record. You can allow it in your phone settings.'); onCancel(); return; }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (cancelled.current) return;
        recorder.record();
        setPhase('recording');
      } catch {
        onError('Could not start recording. Please try again.');
        onCancel();
      }
    })();
    return () => {
      cancelled.current = true;
      try { if (recorder.isRecording) recorder.stop(); } catch { /* already stopped */ }
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async (send: boolean) => {
    if (phase === 'finishing') return;
    setPhase('finishing');
    const durationMs = state.durationMillis;
    try {
      if (recorder.isRecording) await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch { /* fall through; uri check below decides */ }
    if (!send) { onCancel(); return; }
    const uri = recorder.uri;
    if (!uri) { onError('Recording failed. Please try again.'); onCancel(); return; }
    if (durationMs < MIN_MS) { onError('Recording too short. Hold on a little longer.'); onCancel(); return; }
    onSend({ uri, durationMs });
  };

  useEffect(() => {
    if (phase === 'recording' && state.durationMillis >= MAX_MS) finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.durationMillis, phase]);

  return (
    <View style={s.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel recording" hitSlop={10} onPress={() => finish(false)} style={s.cancel}>
        <Ionicons name="trash-outline" size={22} color={colors.text} />
      </Pressable>
      <View style={s.center}>
        <Animated.View style={[s.dot, { opacity: pulse }]} />
        <Text style={s.time} accessibilityLiveRegion="polite">
          {phase === 'starting' ? 'Starting…' : formatDuration(state.durationMillis)}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Send voice message"
        disabled={phase !== 'recording'} onPress={() => finish(true)}
        style={[s.send, phase !== 'recording' && { opacity: 0.4 }]}>
        <Ionicons name="arrow-up" size={22} color={colors.onWhite} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  cancel: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  center: { flex: 1, height: 48, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.white },
  time: { color: colors.text, ...type.heading, fontVariant: ['tabular-nums'] },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
});
