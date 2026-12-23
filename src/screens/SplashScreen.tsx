import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export function SplashScreen() {
  return (
    <View style={s.root}>
      <Text style={s.mark}>AN</Text>
      <Text style={s.wordmark}>TALKS</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  mark: { color: '#FFFFFF', fontSize: 68, fontWeight: '800', letterSpacing: -4 },
  wordmark: { color: '#FFFFFF', fontSize: 17, fontWeight: '600', letterSpacing: 8, marginTop: 4, marginLeft: 8 },
});
