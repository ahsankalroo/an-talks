import React, { useRef } from 'react';
import { DarkTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PostHogProvider } from 'posthog-react-native';
import { posthog } from '../lib/posthog';
import { colors } from '../theme';
import type { RootStackParamList } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { LoginScreen, RegisterScreen } from '../screens/AuthScreens';
import { EditProfileScreen, ProfileSetupScreen } from '../screens/ProfileScreens';
import { ChatsScreen } from '../screens/ChatsScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { MessageRequestsScreen } from '../screens/MessageRequestsScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { UserProfileScreen } from '../screens/UserProfileScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { BlockedUsersScreen } from '../screens/BlockedUsersScreen';
import { ReportUserScreen } from '../screens/ReportUserScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, text: colors.text, border: colors.border, primary: colors.white },
};

/** The navigator is driven by auth state, so signing in/out and finishing profile setup move the user automatically. */
export function RootNavigator({ showOnboarding }: { showOnboarding: boolean }) {
  const { session, profile } = useAuth();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const previousScreen = useRef<string | undefined>(undefined);

  // Screen tracking by route name only: route params can hold personal data.
  const trackScreen = () => {
    const screen = navigationRef.getCurrentRoute()?.name;
    if (screen && screen !== previousScreen.current) {
      posthog?.screen(screen, { previous_screen: previousScreen.current ?? null });
      previousScreen.current = screen;
    }
  };

  const navigator = (
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.bg } }}>
        {!session ? (
          <>
            {showOnboarding ? <Stack.Screen name="Onboarding" component={OnboardingScreen} /> : null}
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
          </>
        ) : !profile ? (
          <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
        ) : (
          <>
            <Stack.Screen name="Chats" component={ChatsScreen} />
            <Stack.Screen name="Search" component={SearchScreen} />
            <Stack.Screen name="MessageRequests" component={MessageRequestsScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="UserProfile" component={UserProfileScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} />
            <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} />
            <Stack.Screen name="ReportUser" component={ReportUserScreen} />
          </>
        )}
      </Stack.Navigator>
  );

  return (
    <NavigationContainer ref={navigationRef} theme={theme} onReady={trackScreen} onStateChange={trackScreen}>
      {posthog ? (
        <PostHogProvider client={posthog} autocapture={{ captureScreens: false }}>
          {navigator}
        </PostHogProvider>
      ) : (
        navigator
      )}
    </NavigationContainer>
  );
}
