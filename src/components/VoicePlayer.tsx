import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { supabase } from '../lib/supabase';
import { colors, type } from '../theme';
import { formatDuration } from '../lib/format';
import type { Message } from '../lib/types';

// Only one voice message plays at a time.
let stopActive: (() => void) | null = null;

/** Voice message player: play / pause with progress and duration. Audio is fetched through a short-lived signed URL. */
export function VoicePlayer({ message, mine }: { message: Message; mine: boolean }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const totalMs = message.voice_duration_ms ?? 0;
  const pauseSelf = useRef(() => { try { player.pause(); } catch { /* released */ } });

  useEffect(() => () => { if (stopActive === pauseSelf.current) stopActive = null; }, []);

  useEffect(() => {
    // Stop at the end; rewind only so the user can explicitly replay.
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0).catch(() => undefined);
    }
  }, [status.didJustFinish, player]);

  const toggle = async () => {
    setError(null);
    try {
      if (status.playing) { player.pause(); return; }
      if (!loaded) {
        if (!message.voice_path) throw new Error('missing path');
        setBusy(true);
        const { data, error: err } = await supabase.storage.from('voice-messages').createSignedUrl(message.voice_path, 3600);
        if (err || !data?.signedUrl) throw err ?? new Error('no url');
        player.replace({ uri: data.signedUrl });
        setLoaded(true);
      }
      if (stopActive && stopActive !== pauseSelf.current) stopActive();
      stopActive = pauseSelf.current;
      player.play();
    } catch {
      setError('Could not play this voice message. Tap to retry.');
    } finally {
      setBusy(false);
    }
  };

  const durationMs = status.duration > 0 ? status.duration * 1000 : totalMs;
  const progress = durationMs > 0 ? Math.min(1, (status.currentTime * 1000) / durationMs) : 0;
  const shownMs = status.playing || status.currentTime > 0 ? status.currentTime * 1000 : totalMs;
  const fg = mine ? colors.onWhite : colors.text;
  const track = mine ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)';
  const disabled = message.pending || busy;

  return (
    <View>
      <View style={s.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice message' : 'Play voice message'}
          disabled={disabled} onPress={toggle}
          style={[s.btn, { backgroundColor: mine ? colors.black : colors.white }, disabled && { opacity: 0.5 }]}>
          {busy || message.pending
            ? <ActivityIndicator size="small" color={mine ? colors.white : colors.black} />
            : <Ionicons name={status.playing ? 'pause' : 'play'} size={16} color={mine ? colors.white : colors.black} style={!status.playing && { marginLeft: 2 }} />}
        </Pressable>
        <View style={s.mid}>
          <View style={[s.track, { backgroundColor: track }]}>
            <View style={[s.fill, { backgroundColor: fg, width: `${progress * 100}%` }]} />
          </View>
          <Text style={[s.time, { color: fg }]}>{formatDuration(shownMs)}</Text>
        </View>
      </View>
      {error ? <Text style={[s.err, { color: fg }]}>{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, width: 142, maxWidth: '100%' },
  btn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mid: { flex: 1, gap: 4 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 3, borderRadius: 2 },
  time: { ...type.tiny, fontVariant: ['tabular-nums'] },
  err: { ...type.tiny, marginTop: 6 },
});
