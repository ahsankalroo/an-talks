import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { RootNavigator } from './src/navigation';
import { SplashScreen } from './src/screens/SplashScreen';
import { ONBOARDED_KEY } from './src/screens/OnboardingScreen';
import { APP_FONT_KEY, applyAppFont } from './src/lib/font';
import { useFonts } from '@expo-google-fonts/noto-nastaliq-urdu/useFonts';
import { NotoNastaliqUrdu_400Regular } from '@expo-google-fonts/noto-nastaliq-urdu/400Regular';

const MIN_SPLASH_MS = 1200;

function Gate() {
  const { loading } = useAuth();
  const [urduFontLoaded] = useFonts({ NotoNastaliqUrdu_400Regular });
  const [minElapsed, setMinElapsed] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(APP_FONT_KEY).then((font) => applyAppFont(font || 'System')).catch(() => applyAppFont('System'));
    const t = setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);
    AsyncStorage.getItem(ONBOARDED_KEY).then((v) => setShowOnboarding(v !== '1')).catch(() => setShowOnboarding(true));
    return () => clearTimeout(t);
  }, []);

  if (loading || !minElapsed || showOnboarding === null || !urduFontLoaded) return <SplashScreen />;
  return <RootNavigator showOnboarding={showOnboarding} />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
