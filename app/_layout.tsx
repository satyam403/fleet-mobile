/**
 * Root layout — top of the navigation tree.
 *
 *  - Boots i18n (side-effect import).
 *  - Wraps everything in AuthProvider so any screen can `useAuth()`.
 *  - Gates the (tabs) group behind isAuthenticated using a router.replace
 *    after hydration, so logged-in users don't see a flash of /login on
 *    first paint and logged-out users can't land on a tab via deep link.
 *  - Renders the global Toast host on top so screens can `Toast.show(...)`.
 */
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import Toast from "react-native-toast-message";
import "react-native-reanimated";

import "../src/i18n/config"; // initialize i18n at module top
import { AuthProvider, useAuth } from "../src/contexts/AuthContext";
import { C } from "../src/theme";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <AuthProvider>
      <AuthAwareNavigator />
      <StatusBar style="dark" />
      <Toast />
    </AuthProvider>
  );
}

function AuthAwareNavigator() {
  const { isAuthenticated, isHydrated } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  // Hide the native splash once we know which path to send the user to.
  useEffect(() => {
    if (isHydrated) SplashScreen.hideAsync().catch(() => {});
  }, [isHydrated]);

  // Route the user to the right place after hydration.
  useEffect(() => {
    if (!isHydrated) return;
    const inAuthGroup = segments[0] === "(auth)";
    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [isHydrated, isAuthenticated, segments, router]);

  if (!isHydrated) {
    // Splash is still up on top of this; just a safe fallback.
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: C.background }}>
        <ActivityIndicator color={C.fg} size="small" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      {/* Modals + drill-down screens — all share the headerShown:true look */}
      <Stack.Screen name="inspection-submit"        options={{ presentation: "modal", headerShown: true }} />
      <Stack.Screen name="quick-inspection-submit"  options={{ presentation: "modal", headerShown: true }} />
      <Stack.Screen name="work-order-create"        options={{ presentation: "modal", headerShown: true }} />
      <Stack.Screen name="work-order-complete"      options={{ headerShown: true }} />
      <Stack.Screen name="inventory"                options={{ headerShown: true }} />
      <Stack.Screen name="timesheet"                options={{ headerShown: true }} />
      <Stack.Screen name="geofencing"               options={{ headerShown: true }} />
      <Stack.Screen name="bill-scan"                options={{ presentation: "modal", headerShown: true }} />
    </Stack>
  );
}
