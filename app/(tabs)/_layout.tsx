/**
 * Bottom tab bar — 5 tabs (Reports hidden for non-admin).
 */
import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard, ClipboardCheck, Wrench, BarChart2, Settings as SettingsIcon,
} from "lucide-react-native";

import { useAuth } from "../../src/contexts/AuthContext";
import { C } from "../../src/theme";

export default function TabsLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isAdmin = (user?.role || "").toLowerCase().includes("admin");

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: C.background },
        headerTitleStyle: { fontSize: 17, fontWeight: "700", color: C.fg, letterSpacing: -0.3 },
        headerShadowVisible: false,
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: C.mutedFg,
        tabBarStyle: {
          backgroundColor: C.card,
          borderTopColor: C.divider,
          height: 80,
          paddingBottom: 24,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600", letterSpacing: 0.2 },
      }}
    >
      <Tabs.Screen name="index"       options={{ title: t("tabs.dashboard"),   tabBarIcon: ({ color }) => <LayoutDashboard color={color} size={22} /> }} />
      <Tabs.Screen name="inspections" options={{ title: t("tabs.inspections"), tabBarIcon: ({ color }) => <ClipboardCheck color={color} size={22} /> }} />
      <Tabs.Screen name="work-orders" options={{ title: t("tabs.workOrders"),  tabBarIcon: ({ color }) => <Wrench color={color} size={22} /> }} />
      <Tabs.Screen
        name="reports"
        options={{
          title: t("tabs.reports"),
          tabBarIcon: ({ color }) => <BarChart2 color={color} size={22} />,
          // Hide tab for non-admin users; backend would 403 anyway.
          href: isAdmin ? "/(tabs)/reports" : null,
        }}
      />
      <Tabs.Screen name="settings"    options={{ title: t("tabs.settings"),    tabBarIcon: ({ color }) => <SettingsIcon color={color} size={22} /> }} />
    </Tabs>
  );
}
